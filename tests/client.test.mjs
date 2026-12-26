/**
 * Behavior and interaction checks for the file system explorer Client plugin.
 *
 * The browser bundle is loaded through the real module-loader format and
 * rendered with React, jsdom, and testing-library. The fake Client context
 * supplies a real listDirectory contract; the fake directory reader models the
 * Host's one-level listings and records every request. The explorer occupant
 * is rendered with the framework hooks a real sidebar render supplies.
 */
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOME, createFakeContext, createFakeDirectoryReader, deferred, folder, listing,
  loadClient, renderSlot, standardTables, treeRow,
} from './harness.mjs';

const client = await loadClient();
const { React, rtl, dom } = client;
const { render, fireEvent, screen, waitFor, cleanup, within, act } = rtl;

const RESERVED_NAME = '@dsh-local/view-9d44fb4d-1d4a-493c-808e-1573ee5ad9c3';
const SETTINGS_NAMESPACE = `${RESERVED_NAME}:file-system-tree`;

afterEach(() => {
  cleanup();
  dom.window.localStorage.clear();
  dom.window.sessionStorage.clear();
});

function install(listDirectory, options = {}) {
  const fake = createFakeContext({ listDirectory, ...options });
  client.plugin.apply(fake.ctx);
  return fake;
}

function tooling(fake) {
  return { ...fake, React, rtl };
}

/** A selector hook over a fixed snapshot, standing in for a framework hook. */
function snapshotHook(snapshot) {
  return selector => selector(snapshot);
}

function renderExplorer(fake, {
  wide = true, sessions = [], archivedSessionIds = [], workspaces = [], expandSidebar = () => {},
} = {}) {
  const sessionState = {
    ids: sessions.map(session => session.id),
    byId: Object.fromEntries(sessions.map(session => [session.id, session])),
  };
  return renderSlot(tooling(fake), 'sidebar.workspaces', {
    wide,
    expandSidebar,
    useSessions: snapshotHook(sessionState),
    useWorkspaces: snapshotHook({ items: workspaces, archivedSessionIds, phase: 'ready' }),
    useSectionScroller: () => ({ bindScrollerRef: undefined }),
  });
}

function session(id, cwd, displayTitle, extra = {}) {
  return { id, cwd, displayTitle, updatedAt: 1000, running: false, blank: false, retainedBy: {}, ...extra };
}

function rowNames(container) {
  return Array.from(container.querySelectorAll('.dsh-fs-name')).map(element => element.textContent);
}

function waitForRow(container, name) {
  return waitFor(() => assert.ok(treeRow(container, name), `expected row ${name}`));
}

function rowPadding(container, name) {
  return Number.parseFloat(treeRow(container, name).querySelector('.dsh-fs-row').style.paddingLeft);
}

function rowElement(container, name) {
  const item = treeRow(container, name);
  return Array.from(item.children).find(child => child.classList.contains('dsh-fs-row'));
}

test('apply replaces the Workspaces section with a priority shadowing explorer occupant', () => {
  assert.equal(client.registration.id, RESERVED_NAME);
  assert.equal(typeof client.registration.factory, 'function');
  assert.deepEqual(client.required, ['react']);
  assert.ok(client.plugin.inject.includes('slots'));
  assert.ok(client.plugin.inject.includes('locale'));
  assert.ok(client.plugin.inject.includes('uiWorkspace'));
  assert.ok(client.plugin.inject.includes('workspaces'));
  assert.ok(client.plugin.inject.includes('configForms'));
  assert.equal(typeof client.plugin.apply, 'function');

  const fake = install(async () => { throw new Error('not used'); });
  assert.deepEqual(fake.state.slotRegistrations.map(entry => entry.options.name), ['sidebar.workspaces']);
  const [registration] = fake.state.slotRegistrations;
  assert.ok(registration.options.priority < 0, 'shadow the built-in occupant registered at priority 0');
  assert.equal(registration.options.priority, -1);
  assert.equal(registration.options.locale, 'fileSystemTree');
  const face = registration.options.inject();
  assert.equal(typeof face.listDirectory, 'function');
  assert.equal(typeof face.openSession, 'function');
  assert.equal(typeof face.createWorkspace, 'function');
  assert.equal(typeof face.startSession, 'function');
  assert.equal(typeof face.archiveSession, 'function');
  assert.equal(typeof face.settingsForm.getSnapshot, 'function');
  assert.deepEqual(fake.state.configFormNamespaces, [SETTINGS_NAMESPACE]);

  const locale = fake.state.localeRegistrations.find(entry => entry.ns === 'fileSystemTree');
  assert.ok(locale, 'dictionary must be registered');
  assert.equal(locale.dicts.en.explorer, 'Explorer');
  assert.equal(locale.dicts.it.explorer, 'Esplora');
  assert.equal(locale.dicts.zh, locale.dicts.en);
  for (const key of ['explorer', 'treeLabel', 'refresh', 'home', 'parent', 'loading', 'startupLoading',
    'loadFailed', 'retry', 'empty', 'truncated', 'pageErrorTitle', 'pageErrorBody', 'untitled',
    'settings', 'showHidden', 'root', 'rootHint', 'apply', 'archived', 'startFolder',
    'archivedHint', 'running', 'emptyHidden', 'runningInFolder', 'sessionTimeNow',
    'sessionTimeMinutes', 'sessionTimeHours', 'sessionTimeDays', 'sessionTimeWeeks',
    'sessionTimeMonths', 'sessionTimeYears', 'lastUsed', 'pinSession', 'unpinSession',
    'showMore', 'showMoreLabel', 'workspace', 'newSession', 'newSessionIn', 'addWorkspace',
    'addWorkspaceFor', 'workspaceCreateFailed', 'dismiss', 'expandProject',
    'archiveSession', 'archiveFailed', 'settingsSaveFailed']) {
    assert.ok(typeof locale.dicts.en[key] === 'string' && locale.dicts.en[key].length > 0, `missing en.${key}`);
    assert.ok(typeof locale.dicts.it[key] === 'string' && locale.dicts.it[key].length > 0, `missing it.${key}`);
  }
  fake.dispose();
  assert.equal(fake.state.slotRegistrations.length, 0, 'unload restores the built-in occupant');
});

