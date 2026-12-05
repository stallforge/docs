// UNTESTED DRAFT
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { createScratchDb, isPgAvailable, pgServerVersion } from '../lib/pgtest.mjs';
import { prepareCheckoutDb } from './schema.mjs';
import { createEnv } from './harness.mjs';
import { scenarioA, scenarioB, scenarioC } from './scenarios.mjs';

const { values } = parseArgs({
  options: { quick: { type: 'boolean', default: false }, force: { type: 'boolean', default: false } }
});
const section = JSON.parse(readFileSync(new URL('./thresholds.json', import.meta.url), 'utf8'));
const resultsPath = fileURLToPath(new URL('./results.json', import.meta.url));
const SEED = 20261013;
const SIZES = values.quick ? { runs: 20, naive: 40, parallel: 5 } : { runs: 1000, naive: 200, parallel: 20 };

const totals = {
  duplicate_orders: 0, double_charges: 0, unresolved: 0, uncaptured: 0, max_resolution_ms: 0,
  oversold_units: 0, voided_no_stock: 0, resolved_by_reconcile: 0
};

function add(result) {
  totals.duplicate_orders += result.duplicate_orders;
  totals.double_charges += result.double_charges;
  totals.unresolved += result.unresolved;
  totals.uncaptured += result.uncaptured;
  totals.max_resolution_ms = Math.max(totals.max_resolution_ms, result.max_resolution_ms);
  totals.oversold_units += result.oversold_units;
  totals.voided_no_stock += result.voided_no_stock;
  totals.resolved_by_reconcile += result.resolved_by_reconcile;
}

async function runMany(count, concurrency, fn) {
  const results = [];
  let next = 0;
  async function worker() {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= count) return;
      results.push(await fn(index));
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

function writeNotRun(reason) {
  const notRun = section.checks.filter((check) => check.kind !== 'informational').map((check) => ({ id: check.id, reason }));
  const results = buildResults({
    spike: '13', section, notRun, environment: captureEnvironment({ cwd: process.cwd() }),
    seed: SEED, quick: values.quick, notes: [reason]
  });
  writeResults(resultsPath, results, { force: values.quick || values.force });
}

async function main() {
  const startedAt = new Date();
  if (!(await isPgAvailable())) {
    writeNotRun('PostgreSQL is not reachable; start it with infra/pg-up.sh');
    console.error('not run: PostgreSQL is not reachable');
    process.exit(2);
  }
  const environment = { ...captureEnvironment({ cwd: process.cwd() }), postgres_version: await pgServerVersion() };
  const db = await createScratchDb('checkout');
  const env = createEnv(db.url);
  try {
    const prepared = await prepareCheckoutDb(db.url);
    const a = await runMany(SIZES.runs, SIZES.parallel, (i) => scenarioA(env, SEED + 1000 + i));
    a.forEach(add);
    const b = await runMany(SIZES.runs, SIZES.parallel, (i) => scenarioB(env, SEED + 2000 + i));
    b.forEach(add);
    const c = await runMany(SIZES.runs, SIZES.parallel, (i) => scenarioC(env, SEED + 3000 + i));
    c.forEach(add);
    const naive = await runMany(SIZES.naive, SIZES.parallel, (i) => scenarioB(env, SEED + 4000 + i, { naive: true }));
    const naiveDuplicates = naive.reduce((sum, r) => sum + r.duplicate_orders, 0);
    const kills = c.filter((r) => r.killed).length;

    const metrics = {
      's13.duplicate_orders': { value: totals.duplicate_orders, unit: 'orders' },
      's13.double_charges': { value: totals.double_charges, unit: 'charges' },
      's13.paid_without_order_unresolved': { value: totals.unresolved, unit: 'carts' },
      's13.max_resolution_virtual_minutes': { value: Math.round((totals.max_resolution_ms / 60000) * 100) / 100, unit: 'virtual minutes' },
      's13.oversold_units': { value: totals.oversold_units, unit: 'units' },
      's13.runs_per_scenario_min': { value: Math.min(a.length, b.length, c.length), unit: 'runs' },
      's13.scenarios_run': { value: 3, unit: 'scenarios' },
      's13.real_sigkill_runs': { value: kills, unit: 'runs' },
      's13.naive_control_duplicate_orders': { value: naiveDuplicates, unit: 'orders' },
      's13.voided_after_commit_failure': { value: totals.voided_no_stock, unit: 'carts' },
      's13.resolved_by_reconciliation': { value: totals.resolved_by_reconcile, unit: 'carts' }
    };
    const byMarker = [1, 2, 3, 4, 5].map((m) => `${m}:${c.filter((r) => r.marker === m).length}`).join(' ');
    const notes = [
      `orders that still held an uncaptured charge at the end: ${totals.uncaptured}`,
      `kill points reached (marker:runs): ${byMarker}`,
      `naive control: ${naiveDuplicates} duplicate orders in ${naive.length} runs`,
      `deadlock detector delay shortened for the scratch database: ${prepared.deadlockTuned}`
    ];
    const results = buildResults({
      spike: '13', section, metrics, environment, seed: SEED, quick: values.quick, notes, startedAt, finishedAt: new Date()
    });
    writeResults(resultsPath, results, { force: values.quick || values.force });
    console.log(JSON.stringify({ mechanical_verdict: results.mechanical_verdict, quick: results.quick }));
  } finally {
    await env.close();
    await db.drop();
  }
}

main().catch((error) => {
  console.error(`harness error: ${error?.message ?? 'unknown'}`);
  process.exit(1);
});