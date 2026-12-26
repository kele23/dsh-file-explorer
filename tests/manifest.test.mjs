/**
 * Package integrity checks that run before the final rename: manifest, patch,
 * locale metadata, icon asset, files list, symlinks, and the Client bundle's
 * static constraints.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, globSync, lstatSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { packageDir } from './harness.mjs';

const dir = packageDir();
const read = file => readFileSync(path.join(dir, file), 'utf8');
const manifest = JSON.parse(read('package.json'));
const RESERVED_NAME = '@dsh-local/view-9d44fb4d-1d4a-493c-808e-1573ee5ad9c3';

test('manifest carries the reserved name, version, module type, and bundle patch', () => {
  assert.equal(manifest.name, RESERVED_NAME);
  assert.match(manifest.version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u);
  assert.equal(manifest.type, 'module');
  assert.equal(manifest.private, true);
  assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml');
  assert.equal(manifest.dsh?.client?.platform, 'web');
  assert.ok(Array.isArray(manifest.dsh?.client?.inject));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-renderer'));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-session'));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar'));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-workspace'));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-api-workspace-controller'));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-settings'));
  assert.equal(typeof manifest.description, 'string');
  assert.ok(manifest.description.length > 20);
});

test('exports point at shipped runtime resources', () => {
  assert.equal(manifest.exports['.'], './index.js');
  assert.equal(manifest.exports['./client'], './client.js');
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json');
  assert.equal(manifest.exports['./icon'], './icon.svg');
  assert.equal(manifest.exports['./package.json'], './package.json');
  for (const target of ['./index.js', './client.js', './icon.svg', './package.json', './cordis.patch.yml']) {
    assert.ok(existsSync(path.join(dir, target)), `${target} must exist`);
  }
  for (const locale of globSync('locale/*.json', { cwd: dir })) {
    const exported = manifest.exports['./locale/*.json'].replace('*', path.basename(locale, '.json'));
    assert.ok(existsSync(path.join(dir, exported)), `${exported} must exist`);
  }
});

test('the files list covers every shipped file', () => {
  assert.ok(Array.isArray(manifest.files));
  const matched = new Set();
  for (const pattern of manifest.files) {
    for (const file of globSync(pattern, { cwd: dir })) matched.add(file);
  }
  const ignore = ['node_modules/**', 'tests/**', '.git/**', '.agents/**', '.users/**'];
  const shipped = globSync('**/*', { cwd: dir, exclude: ignore })
    .filter(file => lstatSync(path.join(dir, file)).isFile())
    .filter(file => file !== 'package.json')
    .filter(file => file !== 'package-lock.json');
  for (const file of shipped) {
    assert.ok(matched.has(file), `${file} is shipped but not listed in package.json files`);
  }
  for (const required of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE', 'locale/en.json', 'locale/it.json']) {
    assert.ok(matched.has(required), `${required} must be listed in files`);
  }
});

test('no symlinks or paths outside the package', () => {
  const entries = globSync('**/*', {
    cwd: dir,
    includeDirs: true,
    exclude: ['node_modules/**', '.git/**', '.agents/**', '.users/**'],
  });
  for (const entry of entries) {
    const info = lstatSync(path.join(dir, entry));
    assert.equal(info.isSymbolicLink(), false, `${entry} must not be a symlink`);
  }
});

test('the loader patch contains only insert operations with package-prefixed ids', () => {
  const yaml = createRequire(import.meta.url)('/home/deepseek/dsh/node_modules/.pnpm/js-yaml@4.3.2/node_modules/js-yaml');
  const text = read('cordis.patch.yml');
  assert.doesNotMatch(text, /(^|\s)[&*!][^\s]*/mu, 'anchors, aliases, and tags are not allowed');
  assert.doesNotMatch(text, /\binclude\b/u);
  const parsed = yaml.load(text);
  assert.ok(Array.isArray(parsed));
  assert.ok(parsed.length > 0);
  const ids = new Set();
  for (const operation of parsed) {
    assert.deepEqual(Object.keys(operation), ['insert']);
    assert.ok(Array.isArray(operation.insert));
    for (const row of operation.insert) {
      assert.deepEqual(Object.keys(row).sort(), ['id', 'name']);
      assert.equal(typeof row.id, 'string');
      assert.equal(typeof row.name, 'string');
      assert.ok(row.id.startsWith(`${RESERVED_NAME}:`), `${row.id} must start with the reserved package name and a colon`);
      assert.ok(!ids.has(row.id), `${row.id} must be unique`);
      ids.add(row.id);
      assert.ok(row.name === RESERVED_NAME || row.name.startsWith(`${RESERVED_NAME}/`), 'module name must be the package or one of its exports');
    }
  }
});

