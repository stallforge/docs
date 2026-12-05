// UNTESTED DRAFT
import { setTimeout as sleep } from 'node:timers/promises';
import { int, mulberry32, pick, shuffle } from '../lib/rng.mjs';

export const SCHEMA_SQL = [
  'CREATE TABLE entities (id uuid PRIMARY KEY, version bigint NOT NULL DEFAULT 0)',
  `CREATE TABLE outbox (
    id bigserial PRIMARY KEY,
    entity_id uuid NOT NULL,
    entity_version bigint NOT NULL,
    type text NOT NULL,
    payload jsonb NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    txid xid8 NOT NULL DEFAULT pg_current_xact_id(),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (entity_id, entity_version)
  )`,
  `CREATE INDEX outbox_pending_idx ON outbox (status, id) WHERE status = 'pending'`,
  'CREATE INDEX outbox_entity_idx ON outbox (entity_id, entity_version)',
  `CREATE TABLE deliveries (
    delivery_seq bigserial PRIMARY KEY,
    outbox_id bigint NOT NULL,
    entity_id uuid NOT NULL,
    entity_version bigint NOT NULL,
    delivered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    worker int NOT NULL,
    committed_at timestamptz
  )`
];

export async function createSchema(pool, entityCount) {
  for (const statement of SCHEMA_SQL) await pool.query(statement);
  if (entityCount > 0) {
    await pool.query('INSERT INTO entities (id) SELECT gen_random_uuid() FROM generate_series(1, $1::int)', [entityCount]);
  }
}

export async function assertCommitTimestamps(queryable) {
  const result = await queryable.query('SHOW track_commit_timestamp');
  if (result.rows[0].track_commit_timestamp !== 'on') {
    const error = new Error('track_commit_timestamp is off; the lag cannot be measured');
    error.code = 'SPIKE_NO_COMMIT_TS';
    throw error;
  }
}

const SIBLING_RULE = `NOT EXISTS (SELECT 1 FROM outbox p WHERE p.entity_id = o.entity_id AND p.entity_version < o.entity_version AND p.status <> 'done')`;

export function claimSql(variant) {
  const xmin = variant === 'xmin';
  const horizon = xmin ? 'AND o.txid < pg_snapshot_xmin(pg_current_snapshot())' : '';
  const pickOrder = xmin ? 'o.entity_version, o.id' : 'o.id';
  const insertOrder = xmin ? 'entity_version, id' : 'id';
  return `WITH picked AS (
    SELECT o.id, o.entity_id, o.entity_version, pg_xact_commit_timestamp(o.xmin) AS committed_at
    FROM outbox o
    WHERE o.status = 'pending' ${horizon} AND ${SIBLING_RULE}
    ORDER BY ${pickOrder}
    LIMIT $2
    FOR UPDATE OF o SKIP LOCKED
  ), delivered AS (
    INSERT INTO deliveries (outbox_id, entity_id, entity_version, worker, committed_at)
    SELECT id, entity_id, entity_version, $1::int, committed_at FROM picked ORDER BY ${insertOrder}
    RETURNING outbox_id
  )
  UPDATE outbox SET status = 'done' WHERE id IN (SELECT id FROM picked) RETURNING id`;
}