test('collapsed rail shows an Explorer button that expands the sidebar without reading folders', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  let expanded = 0;
  const { container } = renderExplorer(fake, { wide: false, expandSidebar: () => { expanded += 1; } });
  assert.equal(container.querySelector('[role="tree"]'), null);
  const button = screen.getByRole('button', { name: 'Explorer' });
  assert.ok(button.querySelector('svg'));
  fireEvent.click(button);
  assert.equal(expanded, 1);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(reader.calls.length, 0, 'the rail body does not load folders');
  fake.dispose();
});

test('starts at Home with the home folder expanded and no stored data', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);

  assert.ok(screen.getByText('Reading folders…'), 'the loading state is shown before the first listing');
  await waitForRow(container, 'Desktop');
  assert.deepEqual(reader.calls.slice(0, 1).map(call => call.path), [HOME]);
  assert.equal(reader.calls[0].requested, undefined, 'the initial request asks for the Host home');

  const root = treeRow(container, 'deepseek');
  assert.equal(root.getAttribute('aria-expanded'), 'true');
  assert.equal(root.getAttribute('aria-level'), '1');
  assert.equal(root.getAttribute('title'), HOME, 'the full folder path is available as a tooltip');
  assert.deepEqual(rowNames(container), ['deepseek', 'Desktop', 'Documents', 'Projects']);
  assert.equal(rowPadding(container, 'deepseek'), 8, 'the root row keeps a base indent');
  assert.equal(rowPadding(container, 'Desktop'), 20, 'child folders indent one level deeper');
  assert.equal(container.querySelector('[role="tree"]').getAttribute('aria-label'), 'Folders and sessions');
  assert.equal(screen.getByRole('button', { name: 'Home' }).disabled, true, 'already at Home');
  assert.equal(screen.getByRole('button', { name: 'Parent folder' }).disabled, false);
  assert.equal(screen.getByRole('button', { name: 'Refresh' }).disabled, false);
  assert.equal(container.querySelectorAll('[role="treeitem"]').length, 4);
  assert.equal(Array.from(container.querySelectorAll('[role="treeitem"]')).filter(row => row.getAttribute('tabindex') === '0').length, 1);
  assert.equal(root.getAttribute('tabindex'), '0', 'keyboard entry starts on the root row');
  const style = container.querySelector('style');
  assert.ok(style && style.textContent.includes('.dsh-fs-root'));
  assert.equal(container.querySelectorAll('style').length, 1);
  assert.equal(dom.window.localStorage.length, 0);
  assert.equal(dom.window.sessionStorage.length, 0);
  fake.dispose();
});

test('expanding and collapsing a folder reads the file system again on every open', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Projects');

  assert.equal(reader.countFor(`${HOME}/Projects`), 0);
  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'alpha');
  assert.equal(rowPadding(container, 'Projects'), 20);
  assert.equal(rowPadding(container, 'alpha'), 32, 'nested folders indent another level');
  assert.equal(reader.countFor(`${HOME}/Projects`), 1);
  assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'true');
  assert.equal(reader.calls.find(call => call.path === `${HOME}/Projects`).signal.aborted, false);

  fireEvent.click(treeRow(container, 'Projects'));
  await waitFor(() => assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'false'));
  assert.ok(!rowNames(container).includes('alpha'), 'collapsing hides the loaded children');

  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'alpha');
  assert.equal(reader.countFor(`${HOME}/Projects`), 2, 'reopening fetches a fresh listing');
  fake.dispose();
});

test('sessions started in a folder appear under it, keep archived rows apart, and open on click', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const sessions = [
    session('s1', `${HOME}/Projects`, 'Build plan', { updatedAt: 300, running: true, retainedBy: { mainView: 1 } }),
    session('s2', `${HOME}/Projects`, 'Fix tests', { updatedAt: 100 }),
    session('s3', `${HOME}/Projects`, 'Archived one', { updatedAt: 500 }),
    session('s4', `${HOME}/Desktop`, 'Desktop chat', { updatedAt: 200 }),
    session('s5', `${HOME}/Projects`, 'Subagent', { origin: 'subagent', updatedAt: 999 }),
    session('s6', `${HOME}/Projects`, 'Side session', { origin: 'side', updatedAt: 998 }),
    session('s7', `${HOME}/Projects`, 'Blank placeholder', { blank: true, updatedAt: 997 }),
    session('s8', undefined, 'No folder', { updatedAt: 900 }),
  ];
  const { container } = renderExplorer(fake, { sessions, archivedSessionIds: ['s3'] });
  await waitForRow(container, 'Projects');
  assert.equal(screen.queryByText('Build plan'), null, 'folders hide their sessions until expanded');

  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'alpha');
  await waitForRow(container, 'Build plan');
  assert.equal(treeRow(container, 'Build plan').getAttribute('aria-selected'), 'true', 'the viewed session is highlighted');
  assert.ok(screen.getByRole('img', { name: 'Running' }), 'a running session carries an accessible label');
  const names = rowNames(container);
  assert.deepEqual(names.slice(names.indexOf('Projects') + 1), ['alpha', 'beta', 'Build plan', 'Fix tests', 'Archived']);
  assert.equal(rowPadding(container, 'Build plan'), 32, 'sessions align with the subfolders');
  assert.ok(rowElement(container, 'Build plan').querySelector('.dsh-fs-indent'),
    'sessions reserve the chevron slot so their icon aligns with child folders');
  assert.equal(screen.queryByText('Archived one'), null, 'archived sessions stay in their own collapsed group');
  const archivedGroup = screen.getByRole('treeitem', { name: 'Archived (1)' });
  assert.equal(archivedGroup.getAttribute('aria-expanded'), 'false');
  assert.equal(rowPadding(container, 'Archived'), 32);
  assert.equal(screen.queryByText('Subagent'), null, 'subagent sessions stay hidden');
  assert.equal(screen.queryByText('Side session'), null, 'side sessions stay hidden');
  assert.equal(screen.queryByText('Blank placeholder'), null, 'blank placeholders stay hidden');
  assert.equal(screen.queryByText('Desktop chat'), null, 'other folders keep their own sessions');
  assert.equal(screen.queryByText('No folder'), null, 'sessions without a folder are not listed');

  fireEvent.click(treeRow(container, 'Build plan'));
  assert.deepEqual(fake.state.sessionCalls, ['s1']);
  assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'true', 'opening a session keeps the folder open');

  fireEvent.click(archivedGroup);
  await waitForRow(container, 'Archived one');
  const archivedRow = treeRow(container, 'Archived one');
  assert.equal(archivedRow.getAttribute('data-archived'), 'true');
  assert.equal(archivedRow.getAttribute('aria-level'), '4');
  assert.equal(rowPadding(container, 'Archived one'), 44);
  assert.equal(archivedRow.getAttribute('aria-disabled'), 'true', 'archived rows cannot be opened');
  assert.equal(within(archivedRow).queryByRole('button'), null, 'archived rows cannot be pinned from their group');
  assert.match(archivedRow.getAttribute('title'), /Archived — unarchive it to open/);
  assert.equal(screen.getByRole('treeitem', { name: 'Archived (1)' }).getAttribute('aria-expanded'), 'true');
  fireEvent.click(archivedRow);
  assert.deepEqual(fake.state.sessionCalls, ['s1'], 'clicking an archived row does not open it');
  fake.dispose();
});

