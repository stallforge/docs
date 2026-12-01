// UNTESTED DRAFT
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { loadPlugin, validateManifest } from '../lib-sdk/loader.mjs';
import { createFixture } from '../lib-sdk/test-fixture.mjs';
import { runPluginTest } from './harness.mjs';
import { MALFORMED } from './malformed.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = path.join(here, 'results.json');

function save(results) {
  let force = false;
  try {
    const previous = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
    force = previous.quick === false && ['NOT_RUN', 'INVALID_HARNESS'].includes(previous.mechanical_verdict);
  } catch {
    force = false;
  }
  writeResults(resultsFile, results, { force });
}

async function main() {
  const startedAt = new Date();
  const pluginDir = path.join(here, 'plugin-hello');
  const { host, auditStore, transport } = createFixture();
  const loaded = await loadPlugin({ dir: pluginDir, host, auditStore, transport });
  const helloLoaded = loaded.state === 'active';

  let rejected = false;
  if (helloLoaded) {
    try {
      await loaded.plugin.module.tryUndeclared(loaded.plugin.sdk);
    } catch (error) {
      rejected = error?.code === 'capability_denied';
    }
  }
  const rows = auditStore.rows();
  const audited = rows.length === 1 && rows[0].plugin === 'hello' && rows[0].capability === 'network:fetch';
  const exitCode = await runPluginTest(pluginDir);
  const malformedRejected = MALFORMED.filter((item) => !validateManifest(item.manifest).ok).length;

  const results = buildResults({
    spike: '01',
    section,
    metrics: {
      's01.hello_plugin_loaded': { value: helloLoaded, unit: 'bool' },
      's01.undeclared_call_rejected': { value: rejected, unit: 'bool' },
      's01.undeclared_call_audited': { value: audited, unit: 'bool' },
      's01.harness_test_exit_code': { value: exitCode, unit: 'exit code' },
      's01.malformed_manifests_rejected': { value: malformedRejected, unit: 'cases' }
    },
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes: ['The plugin test ran in a child process started by the harness.']
  });
  save(results);
  console.log(`plugin-load: ${results.mechanical_verdict}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});