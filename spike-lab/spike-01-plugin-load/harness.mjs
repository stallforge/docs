// UNTESTED DRAFT
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { loadPlugin, unloadPlugin } from '../lib-sdk/loader.mjs';
import { createFixture } from '../lib-sdk/test-fixture.mjs';

// Loads the plugin against the fake host (it must become active), then runs the plugin's own
// *.test.mjs files with the node:test runner in a child process and returns that exit code.
export async function runPluginTest(pluginDir) {
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: pluginDir, host, auditStore, transport });
  if (loaded.state !== 'active') return 1;
  await unloadPlugin(loaded, host);
  const files = fs
    .readdirSync(pluginDir)
    .filter((name) => name.endsWith('.test.mjs'))
    .sort()
    .map((name) => path.join(pluginDir, name));
  if (files.length === 0) return 1;
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const child = spawnSync(process.execPath, ['--test', ...files], {
    encoding: 'utf8',
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return child.status ?? 1;
}