test('sessions are sorted by last use and show running or relative age', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const now = Date.now();
  const sessions = [
    session('s1', `${HOME}/Projects`, 'Recent five', { updatedAt: now - 5 * 60 * 1000 }),
    session('s2', `${HOME}/Projects`, 'Old three days', { updatedAt: now - 3 * 24 * 60 * 60 * 1000 }),
    session('s3', `${HOME}/Projects`, 'Running one', { updatedAt: now - 60 * 1000, running: true }),
    session('s4', `${HOME}/Projects`, 'Two hours', { updatedAt: now - 2 * 60 * 60 * 1000 }),
  ];
  const { container } = renderExplorer(fake, { sessions });
  await waitForRow(container, 'Projects');
  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'Running one');
  const names = rowNames(container);
  assert.deepEqual(names.slice(names.indexOf('Projects') + 1),
    ['alpha', 'beta', 'Running one', 'Recent five', 'Two hours', 'Old three days']);
  assert.equal(rowElement(container, 'Running one').getAttribute('data-recency'), 'running');
  assert.equal(rowElement(container, 'Running one').querySelector('.dsh-fs-sessionTime').textContent, 'Running');
  assert.equal(rowElement(container, 'Recent five').getAttribute('data-recency'), 'recent');
  assert.match(rowElement(container, 'Recent five').querySelector('.dsh-fs-sessionTime').textContent, /5m ago/u);
  assert.match(rowElement(container, 'Two hours').querySelector('.dsh-fs-sessionTime').textContent, /2h ago/u);
  assert.equal(rowElement(container, 'Old three days').getAttribute('data-recency'), 'old');
  assert.match(rowElement(container, 'Old three days').querySelector('.dsh-fs-sessionTime').textContent, /3d ago/u);
  fake.dispose();
});

test('folders page long session lists with a load-more control', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const now = Date.now();
  const sessions = Array.from({ length: 7 }, (_, index) =>
    session(`s${index + 1}`, `${HOME}/Projects`, `Session ${index + 1}`, { updatedAt: now - (index + 1) * 60 * 1000 }));
  const { container } = renderExplorer(fake, { sessions });
  await waitForRow(container, 'Projects');
  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'Session 1');
  assert.equal(screen.queryByText('Session 6'), null, 'only the first page is shown');
  assert.equal(screen.queryByText('Session 7'), null);
  const more = screen.getByRole('button', { name: 'Show 2 more sessions' });
  assert.equal(more.textContent, 'Show more');
  fireEvent.click(more);
  await waitForRow(container, 'Session 7');
  assert.ok(rowNames(container).includes('Session 6'), 'the remaining page is revealed');
  assert.equal(screen.queryByRole('button', { name: /Show \d+ more sessions/u }), null);
  const names = rowNames(container);
  assert.deepEqual(names.slice(names.indexOf('Projects') + 1),
    ['alpha', 'beta', 'Session 1', 'Session 2', 'Session 3', 'Session 4', 'Session 5', 'Session 6', 'Session 7']);
  fake.dispose();
});

