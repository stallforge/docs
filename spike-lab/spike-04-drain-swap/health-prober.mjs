// UNTESTED DRAFT
// usage: node health-prober.mjs --url <base> --seconds <n> [--interval-ms 100] [--timeout-ms 5000]
// Prints one JSON line: probes, non_200 (any status other than 200, or no answer), errors, max_latency_ms.
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const base = option('--url', null);
const seconds = Number(option('--seconds', '10'));
const intervalMs = Number(option('--interval-ms', '100'));
const timeoutMs = Number(option('--timeout-ms', '5000'));
if (!base || !(seconds > 0)) {
  console.error('usage: node health-prober.mjs --url <base> --seconds <n>');
  process.exit(1);
}
const target = new URL('/healthz', base);
const tally = { probes: 0, non_200: 0, errors: 0, max_latency_ms: 0 };

async function probe() {
  const started = performance.now();
  tally.probes += 1;
  try {
    const response = await fetch(target, { signal: AbortSignal.timeout(timeoutMs) });
    await response.arrayBuffer();
    if (response.status !== 200) tally.non_200 += 1;
  } catch {
    tally.non_200 += 1;
    tally.errors += 1;
  }
  tally.max_latency_ms = Math.max(tally.max_latency_ms, Math.round(performance.now() - started));
}

const pending = [];
const deadline = performance.now() + seconds * 1000;
let next = performance.now();
while (performance.now() < deadline) {
  pending.push(probe());
  next += intervalMs;
  const wait = next - performance.now();
  if (wait > 0) await sleep(wait);
}
await Promise.all(pending);
console.log(JSON.stringify(tally));