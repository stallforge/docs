// UNTESTED DRAFT
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { createLagMonitor } from '../lib/lagmon.mjs';
import { createPool, createScratchDb, isPgAvailable, pgServerVersion } from '../lib/pgtest.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { summarize } from '../lib/stats.mjs';
import { openStore } from '../lib-cutover/adapter.mjs';
import { runCutover } from '../lib-cutover/cutover.mjs';
import { buildTemplate, copyDatabase } from '../lib-cutover/seed.mjs';
import { KILL_POINTS, loadExpectedOutcomes, runKillPoint } from './matrix.mjs';
import { BYPASS_FIXTURE, NEW_WRITER_FIXTURE, scanConsumers, scanSource } from './scan.mjs';

const { values: flags } = parseArgs({
  options: { quick: { type: 'boolean' }, force: { type: 'boolean' }, 'out-dir': { type: 'string' } }
});
const here = path.dirname(fileURLToPath(import.meta.url));
const labRoot = path.resolve(here, '..');
const outDir = flags['out-dir'] ?? here;
const quick = Boolean(flags.quick);
const SEED = 20260515;

function loadSection() {
  const file = path.join(here, 'thresholds.json');
  if (!fs.existsSync(file)) {
    console.error('thresholds.json is missing: run node tools/lock-thresholds.mjs --sync 15');
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function save(results) {
  const file = path.join(outDir, 'results.json');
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

function ungatedWriterDetected() {
  const real = scanConsumers(labRoot);
  const bypass = scanSource(BYPASS_FIXTURE, { file: 'fixture', writer: true });
  const added = scanSource(NEW_WRITER_FIXTURE, { file: 'fixture', writer: true });
  return real.length === 0 && bypass.length > 0 && added.length > 0;
}

async function measureCopyLag({ templatePath, workDir }) {
  const scratch = await createScratchDb('k15lag');
  const pool = createPool(scratch.url, 4);
  const file = path.join(workDir, 'lag.db');
  copyDatabase(templatePath, file);
  const store = openStore(file);
  const server = http.createServer((request, response) => response.end('ok'));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const probes = [];
  let stopProbe = false;
  const prober = (async () => {
    while (!stopProbe) {
      const started = performance.now();
      try {
        const response = await fetch(`http://127.0.0.1:${port}/health`);
        await response.text();
        probes.push(performance.now() - started);
      } catch {
        // a failed probe is simply not recorded
      }
      await sleep(50);
    }
  })();
  const monitor = createLagMonitor();
  monitor.start();
  let lag;
  let outcome;
  try {
    outcome = await runCutover({ store, pool, chunkSize: 2000 });
  } finally {
    lag = monitor.stop();
    stopProbe = true;
    await prober;
    server.closeAllConnections();
    server.close();
    store.close();
    await pool.end().catch(() => {});
    await scratch.drop().catch(() => {});
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${file}${suffix}`, { force: true });
  }
  return { lag, copySeconds: outcome.copySeconds, probeP99: summarize(probes).p99 };
}

async function main() {
  const section = loadSection();
  const startedAt = new Date();
  const environment = captureEnvironment();
  if (!(await isPgAvailable())) {
    save(
      buildResults({
        spike: '15',
        section,
        notRun: notRunAll(section, 'no PostgreSQL reachable; start it with infra/pg-up.sh'),
        environment,
        seed: SEED,
        quick,
        notes: ['not run: PostgreSQL 18 was unreachable'],
        startedAt
      })
    );
    console.log('NOT RUN: no PostgreSQL reachable');
    return 2;
  }
  environment.postgres_version = await pgServerVersion();

  const repetitions = quick ? 1 : 3;
  const auditRows = quick ? 3000 : 50000;
  const bigRows = quick ? 20000 : 1000000;
  const chunkSize = quick ? 100 : 2000;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crash-matrix-'));
  const expected = loadExpectedOutcomes();
  const notes = [];
  try {
    const small = path.join(workDir, 'small.db');
    buildTemplate(small, { seed: SEED, users: 200, audit: auditRows, secrets: 20, plugins: 10 });

    const results = [];
    for (let repetition = 1; repetition <= repetitions; repetition += 1) {
      for (const point of KILL_POINTS) {
        const outcome = await runKillPoint({ point, runIndex: repetition, templatePath: small, workDir, seed: SEED, chunkSize, expected });
        results.push(outcome);
        if (!outcome.pass) notes.push(`${point.id} run ${repetition} failed: ${outcome.problems.join('; ').slice(0, 220)}`);
        console.log(`${point.id} run ${repetition}: ${outcome.pass ? 'ok' : 'FAIL'} (${outcome.acks} acks)`);
      }
    }

    const big = path.join(workDir, 'big.db');
    const seeded = buildTemplate(big, { seed: SEED, users: 200, audit: bigRows, secrets: 20, plugins: 10, chunk: 10000 });
    if (!quick) {
      const point = KILL_POINTS.find((candidate) => candidate.id === 'K4');
      const outcome = await runKillPoint({ point, runIndex: 99, templatePath: big, workDir, seed: SEED, chunkSize, expected, timeoutMs: 1800000 });
      results.push(outcome);
      if (!outcome.pass) notes.push(`K4 on the large seed failed: ${outcome.problems.join('; ').slice(0, 220)}`);
      console.log(`K4 large seed: ${outcome.pass ? 'ok' : 'FAIL'}`);
    }

    const copy = await measureCopyLag({ templatePath: big, workDir });

    const passedPoints = KILL_POINTS.filter((point) => results.filter((entry) => entry.point === point.id).every((entry) => entry.pass)).length;
    const metrics = {
      's15.kill_points_passed': { value: passedPoints, unit: 'kill points of 9' },
      's15.data_loss_events': { value: results.reduce((sum, entry) => sum + entry.lost, 0), unit: 'events' },
      's15.event_loop_lag_p99_ms': { value: Number(copy.lag.p99_ms.toFixed(2)), unit: 'ms' },
      's15.kill_points_total': { value: KILL_POINTS.length, unit: 'kill points' },
      's15.total_runs': { value: results.length, unit: 'runs' },
      's15.audit_rows_seeded': { value: seeded.counts.audit_entries, unit: 'rows' },
      's15.background_writers_active': { value: Math.min(...results.map((entry) => entry.writerKinds)), unit: 'writers' },
      's15.ungated_writer_detected_by_test': { value: ungatedWriterDetected(), unit: 'bool' },
      's15.copy_seconds_1m_rows': { value: Number(copy.copySeconds.toFixed(2)), unit: 's' },
      's15.health_probe_p99_ms_during_copy': { value: Number(copy.probeP99.toFixed(2)), unit: 'ms' }
    };
    const finalResults = buildResults({
      spike: '15',
      section,
      metrics,
      environment,
      seed: SEED,
      quick,
      notes: notes.slice(0, 20),
      startedAt,
      finishedAt: new Date()
    });
    save(finalResults);
    console.log(`mechanical verdict: ${finalResults.mechanical_verdict}`);
    return 0;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`harness error: ${error?.message ?? error}`);
    process.exit(1);
  }
);