test('pinned sessions move above the rest, persist, and can be unpinned', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const now = Date.now();
  const makeSessions = () => [
    session('s1', `${HOME}/Projects`, 'Newest', { updatedAt: now - 60 * 1000 }),
    session('s2', `${HOME}/Projects`, 'Middle', { updatedAt: now - 2 * 60 * 1000 }),
    session('s3', `${HOME}/Projects`, 'Oldest', { updatedAt: now - 3 * 60 * 1000 }),
  ];
  const first = renderExplorer(fake, { sessions: makeSessions() });
  await waitForRow(first.container, 'Projects');
  fireEvent.click(treeRow(first.container, 'Projects'));
  await waitForRow(first.container, 'Oldest');
  let names = rowNames(first.container);
  assert.deepEqual(names.slice(names.indexOf('Projects') + 1), ['alpha', 'beta', 'Newest', 'Middle', 'Oldest']);
  fireEvent.click(within(treeRow(first.container, 'Oldest')).getByRole('button', { name: 'Pin session' }));
  await waitFor(() => {
    const next = rowNames(first.container);
    assert.deepEqual(next.slice(next.indexOf('Projects') + 1), ['alpha', 'beta', 'Oldest', 'Newest', 'Middle']);
  });
  assert.equal(first.container.querySelectorAll('.dsh-fs-pinDivider').length, 1);
  assert.equal(within(treeRow(first.container, 'Oldest')).getByRole('button', { name: 'Unpin session' }).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(JSON.parse(dom.window.localStorage.getItem('dsh.fileSystemExplorer.pinned.v1')), ['s3']);
  first.unmount();

  const second = renderExplorer(fake, { sessions: makeSessions() });
  await waitForRow(second.container, 'Projects');
  fireEvent.click(treeRow(second.container, 'Projects'));
  await waitForRow(second.container, 'Oldest');
  names = rowNames(second.container);
  assert.deepEqual(names.slice(names.indexOf('Projects') + 1), ['alpha', 'beta', 'Oldest', 'Newest', 'Middle'],
    'the pinned session stays on top after a reload');
  fireEvent.click(within(treeRow(second.container, 'Oldest')).getByRole('button', { name: 'Unpin session' }));
  await waitFor(() => {
    const next = rowNames(second.container);
    assert.deepEqual(next.slice(next.indexOf('Projects') + 1), ['alpha', 'beta', 'Newest', 'Middle', 'Oldest']);
  });
  assert.equal(second.container.querySelectorAll('.dsh-fs-pinDivider').length, 0);
  assert.deepEqual(JSON.parse(dom.window.localStorage.getItem('dsh.fileSystemExplorer.pinned.v1')), []);
  fake.dispose();
});

test('folders containing running sessions show a running badge', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const sessions = [
    session('s1', `${HOME}/Projects/alpha`, 'Deep running', { running: true, updatedAt: Date.now() - 60 * 1000 }),
  ];
  const { container } = renderExplorer(fake, { sessions });
  await waitForRow(container, 'Projects');
  assert.ok(within(rowElement(container, 'deepseek')).getByRole('img', { name: 'Contains running sessions' }));
  assert.ok(within(rowElement(container, 'Projects')).getByRole('img', { name: 'Contains running sessions' }));
  assert.equal(within(rowElement(container, 'Desktop')).queryByRole('img', { name: 'Contains running sessions' }), null);
  assert.equal(rowElement(container, 'deepseek').getAttribute('data-has-running'), 'true');
  assert.equal(rowElement(container, 'Desktop').getAttribute('data-has-running'), null);
  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'alpha');
  assert.ok(within(rowElement(container, 'alpha')).getByRole('img', { name: 'Contains running sessions' }));
  fake.dispose();
});

test('workspace folders show a workspace badge and start new sessions', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const workspaces = [
    { workspaceId: 'w-projects', path: `${HOME}/Projects`, title: 'Projects', sessionIds: [] },
  ];
  const { container } = renderExplorer(fake, { workspaces });
  await waitForRow(container, 'Projects');
  const projects = rowElement(container, 'Projects');
  assert.equal(projects.getAttribute('data-workspace'), 'true');
  assert.ok(within(projects).getByRole('img', { name: 'Workspace' }));
  const newSession = within(projects).getByRole('button', { name: 'New session in Projects' });
  fireEvent.click(newSession);
  assert.deepEqual(fake.state.startSessionCalls, ['w-projects']);
  assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'false',
    'starting a session from the folder action does not toggle the folder');
  const desktop = rowElement(container, 'Desktop');
  assert.equal(desktop.getAttribute('data-workspace'), null);
  assert.equal(within(desktop).queryByRole('img', { name: 'Workspace' }), null);
  assert.equal(within(desktop).queryByRole('button', { name: 'New session in Desktop' }), null);
  assert.ok(within(desktop).getByRole('button', { name: 'Add Desktop as a workspace' }));
  fake.dispose();
});

test('non-workspace folders can be registered as workspaces', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Desktop');
  const addButton = within(rowElement(container, 'Desktop')).getByRole('button', { name: 'Add Desktop as a workspace' });
  fireEvent.click(addButton);
  await waitFor(() => assert.deepEqual(fake.state.workspaceCalls, [`${HOME}/Desktop`]));
  assert.equal(screen.queryByRole('alert'), null, 'a successful registration shows no error');
  const after = within(rowElement(container, 'Desktop')).getByRole('button', { name: 'Add Desktop as a workspace' });
  assert.equal(after.disabled, false, 'the button is usable again after the request');
  assert.equal(treeRow(container, 'Desktop').getAttribute('aria-expanded'), 'false',
    'registering the folder does not toggle it');
  fake.dispose();
});

test('a failed workspace registration shows a dismissible error notice', async () => {
  const gate = deferred();
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory, { createWorkspace: () => gate.promise });
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Desktop');
  const addButton = within(rowElement(container, 'Desktop')).getByRole('button', { name: 'Add Desktop as a workspace' });
  fireEvent.click(addButton);
  assert.deepEqual(fake.state.workspaceCalls, [`${HOME}/Desktop`]);
  await waitFor(() => {
    const busy = within(rowElement(container, 'Desktop')).getByRole('button', { name: 'Add Desktop as a workspace' });
    assert.equal(busy.disabled, true);
    assert.ok(busy.querySelector('.dsh-fs-spinner'));
  });
  gate.reject(new Error('permission denied'));
  await waitFor(() => assert.match(screen.getByRole('alert').textContent, /Could not add Desktop as a workspace\./u));
  assert.match(screen.getByRole('alert').textContent, /permission denied/u);
  const after = within(rowElement(container, 'Desktop')).getByRole('button', { name: 'Add Desktop as a workspace' });
  assert.equal(after.disabled, false, 'the button recovers after a failure');
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  assert.equal(screen.queryByRole('alert'), null);
  fake.dispose();
});