export async function claimBatch(client, variant, workerId, batchSize = 200) {
  await client.query('BEGIN');
  try {
    const result = await client.query(claimSql(variant), [workerId, batchSize]);
    await client.query('COMMIT');
    return result.rowCount;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

export async function countOrderViolations(queryable) {
  const result = await queryable.query(`
    WITH firsts AS (
      SELECT entity_id, entity_version, min(delivery_seq) AS seq FROM deliveries GROUP BY entity_id, entity_version
    )
    SELECT count(DISTINCT a.entity_id)::int AS violations
    FROM firsts a
    JOIN firsts b ON b.entity_id = a.entity_id AND b.entity_version = a.entity_version + 1
    WHERE b.seq < a.seq`);
  return result.rows[0].violations;
}

export async function countSkipped(queryable) {
  const result = await queryable.query(
    'SELECT count(*)::int AS skipped FROM outbox o WHERE NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.outbox_id = o.id)'
  );
  return result.rows[0].skipped;
}

export async function countCommitted(queryable) {
  return (await queryable.query('SELECT count(*)::int AS n FROM outbox')).rows[0].n;
}

export async function lagP95(queryable, stoppedAt) {
  const result = await queryable.query(
    `SELECT count(*)::int AS n,
            percentile_disc(0.95) WITHIN GROUP (ORDER BY extract(epoch FROM (delivered_at - committed_at)) * 1000) AS p95
     FROM deliveries WHERE delivered_at < $1 AND committed_at IS NOT NULL`,
    [stoppedAt]
  );
  return { n: result.rows[0].n, p95: result.rows[0].p95 === null ? null : Number(result.rows[0].p95) };
}

function pickEntities(rng, ids, hotIds, minEntities, maxEntities) {
  const wanted = int(rng, minEntities, maxEntities);
  const chosen = new Set();
  while (chosen.size < wanted) {
    chosen.add(rng() < 0.3 ? pick(rng, hotIds) : pick(rng, ids));
  }
  return [...chosen].sort();
}

async function writerLoop({ pool, ids, hotIds, rng, state, options }) {
  const client = await pool.connect();
  try {
    while (!state.stop && state.committed < options.target && performance.now() < state.deadline) {
      const chosen = pickEntities(rng, ids, hotIds, options.minEntities, options.maxEntities);
      for (let attempt = 0; attempt < 25; attempt += 1) {
        try {
          await client.query('BEGIN');
          for (const id of chosen) {
            const bumped = await client.query('UPDATE entities SET version = version + 1 WHERE id = $1 RETURNING version', [id]);
            await client.query(`INSERT INTO outbox (entity_id, entity_version, type, payload) VALUES ($1, $2, 'entity.updated', $3)`, [
              id,
              bumped.rows[0].version,
              JSON.stringify({ batch: chosen.length })
            ]);
          }
          await sleep(int(rng, options.sleepMinMs, options.sleepMaxMs));
          await client.query('COMMIT');
          state.committed += chosen.length;
          break;
        } catch (error) {
          await client.query('ROLLBACK').catch(() => {});
          if (error.code === '40P01' || error.code === '40001') {
            state.deadlocks += 1;
            continue;
          }
          throw error;
        }
      }
    }
  } catch (error) {
    state.errors.push(`writer: ${error.code ?? error.name}`);
    state.stop = true;
  } finally {
    client.release();
  }
}

async function naiveLoop({ pool, state, seen }) {
  const client = await pool.connect();
  let last = 0;
  try {
    for (;;) {
      const result = await client.query('SELECT id FROM outbox WHERE id > $1 ORDER BY id LIMIT 500', [last]);
      for (const row of result.rows) seen.add(Number(row.id));
      if (result.rows.length > 0) last = Number(result.rows[result.rows.length - 1].id);
      if (result.rows.length < 500) {
        if (state.naiveStop) break;
        await sleep(20);
      }
    }
  } catch (error) {
    state.errors.push(`naive reader: ${error.code ?? error.name}`);
  } finally {
    client.release();
  }
}

async function dispatcherLoop({ pool, state, workerId, variant, batchSize }) {
  const client = await pool.connect();
  try {
    while (!state.dispatcherStop) {
      try {
        const delivered = await claimBatch(client, variant, workerId, batchSize);
        if (delivered === 0) await sleep(10);
      } catch (error) {
        if (error.code === '40P01' || error.code === '40001') continue;
        throw error;
      }
    }
  } catch (error) {
    state.errors.push(`dispatcher: ${error.code ?? error.name}`);
    state.dispatcherStop = true;
  } finally {
    client.release();
  }
}

async function countNaiveSkips(pool, seen) {
  let last = 0;
  let skips = 0;
  for (;;) {
    const result = await pool.query('SELECT id FROM outbox WHERE id > $1 ORDER BY id LIMIT 50000', [last]);
    for (const row of result.rows) {
      if (!seen.has(Number(row.id))) skips += 1;
    }
    if (result.rows.length < 50000) break;
    last = Number(result.rows[result.rows.length - 1].id);
  }
  return skips;
}

export async function runExperiment({
  pool,
  variant = 'claim_by_status',
  writers = 50,
  target = 1000000,
  entityIds,
  minEntities = 5,
  maxEntities = 40,
  sleepMinMs = 1,
  sleepMaxMs = 500,
  dispatchers = 4,
  batchSize = 200,
  drainMaxSeconds = 120,
  maxMinutes = 60,
  seed = 1,
  log = () => {}
}) {
  const state = {
    committed: 0,
    deadlocks: 0,
    stop: false,
    dispatcherStop: false,
    naiveStop: false,
    deadline: performance.now() + maxMinutes * 60000,
    errors: []
  };
  const hotIds = shuffle(mulberry32(seed), entityIds).slice(0, Math.max(1, Math.floor(entityIds.length * 0.05)));
  const options = { target, minEntities, maxEntities, sleepMinMs, sleepMaxMs };
  const seen = new Set();

  const naive = naiveLoop({ pool, state, seen });
  const dispatcherLoops = Array.from({ length: dispatchers }, (_, index) =>
    dispatcherLoop({ pool, state, workerId: index + 1, variant, batchSize })
  );
  const started = performance.now();
  const writerLoops = Array.from({ length: writers }, (_, index) =>
    writerLoop({ pool, ids: entityIds, hotIds, rng: mulberry32(seed + 1 + index), state, options })
  );
  const progress = setInterval(() => log(`committed ${state.committed} events`), 30000);
  await Promise.all(writerLoops);
  clearInterval(progress);
  const writersSeconds = (performance.now() - started) / 1000;
  const stoppedAt = (await pool.query('SELECT clock_timestamp() AS t')).rows[0].t;

  const drainStarted = performance.now();
  let drained = false;
  while (!state.dispatcherStop) {
    const pending = (await pool.query(`SELECT count(*)::int AS n FROM outbox WHERE status = 'pending'`)).rows[0].n;
    if (pending === 0) {
      drained = true;
      break;
    }
    if ((performance.now() - drainStarted) / 1000 > drainMaxSeconds) break;
    await sleep(200);
  }
  const drainSeconds = (performance.now() - drainStarted) / 1000;
  state.dispatcherStop = true;
  await Promise.all(dispatcherLoops);
  state.naiveStop = true;
  await naive;
  if (state.errors.length > 0) throw new Error(`experiment failed: ${state.errors.join(', ')}`);

  const lag = await lagP95(pool, stoppedAt);
  return {
    skipped_events: await countSkipped(pool),
    entity_order_violations: await countOrderViolations(pool),
    dispatcher_lag_p95_ms: lag.p95,
    lag_samples: lag.n,
    events_committed: await countCommitted(pool),
    writers,
    naive_cursor_skips: await countNaiveSkips(pool, seen),
    dispatcher_variant: variant === 'xmin' ? 'xmin_horizon' : 'claim_by_status',
    events_per_second: state.committed / writersSeconds,
    drain_seconds: drainSeconds,
    drained,
    deadlocks: state.deadlocks
  };
}