// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { createPool, createScratchDb, isPgAvailable } from '../lib/pgtest.mjs';
import {
  assertCommitTimestamps,
  claimBatch,
  countCommitted,
  countOrderViolations,
  countSkipped,
  createSchema,
  runExperiment
} from './outbox.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'NOT RUN: no PostgreSQL reachable';

async function withDatabase(entityCount, fn) {
  const scratch = await createScratchDb('s14test');
  const pool = createPool(scratch.url, 30);
  try {
    await createSchema(pool, entityCount);
    await fn(pool);
  } finally {
    await pool.end().catch(() => {});
    await scratch.drop().catch(() => {});
  }
}

test('the harness refuses to run when commit timestamps are off', async () => {
  const off = { query: async () => ({ rows: [{ track_commit_timestamp: 'off' }] }) };
  await assert.rejects(assertCommitTimestamps(off), { code: 'SPIKE_NO_COMMIT_TS' });
});

test('the order-violation query counts an entity whose later version was delivered first', { skip }, async () => {
  await withDatabase(0, async (pool) => {
    const entity = '00000000-0000-4000-8000-000000000001';
    const other = '00000000-0000-4000-8000-000000000002';
    await pool.query('INSERT INTO deliveries (outbox_id, entity_id, entity_version, worker) VALUES (1, $1, 2, 1), (2, $1, 1, 1), (3, $2, 1, 1), (4, $2, 2, 1)', [entity, other]);
    assert.equal(await countOrderViolations(pool), 1);
    await pool.query('TRUNCATE deliveries RESTART IDENTITY');
    await pool.query('INSERT INTO deliveries (outbox_id, entity_id, entity_version, worker) VALUES (1, $1, 1, 1), (2, $1, 2, 1)', [entity]);
    assert.equal(await countOrderViolations(pool), 0);
  });
});

test('skip detection compares distinct committed ids with delivered ids', { skip }, async () => {
  await withDatabase(0, async (pool) => {
    const ids = [];
    for (const n of [1, 2, 3]) {
      const entity = `00000000-0000-4000-8000-00000000010${n}`;
      const inserted = await pool.query(`INSERT INTO outbox (entity_id, entity_version, type, payload) VALUES ($1, 1, 't', '{}') RETURNING id`, [entity]);
      ids.push({ id: inserted.rows[0].id, entity });
    }
    for (const row of ids.slice(0, 2)) {
      await pool.query('INSERT INTO deliveries (outbox_id, entity_id, entity_version, worker) VALUES ($1, $2, 1, 1)', [row.id, row.entity]);
    }
    await pool.query('INSERT INTO deliveries (outbox_id, entity_id, entity_version, worker) VALUES ($1, $2, 1, 2)', [ids[0].id, ids[0].entity]);
    assert.equal(await countCommitted(pool), 3);
    assert.equal(await countSkipped(pool), 1);
  });
});

test('a row is eligible only when every lower version of its entity is done', { skip }, async () => {
  await withDatabase(0, async (pool) => {
    const entity = '00000000-0000-4000-8000-000000000201';
    for (const version of [1, 2]) {
      await pool.query(`INSERT INTO outbox (entity_id, entity_version, type, payload) VALUES ($1, $2, 't', '{}')`, [entity, version]);
    }
    const client = await pool.connect();
    try {
      assert.equal(await claimBatch(client, 'claim_by_status', 1), 1);
      assert.equal(await claimBatch(client, 'claim_by_status', 1), 1);
      assert.equal(await claimBatch(client, 'claim_by_status', 1), 0);
    } finally {
      client.release();
    }
    const order = await pool.query('SELECT entity_version FROM deliveries ORDER BY delivery_seq');
    assert.deepEqual(order.rows.map((row) => Number(row.entity_version)), [1, 2]);
  });
});

test('lag is measured from the commit timestamp of the inserting transaction', { skip }, async () => {
  await withDatabase(0, async (pool) => {
    await assertCommitTimestamps(pool);
    const writer = await pool.connect();
    const dispatcher = await pool.connect();
    try {
      await writer.query('BEGIN');
      await writer.query(`INSERT INTO outbox (entity_id, entity_version, type, payload) VALUES ('00000000-0000-4000-8000-000000000301', 1, 't', '{}')`);
      await sleep(400);
      await writer.query('COMMIT');
      assert.equal(await claimBatch(dispatcher, 'claim_by_status', 1), 1);
    } finally {
      writer.release();
      dispatcher.release();
    }
    const row = (
      await pool.query(`SELECT extract(epoch FROM (d.delivered_at - d.committed_at)) * 1000 AS lag_ms,
                               extract(epoch FROM (d.delivered_at - o.created_at)) * 1000 AS since_insert_ms
                        FROM deliveries d JOIN outbox o ON o.id = d.outbox_id`)
    ).rows[0];
    assert.ok(Number(row.lag_ms) < 300, `lag from commit was ${row.lag_ms} ms`);
    assert.ok(Number(row.since_insert_ms) > 380, `time since insert was ${row.since_insert_ms} ms`);
  });
});

test('a small run shows the naive reader skipping while the dispatcher skips nothing', { skip }, async () => {
  await withDatabase(300, async (pool) => {
    const entityIds = (await pool.query('SELECT id FROM entities ORDER BY id')).rows.map((row) => row.id);
    const outcome = await runExperiment({
      pool,
      writers: 10,
      target: 2000,
      entityIds,
      minEntities: 3,
      maxEntities: 8,
      sleepMaxMs: 40,
      dispatchers: 2,
      drainMaxSeconds: 30,
      maxMinutes: 3,
      seed: 3
    });
    assert.ok(outcome.events_committed >= 2000);
    assert.ok(outcome.naive_cursor_skips >= 1, 'the naive reader must miss at least one event (validity control)');
    assert.equal(outcome.skipped_events, 0);
    assert.equal(outcome.entity_order_violations, 0);
  });
});