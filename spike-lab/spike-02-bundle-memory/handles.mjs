// UNTESTED DRAFT
import { EventEmitter } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

export const tick = () => new Promise((resolve) => setImmediate(resolve));

// The shared host objects a bundle attaches to: one emitter and one abort signal.
export function createHostContext() {
  const emitter = new EventEmitter();
  const controller = new AbortController();
  const counters = { abort: 0 };
  const ctx = {
    emitter,
    signal: controller.signal,
    touch() {},
    registerAbort(listener) {
      controller.signal.addEventListener('abort', listener);
      counters.abort += 1;
      let removed = false;
      return () => {
        if (removed) return;
        removed = true;
        controller.signal.removeEventListener('abort', listener);
        counters.abort -= 1;
      };
    }
  };
  return { ctx, emitter, counters };
}

// Active process resources plus the listeners a bundle attached to the shared objects.
export function snapshotHandles(host) {
  return [
    ...process.getActiveResourcesInfo(),
    ...new Array(host.emitter.listenerCount('tick')).fill('emitter-listener'),
    ...new Array(host.counters.abort).fill('abort-listener')
  ];
}

// Counts only additions against the baseline, per resource type.
export function diffHandles(baseline, now) {
  const count = (list) => list.reduce((map, kind) => map.set(kind, (map.get(kind) ?? 0) + 1), new Map());
  const before = count(baseline);
  const after = count(now);
  let extra = 0;
  const kinds = [];
  for (const [kind, total] of after) {
    const added = total - (before.get(kind) ?? 0);
    if (added > 0) {
      extra += added;
      kinds.push(`${kind}:${added}`);
    }
  }
  return { extra, kinds };
}

export async function forceGc(times = 3) {
  if (typeof globalThis.gc !== 'function') throw new Error('run with node --expose-gc');
  for (let i = 0; i < times; i += 1) {
    globalThis.gc();
    await tick();
    await sleep(10);
  }
}