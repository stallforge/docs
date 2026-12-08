// Measures child spawn, IPC latency, lost replies and heap containment against the real runner.
// Pass or fail is decided by lib/evaluate.mjs inside buildResults — this file only records numbers.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { loadRuntime, runtimeSource } from '../lib/runtime-src.mjs';
import { percentile } from '../lib/stats.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = path.join(here, 'results.json');
const bundle = path.join(here, 'bundle.mjs');
const manifest = { name: 'spike-plugin', version: '1.0.0', capabilities: ['settings:read'] };
const limits = { timeoutMs: 20_000, blockMs: 250, disposeMs: 2000 };
const quiet = { info() {}, warn() {}, error() {} };
const invoke = async (_plugin, _qualified, args) => ({ echo: args[0] });
const N = quick ? { spawn: 5, rtt: 200, handlers: 100, sdk: 40 } : { spawn: 60, rtt: 2000, handlers: 1000, sdk: 400 };
const SEND_LINE = 'const send = (message) => process.send(message);';

export function countLostFromSettled(settled, isOk) {
  let lost = 0;
  for (const entry of settled) {
    if (entry.status !== 'fulfilled' || !isOk(entry.value)) lost += 1;
  }
  return lost;
}

/** Rewrites the child-host send line so every 100th successful ret is dropped. Throws if the line is missing. */
export function rewriteLossySend(source) {
  if (!source.includes(SEND_LINE)) {
    throw new Error('child host send line missing; the lossy-host control cannot run');
  }
  const replacement = `let __spikeDrop = 0;
const send = (message) => {
  if (message && message.t === 'ret' && message.ok === true) {
    __spikeDrop += 1;
    if (__spikeDrop % 100 === 0) return;
  }
  process.send(message);
};`;
  return source.replace(SEND_LINE, replacement);
}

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

function readRssMb(pid) {
  if (pid === null || pid === undefined) return null;
  try {
    const text = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
    const match = /^VmRSS:\s+(\d+)\s+kB$/m.exec(text);
    if (!match) return null;
    return Number(match[1]) / 1024;
  } catch {
    return null;
  }
}

function notRunAll(reason) {
  return section.checks.map((check) => ({ id: check.id, reason }));
}

function metric(value, unit) {
  return { value, unit };
}