test('active sessions can be archived from their row', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const sessions = [
    session('s1', `${HOME}/Projects`, 'Build plan', { updatedAt: Date.now() }),
    session('s2', `${HOME}/Projects`, 'Old plan', { updatedAt: Date.now() - 1000 }),
  ];
  const { container } = renderExplorer(fake, { sessions, archivedSessionIds: ['s2'] });
  await waitForRow(container, 'Projects');
  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'Build plan');
  const archiveButton = within(treeRow(container, 'Build plan')).getByRole('button', { name: 'Archive session' });
  fireEvent.click(archiveButton);
  await waitFor(() => assert.deepEqual(fake.state.archiveCalls, ['s1']));
  assert.deepEqual(fake.state.sessionCalls, [], 'archiving does not open the session');
  assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'true');
  fireEvent.click(screen.getByRole('treeitem', { name: 'Archived (1)' }));
  await waitForRow(container, 'Old plan');
  assert.equal(within(treeRow(container, 'Old plan')).queryByRole('button', { name: 'Archive session' }), null,
    'already archived sessions have no archive button');
  fake.dispose();
});

test('a failed archive shows a dismissible error notice', async () => {
  const gate = deferred();
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory, { archiveSession: () => gate.promise });
  const sessions = [session('s1', `${HOME}/Projects`, 'Running plan', { running: true, updatedAt: Date.now() })];
  const { container } = renderExplorer(fake, { sessions });
  await waitForRow(container, 'Projects');
  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'Running plan');
  const archiveButton = within(treeRow(container, 'Running plan')).getByRole('button', { name: 'Archive session' });
  fireEvent.click(archiveButton);
  assert.deepEqual(fake.state.archiveCalls, ['s1']);
  await waitFor(() => {
    const busy = within(treeRow(container, 'Running plan')).getByRole('button', { name: 'Archive session' });
    assert.equal(busy.disabled, true);
    assert.ok(busy.querySelector('.dsh-fs-spinner'));
  });
  gate.reject(new Error('session is running'));
  await waitFor(() => assert.match(screen.getByRole('alert').textContent, /Could not archive Running plan\./u));
  assert.match(screen.getByRole('alert').textContent, /session is running/u);
  const after = within(treeRow(container, 'Running plan')).getByRole('button', { name: 'Archive session' });
  assert.equal(after.disabled, false, 'the archive button recovers after a failure');
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  assert.equal(screen.queryByRole('alert'), null);
  fake.dispose();
});

test('git project folders hide subfolders behind an expand-project control and reset when collapsed', async () => {
  const tables = standardTables({ homeChildren: ['Desktop', 'Project'] });
  tables[`${HOME}/Project`] = listing(`${HOME}/Project`, HOME,
    ['/', '/home', HOME, `${HOME}/Project`], [folder(`${HOME}/Project`, '.git', true), 'src']);
  tables[`${HOME}/Project/src`] = listing(`${HOME}/Project/src`, HOME,
    ['/', '/home', HOME, `${HOME}/Project`, `${HOME}/Project/src`], ['lib']);
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const sessions = [session('s1', `${HOME}/Project`, 'Project session', { updatedAt: Date.now() })];
  const { container } = renderExplorer(fake, { sessions });
  await waitForRow(container, 'Project');
  fireEvent.click(treeRow(container, 'Project'));
  await waitForRow(container, 'Project session');
  assert.equal(screen.queryByText('src'), null, 'project subfolders stay hidden by default');
  assert.equal(screen.queryByText('.git'), null);
  const toggle = screen.getByRole('button', { name: 'Expand project (1)' });
  fireEvent.click(toggle);
  await waitForRow(container, 'src');
  assert.equal(screen.queryByRole('button', { name: /Expand project/u }), null);
  assert.ok(within(treeRow(container, 'Project')).getByText('Project session'));

  fireEvent.click(treeRow(container, 'Project'));
  await waitFor(() => assert.equal(treeRow(container, 'Project').getAttribute('aria-expanded'), 'false'));
  fireEvent.click(treeRow(container, 'Project'));
  await waitForRow(container, 'Project session');
  assert.equal(screen.queryByText('src'), null, 'reopening the project hides its subfolders again');
  assert.ok(screen.getByRole('button', { name: 'Expand project (1)' }));
  fake.dispose();
});

test('a rejected settings write shows a notice and restores the saved value', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  fake.state.configForm.form.set = async () => false;
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Desktop');
  fireEvent.click(screen.getByRole('button', { name: 'Explorer settings' }));
  let checkbox = screen.getByRole('checkbox', { name: 'Show hidden folders' });
  fireEvent.click(checkbox);
  await waitFor(() => assert.match(screen.getByRole('alert').textContent, /Could not save the explorer settings\./u));
  checkbox = screen.getByRole('checkbox', { name: 'Show hidden folders' });
  assert.equal(checkbox.checked, false, 'the rejected value is rolled back to the saved setting');
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  assert.equal(screen.queryByRole('alert'), null);
  fake.dispose();
});

test('hidden folders stay hidden until enabled, and the setting persists', async () => {
  const tables = standardTables({ homeChildren: [folder(HOME, '.config', true), 'Visible'] });
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const first = renderExplorer(fake);
  await waitForRow(first.container, 'Visible');
  assert.equal(screen.queryByText('.config'), null, 'hidden folders are filtered by default');

  fireEvent.click(screen.getByRole('button', { name: 'Explorer settings' }));
  let checkbox = screen.getByRole('checkbox', { name: 'Show hidden folders' });
  assert.equal(checkbox.checked, false);
  fireEvent.click(checkbox);
  await waitForRow(first.container, '.config');
  assert.equal(checkbox.checked, true);
  assert.deepEqual(fake.state.configForm.writes, [{ op: 'set', field: 'showHidden', value: true }],
    'the hidden-folder switch is saved through the Host settings form');
  assert.equal(fake.state.configForm.getSnapshot().value.showHidden, true);
  first.unmount();

  const second = renderExplorer(fake);
  await waitForRow(second.container, '.config');
  fireEvent.click(screen.getByRole('button', { name: 'Explorer settings' }));
  checkbox = screen.getByRole('checkbox', { name: 'Show hidden folders' });
  assert.equal(checkbox.checked, true, 'the hidden-folder setting is restored on reload');
  fake.dispose();
});

