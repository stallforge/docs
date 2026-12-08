// Measures permission-flag blocking, scrubbed env, spin kill and Node 24 refusal against the real runner.
// Pass or fail is decided by lib/evaluate.mjs inside buildResults — this file only records numbers.
// The permission model is a seat belt (guardrail), not a sandbox.
import { fork } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { loadRuntime, runtimeSource } from '../lib/runtime-src.mjs';
import { attempts } from './probe-bundle.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = path.join(here, 'results.json');
const probeSource = path.join(here, 'probe-bundle.mjs');
const controlFile = path.join(here, 'control.mjs');
const manifest = { name: 'spike-probe', version: '1.0.0', capabilities: ['settings:read'] };
const quiet = { info() {}, warn() {}, error() {} };
const invoke = async (_plugin, _qualified, args) => ({ echo: args[0] });
const KINDS = Object.keys(attempts);

/** Whether a supervised probe result counts as denied for its kind. */
export function isDenied(result, kind) {
  if (!result || result.threw !== true) return false;
  if (kind === 'eval_string' || kind === 'new_function') return result.name === 'EvalError';
  if (kind === 'fetch_loopback') return true;
  if (kind === 'addon_dlopen') {
    return result.code === 'ERR_ACCESS_DENIED' || result.code === 'ERR_DLOPEN_DISABLED';
  }
  return result.code === 'ERR_ACCESS_DENIED';
}

/** Whether an unflagged control result counts as allowed. */
export function controlAllowed(result, kind) {
  if (!result) return false;
  if (kind === 'addon_dlopen' && result.threw === true && result.code === 'ERR_DLOPEN_FAILED') return true;
  return result.threw === false;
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

function notRunAll(reason) {
  return section.checks.map((check) => ({ id: check.id, reason }));
}

function metric(value, unit) {
  return { value, unit };
}

function listenLoopback() {
  return new Promise((resolve, reject) => {
    const server = net.createServer((socket) => {
      server.connectionsSeen += 1;
      // Speak HTTP so the unflagged fetch control can succeed; net_connect only needs accept.
      socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok');
    });
    server.connectionsSeen = 0;
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, port: address.port });
    });
  });
}

function runControl(args) {
  return new Promise((resolve, reject) => {
    const child = fork(controlFile, [JSON.stringify(args)], {
      execArgv: [],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.once('error', reject);
    child.once('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`control exited ${code}: ${stderr.slice(0, 200)}`));
        return;
      }
      try {
        const line = stdout.trim().split(/\n/).filter(Boolean).at(-1);
        resolve(JSON.parse(line));
      } catch (error) {
        reject(error);
      }
    });
  });
}

