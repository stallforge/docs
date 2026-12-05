// UNTESTED DRAFT
import { setTimeout as sleep } from 'node:timers/promises';

// The stable handler, the write gate and the drain-and-swap procedure.
export function createController({ initialApp, drainTimeoutMs = 10_000 }) {
  const gate = { closed: false };
  const state = { app: initialApp, inflight: 0 };

  async function handle(request) {
    if (gate.closed && request.method === 'POST') {
      return new Response(JSON.stringify({ error: 'write_gate_closed' }), {
        status: 503,
        headers: { 'retry-after': '1', 'content-type': 'application/json' }
      });
    }
    state.inflight += 1;
    try {
      return await state.app.fetch(request);
    } finally {
      state.inflight -= 1;
    }
  }

  async function drain() {
    const started = performance.now();
    while (state.inflight > 0) {
      if (performance.now() - started > drainTimeoutMs) return { drained: false, ms: performance.now() - started };
      await sleep(1);
    }
    return { drained: true, ms: performance.now() - started };
  }

  // Closes the write gate, waits for in-flight requests to reach zero (timeout: drainTimeoutMs),
  // builds and warms the next app, flips the reference, runs afterFlip, then reopens the gate.
  async function swap({ build, afterFlip = async () => {} }) {
    gate.closed = true;
    const started = performance.now();
    try {
      const drained = await drain();
      if (!drained.drained) {
        return { ok: false, drained: false, drain_ms: drained.ms, pause_ms: performance.now() - started };
      }
      const next = await build();
      const previous = state.app;
      state.app = next;
      await afterFlip(previous);
      return { ok: true, drained: true, drain_ms: drained.ms, pause_ms: performance.now() - started };
    } finally {
      gate.closed = false;
    }
  }

  return { handle, swap, gate, state };
}