async function measure(createChildSupervisor, CHILD_HOST_FILE) {
  const spawnSamples = [];
  for (let i = 0; i < N.spawn; i += 1) {
    const session = createChildSupervisor({
      name: 'spike-plugin',
      manifest,
      bundleFile: bundle,
      invoke,
      limits,
      log: quiet,
    });
    try {
      const start = performance.now();
      await session.start({ activate: false });
      spawnSamples.push(performance.now() - start);
    } finally {
      await session.stop().catch(() => {});
    }
  }

  const session = createChildSupervisor({
    name: 'spike-plugin',
    manifest,
    bundleFile: bundle,
    invoke,
    limits,
    log: quiet,
  });
  let handlerSamples = [];
  let sdkSamples = [];
  let handlerLost = 0;
  let sdkLost = 0;
  let payloadRows = 0;
  let childRssMb = null;
  try {
    await session.start({ activate: false });
    for (let i = 0; i < 200; i += 1) {
      await session.callHandler('echoRows', { seed: i });
    }
    handlerSamples = [];
    for (let i = 0; i < N.rtt; i += 1) {
      const start = performance.now();
      const result = await session.callHandler('echoRows', { seed: i });
      handlerSamples.push(performance.now() - start);
      if (i === 0) payloadRows = Array.isArray(result?.rows) ? result.rows.length : 0;
    }
    const timed = await session.callHandler('sdkTimed', { n: N.rtt });
    sdkSamples = Array.isArray(timed?.samples) ? timed.samples : [];

    const handlerSettled = await Promise.allSettled(
      Array.from({ length: N.handlers }, (_, i) => session.callHandler('echoRows', { seed: i })),
    );
    handlerLost = countLostFromSettled(
      handlerSettled,
      (value) => value?.seed !== undefined && Array.isArray(value.rows) && value.rows.length === 20,
    );

    const burst = await session.callHandler('sdkBurst', { n: N.sdk });
    const ok = typeof burst?.ok === 'number' ? burst.ok : 0;
    sdkLost = N.sdk - ok;

    childRssMb = readRssMb(session.stats().pid);
  } finally {
    await session.stop().catch(() => {});
  }

  // Control: copy the child host and drop every 100th successful ret.
  const hostDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spike06-host-'));
  const lossyHost = path.join(hostDir, 'child-host.mjs');
  let dropped = 0;
  try {
    const rewritten = rewriteLossySend(fs.readFileSync(CHILD_HOST_FILE, 'utf8'));
    fs.writeFileSync(lossyHost, rewritten);
    const control = createChildSupervisor({
      name: 'spike-plugin',
      manifest,
      bundleFile: bundle,
      invoke,
      limits,
      log: quiet,
      childHostFile: lossyHost,
      config: { callMs: 500 },
    });
    try {
      await control.start({ activate: false });
      const settled = await Promise.allSettled(
        Array.from({ length: 300 }, (_, i) => control.callHandler('echoRows', { seed: i })),
      );
      dropped = countLostFromSettled(
        settled,
        (value) => value?.seed !== undefined && Array.isArray(value.rows) && value.rows.length === 20,
      );
    } finally {
      await control.stop().catch(() => {});
    }
  } finally {
    fs.rmSync(hostDir, { recursive: true, force: true });
  }

  // Heap: overrun the child; the host must keep running.
  let contained = false;
  const hog = createChildSupervisor({
    name: 'spike-plugin',
    manifest,
    bundleFile: bundle,
    invoke,
    limits,
    log: quiet,
    config: { heapMb: 64, maxRestarts: 0, callMs: 15_000 },
  });
  try {
    await hog.start({ activate: false });
    let rejected = false;
    try {
      await hog.callHandler('hog', null);
    } catch {
      rejected = true;
    }
    // Give exit bookkeeping a moment after the OOM kill.
    await new Promise((resolve) => setTimeout(resolve, 200));
    const last = hog.stats().last_exit;
    const exitLooksFatal =
      last !== null &&
      last !== undefined &&
      (last.signal !== null || (typeof last.code === 'number' && last.code !== 0));
    contained = rejected && exitLooksFatal;
  } finally {
    await hog.stop().catch(() => {});
  }

  const nodeMajor = Number(String(process.versions.node).split('.')[0]);
  return {
    's06.spawn_to_ready_p95_ms': metric(percentile(spawnSamples, 95), 'ms'),
    's06.spawn_to_ready_p50_ms': metric(percentile(spawnSamples, 50), 'ms'),
    's06.handler_roundtrip_p95_ms': metric(percentile(handlerSamples, 95), 'ms'),
    's06.handler_roundtrip_p50_ms': metric(percentile(handlerSamples, 50), 'ms'),
    's06.handler_roundtrip_p99_ms': metric(percentile(handlerSamples, 99), 'ms'),
    's06.sdk_roundtrip_p95_ms': metric(percentile(sdkSamples, 95), 'ms'),
    's06.sdk_roundtrip_p50_ms': metric(percentile(sdkSamples, 50), 'ms'),
    's06.concurrent_handler_calls_lost': metric(handlerLost, 'calls'),
    's06.concurrent_sdk_calls_lost': metric(sdkLost, 'calls'),
    's06.child_oom_contained': metric(contained, 'bool'),
    's06.spawn_samples': metric(spawnSamples.length, 'samples'),
    's06.roundtrip_samples': metric(handlerSamples.length + sdkSamples.length, 'samples'),
    's06.payload_rows': metric(payloadRows, 'rows'),
    's06.concurrent_handler_calls_total': metric(N.handlers, 'calls'),
    's06.concurrent_sdk_calls_total': metric(N.sdk, 'calls'),
    's06.dropped_reply_control_detected': metric(dropped, 'calls'),
    's06.node_major': metric(nodeMajor, 'major version'),
    's06.child_rss_mb': metric(childRssMb ?? 0, 'MB'),
  };
}

async function main() {
  const startedAt = new Date();
  const notes = [];
  const root = runtimeSource();
  if (root === null) {
    const results = buildResults({
      spike: '06',
      section,
      metrics: {},
      notRun: notRunAll('RUNTIME_SRC is not set'),
      environment: captureEnvironment({ cwd: here }),
      seed: null,
      quick,
      startedAt,
      finishedAt: new Date(),
      notes: ['RUNTIME_SRC was not set; every check is not run'],
    });
    save(results);
    console.log(`child-ipc: ${results.mechanical_verdict}`);
    process.exit(2);
  }

  const runtime = await loadRuntime('child/supervisor.mjs');
  if (runtime === null) {
    throw new Error('loadRuntime returned null with RUNTIME_SRC set');
  }
  const { createChildSupervisor, CHILD_HOST_FILE } = runtime;
  if (typeof createChildSupervisor !== 'function' || typeof CHILD_HOST_FILE !== 'string') {
    throw new Error('runtime child/supervisor.mjs did not export createChildSupervisor and CHILD_HOST_FILE');
  }

  const metrics = await measure(createChildSupervisor, CHILD_HOST_FILE);
  const results = buildResults({
    spike: '06',
    section,
    metrics,
    notRun: [],
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes,
  });
  save(results);
  console.log(`child-ipc: ${results.mechanical_verdict}`);
  process.exit(0);
}

const isDirect = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
