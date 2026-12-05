// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { createPool, createScratchDb, isPgAvailable, pgServerVersion } from '../lib/pgtest.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { assertCommitTimestamps, createSchema, runExperiment } from './outbox.mjs';

const { values: flags } = parseArgs({
  options: {
    quick: { type: 'boolean' },
    force: { type: 'boolean' },
    variant: { type: 'string' },
    'out-dir': { type: 'string' }
  }
});
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = flags['out-dir'] ?? here;
const quick = Boolean(flags.quick);
const variant = flags.variant === 'xmin' ? 'xmin' : 'claim_by_status';
const resultsName = variant === 'xmin' ? 'results-xmin.json' : 'results.json';
const SEED = 20260514;

function loadSection() {
  const file = path.join(here, 'thresholds.json');
  if (!fs.existsSync(file)) {
    console.error('thresholds.json is missing: run node tools/lock-thresholds.mjs --sync 14');
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function save(results) {
  const file = path.join(outDir, resultsName);
  let allow = Boolean(flags.force);
  try {
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (old.quick === true || old.mechanical_verdict === 'NOT_RUN') allow = true;
  } catch {
    // no previous file
  }
  writeResults(file, results, { force: allow });
}

function notRunAll(section, reason) {
  return section.checks.filter((check) => check.kind !== 'informational').map((check) => ({ id: check.id, reason }));
}

async function main() {
  const section = loadSection();
  const startedAt = new Date();
  const environment = captureEnvironment();
  const baseNotes = variant === 'xmin' ? ['fallback evidence: transaction-id horizon variant, not a replacement for the main result'] : [];

  if (!(await isPgAvailable())) {
    save(buildResults({ spike: '14', section, notRun: notRunAll(section, 'no PostgreSQL reachable; start it with infra/pg-up.sh'), environment, seed: SEED, quick, notes: ['not run: PostgreSQL 18 was unreachable'], startedAt }));
    console.log('NOT RUN: no PostgreSQL reachable');
    return 2;
  }
  environment.postgres_version = await pgServerVersion();

  const scratch = await createScratchDb('s14');
  const writers = quick ? 10 : 50;
  const pool = createPool(scratch.url, writers + 12);
  try {
    try {
      await assertCommitTimestamps(pool);
    } catch (error) {
      if (error.code !== 'SPIKE_NO_COMMIT_TS') throw error;
      save(buildResults({ spike: '14', section, notRun: notRunAll(section, 'track_commit_timestamp is off on the server'), environment, seed: SEED, quick, notes: ['not run: commit timestamps are off'], startedAt }));
      console.log('NOT RUN: track_commit_timestamp is off');
      return 2;
    }
    const entityCount = quick ? 1000 : 10000;
    await createSchema(pool, entityCount);
    const entityIds = (await pool.query('SELECT id FROM entities ORDER BY id')).rows.map((row) => row.id);

    const outcome = await runExperiment({
      pool,
      variant,
      writers,
      target: quick ? 5000 : 1000000,
      entityIds,
      sleepMaxMs: quick ? 60 : 500,
      seed: SEED,
      log: (line) => console.log(line)
    });

    const metrics = {
      's14.skipped_events': { value: outcome.skipped_events, unit: 'events' },
      's14.entity_order_violations': { value: outcome.entity_order_violations, unit: 'violations' },
      's14.events_committed': { value: outcome.events_committed, unit: 'events' },
      's14.writers': { value: outcome.writers, unit: 'writers' },
      's14.naive_cursor_skips': { value: outcome.naive_cursor_skips, unit: 'events' },
      's14.dispatcher_variant': { value: outcome.dispatcher_variant, unit: 'claim_by_status or xmin_horizon' },
      's14.events_per_second': { value: Number(outcome.events_per_second.toFixed(1)), unit: 'events/s' },
      's14.drain_seconds_after_writers_stop': { value: Number(outcome.drain_seconds.toFixed(2)), unit: 's' }
    };
    const notes = [...baseNotes, `deadlocks retried: ${outcome.deadlocks}`, `drained within the bound: ${outcome.drained}`];
    if (outcome.dispatcher_lag_p95_ms === null) {
      notes.push('no delivery was made while writers were running, so the lag was not measured');
    } else {
      metrics['s14.dispatcher_lag_p95_ms'] = { value: Number(outcome.dispatcher_lag_p95_ms.toFixed(1)), unit: 'ms' };
    }
    const results = buildResults({ spike: '14', section, metrics, environment, seed: SEED, quick, notes, startedAt, finishedAt: new Date() });
    save(results);
    console.log(`mechanical verdict: ${results.mechanical_verdict}`);
    if (variant === 'claim_by_status' && results.mechanical_verdict === 'FAIL') {
      console.log('a threshold failed: run node spike-14-outbox/run.mjs --variant xmin and keep results-xmin.json as fallback evidence');
    }
    return 0;
  } finally {
    await pool.end().catch(() => {});
    await scratch.drop().catch(() => {});
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`harness error: ${error?.message ?? error}`);
    process.exit(1);
  }
);