test('hidden-only folders explain the empty view and Apply keeps the open tree', async () => {
  const tables = standardTables({ homeChildren: ['OnlyHidden', 'Open'] });
  tables[`${HOME}/OnlyHidden`] = listing(`${HOME}/OnlyHidden`, HOME, ['/', '/home', HOME, `${HOME}/OnlyHidden`], [folder(`${HOME}/OnlyHidden`, '.secret', true)]);
  tables[`${HOME}/Open`] = listing(`${HOME}/Open`, HOME, ['/', '/home', HOME, `${HOME}/Open`], ['Inside']);
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'OnlyHidden');
  fireEvent.click(treeRow(container, 'OnlyHidden'));
  await waitFor(() => assert.ok(within(treeRow(container, 'OnlyHidden')).getByText('Hidden folders are not shown.')));
  assert.equal(screen.queryByText('.secret'), null);

  fireEvent.click(treeRow(container, 'Open'));
  await waitForRow(container, 'Inside');
  const readsBefore = reader.countFor(HOME);

  fireEvent.click(screen.getByRole('button', { name: 'Explorer settings' }));
  const checkbox = screen.getByRole('checkbox', { name: 'Show hidden folders' });
  assert.equal(dom.window.document.activeElement, checkbox, 'opening settings focuses its first control');
  fireEvent.click(checkbox);
  await waitForRow(container, '.secret');
  assert.equal(screen.queryByText('Hidden folders are not shown.'), null);
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  await waitFor(() => assert.equal(screen.queryByRole('checkbox', { name: 'Show hidden folders' }), null));
  assert.equal(dom.window.document.activeElement, screen.getByRole('button', { name: 'Explorer settings' }), 'closing settings returns focus to its button');
  assert.equal(treeRow(container, 'Open').getAttribute('aria-expanded'), 'true', 'Apply keeps the open tree');
  assert.ok(treeRow(container, 'Inside'));
  assert.equal(reader.countFor(HOME), readsBefore, 'Apply without a start-folder change does not reload');
  fake.dispose();
});

test('the starting folder can be configured, applied, and restored on reload', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const first = renderExplorer(fake);
  await waitForRow(first.container, 'Projects');

  fireEvent.click(screen.getByRole('button', { name: 'Explorer settings' }));
  let input = screen.getByRole('textbox', { name: 'Starting folder' });
  assert.equal(input.value, '');
  fireEvent.change(input, { target: { value: `${HOME}/Projects` } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  await waitForRow(first.container, 'alpha');
  assert.ok(!rowNames(first.container).includes('Desktop'), 'the tree starts at the configured folder');
  const root = treeRow(first.container, 'Projects');
  assert.equal(root.getAttribute('aria-level'), '1');
  assert.equal(root.getAttribute('title'), `${HOME}/Projects`);
  assert.equal(screen.getByRole('button', { name: 'Start folder' }).disabled, true);
  assert.equal(screen.queryByRole('checkbox', { name: 'Show hidden folders' }), null, 'applying closes the panel');
  await waitFor(() => assert.equal(fake.state.configForm.getSnapshot().value.rootPath, `${HOME}/Projects`));
  assert.equal(dom.window.localStorage.getItem('dsh.fileSystemExplorer.settings.v1'), null,
    'explorer settings are not kept only in browser local storage');

  fireEvent.click(screen.getByRole('button', { name: 'Parent folder' }));
  await waitForRow(first.container, 'Desktop');
  fireEvent.click(screen.getByRole('button', { name: 'Start folder' }));
  await waitForRow(first.container, 'alpha');
  assert.equal(treeRow(first.container, 'Projects').getAttribute('aria-level'), '1');
  first.unmount();

  const second = renderExplorer(fake);
  await waitForRow(second.container, 'alpha');
  assert.equal(treeRow(second.container, 'Projects').getAttribute('aria-level'), '1', 'the configured start folder is restored');
  fireEvent.click(screen.getByRole('button', { name: 'Explorer settings' }));
  input = screen.getByRole('textbox', { name: 'Starting folder' });
  assert.equal(input.value, `${HOME}/Projects`);
  fireEvent.change(input, { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  await waitForRow(second.container, 'Desktop');
  assert.equal(screen.getByRole('button', { name: 'Home' }).disabled, true);
  fake.dispose();
});

test('a folder with sessions but no subfolders shows the sessions without an empty note', async () => {
  const tables = standardTables({ homeChildren: ['OnlySessions'] });
  tables[`${HOME}/OnlySessions`] = listing(`${HOME}/OnlySessions`, HOME, ['/', '/home', HOME, `${HOME}/OnlySessions`], []);
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake, { sessions: [session('s1', `${HOME}/OnlySessions`, 'Daily notes')] });
  await waitForRow(container, 'OnlySessions');
  fireEvent.click(treeRow(container, 'OnlySessions'));
  await waitForRow(container, 'Daily notes');
  assert.equal(screen.queryByText('No folders here.'), null);
  fake.dispose();
});

test('Parent folder and Home navigate the root while keeping the previous folder reachable', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Desktop');

  fireEvent.click(screen.getByRole('button', { name: 'Parent folder' }));
  await waitForRow(container, 'other');
  let root = treeRow(container, 'home');
  assert.equal(root.getAttribute('aria-level'), '1');
  assert.equal(root.getAttribute('aria-expanded'), 'true');
  assert.ok(treeRow(container, 'deepseek'));
  assert.equal(reader.countFor('/home'), 1);
  assert.equal(screen.getByRole('button', { name: 'Home' }).disabled, false);

  fireEvent.click(screen.getByRole('button', { name: 'Parent folder' }));
  await waitForRow(container, 'etc');
  root = treeRow(container, '/');
  assert.equal(root.getAttribute('aria-level'), '1');
  assert.equal(screen.getByRole('button', { name: 'Parent folder' }).disabled, true, 'filesystem root has no parent');

  fireEvent.click(screen.getByRole('button', { name: 'Home' }));
  await waitForRow(container, 'Desktop');
  root = treeRow(container, 'deepseek');
  assert.equal(root.getAttribute('aria-level'), '1');
  assert.equal(screen.getByRole('button', { name: 'Home' }).disabled, true);
  assert.equal(reader.countFor(HOME), 2);
  fake.dispose();
});

test('Refresh reloads the root and every open folder without losing expansion', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Projects');
  fireEvent.click(treeRow(container, 'Projects'));
  await waitForRow(container, 'alpha');
  const before = {
    home: reader.countFor(HOME),
    projects: reader.countFor(`${HOME}/Projects`),
  };
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  await waitFor(() => {
    assert.equal(reader.countFor(HOME), before.home + 1);
    assert.equal(reader.countFor(`${HOME}/Projects`), before.projects + 1);
  });
  await waitForRow(container, 'alpha');
  assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'true');
  assert.equal(treeRow(container, 'deepseek').getAttribute('aria-expanded'), 'true');
  fake.dispose();
});