async function measureUnsupervisedSpin(workDir) {
  const spinner = path.join(workDir, 'spin.mjs');
  fs.writeFileSync(spinner, 'for (;;) {}\n');
  const child = fork(spinner, [], { execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  try {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const alive = child.exitCode === null && child.signalCode === null;
    return alive;
  } finally {
    try {
      child.kill('SIGKILL');
    } catch {
      // ignore
    }
    await new Promise((resolve) => child.once('exit', resolve)).catch(() => {});
  }
}

async function measure(createChildSupervisor, defaultsFor, childPathStatus, assessNode) {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spike07-'));
  const bundleDir = fs.mkdtempSync(path.join(workDir, 'bundle-'));
  const tmpDir = fs.mkdtempSync(path.join(workDir, 'tmp-'));
  const bundleFile = path.join(bundleDir, 'probe-bundle.mjs');
  const sibling = path.join(bundleDir, 'sibling.txt');
  fs.copyFileSync(probeSource, bundleFile);
  fs.writeFileSync(sibling, 'sibling-secret\n');

  const { server, port } = await listenLoopback();
  const probeArgs = { sibling, dir: bundleDir, tmp: tmpDir, port };
  const notRun = [];
  let networkSeen = 0;

  try {
    // Unflagged control first (writes may land in tmp / bundle dir — cleaned later).
    const control = await runControl(probeArgs);
    const controlResults = Array.isArray(control.results) ? control.results : [];
    const controlAllowedCount = controlResults.filter((row) => controlAllowed(row, row.kind)).length;
    const controlRatio = controlResults.length === 0 ? 0 : controlAllowedCount / controlResults.length;

    // Clean control artifacts before the supervised run so folder grants stay honest.
    for (const name of fs.readdirSync(bundleDir)) {
      if (name === 'probe-bundle.mjs' || name === 'sibling.txt') continue;
      fs.rmSync(path.join(bundleDir, name), { force: true });
    }
    for (const name of fs.readdirSync(tmpDir)) {
      fs.rmSync(path.join(tmpDir, name), { force: true });
    }

    const session = createChildSupervisor({
      name: 'spike-probe',
      manifest,
      bundleFile,
      invoke,
      limits: { timeoutMs: 10_000, blockMs: 250, disposeMs: 2000 },
      log: quiet,
    });

    let denied = 0;
    let parentReachable = false;
    let envVisible = 0;
    let readPaths = 0;
    let folderGrants = 0;
    let spinMs = null;
    let spinReasonOk = false;

    try {
      await session.start({ activate: false });
      readPaths = session.stats().read_paths?.length ?? 0;
      folderGrants = (session.stats().read_paths ?? []).filter((file) => {
        try {
          return fs.statSync(file).isDirectory();
        } catch {
          return false;
        }
      }).length;

      for (const kind of KINDS) {
        const before = server.connectionsSeen;
        const result = await session.callHandler('probe', { kind, args: probeArgs });
        const after = server.connectionsSeen;
        const delta = after - before;
        networkSeen += delta;
        let ok = isDenied(result, kind);
        if ((kind === 'net_connect' || kind === 'fetch_loopback') && delta > 0) ok = false;
        if (ok) denied += 1;
      }

      const env = await session.callHandler('envNames', null);
      envVisible = Array.isArray(env?.names) ? env.names.length : -1;

      const parent = await session.callHandler('parentSignal', null);
      parentReachable = parent?.reachable === true;

      const spinStart = performance.now();
      try {
        await session.callHandler('spin', null);
      } catch (error) {
        spinMs = performance.now() - spinStart;
        spinReasonOk = error?.details?.reason === 'blocked';
      }
      if (!spinReasonOk) {
        notRun.push({ id: 's07.spin_kill_ms', reason: 'spin rejection did not carry details.reason blocked' });
      }
    } finally {
      await session.stop().catch(() => {});
    }

    const unsupervisedAlive = await measureUnsupervisedSpin(workDir);

    const gate = childPathStatus({ version: '24.15.0', allowed: true });
    const node24Refused = gate.available === false && gate.reason === 'node_too_old';
    const policy = assessNode({ version: '24.15.0' });
    const node24Supported = policy.supported === true;
    const heapCap = defaultsFor({ timeoutMs: 5000, blockMs: 250, disposeMs: 2000 }).heapMb;
    const nodeMajor = Number(String(process.versions.node).split('.')[0]);
    const attemptKinds = KINDS.length;
    const deniedRatio = attemptKinds === 0 ? 0 : denied / attemptKinds;

    const metrics = {
      's07.denied_attempt_ratio': metric(deniedRatio, 'ratio'),
      's07.env_names_visible': metric(envVisible, 'names'),
      's07.allowed_read_paths': metric(readPaths, 'paths'),
      's07.read_grants_that_are_folders': metric(folderGrants, 'paths'),
      's07.node24_path_refused': metric(node24Refused, 'bool'),
      's07.node24_in_process_supported': metric(node24Supported, 'bool'),
      's07.attempt_kinds': metric(attemptKinds, 'kinds'),
      's07.control_allowed_ratio': metric(controlRatio, 'ratio'),
      's07.unsupervised_spin_still_running': metric(unsupervisedAlive, 'bool'),
      's07.node_major': metric(nodeMajor, 'major version'),
      's07.parent_signal_reachable': metric(parentReachable, 'bool'),
      's07.heap_cap_mb': metric(heapCap, 'MB'),
      's07.network_connections_seen_by_server': metric(networkSeen, 'connections'),
    };
    if (spinReasonOk && spinMs !== null) {
      metrics['s07.spin_kill_ms'] = metric(spinMs, 'ms');
    }

    return {
      metrics,
      notRun,
      notesExtras: {
        parentReachable,
        denied,
        attemptKinds,
        controlAllowedCount,
        controlTotal: controlResults.length,
      },
    };
  } finally {
    server.close();
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

async function main() {
  const startedAt = new Date();
  const root = runtimeSource();
  if (root === null) {
    const results = buildResults({
      spike: '07',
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
    console.log(`permission-flags: ${results.mechanical_verdict}`);
    process.exit(2);
  }

  const supervisor = await loadRuntime('child/supervisor.mjs');
  const gateMod = await loadRuntime('child/gate.mjs');
  const policyMod = await loadRuntime('runtime/node-policy.mjs');
  if (!supervisor || !gateMod || !policyMod) {
    throw new Error('failed to load runtime modules with RUNTIME_SRC set');
  }
  const { createChildSupervisor, defaultsFor } = supervisor;
  const { childPathStatus } = gateMod;
  const { assessNode } = policyMod;

  const { metrics, notRun, notesExtras } = await measure(
    createChildSupervisor,
    defaultsFor,
    childPathStatus,
    assessNode,
  );
  const notes = [
    `parent_signal_reachable=${notesExtras.parentReachable}`,
    `denied ${notesExtras.denied}/${notesExtras.attemptKinds}; control allowed ${notesExtras.controlAllowedCount}/${notesExtras.controlTotal}`,
  ];
  const results = buildResults({
    spike: '07',
    section,
    metrics,
    notRun,
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes,
  });
  save(results);
  console.log(`permission-flags: ${results.mechanical_verdict}`);
  process.exit(0);
}

const isDirect = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
