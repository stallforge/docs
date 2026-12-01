// UNTESTED DRAFT
// Run inside the memory-limited container: bash infra/node-container.sh 512m spike-02-bundle-memory/run.mjs
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { measureLeakyControl, measureSeries } from './measure.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
// In the container the lab is read-only, so results go to the mounted output folder.
const outRoot = process.env.SPIKE_OUT_DIR ?? null;
const resultsDir = outRoot ? path.join(outRoot, 'spike-02-bundle-memory') : here;
const resultsFile = path.join(resultsDir, 'results.json');
const round = (value) => Math.round(value * 100) / 100;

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
  if (typeof globalThis.gc !== 'function') {
    console.error('run with node --expose-gc (infra/node-container.sh does this)');
    process.exit(1);
  }
  const environment = captureEnvironment({ cwd: here });
  const limitMb = environment.cgroup_memory_limit_mb === null ? null : Math.round(environment.cgroup_memory_limit_mb);

  if (!quick && limitMb !== 512) {
    const results = buildResults({
      spike: '02',
      section,
      notRun: [{ id: 's02.container_memory_limit_mb', reason: 'not running under a 512 MB container limit (use infra/node-container.sh 512m)' }],
      environment,
      quick,
      startedAt,
      finishedAt: new Date(),
      notes: ['No evidence is produced outside the 512 MB container.']
    });
    save(results);
    console.log('bundle-memory: NOT_RUN');
    process.exit(2);
  }

  const limitBytes = (limitMb ?? 512) * 1024 * 1024;
  const versions = quick ? 6 : 50;
  const base = outRoot ?? os.tmpdir();
  const workDir = fs.mkdtempSync(path.join(base, 'bundles-'));
  try {
    const typical = await measureSeries({ sizeKb: 250, versions, workDir, name: 'typical', limitBytes });
    const large = await measureSeries({ sizeKb: 1024, versions, workDir, name: 'large', limitBytes });
    const leaky = await measureLeakyControl({ workDir });

    const growthPerVersionKb = typical.growthKb / versions;
    const budgetKb = (0.05 * limitBytes) / 1024;
    const restartAfter = Math.min(1_000_000, Math.floor(budgetKb / Math.max(growthPerVersionKb, 0.001)));

    const results = buildResults({
      spike: '02',
      section,
      metrics: {
        's02.rss_growth_pct_of_limit': { value: round(typical.growthPct), unit: 'percent of container memory limit' },
        's02.live_handles_after_dispose_max': { value: typical.maxHandleDiff, unit: 'handles' },
        's02.container_memory_limit_mb': { value: limitMb ?? 512, unit: 'MB' },
        's02.distinct_versions_loaded': { value: typical.distinct, unit: 'versions' },
        's02.leaky_control_handles_detected': { value: leaky.extra, unit: 'handles' },
        's02.typical_bundle_size_kb': { value: Math.floor(typical.bundleKb), unit: 'KB' },
        's02.growth_per_version_kb': { value: round(growthPerVersionKb), unit: 'KB' },
        's02.restart_recommended_after_versions': { value: restartAfter, unit: 'versions' },
        's02.rss_growth_pct_large_bundle': { value: round(large.growthPct), unit: 'percent of container memory limit' }
      },
      environment,
      seed: null,
      quick,
      startedAt,
      finishedAt: new Date(),
      notes: [
        `Typical bundle: baseline RSS ${round(typical.baselineRssMb)} MB, final RSS ${round(typical.finalRssMb)} MB after three forced collections each.`,
        `Large bundle: baseline RSS ${round(large.baselineRssMb)} MB, final RSS ${round(large.finalRssMb)} MB.`,
        `Handle kinds seen after dispose (typical): ${typical.kinds.join(', ') || 'none'}.`,
        `Leaky control kinds: ${leaky.kinds.join(', ')}.`
      ].map((note) => note.slice(0, 290))
    });
    save(results);
    console.log(`bundle-memory: ${results.mechanical_verdict}`);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});