test('empty and truncated folder levels explain what is shown', async () => {
  const tables = standardTables({ homeChildren: ['Empty', 'Big'] });
  tables[`${HOME}/Empty`] = listing(`${HOME}/Empty`, HOME, ['/', '/home', HOME, `${HOME}/Empty`], []);
  tables[`${HOME}/Big`] = listing(`${HOME}/Big`, HOME, ['/', '/home', HOME, `${HOME}/Big`], ['one', 'two'], { truncated: true });
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Empty');

  fireEvent.click(treeRow(container, 'Empty'));
  await waitFor(() => assert.ok(within(treeRow(container, 'Empty')).getByText('No folders here.')));

  fireEvent.click(treeRow(container, 'Big'));
  await waitFor(() => assert.ok(within(treeRow(container, 'Big')).getByText("Only part of this folder's subfolders is shown.")));
  assert.ok(treeRow(container, 'one'));
  fake.dispose();
});

test('a folder that cannot be read shows its error and Retry fetches it again', async () => {
  const tables = standardTables({ homeChildren: ['Broken'] });
  const good = listing(`${HOME}/Broken`, HOME, ['/', '/home', HOME, `${HOME}/Broken`], ['fixed']);
  let attempts = 0;
  tables[`${HOME}/Broken`] = () => {
    attempts += 1;
    if (attempts === 1) return Promise.reject(new Error('Permission denied'));
    return Promise.resolve(good);
  };
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Broken');

  fireEvent.click(treeRow(container, 'Broken'));
  await waitFor(() => assert.ok(screen.getByText('Could not read this folder.')));
  assert.ok(screen.getByText('Permission denied'));
  assert.equal(treeRow(container, 'Broken').getAttribute('aria-expanded'), 'true');
  assert.equal(treeRow(container, 'Broken').getAttribute('aria-busy'), null);
  fireEvent.click(screen.getByText('Could not read this folder.'));
  assert.equal(treeRow(container, 'Broken').getAttribute('aria-expanded'), 'true', 'clicking the note does not toggle the folder');

  const retry = screen.getByRole('button', { name: 'Retry' });
  fireEvent.click(retry);
  await waitForRow(container, 'fixed');
  assert.equal(attempts, 2);
  assert.equal(screen.queryByText('Could not read this folder.'), null);
  assert.equal(dom.window.document.activeElement, treeRow(container, 'Broken'), 'focus returns to the folder row');
  fake.dispose();
});

test('an unreadable initial home listing offers Retry and recovers', async () => {
  const tables = standardTables();
  const goodHome = tables[HOME];
  let attempts = 0;
  tables[HOME] = () => {
    attempts += 1;
    if (attempts === 1) return Promise.reject(new Error('Host unreachable'));
    return Promise.resolve(goodHome);
  };
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);

  await waitFor(() => assert.ok(screen.getByText('Could not read the file system')));
  assert.ok(screen.getByText('Host unreachable'));
  assert.equal(screen.getByRole('button', { name: 'Refresh' }).disabled, true);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitForRow(container, 'Desktop');
  assert.equal(attempts, 2);
  assert.equal(screen.queryByText('Could not read the file system'), null);
  fake.dispose();
});

test('the explorer handles a failing directory reader without throwing', async () => {
  const fake = install(async () => { throw new Error('Directory browsing unavailable'); });
  renderExplorer(fake);
  await waitFor(() => assert.ok(screen.getByText('Could not read the file system')));
  assert.ok(screen.getByText('Directory browsing unavailable'));
  fake.dispose();
});

