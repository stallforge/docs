// UNTESTED DRAFT
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { percentile } from '../lib/stats.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const labRoot = path.resolve(here, '..');
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = path.join(here, 'results.json');
const serverLogFile = path.join(here, 'server-stdout.log');
const RPS = 200;
const SECONDS = quick ? 15 : 120;
const UNIT = SECONDS / 120; // the timeline below is written for 120 seconds and scaled for a quick run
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

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

function attachStdout(child) {
  const state = { stdout: '' };
  child.stdout.on('data', (chunk) => {
    state.stdout += chunk;
  });
  state.done = new Promise((resolve) => child.once('exit', (code) => resolve(code)));
  return state;
}

function waitForListening(child, state, ms = 20000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), ms);
    const onData = () => {
      if (state.stdout.includes('"listening"')) {
        clearTimeout(timer);
        child.stdout.off('data', onData);
        resolve();
      }
    };
    child.stdout.on('data', onData);
    onData();
    child.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('server exited early'));
    });
  });
}

const lastJsonLine = (text) => JSON.parse(text.trim().split('\n').pop());

function handleDiffLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('handle_diff='));
}

async function control(base, pathname, body) {
  const response = await fetch(new URL(pathname, base), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  return response.json();
}

async function adminStatus(base) {
  const response = await fetch(new URL('/admin/status', base), { signal: AbortSignal.timeout(10000) });
  return response.json();
}

// Waits until the named plugin is disabled, sending extra orders so its hook is reached.
async function waitUntilDisabled(base, name, ms) {
  const deadline = Date.now() + ms;
  let extra = 0;
  while (Date.now() < deadline) {
    const status = await adminStatus(base);
    if (status.plugins.some((plugin) => plugin.name === name && plugin.state === 'disabled')) return true;
    extra += 1;
    await fetch(new URL('/orders', base), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': `extra-${name}-${extra}` },
      body: '{}'
    }).catch(() => {});
    await sleep(100);
  }
  return false;
}

