// UNTESTED DRAFT
// Synthetic plugins. setup(registrar, ctx) only declares routes, hooks, jobs and timers.
export function wellBehaved() {
  return {
    name: 'well-behaved',
    setup(registrar, ctx) {
      registrar.addRoute('GET', '/plugin/ping', (c) => c.json({ pong: true }));
      registrar.addJob('tick-job', 1000, () => ctx.recordJobRun('tick-job'));
      registrar.addTimer(3_600_000, () => {});
    }
  };
}

// A hook on the order path that busy-loops for 2,000 ms once.
export function loopBlocker() {
  let fired = false;
  return {
    name: 'loop-blocker',
    setup(registrar, ctx) {
      registrar.addHook('order.before', () => {
        if (fired) return;
        fired = true;
        const end = Date.now() + 2000;
        while (Date.now() < end) {
          // busy loop on purpose
        }
        ctx.recordEvent('loop-blocker', 'block_ended');
      });
    }
  };
}

// A hook that throws synchronously on every call.
export function syncThrower() {
  return {
    name: 'sync-thrower',
    setup(registrar) {
      registrar.addHook('order.before', () => {
        throw new Error('plugin fault');
      });
    }
  };
}

// Negative control for the handle check: creates a raw timer outside the registrar.
// Tracked so unit tests can clear the intentional leak without teaching the runtime to call cleanup.
const openRawTimers = new Set();

export function clearRawTimerLeaks() {
  for (const timer of openRawTimers) clearInterval(timer);
  openRawTimers.clear();
}

export function rawTimerLeaker() {
  let rawTimer = null;
  return {
    name: 'raw-timer',
    setup(registrar) {
      registrar.addRoute('GET', '/raw/ping', (c) => c.json({ pong: true }));
      rawTimer = setInterval(() => {}, 60_000);
      openRawTimers.add(rawTimer);
    },
    cleanup() {
      if (rawTimer !== null) {
        clearInterval(rawTimer);
        openRawTimers.delete(rawTimer);
        rawTimer = null;
      }
    }
  };
}

export const FACTORIES = {
  'well-behaved': wellBehaved,
  'loop-blocker': loopBlocker,
  'sync-thrower': syncThrower,
  'raw-timer': rawTimerLeaker
};