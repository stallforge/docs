// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { sdkSatisfies, validateManifest } from './loader.mjs';

const valid = {
  name: 'sample',
  version: '1.2.3',
  sdk: '^0.1.0',
  type: 'example',
  entry: 'index.mjs',
  capabilities: ['events:emit', 'network:fetch'],
  network: { domains: ['example.test'] },
  settings: [{ key: 'label', type: 'string', default: 'x' }],
  jobs: [{ id: 'cleanup', cron: '0 3 * * *' }]
};

test('a complete valid manifest passes', () => {
  const result = validateManifest(valid);
  assert.equal(result.ok, true, result.errors.join('; '));
});

const bad = {
  'missing name': (m) => { delete m.name; },
  'bad semver version': (m) => { m.version = '1.2'; },
  'unknown capability': (m) => { m.capabilities = ['events:emit', 'files:write']; },
  'extra top-level property': (m) => { m.extra = true; },
  'network without capability': (m) => { m.capabilities = ['events:emit']; },
  'network without any capabilities': (m) => { delete m.capabilities; },
  'entry with parent path': (m) => { m.entry = '../x.mjs'; },
  'duplicate capability': (m) => { m.capabilities = ['events:emit', 'events:emit']; }
};

for (const [name, mutate] of Object.entries(bad)) {
  test(`manifest with ${name} is rejected`, () => {
    const manifest = structuredClone(valid);
    mutate(manifest);
    const result = validateManifest(manifest);
    assert.equal(result.ok, false);
    assert.ok(result.errors.length > 0);
  });
}

test('sdkSatisfies handles caret, tilde, minimum and exact ranges', () => {
  assert.equal(sdkSatisfies('^0.1.0', '0.1.0'), true);
  assert.equal(sdkSatisfies('^0.1.0', '0.1.5'), true);
  assert.equal(sdkSatisfies('^0.1.0', '0.2.0'), false);
  assert.equal(sdkSatisfies('^1.2.0', '1.9.0'), true);
  assert.equal(sdkSatisfies('^1.2.0', '2.0.0'), false);
  assert.equal(sdkSatisfies('~0.1.0', '0.1.9'), true);
  assert.equal(sdkSatisfies('~0.1.0', '0.2.0'), false);
  assert.equal(sdkSatisfies('>=0.1.0', '0.9.0'), true);
  assert.equal(sdkSatisfies('0.1.0', '0.1.0'), true);
  assert.equal(sdkSatisfies('0.1.1', '0.1.0'), false);
});