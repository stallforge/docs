// UNTESTED DRAFT
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { percentile } from './stats.mjs';

const NS_PER_MS = 1e6;

export function createLagMonitor({ maxSamples = 2_000_000 } = {}) {
  let histogram = null;
  let timer = null;
  let running = false;
  let samples = [];
  let driftMax = 0;
  let last = 0;

  function tick() {
    const now = performance.now();
    const drift = Math.max(0, now - last - 1);
    last = now;
    if (drift > driftMax) driftMax = drift;
    if (samples.length < maxSamples) samples.push(drift);
    if (running) {
      timer = setTimeout(tick, 1);
      timer.unref();
    }
  }

  function start() {
    if (running) throw new Error('monitor is already running');
    running = true;
    samples = [];
    driftMax = 0;
    histogram = monitorEventLoopDelay({ resolution: 1 });
    histogram.enable();
    last = performance.now();
    timer = setTimeout(tick, 1);
    timer.unref();
  }

  function stop() {
    if (!running) throw new Error('monitor was not started');
    running = false;
    clearTimeout(timer);
    histogram.disable();
    const histogramMax = Number.isFinite(histogram.max) ? histogram.max / NS_PER_MS : 0;
    const result = {
      max_ms: Math.max(driftMax, histogramMax),
      p50_ms: samples.length > 0 ? percentile(samples, 50) : 0,
      p95_ms: samples.length > 0 ? percentile(samples, 95) : 0,
      p99_ms: samples.length > 0 ? percentile(samples, 99) : 0
    };
    histogram = null;
    return result;
  }

  return { start, stop };
}
