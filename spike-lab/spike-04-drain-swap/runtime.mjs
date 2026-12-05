// UNTESTED DRAFT
import { DatabaseSync } from 'node:sqlite';
import { setImmediate as yieldNow, setTimeout as sleep } from 'node:timers/promises';
import { Hono } from 'hono';
import { createCallWrapper } from './breaker.mjs';
import { createController } from './controller.mjs';
import { FACTORIES } from './plugins.mjs';
import { activeTimeouts, createRegistrar } from './registrar.mjs';

async function sampleTimeoutsMin({ samples = 5, gapMs = 20 } = {}) {
  let min = Number.POSITIVE_INFINITY;
  for (let index = 0; index < samples; index += 1) {
    min = Math.min(min, activeTimeouts());
    if (index + 1 < samples) await sleep(gapMs);
  }
  return min;
}

function resourceKindCounts() {
  return process.getActiveResourcesInfo().reduce((map, kind) => {
    map.set(kind, (map.get(kind) ?? 0) + 1);
    return map;
  }, new Map());
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, idem_key TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS job_runs (job_id TEXT NOT NULL, tick INTEGER NOT NULL, UNIQUE (job_id, tick)) STRICT;
CREATE TABLE IF NOT EXISTS swaps (n INTEGER PRIMARY KEY, ok INTEGER NOT NULL, drain_ms REAL NOT NULL, pause_ms REAL NOT NULL, enabled TEXT NOT NULL, handle_diff INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS plugin_events (id INTEGER PRIMARY KEY AUTOINCREMENT, plugin TEXT NOT NULL, event TEXT NOT NULL, at_ms INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS anomalies (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, detail TEXT NOT NULL) STRICT;
`;

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// The whole runtime without the HTTP listener, so tests can drive it with Request objects.
export function createRuntime({ dbPath, seedItems = 1000, drainTimeoutMs = 10_000 }) {
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  if (db.prepare('SELECT COUNT(*) AS c FROM items').get().c === 0) {
    const insertItem = db.prepare('INSERT INTO items (id, name) VALUES (?, ?)');
    db.exec('BEGIN');
    for (let i = 1; i <= seedItems; i += 1) insertItem.run(i, `item-${i}`);
    db.exec('COMMIT');
  }
  const getItem = db.prepare('SELECT id, name FROM items WHERE id = ?');
  const insertOrder = db.prepare('INSERT OR IGNORE INTO orders (idem_key, created_at) VALUES (?, ?)');
  const insertJob = db.prepare('INSERT INTO job_runs (job_id, tick) VALUES (?, ?)');
  const insertEvent = db.prepare('INSERT INTO plugin_events (plugin, event, at_ms) VALUES (?, ?, ?)');
  const insertAnomaly = db.prepare('INSERT INTO anomalies (kind, detail) VALUES (?, ?)');
  const insertSwap = db.prepare(
    'INSERT INTO swaps (n, ok, drain_ms, pause_ms, enabled, handle_diff) VALUES (?, ?, ?, ?, ?, ?)'
  );

  const state = { target: [], baselineTimeouts: 0, swaps: 0 };
  const instances = new Map();
  const stalls = [];
  const recordEvent = (plugin, event) => insertEvent.run(plugin, event, Date.now());

  const wrapper = createCallWrapper({
    onDisable: (plugin, reason) => {
      plugin.registrar.dispose();
      recordEvent(plugin.name, `disabled:${reason}`);
    }
  });

  // A job run writes (job_id, tick) where tick is the wall-clock second. Two runs in the same
  // second hit the unique constraint and are recorded as a duplicate.
  const ctx = {
    recordEvent,
    recordJobRun(jobId) {
      const tick = Math.round(Date.now() / 1000);
      try {
        insertJob.run(jobId, tick);
      } catch (error) {
        if (/UNIQUE/i.test(String(error?.message))) insertAnomaly.run('duplicate_job_run', `${jobId}:${tick}`);
        else insertAnomaly.run('job_error', String(error?.message).slice(0, 100));
      }
    }
  };

  // Drift watchdog: attributes long stalls to the plugin whose call just ended.
  let last = performance.now();
  const watchdog = setInterval(() => {
    const now = performance.now();
    const drift = now - last - 25;
    last = now;
    if (drift > 50) {
      const recent = wrapper.lastLongCall();
      stalls.push({
        at: Date.now(),
        drift_ms: Math.round(drift),
        suspect: recent && Date.now() - recent.ended_at < 200 ? recent.plugin : null
      });
      if (stalls.length > 100) stalls.shift();
    }
  }, 25);
  watchdog.unref();

  function buildApp(target) {
    const app = new Hono();
    app.get('/healthz', (c) => c.json({ ok: true }));
    app.get('/items/:id', (c) => {
      const row = getItem.get(Number(c.req.param('id')));
      return row ? c.json({ id: row.id, name: row.name }) : c.json({ error: 'not_found' }, 404);
    });
    app.post('/orders', async (c) => {
      const key = c.req.header('idempotency-key');
      if (!key) return c.json({ error: 'idempotency_key_required' }, 400);
      await yieldNow();
      for (const plugin of state.target) wrapper.callPlugin(plugin, 'order.before', { key });
      db.exec('BEGIN');
      try {
        insertOrder.run(key, new Date().toISOString());
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return c.json({ ok: true }, 201);
    });
    for (const plugin of target) {
      if (plugin.state !== 'active') continue;
      for (const route of plugin.registrar.routes) app.on(route.method, route.path, route.handler);
    }
    return app;
  }

  const controller = createController({ initialApp: buildApp([]), drainTimeoutMs });

  function instanceFor(name) {
    let plugin = instances.get(name);
    if (!plugin) {
      const factory = FACTORIES[name];
      if (!factory) throw new Error(`unknown plugin ${name}`);
      const registrar = createRegistrar(name);
      plugin = {
        name,
        state: 'active',
        failures: 0,
        hooks: registrar.hooks,
        registrar,
        disabled_reason: null,
        disabled_at: null
      };
      factory().setup(registrar, ctx);
      instances.set(name, plugin);
    }
    return plugin;
  }

  // Drain-and-swap to the plugin set `names`. Returns the controller result plus the handle difference.
  async function swapTo(names) {
    const previousTarget = state.target;
    let nextTarget = [];
    let handleDiff = 0;
    let vsBaseline = 0;
    let beforeTimeouts = 0;
    let afterTimeouts = 0;
    let kinds = '';
    // Like-with-like under the same load: sample just before the swap starts.
    beforeTimeouts = await sampleTimeoutsMin();
    const result = await controller.swap({
      build: async () => {
        nextTarget = names.map(instanceFor);
        const app = buildApp(nextTarget);
        const warm = await app.fetch(new Request('http://localhost/healthz'));
        await warm.arrayBuffer();
        return app;
      },
      afterFlip: async () => {
        state.target = nextTarget;
        const removed = previousTarget.filter((plugin) => !nextTarget.includes(plugin));
        const oldOwned = removed.reduce((sum, plugin) => sum + plugin.registrar.ownedCount(), 0);
        for (const plugin of removed) {
          plugin.registrar.dispose();
          if (plugin.state !== 'disabled') instances.delete(plugin.name);
        }
        // Sample after dispose + settle, before arming the next set, so registrar-owned
        // timers of the new target are not counted as a leak (after − before).
        await yieldNow();
        await sleep(50);
        afterTimeouts = await sampleTimeoutsMin();
        handleDiff = Math.max(0, afterTimeouts - beforeTimeouts);
        for (const plugin of nextTarget) plugin.registrar.start();
        const owned = nextTarget.reduce((sum, plugin) => sum + plugin.registrar.ownedCount(), 0);
        // Old cold-baseline figure kept as informational only.
        vsBaseline = Math.max(0, (await sampleTimeoutsMin()) - (state.baselineTimeouts + owned));
        if (handleDiff !== 0 || vsBaseline !== 0) {
          kinds = [...resourceKindCounts().entries()].map(([kind, n]) => `${kind}:${n}`).join(',');
          console.log(
            `handle_diff=${handleDiff} before=${beforeTimeouts} after=${afterTimeouts} vs_baseline=${vsBaseline} oldOwned=${oldOwned} kinds=${kinds}`
          );
        }
      }
    });
    state.swaps += 1;
    insertSwap.run(state.swaps, result.ok ? 1 : 0, result.drain_ms, result.pause_ms, names.join(','), handleDiff);
    return {
      ...result,
      n: state.swaps,
      handle_diff: handleDiff,
      vs_baseline: vsBaseline,
      before_timeouts: beforeTimeouts,
      after_timeouts: afterTimeouts,
      kinds,
      enabled: names
    };
  }

  function status() {
    return {
      swaps: state.swaps,
      inflight: controller.state.inflight,
      target: state.target.map((plugin) => plugin.name),
      plugins: [...instances.values()].map((plugin) => ({
        name: plugin.name,
        state: plugin.state,
        disabled_reason: plugin.disabled_reason,
        disabled_at: plugin.disabled_at
      })),
      stalls: stalls.slice(-20)
    };
  }

  async function admin(request, url) {
    if (request.method === 'GET' && url.pathname === '/admin/status') return json(200, status());
    if (request.method === 'POST' && url.pathname === '/admin/swap') {
      let body;
      try {
        body = await request.json();
      } catch {
        return json(400, { error: 'body is not JSON' });
      }
      const names = body?.target;
      if (!Array.isArray(names) || !names.every((name) => name in FACTORIES)) {
        return json(400, { error: 'target must be a list of known plugin names' });
      }
      return json(200, await swapTo(names));
    }
    return json(404, { error: 'not_found' });
  }

  return {
    controller,
    swapTo,
    status,
    async handle(request) {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/admin/')) return admin(request, url);
      return controller.handle(request);
    },
    // Call once the listener is up and before the first swap: later handle counts are compared with it.
    markBaseline() {
      state.baselineTimeouts = activeTimeouts();
    },
    close() {
      clearInterval(watchdog);
      for (const plugin of instances.values()) plugin.registrar.dispose();
      db.close();
    }
  };
}