test('locale metadata is complete, plain text, and has no detail document fallback', () => {
  for (const locale of ['en', 'it']) {
    const file = `locale/${locale}.json`;
    const data = JSON.parse(read(file));
    assert.equal(typeof data.meta?.title, 'string');
    assert.equal(typeof data.meta?.description, 'string');
    assert.ok(data.meta.title.trim().length > 0, `${file} needs a title`);
    assert.ok(data.meta.description.trim().length > 20, `${file} needs a useful description`);
    assert.equal(data.meta.detail, undefined, `${file} must not declare a missing detail document`);
    for (const value of [data.meta.title, data.meta.description]) {
      assert.doesNotMatch(value, /https?:\/\//u);
      assert.doesNotMatch(value, /[<>]/u);
    }
  }
});

test('the icon is a self-contained SVG under the size bound', () => {
  const icon = read('icon.svg');
  assert.ok(statSync(path.join(dir, 'icon.svg')).size < 256 * 1024);
  assert.match(icon.trimStart(), /^<svg[\s>]/u);
  assert.match(icon, /width="36"/u);
  assert.match(icon, /height="36"/u);
  assert.match(icon, /viewBox="0 0 36 36"/u);
  assert.doesNotMatch(icon, /<script|<style|<image|<foreignObject|<text/iu);
  assert.doesNotMatch(icon.replace(/xmlns="[^"]*"/gu, ''), /https?:\/\//u);
});

test('the Client bundle loads only React, stores only explorer preferences, and keeps its package id', () => {
  const client = read('client.js');
  const requires = [...client.matchAll(/require\((['"])([^'"]+)\1\)/gu)].map(match => match[2]);
  assert.deepEqual(requireOnly(requires), ['react']);
  assert.doesNotMatch(client, /@deepseek-ai\//u);
  assert.doesNotMatch(client, /sessionStorage|indexedDB|document\.cookie/u);
  assert.match(client, /localStorage/u, 'only the explorer settings use browser local storage');
  assert.match(client, /dsh\.fileSystemExplorer\.pinned\.v1/u);
  assert.doesNotMatch(client, /document\.body|iframe|innerHTML|dangerouslySetInnerHTML/u);
  assert.match(client, /window\.__ModuleLoader__\.load\(\{/u);
  assert.match(client, new RegExp(`id: '${RESERVED_NAME.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}'`, 'u'));
  assert.match(client, /name: 'sidebar\.workspaces'/u);
  assert.match(client, /priority: -1/u);
  assert.match(client, /ctx\.slots\.inject\('sidebar\.workspaces'/u);
  assert.match(client, /ctx\.uiWorkspace\.openSession/u);
  assert.doesNotMatch(client, /sidebar\.panellist|name: 'main'/u);
});

test('the page CSS uses theme tokens for every color', () => {
  const client = read('client.js');
  const styleMatch = client.match(/const STYLE = `([\s\S]*?)`;/u);
  assert.ok(styleMatch, 'the page style block must exist');
  const css = styleMatch[1];
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/u, 'literal hex colors are not allowed');
  assert.doesNotMatch(css, /\brgba?\(/u, 'literal rgb colors are not allowed');
  const colorProperties = [...css.matchAll(
    /(?:^|[\s;{])(color|background|background-color|border|border-color|border-top-color|border-right-color|border-bottom-color|border-left-color|outline|outline-color)\s*:\s*([^;]+);/gmu,
  )];
  for (const [, property, value] of colorProperties) {
    if (/^(0|none|transparent|inherit|currentColor)$/u.test(value.trim())) continue;
    assert.match(value, /var\(--dsw-/u, `${property}: ${value} must use a DSH theme token`);
  }
  assert.match(css, /var\(--dsw-alias-label-primary\)/u);
  assert.match(css, /var\(--dsw-alias-label-secondary\)/u);
  assert.match(css, /var\(--dsw-alias-label-tertiary\)/u);
});

test('the Host half declares the persisted explorer settings schema', async () => {
  const host = await import(`${pathToFileURL(path.join(dir, 'index.js')).href}?run=${Date.now()}`);
  assert.equal(typeof host.apply, 'function');
  assert.ok(host.Config !== undefined, 'the Host config schema must be exported');
});

test('the Host half opts out of automatic settings presentation', async () => {
  const host = await import(`${pathToFileURL(path.join(dir, 'index.js')).href}?apply=${Date.now()}`);
  const fiber = { id: 'explorer-fiber' };
  let configured;
  let effectDisposer;
  const ctx = {
    fiber,
    inject(names, callback) {
      assert.deepEqual(names, ['settings']);
      callback({
        effect(fn) {
          effectDisposer = fn();
          return effectDisposer;
        },
        settings: {
          configure(policy, owner) {
            configured = { policy, owner };
            return () => {};
          },
        },
      });
    },
  };
  host.apply(ctx);
  assert.deepEqual(configured?.policy, { auto: false });
  assert.equal(configured?.owner, fiber);
  assert.equal(typeof effectDisposer, 'function', 'the policy must be disposed with the Host plugin');
});

function requireOnly(specifiers) {
  return [...new Set(specifiers)].sort();
}

test('the README explains behavior, limits, and install', () => {
  const readme = read('README.md');
  assert.match(readme, /File system/u);
  assert.match(readme, /sidebar/iu);
  assert.match(readme, /Refresh/u);
  assert.match(readme, /hidden folders/iu);
  assert.match(readme, /starting folder/iu);
  assert.match(readme, /archived/iu);
  assert.match(readme, /local storage/iu);
  assert.match(readme, /pinned/iu);
  assert.match(readme, /Show more/u);
  assert.match(readme, /running/iu);
  assert.match(readme, /Add workspace/u);
  assert.match(readme, /Expand project/u);
  assert.match(readme, /Archive session/u);
  assert.match(readme, /profile configuration/iu);
  assert.match(readme, /server restart/iu);
  assert.match(readme, /github\.com\/kele23\/dsh-file-explorer/iu);
  assert.match(readme, /directory-browsing|directory picker/iu);
  assert.match(readme, /Install/u);
});