async function main() {
  const startedAt = new Date();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'drain-swap-'));
  const dbPath = path.join(workDir, 'ledger.sqlite');
  const outcomesFile = path.join(workDir, 'outcomes.ndjson');
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const loadAverage = os.loadavg()[0];

  const exits = { unexpected: 0, stopping: false };
  const server = spawn(process.execPath, [path.join(here, 'server.mjs'), '--db', dbPath, '--port', String(port)], {
    stdio: ['ignore', 'pipe', 'inherit']
  });
  server.on('exit', () => {
    if (!exits.stopping) exits.unexpected += 1;
  });
  const serverState = attachStdout(server);
  await waitForListening(server, serverState);

  const load = spawn(
    process.execPath,
    [
      path.join(labRoot, 'lib', 'loadgen.mjs'),
      '--url', base,
      '--rps', String(RPS),
      '--seconds', String(SECONDS),
      '--read-ratio', '0.7',
      '--read-path', '/items/1',
      '--write-path', '/orders',
      '--max-attempts', '10',
      '--timeout-ms', '10000',
      '--seed', '1',
      '--out', outcomesFile
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] }
  );
  const loadState = attachStdout(load);
  const prober = spawn(
    process.execPath,
    [path.join(here, 'health-prober.mjs'), '--url', base, '--seconds', String(SECONDS + 3), '--interval-ms', '100'],
    { stdio: ['ignore', 'pipe', 'inherit'] }
  );
  const proberState = attachStdout(prober);

  // Timeline (for a 120 second run): swap every 5 seconds, alternating enable and disable of the
  // well-behaved plugin; the throwing plugin joins at 40 seconds, the loop-blocking plugin at 80.
  const t0 = performance.now();
  const waitUntil = async (seconds) => {
    const ms = seconds * UNIT * 1000 - (performance.now() - t0);
    if (ms > 0) await sleep(ms);
  };
  const want = { good: false, thrower: false, blocker: false };
  const names = () => [want.good && 'well-behaved', want.thrower && 'sync-thrower', want.blocker && 'loop-blocker'].filter(Boolean);
  let sequence = 0;
  const swapResults = [];
  let throwerDisabled = false;
  let blockerDisabled = false;
  for (let at = 5; at < 120; at += 5) {
    await waitUntil(at);
    sequence += 1;
    want.good = sequence % 2 === 1;
    if (at === 40) want.thrower = true;
    if (at === 80) want.blocker = true;
    swapResults.push(await control(base, '/admin/swap', { target: names() }));
    if (at === 40) throwerDisabled = await waitUntilDisabled(base, 'sync-thrower', 8000);
    if (at === 80) blockerDisabled = await waitUntilDisabled(base, 'loop-blocker', 20000);
  }

  // Negative control under the same load: a plugin that arms a raw setInterval outside the
  // registrar must produce handle_diff >= 1, or the leftover check proves nothing.
  const controlOn = await control(base, '/admin/swap', { target: [...names(), 'raw-timer'] });
  const controlOff = await control(base, '/admin/swap', { target: names() });
  const rawTimerLeakDetected = Math.max(controlOn.handle_diff ?? 0, controlOff.handle_diff ?? 0);

  await waitUntil(120);
  await Promise.all([loadState.done, proberState.done]);
  const finalStatus = await adminStatus(base);

  exits.stopping = true;
  server.kill('SIGTERM');
  await serverState.done;

  fs.writeFileSync(serverLogFile, serverState.stdout);
  const diffLines = handleDiffLines(serverState.stdout);

  const loadSummary = lastJsonLine(loadState.stdout);
  const proberSummary = lastJsonLine(proberState.stdout);
  const outcomes = fs.readFileSync(outcomesFile, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  const ledger = new DatabaseSync(dbPath, { readOnly: true });

  const failedReads = outcomes.filter((item) => item.kind === 'read' && item.status !== 200).length;

  // A write is lost when it was acknowledged with 201 but is absent from the table, or when it
  // never got either a 201 or a clean 503.
  const storedIndexes = new Set(
    ledger
      .prepare('SELECT idem_key FROM orders')
      .all()
      .map((row) => row.idem_key)
      .filter((key) => !key.startsWith('extra-'))
      .map((key) => Number(key.slice(key.lastIndexOf('-') + 1)))
  );
  let lostWrites = 0;
  for (const item of outcomes.filter((entry) => entry.kind === 'write')) {
    if (item.status === 201) {
      if (!storedIndexes.has(item.i)) lostWrites += 1;
    } else if (item.status !== 503) {
      lostWrites += 1;
    }
  }

  const duplicateJobRuns = ledger.prepare("SELECT COUNT(*) AS c FROM anomalies WHERE kind = 'duplicate_job_run'").get().c;
  const swapRows = ledger.prepare('SELECT ok, drain_ms, pause_ms, handle_diff, enabled FROM swaps').all();
  const okSwaps = swapRows.filter((row) => row.ok === 1);
  const failedDrains = swapRows.length - okSwaps.length;
  const drainSecondsMax = swapRows.reduce((max, row) => Math.max(max, row.drain_ms), 0) / 1000;
  // Exclude the intentional raw-timer control swap(s) from the leftover threshold.
  const mainHandleRows = swapRows.filter((row) => !String(row.enabled).split(',').includes('raw-timer'));
  const handleDiffMax = mainHandleRows.reduce((max, row) => Math.max(max, row.handle_diff), 0);
  const events = ledger.prepare('SELECT plugin, event, at_ms FROM plugin_events ORDER BY id').all();
  ledger.close();

  const throwerEvent = events.find((entry) => entry.plugin === 'sync-thrower' && entry.event.startsWith('disabled:'));
  const blockEnd = events.find((entry) => entry.plugin === 'loop-blocker' && entry.event === 'block_ended');
  const blockerEvent = events.find((entry) => entry.plugin === 'loop-blocker' && entry.event.startsWith('disabled:'));
  const blockerQuick = Boolean(blockEnd && blockerEvent && blockerEvent.at_ms >= blockEnd.at_ms && blockerEvent.at_ms - blockEnd.at_ms <= 1000);
  const statusDisabled = (name) => finalStatus.plugins.some((plugin) => plugin.name === name && plugin.state === 'disabled');

  const vsBaselineMatches = [...serverState.stdout.matchAll(/vs_baseline=(\d+)/g)].map((match) => Number(match[1]));
  const vsBaselineMax = vsBaselineMatches.reduce((max, value) => Math.max(max, value), 0);

  const notes = [
    `Load average (1 minute) before the run: ${loadAverage.toFixed(2)}.`,
    `Swaps completed ${okSwaps.length}, failed drains ${failedDrains}; swap pause p95 ${round(percentile(okSwaps.map((row) => row.pause_ms), 95))} ms.`,
    `Write retries after 503: ${loadSummary.write_retries_after_503}.`,
    'Read p99 latency is taken over the whole run, which includes every swap window.',
    `Watchdog stalls recorded (last 20 kept): ${finalStatus.stalls.length}.`,
    `Raw-timer control: enable diff ${controlOn.handle_diff ?? 'n/a'}, disable diff ${controlOff.handle_diff ?? 'n/a'}.`,
    `Server stdout log: ${serverLogFile}.`,
    `handle_diff lines (${diffLines.length}): ${(diffLines[0] ?? 'none').slice(0, 220)}`,
    ...(diffLines.slice(1, 3).map((line) => line.slice(0, 290))),
    `Classification hint: main max handle_diff=${handleDiffMax}; vs_baseline max=${vsBaselineMax} (informational).`
  ];

  const results = buildResults({
    spike: '04',
    section,
    metrics: {
      's04.failed_reads': { value: failedReads, unit: 'requests' },
      's04.lost_writes': { value: lostWrites, unit: 'requests' },
      's04.drain_seconds_max': { value: round(drainSecondsMax), unit: 's' },
      's04.loop_block_plugin_disabled': { value: blockerQuick && blockerDisabled && statusDisabled('loop-blocker'), unit: 'bool' },
      's04.sync_throw_plugin_disabled': { value: Boolean(throwerEvent) && throwerDisabled && statusDisabled('sync-thrower'), unit: 'bool' },
      's04.health_non_200': { value: proberSummary.non_200, unit: 'probes' },
      's04.process_exits': { value: exits.unexpected, unit: 'exits' },
      's04.live_handles_old_plugin_after_swap': { value: handleDiffMax, unit: 'handles' },
      's04.duplicate_job_runs': { value: duplicateJobRuns, unit: 'runs' },
      's04.target_rps_achieved_pct': { value: round(loadSummary.achieved_pct), unit: 'percent of 200 req/s' },
      's04.swaps_completed': { value: okSwaps.length, unit: 'swaps' },
      's04.total_requests': { value: loadSummary.sent, unit: 'requests' },
      's04.raw_timer_leak_detected': { value: rawTimerLeakDetected, unit: 'handles' },
      's04.write_retries_after_503': { value: loadSummary.write_retries_after_503, unit: 'retries' },
      's04.swap_pause_p95_ms': { value: round(percentile(okSwaps.map((row) => row.pause_ms), 95)), unit: 'ms' },
      's04.read_p99_ms_during_swap': { value: round(loadSummary.read_latency_ms.p99), unit: 'ms' },
      's04.handle_vs_baseline_max': { value: vsBaselineMax, unit: 'handles' }
    },
    environment: captureEnvironment({ cwd: here }),
    seed: 1,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes: notes.map((note) => note.slice(0, 290))
  });
  save(results);
  fs.rmSync(workDir, { recursive: true, force: true });
  console.log(`drain-swap: ${results.mechanical_verdict}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
