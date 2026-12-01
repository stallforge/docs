// UNTESTED DRAFT
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { captureEnvironment } from '../lib/env.mjs';
import { createLagMonitor } from '../lib/lagmon.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { percentile } from '../lib/stats.mjs';
import { rebuildAndWarm } from './build-app.mjs';
import { makeRouteSet } from './routes.mjs';
import { runServerValidationCheck } from './server-validation-check.mjs';
import { compileCount, getValidator, resetValidators } from './validators.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = path.join(here, 'results.json');
const SIZES = [500, 2000, 5000];
const WARMUPS = quick ? 1 : 3;
const SWAPS = quick ? 3 : 30;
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

// Steady state at N routes: a base set of N - 20 routes stays, and every swap enables a different
// plugin of 20 routes with 20 new schemas (the previous plugin is dropped).
async function measureSize(n) {
  resetValidators();
  const state = { coreRoutes: makeRouteSet(n - 20, { prefix: `c${n}x` }), plugins: [] };
  const holder = { app: await rebuildAndWarm(state) };
  const monitor = createLagMonitor();
  const walls = [];
  const stalls = [];
  for (let i = 0; i < WARMUPS + SWAPS; i += 1) {
    state.plugins = [{ name: `plugin-${i}`, routes: makeRouteSet(20, { prefix: `s${n}p${i}x` }) }];
    monitor.start();
    const started = performance.now();
    const next = await rebuildAndWarm(state);
    const wall = performance.now() - started;
    await sleep(10); // lets the sampler record the stall that just ended
    const lag = monitor.stop();
    holder.app = next;
    if (i >= WARMUPS) {
      walls.push(wall);
      stalls.push(lag.max_ms);
    }
  }
  return { walls, stalls };
}

// Enable plugin X, disable it, enable it again with the same schemas: the second enable compiles nothing.
async function recompilesOnSecondSwap() {
  resetValidators();
  const state = { coreRoutes: makeRouteSet(1980, { prefix: 'cc' }), plugins: [] };
  await rebuildAndWarm(state);
  state.plugins = [{ name: 'x', routes: makeRouteSet(20, { prefix: 'cacheX' }) }];
  await rebuildAndWarm(state);
  const afterFirst = compileCount();
  state.plugins = [];
  await rebuildAndWarm(state);
  state.plugins = [{ name: 'x', routes: makeRouteSet(20, { prefix: 'cacheX' }) }];
  await rebuildAndWarm(state);
  return compileCount() - afterFirst;
}

async function coldBuildMs(n) {
  resetValidators();
  const state = { coreRoutes: makeRouteSet(n, { prefix: `cold${n}x` }), plugins: [] };
  const started = performance.now();
  await rebuildAndWarm(state);
  return performance.now() - started;
}

function coldCompileMsPerSchema() {
  resetValidators();
  const routes = makeRouteSet(200, { prefix: 'per' });
  const started = performance.now();
  for (const route of routes) getValidator(route.schema);
  return (performance.now() - started) / routes.length;
}

function codegenBlockedUnderFlag() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const script = path.join(here, 'csp-check.mjs');
  const flagged = spawnSync(process.execPath, ['--disallow-code-generation-from-strings', script], { encoding: 'utf8', env });
  const plain = spawnSync(process.execPath, [script], { encoding: 'utf8', env });
  const parse = (child) => {
    try {
      return JSON.parse(`${child.stdout}`.trim().split('\n').pop());
    } catch {
      return null;
    }
  };
  const flaggedInfo = parse(flagged);
  const plainInfo = parse(plain);
  return (
    flagged.status === 0 &&
    flaggedInfo?.compile_threw === true &&
    flaggedInfo?.code_generation_allowed === false &&
    plain.status !== 0 &&
    plainInfo?.compile_threw === false
  );
}

async function main() {
  const startedAt = new Date();
  const load = os.loadavg()[0];
  const notes = [`Load average (1 minute) before the run: ${load.toFixed(2)}.`];
  const stats = {};
  for (const n of SIZES) {
    const { walls, stalls } = await measureSize(n);
    stats[n] = { walls, stalls, wallP95: percentile(walls, 95), stallP95: percentile(stalls, 95) };
    notes.push(`N=${n}: rebuild p95 ${round(stats[n].wallP95)} ms, loop stall p95 ${round(stats[n].stallP95)} ms over ${walls.length} swaps.`);
  }
  const recompiles = await recompilesOnSecondSwap();
  const cold2000 = await coldBuildMs(2000);
  const cold5000 = await coldBuildMs(5000);
  const perSchema = coldCompileMsPerSchema();
  const serverCheck = await runServerValidationCheck();

  const results = buildResults({
    spike: '03',
    section,
    metrics: {
      's03.rebuild_p95_ms_at_2000': { value: round(stats[2000].wallP95), unit: 'ms' },
      's03.rebuild_p95_ms_at_5000': { value: round(stats[5000].wallP95), unit: 'ms' },
      's03.loop_stall_p95_ms_at_2000': { value: round(stats[2000].stallP95), unit: 'ms' },
      's03.loop_stall_p95_ms_at_5000': { value: round(stats[5000].stallP95), unit: 'ms' },
      's03.ajv_recompiles_on_second_swap': { value: recompiles, unit: 'compiles' },
      's03.ajv_codegen_blocked_under_disallow_flag': { value: codegenBlockedUnderFlag(), unit: 'bool' },
      's03.server_side_validation_ok': {
        value: serverCheck.invalid_rejected && serverCheck.readable_errors && serverCheck.valid_accepted,
        unit: 'bool'
      },
      's03.swaps_measured_per_size': { value: Math.min(...SIZES.map((n) => stats[n].walls.length)), unit: 'swaps' },
      's03.rebuild_p95_ms_at_500': { value: round(stats[500].wallP95), unit: 'ms' },
      's03.cold_rebuild_ms_at_2000': { value: round(cold2000), unit: 'ms' },
      's03.cold_rebuild_ms_at_5000': { value: round(cold5000), unit: 'ms' },
      's03.ajv_cold_compile_ms_per_schema': { value: round(perSchema), unit: 'ms' }
    },
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes: notes.map((note) => note.slice(0, 290))
  });
  save(results);
  console.log(`app-rebuild: ${results.mechanical_verdict}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});