test('keyboard navigation moves through folders and sessions, expands, collapses, and opens', async () => {
  const reader = createFakeDirectoryReader(standardTables());
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake, {
    sessions: [
      session('s1', `${HOME}/Projects`, 'Build plan'),
      session('s2', `${HOME}/Projects`, 'Old plan', { updatedAt: 50 }),
    ],
    archivedSessionIds: ['s2'],
  });
  await waitForRow(container, 'Projects');

  const deepseek = treeRow(container, 'deepseek');
  act(() => { deepseek.focus(); });
  fireEvent.keyDown(deepseek, { key: 'ArrowDown' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'Desktop'));
  fireEvent.keyDown(treeRow(container, 'Desktop'), { key: 'ArrowDown' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'Documents'));
  fireEvent.keyDown(treeRow(container, 'Documents'), { key: 'End' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'Projects'));
  fireEvent.keyDown(treeRow(container, 'Projects'), { key: 'Home' });
  assert.equal(dom.window.document.activeElement, deepseek);

  fireEvent.keyDown(deepseek, { key: 'End' });
  let projects = treeRow(container, 'Projects');
  act(() => { projects.focus(); });
  fireEvent.keyDown(projects, { key: 'ArrowLeft' });
  assert.equal(dom.window.document.activeElement, deepseek, 'ArrowLeft from the root row stays put');

  projects = treeRow(container, 'Projects');
  act(() => { projects.focus(); });
  fireEvent.keyDown(projects, { key: 'ArrowRight' });
  await waitForRow(container, 'alpha');
  await waitForRow(container, 'Build plan');
  assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'true');

  fireEvent.keyDown(treeRow(container, 'Projects'), { key: 'ArrowDown' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'alpha'));
  fireEvent.keyDown(treeRow(container, 'alpha'), { key: 'ArrowDown' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'beta'));
  fireEvent.keyDown(treeRow(container, 'beta'), { key: 'ArrowDown' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'Build plan'));

  const buildPlan = treeRow(container, 'Build plan');
  fireEvent.keyDown(buildPlan, { key: 'Enter' });
  assert.deepEqual(fake.state.sessionCalls, ['s1']);
  fireEvent.keyDown(buildPlan, { key: 'ArrowLeft' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'Projects'));

  fireEvent.keyDown(treeRow(container, 'Projects'), { key: 'ArrowDown' });
  fireEvent.keyDown(treeRow(container, 'alpha'), { key: 'End' });
  const archivedGroup = screen.getByRole('treeitem', { name: 'Archived (1)' });
  assert.equal(dom.window.document.activeElement, archivedGroup);
  fireEvent.keyDown(archivedGroup, { key: 'ArrowRight' });
  await waitForRow(container, 'Old plan');
  assert.equal(screen.getByRole('treeitem', { name: 'Archived (1)' }).getAttribute('aria-expanded'), 'true');
  fireEvent.keyDown(screen.getByRole('treeitem', { name: 'Archived (1)' }), { key: 'ArrowDown' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'Old plan'));
  fireEvent.keyDown(treeRow(container, 'Old plan'), { key: 'Enter' });
  assert.deepEqual(fake.state.sessionCalls, ['s1'], 'an archived session is not opened from the keyboard either');
  fireEvent.keyDown(treeRow(container, 'Old plan'), { key: 'ArrowLeft' });
  assert.equal(dom.window.document.activeElement, screen.getByRole('treeitem', { name: 'Archived (1)' }));
  fireEvent.keyDown(screen.getByRole('treeitem', { name: 'Archived (1)' }), { key: 'ArrowLeft' });
  await waitFor(() => assert.equal(screen.getByRole('treeitem', { name: 'Archived (1)' }).getAttribute('aria-expanded'), 'false'));
  assert.ok(!rowNames(container).includes('Old plan'));
  fireEvent.keyDown(screen.getByRole('treeitem', { name: 'Archived (1)' }), { key: 'ArrowLeft' });
  assert.equal(dom.window.document.activeElement, treeRow(container, 'Projects'));

  fireEvent.keyDown(treeRow(container, 'Projects'), { key: ' ' });
  await waitFor(() => assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'false'));
  assert.ok(!rowNames(container).includes('alpha'));
  assert.ok(!rowNames(container).includes('Build plan'));
  assert.equal(Array.from(container.querySelectorAll('[role="treeitem"]')).filter(row => row.getAttribute('tabindex') === '0').length, 1);
  fake.dispose();
});

test('an in-flight initial read is cancelled on unmount', async () => {
  const gate = deferred();
  const tables = standardTables();
  tables[HOME] = () => gate.promise;
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const view = renderExplorer(fake);
  await waitFor(() => assert.equal(reader.calls.length, 1));
  assert.equal(reader.signals[0].aborted, false);
  view.unmount();
  assert.equal(reader.signals[0].aborted, true);
  gate.resolve(standardTables()[HOME]);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(screen.queryByRole('button', { name: 'Refresh' }), null, 'the unmounted explorer renders nothing');
  fake.dispose();
});

test('an in-flight folder read is cancelled when the folder collapses', async () => {
  const gate = deferred();
  const tables = standardTables();
  tables[`${HOME}/Projects`] = () => gate.promise;
  const reader = createFakeDirectoryReader(tables);
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake);
  await waitForRow(container, 'Projects');
  fireEvent.click(treeRow(container, 'Projects'));
  await waitFor(() => assert.equal(reader.countFor(`${HOME}/Projects`), 1));
  assert.equal(reader.signals.at(-1).aborted, false);
  fireEvent.click(treeRow(container, 'Projects'));
  await waitFor(() => assert.equal(reader.signals.at(-1).aborted, true));
  assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'false');
  gate.resolve(standardTables()[`${HOME}/Projects`]);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(treeRow(container, 'Projects').getAttribute('aria-expanded'), 'false');
  fake.dispose();
});

test('Windows-style paths are listed with their Host paths and sessions match case-insensitively', async () => {
  const root = 'C:\\';
  const users = 'C:\\Users';
  const home = 'C:\\Users\\alice';
  const desktop = `${home}\\Desktop`;
  const tables = {
    [root]: listing(root, home, [root], ['Users', 'Windows']),
    [users]: listing(users, home, [root, users], ['alice', 'Public']),
    [home]: listing(home, home, [root, users, home], ['Desktop', 'Documents']),
    [desktop]: listing(desktop, home, [root, users, home, desktop], ['notes']),
  };
  const reader = createFakeDirectoryReader(tables, { defaultHome: home });
  const fake = install(reader.listDirectory);
  const { container } = renderExplorer(fake, { sessions: [session('s1', 'c:\\users\\ALICE\\desktop', 'Desktop work')] });
  await waitForRow(container, 'Desktop');
  assert.ok(within(treeRow(container, 'alice')).getByText('Desktop'));
  assert.equal(treeRow(container, 'alice').getAttribute('title'), home);
  fireEvent.click(treeRow(container, 'Desktop'));
  await waitForRow(container, 'notes');
  await waitForRow(container, 'Desktop work');
  assert.ok(reader.calls.some(call => call.path === desktop));
  fireEvent.click(screen.getByRole('button', { name: 'Parent folder' }));
  await waitForRow(container, 'Public');
  assert.equal(treeRow(container, 'Users').getAttribute('aria-level'), '1');
  fake.dispose();
});
