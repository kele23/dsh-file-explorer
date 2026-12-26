/**
 * Shared test harness for the file system tree plugin.
 *
 * Loads the browser bundle the same way the Web client does: through
 * window.__ModuleLoader__.load, with React supplied by the factory's require.
 * The Client Cordis context is a small fake that records registrations and
 * disposers, and rendering uses the real React and the repository's installed
 * testing-library/jsdom without installing anything into the package.
 */
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const TASK_DIR = path.resolve(import.meta.dirname, '..');

/** The package under test: the repository root, or bundle/ (or package/) in the creator copy. */
export function packageDir() {
  for (const candidate of [path.join(TASK_DIR, 'bundle'), path.join(TASK_DIR, 'package'), TASK_DIR]) {
    if (existsSync(path.join(candidate, 'package.json'))) return candidate;
  }
  throw new Error('No package directory found (expected package root, bundle/, or package/).');
}

function findPackageDir(packageName) {
  const require = createRequire(import.meta.url);
  let current = path.dirname(require.resolve(packageName));
  for (;;) {
    const manifest = path.join(current, 'package.json');
    if (existsSync(manifest)) {
      const parsed = JSON.parse(readFileSync(manifest, 'utf8'));
      if (parsed.name === packageName) return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  throw new Error(`Could not find the ${packageName} package root`);
}

function pnpmDir(prefix) {
  const root = process.env.DSH_PNPM_DIR;
  if (root === undefined || root === '') {
    throw new Error('Missing test dependency; run npm install or set DSH_PNPM_DIR');
  }
  const entries = readdirSync(root).filter(name => name.startsWith(prefix));
  if (entries.length === 0) throw new Error(`Missing pnpm package ${prefix} under ${root}`);
  return path.join(root, entries[0], 'node_modules');
}

function packageDirOf(packageName, pnpmPrefix) {
  try {
    return findPackageDir(packageName);
  } catch {
    return path.join(pnpmDir(pnpmPrefix), ...packageName.split('/'));
  }
}

let tooling;

/** Load React, react-dom and testing-library once the DOM globals are ready. */
function loadTooling() {
  if (tooling !== undefined) return tooling;
  const reactRoot = packageDirOf('react', 'react@19.3.1');
  const jsdomRoot = packageDirOf('jsdom', 'jsdom@29.1.1');
  const rtlRoot = packageDirOf('@testing-library/react', '@testing-library+react@16.3.3');
  const requireReact = createRequire(path.join(reactRoot, 'package.json'));
  const React = requireReact('./index.js');
  const requireJsdom = createRequire(path.join(jsdomRoot, 'package.json'));
  const { JSDOM } = requireJsdom('./lib/api.js');
  const dom = new JSDOM('<!doctype html><html lang="en"><head></head><body></body></html>', {
    url: 'http://localhost/',
    pretendToBeVisual: true,
  });
  const assign = (key, value) => {
    try {
      globalThis[key] = value;
    } catch {
      Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    }
  };
  assign('window', dom.window);
  assign('document', dom.window.document);
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  for (const key of [
    'HTMLElement', 'Element', 'Node', 'DocumentFragment', 'Text', 'Event', 'KeyboardEvent', 'MouseEvent',
    'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
    'localStorage', 'sessionStorage', 'CustomEvent', 'FocusEvent',
  ]) {
    if (key in dom.window) assign(key, dom.window[key]);
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const requireRtl = createRequire(path.join(rtlRoot, 'package.json'));
  const rtl = requireRtl('./dist/index.js');
  tooling = { React, rtl, dom };
  return tooling;
}

/** Import the browser bundle through the module loader and return its registered plugin. */
export async function loadClient() {
  const { React, rtl, dom } = loadTooling();
  const clientFile = path.join(packageDir(), 'client.js');
  let registration;
  const previousLoader = dom.window.__ModuleLoader__;
  dom.window.__ModuleLoader__ = {
    load(value) {
      registration = value;
    },
  };
  try {
    await import(`${pathToFileURL(clientFile).href}?run=${Date.now()}-${Math.random()}`);
  } finally {
    if (previousLoader === undefined) delete dom.window.__ModuleLoader__;
    else dom.window.__ModuleLoader__ = previousLoader;
  }
  if (registration === undefined) throw new Error('client.js did not call window.__ModuleLoader__.load');
  const required = [];
  const plugin = registration.factory((specifier) => {
    required.push(specifier);
    if (specifier === 'react') return React;
    throw new Error(`Unexpected module request: ${specifier}`);
  });
  return { registration, plugin, required, React, rtl, dom };
}

/**
 * A Host settings form stand-in. It keeps the current values, notifies
 * subscribers after each accepted write, and records every write operation.
 */
export function createFakeConfigForm(initialValue = {}) {
  let snapshot = {
    status: 'ready',
    value: { ...initialValue },
    base: { ...initialValue },
    user: { ...initialValue },
    revision: 1,
    writable: true,
  };
  const listeners = new Set();
  const writes = [];
  const replace = (next) => {
    snapshot = next;
    for (const listener of [...listeners]) listener();
  };
  const form = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async set(field, value) {
      writes.push({ op: 'set', field, value });
      const user = { ...(snapshot.user !== null && typeof snapshot.user === 'object' ? snapshot.user : {}) };
      user[field] = value;
      replace({ ...snapshot, value: { ...snapshot.value, [field]: value }, user, revision: snapshot.revision + 1 });
      return true;
    },
    async unset(field) {
      writes.push({ op: 'unset', field });
      const value = { ...snapshot.value };
      const user = { ...(snapshot.user !== null && typeof snapshot.user === 'object' ? snapshot.user : {}) };
      delete value[field];
      delete user[field];
      replace({ ...snapshot, value, user, revision: snapshot.revision + 1 });
      return true;
    },
    async mutate(ops) {
      for (const op of ops) {
        if (op.op === 'set') await form.set(op.field, op.value);
        else if (op.op === 'unset') await form.unset(op.field);
      }
      return true;
    },
  };
  return { form, writes, getSnapshot: () => snapshot };
}

/**
 * Create a fake Client context that records slot and locale registrations and
 * calls the effect disposers on `dispose`, like the Cordis plugin lifetime.
 */
export function createFakeContext({
  listDirectory, openSession, createWorkspace, startSession, archiveSession, configForm,
  activePanelId = null,
} = {}) {
  const state = {
    localeRegistrations: [],
    slotRegistrations: [],
    effects: [],
    layoutCalls: [],
    sessionCalls: [],
    workspaceCalls: [],
    startSessionCalls: [],
    archiveCalls: [],
    configFormNamespaces: [],
    activePanelId,
  };
  const form = configForm ?? createFakeConfigForm();
  state.configForm = form;
  const disposers = [];
  let disposed = false;
  const layout = {
    panelInfo: { getSnapshot: () => ({ activePanelId: state.activePanelId }) },
    selectPanel: (panelId) => {
      state.layoutCalls.push(panelId);
      state.activePanelId = panelId;
    },
  };
  const createWorkspaceHandler = typeof createWorkspace === 'function'
    ? createWorkspace
    : async (input) => ({
      workspaceId: `workspace-${state.workspaceCalls.length}`,
      path: input.path,
      title: input.path,
      sessionIds: [],
    });
  const archiveSessionHandler = typeof archiveSession === 'function'
    ? archiveSession
    : async () => {};
  const ctx = {
    effect(callback, label) {
      const result = callback();
      if (typeof result === 'function') {
        state.effects.push({ label, dispose: result });
        disposers.push(result);
      }
      return result;
    },
    locale: {
      register(ns, dicts) {
        state.localeRegistrations.push({ ns, dicts });
        return () => {};
      },
      bind(ns) {
        return (key) => {
          const registration = state.localeRegistrations.find(entry => entry.ns === ns);
          return registration?.dicts?.en?.[key] ?? key;
        };
      },
    },
    slots: {
      inject(name, callback) {
        const result = callback();
        if (typeof result === 'function') disposers.push(result);
        return result;
      },
      register(options, component) {
        const record = { options, component };
        state.slotRegistrations.push(record);
        return () => {
          const index = state.slotRegistrations.indexOf(record);
          if (index >= 0) state.slotRegistrations.splice(index, 1);
        };
      },
    },
    uiWorkspace: {
      listDirectory,
      openSession(sessionId) {
        state.sessionCalls.push(sessionId);
        if (typeof openSession === 'function') openSession(sessionId);
      },
      startSession(workspaceId, options) {
        state.startSessionCalls.push(workspaceId);
        if (typeof startSession === 'function') startSession(workspaceId, options);
      },
      async archiveSession(sessionId, options) {
        state.archiveCalls.push(sessionId);
        await archiveSessionHandler(sessionId, options);
      },
    },
    workspaces: {
      async create(input) {
        state.workspaceCalls.push(input.path);
        return await createWorkspaceHandler(input);
      },
    },
    configForms: {
      get(entryId) {
        state.configFormNamespaces.push(entryId);
        return form.form;
      },
    },
    layout,
    get(name) {
      if (name === 'layout') return layout;
      if (name === 'uiWorkspace') return ctx.uiWorkspace;
      if (name === 'workspaces') return ctx.workspaces;
      if (name === 'configForms') return ctx.configForms;
      return undefined;
    },
  };
  return {
    ctx,
    state,
    dispose() {
      if (disposed) return;
      disposed = true;
      while (disposers.length > 0) disposers.pop()();
    },
  };
}

/**
 * Render one slot registration (the main page or the sidebar icon) with the
 * locale translator and the entries its inject face supplies.
 */
export function renderSlot(harness, slotName, extraProps = {}) {
  const record = harness.state.slotRegistrations.find(entry => entry.options.name === slotName);
  if (record === undefined) throw new Error(`No ${slotName} registration`);
  const face = typeof record.options.inject === 'function' ? record.options.inject() : {};
  const t = harness.ctx.locale.bind(record.options.locale ?? 'fileSystemTree');
  return harness.rtl.render(harness.React.createElement(record.component, { t, ...face, ...extraProps }));
}

/** Entry of a directory level as the Host directory listing reports it. */
export function folder(parentPath, name, hidden = false) {
  const separator = parentPath.includes('\\') ? '\\' : '/';
  const base = parentPath.endsWith(separator) ? parentPath.slice(0, -1) : parentPath;
  return { name, path: base === '' ? separator + name : base + separator + name, hidden };
}

export function crumb(pathValue) {
  if (/^[A-Za-z]:[\\/]$/u.test(pathValue)) return { name: pathValue, path: pathValue, hidden: false };
  const separator = pathValue.includes('\\') ? '\\' : '/';
  const trimmed = pathValue.length > 1 && pathValue.endsWith(separator) ? pathValue.slice(0, -1) : pathValue;
  const parts = trimmed.split(separator).filter(Boolean);
  let name = parts[parts.length - 1] ?? pathValue;
  if (parts.length === 0) name = pathValue;
  return { name, path: pathValue, hidden: false };
}

export function listing(pathValue, home, crumbPaths, children, { truncated = false } = {}) {
  return {
    path: pathValue,
    home,
    crumbs: crumbPaths.map(entry => (typeof entry === 'string' ? crumb(entry) : entry)),
    entries: children.map(child => (typeof child === 'string' ? folder(pathValue, child) : child)),
    truncated,
  };
}

export const HOME = '/home/deepseek';

/** The standard POSIX table: root, home ancestors, home and a nested Projects folder. */
export function standardTables({ homeChildren = ['Desktop', 'Documents', 'Projects'] } = {}) {
  return {
    '/': listing('/', HOME, ['/'], ['etc', 'home', 'var']),
    '/home': listing('/home', HOME, ['/', '/home'], ['deepseek', 'other']),
    [HOME]: listing(HOME, HOME, ['/', '/home', HOME], homeChildren),
    [HOME + '/Projects']: listing(HOME + '/Projects', HOME, ['/', '/home', HOME, HOME + '/Projects'], ['alpha', 'beta']),
    [HOME + '/Projects/alpha']: listing(HOME + '/Projects/alpha', HOME, ['/', '/home', HOME, HOME + '/Projects', HOME + '/Projects/alpha'], []),
    [HOME + '/Desktop']: listing(HOME + '/Desktop', HOME, ['/', '/home', HOME, HOME + '/Desktop'], ['notes']),
  };
}

/**
 * A listDirectory implementation over a table. A table value may be a listing or
 * a function receiving (path, call, callNumber) and returning a listing or a
 * promise. Every call records its arguments and signal.
 */
export function createFakeDirectoryReader(tables, { defaultHome = HOME } = {}) {
  const calls = [];
  const signals = [];
  const counts = new Map();
  function listDirectory(requested, signal) {
    const resolved = requested === undefined ? defaultHome : requested;
    const count = (counts.get(resolved) ?? 0) + 1;
    counts.set(resolved, count);
    const call = { requested, path: resolved, signal };
    calls.push(call);
    signals.push(signal);
    const handler = tables[resolved];
    return new Promise((resolve, reject) => {
      if (signal !== undefined) {
        if (signal.aborted) {
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          return;
        }
        signal.addEventListener('abort', () => {
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        }, { once: true });
      }
      if (handler === undefined) {
        reject(new Error(`ENOENT: ${resolved}`));
        return;
      }
      let value;
      try {
        value = typeof handler === 'function' ? handler(resolved, call, count) : handler;
      } catch (error) {
        reject(error);
        return;
      }
      if (value !== null && typeof value === 'object' && typeof value.then === 'function') {
        value.then(resolve, reject);
        return;
      }
      resolve(value);
    });
  }
  return {
    listDirectory,
    calls,
    signals,
    countFor(pathValue) {
      return counts.get(pathValue === undefined ? defaultHome : pathValue) ?? 0;
    },
    countAll() {
      return calls.length;
    },
  };
}

/** A manually settled promise for exercising loading states. */
export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** The direct treeitem row for a folder name, matched on the row's own name span. */
export function treeRow(container, name) {
  const rows = Array.from(container.querySelectorAll('[role="treeitem"]'));
  const match = rows.find((row) => {
    const rowContent = Array.from(row.children).find(child => child.classList?.contains('dsh-fs-row'));
    const label = rowContent?.querySelector('.dsh-fs-name');
    return label?.textContent === name;
  });
  if (match === undefined) throw new Error(`No tree row named "${name}"`);
  return match;
}

export function treeRows(container) {
  return Array.from(container.querySelectorAll('[role="treeitem"]'));
}

export { loadTooling };
