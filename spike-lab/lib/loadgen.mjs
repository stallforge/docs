// UNTESTED DRAFT
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { setImmediate as yieldNow, setTimeout as sleep } from 'node:timers/promises';
import { mulberry32 } from './rng.mjs';
import { summarize } from './stats.mjs';

const MAX_RETRY_WAIT_MS = 60_000;

function round(value) {
  return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : value;
}

function retryDelayMs(headerValue, fallbackMs) {
  if (headerValue === null || headerValue === undefined || headerValue === '') return fallbackMs;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_RETRY_WAIT_MS);
  const date = Date.parse(headerValue);
  if (Number.isFinite(date)) return Math.min(Math.max(0, date - Date.now()), MAX_RETRY_WAIT_MS);
  return fallbackMs;
}

async function sendOne(context, index, kind, scheduledMs, t0) {
  const isWrite = kind === 'write';
  const maxAttempts = isWrite ? Math.max(1, context.maxAttempts) : 1;
  const headers = { accept: 'application/json' };
  let body;
  if (isWrite) {
    headers['content-type'] = 'application/json';
    headers[context.idempotencyHeader] = `${context.runTag}-${index}`;
    body = context.writeBodyText;
  }

  const began = performance.now();
  let attempts = 0;
  let retries = 0;
  let status = null;
  let error = null;

  for (;;) {
    attempts += 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), context.timeoutMs);
    try {
      const response = await fetch(isWrite ? context.writeUrl : context.readUrl, {
        method: isWrite ? 'POST' : 'GET',
        headers,
        body,
        signal: controller.signal
      });
      await response.arrayBuffer();
      clearTimeout(timer);
      status = response.status;
      if (isWrite && status === 503 && attempts < maxAttempts) {
        retries += 1;
        await sleep(retryDelayMs(response.headers.get('retry-after'), context.retryDefaultMs));
        continue;
      }
      break;
    } catch (caught) {
      clearTimeout(timer);
      status = null;
      error = caught && caught.name === 'AbortError' ? 'timeout' : (caught?.cause?.code ?? caught?.name ?? 'error');
      break;
    }
  }

  return {
    i: index,
    kind,
    scheduled_ms: round(scheduledMs),
    start_ms: round(began - t0),
    lag_ms: round(began - t0 - scheduledMs),
    latency_ms: round(performance.now() - began),
    status,
    attempts,
    retries,
    error
  };
}

function summarizeRun(options, outcomes, intervalMs, firstStart, lastStart) {
  const reads = outcomes.filter((outcome) => outcome.kind === 'read');
  const writes = outcomes.filter((outcome) => outcome.kind === 'write');
  const elapsedSeconds = (lastStart - firstStart) / 1000 + intervalMs / 1000;
  const achievedRps = outcomes.length / elapsedSeconds;
  const statusCounts = {};
  for (const outcome of outcomes) {
    const key = outcome.status === null ? `error:${outcome.error}` : String(outcome.status);
    statusCounts[key] = (statusCounts[key] ?? 0) + 1;
  }
  const latencies = (list) =>
    summarize(list.filter((outcome) => outcome.status !== null).map((outcome) => outcome.latency_ms));
  const rounded = (stats) => Object.fromEntries(Object.entries(stats).map(([key, value]) => [key, round(value)]));
  return {
    requested_rps: options.rps,
    seconds: options.seconds,
    planned: outcomes.length,
    sent: outcomes.length,
    elapsed_seconds: round(elapsedSeconds),
    achieved_rps: round(achievedRps),
    achieved_pct: round((100 * achievedRps) / options.rps),
    reads: reads.length,
    writes: writes.length,
    status_counts: statusCounts,
    failed_reads: reads.filter((outcome) => outcome.status === null || outcome.status >= 400).length,
    failed_writes: writes.filter((outcome) => outcome.status === null || outcome.status >= 400).length,
    write_retries_after_503: writes.reduce((total, outcome) => total + outcome.retries, 0),
    read_latency_ms: rounded(latencies(reads)),
    write_latency_ms: rounded(latencies(writes))
  };
}

export async function runLoad(options) {
  const settings = {
    readRatio: 0.7,
    readPath: '/items/1',
    writePath: '/orders',
    writeBody: {},
    maxAttempts: 3,
    timeoutMs: 5000,
    retryDefaultMs: 100,
    seed: 1,
    idempotencyHeader: 'idempotency-key',
    ...options
  };
  if (typeof settings.url !== 'string' || settings.url === '') throw new Error('url is required');
  if (!(settings.rps > 0)) throw new Error('rps must be greater than zero');
  if (!(settings.seconds > 0)) throw new Error('seconds must be greater than zero');

  const base = new URL(settings.url);
  const context = {
    readUrl: new URL(settings.readPath, base).toString(),
    writeUrl: new URL(settings.writePath, base).toString(),
    writeBodyText: JSON.stringify(settings.writeBody),
    maxAttempts: settings.maxAttempts,
    timeoutMs: settings.timeoutMs,
    retryDefaultMs: settings.retryDefaultMs,
    idempotencyHeader: settings.idempotencyHeader,
    runTag: randomBytes(4).toString('hex')
  };

  const total = Math.max(1, Math.round(settings.rps * settings.seconds));
  const intervalMs = 1000 / settings.rps;
  const rng = mulberry32(settings.seed);
  const outcomes = new Array(total);
  const pending = [];
  const t0 = performance.now();
  let firstStart = t0;
  let lastStart = t0;
  let catchUp = 0;

  for (let i = 0; i < total; i += 1) {
    const due = t0 + i * intervalMs;
    const now = performance.now();
    if (now < due) {
      catchUp = 0;
      await sleep(due - now);
    } else {
      catchUp += 1;
      if (catchUp % 25 === 0) await yieldNow();
    }
    const startedAt = performance.now();
    if (i === 0) firstStart = startedAt;
    lastStart = startedAt;
    const kind = rng() < settings.readRatio ? 'read' : 'write';
    const index = i;
    pending.push(
      sendOne(context, index, kind, index * intervalMs, t0).then((outcome) => {
        outcomes[index] = outcome;
      })
    );
  }
  await Promise.all(pending);

  return { outcomes, summary: summarizeRun(settings, outcomes, intervalMs, firstStart, lastStart) };
}

async function main() {
  const { values } = parseArgs({
    options: {
      url: { type: 'string' },
      rps: { type: 'string', default: '200' },
      seconds: { type: 'string', default: '10' },
      'read-ratio': { type: 'string', default: '0.7' },
      'read-path': { type: 'string', default: '/items/1' },
      'write-path': { type: 'string', default: '/orders' },
      'max-attempts': { type: 'string', default: '3' },
      'timeout-ms': { type: 'string', default: '5000' },
      seed: { type: 'string', default: '1' },
      out: { type: 'string' }
    }
  });
  if (!values.url) {
    console.error('loadgen: --url is required');
    process.exit(1);
  }
  const { outcomes, summary } = await runLoad({
    url: values.url,
    rps: Number(values.rps),
    seconds: Number(values.seconds),
    readRatio: Number(values['read-ratio']),
    readPath: values['read-path'],
    writePath: values['write-path'],
    maxAttempts: Number(values['max-attempts']),
    timeoutMs: Number(values['timeout-ms']),
    seed: Number(values.seed)
  });
  if (values.out) {
    writeFileSync(values.out, `${outcomes.map((outcome) => JSON.stringify(outcome)).join('\n')}\n`);
  }
  console.log(JSON.stringify(summary));
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(`loadgen: ${error.message}`);
    process.exit(1);
  });
}
