// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPool, createScratchDb, isPgAvailable } from '../lib/pgtest.mjs';
import { openStore } from './adapter.mjs';
import { CutoverFailed, inspectPgTarget, runCutover } from './cutover.mjs';
import { buildTemplate, copyDatabase } from './seed.mjs';
import { pgChecksums, sqliteChecksums, diffChecksums } from './serialize.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'NOT RUN: no PostgreSQL reachable';
const SMALL = { users: 20, audit: 700, secrets: 3, plugins: 3 };

test('seeding is deterministic for a seed and differs between seeds', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutover-seed-'));
  try {
    const sums = [];
    for (const [name, seed] of [['a', 7], ['b', 7], ['c', 8]]) {
      const file = path.join(dir, `${name}.db`);
      buildTemplate(file, { ...SMALL, seed });
      const store = openStore(file);
      try {
        sums.push((await sqliteChecksums(store)).users.sha256 + (await sqliteChecksums(store)).audit_entries.sha256);
      } finally {
        store.close();
      }
    }
    assert.equal(sums[0], sums[1]);
    assert.notEqual(sums[0], sums[2]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

async function withFixture(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutover-run-'));
  const template = path.join(dir, 'template.db');
  buildTemplate(template, { ...SMALL, seed: 3 });
  const file = path.join(dir, 'system.db');
  copyDatabase(template, file);
  const store = openStore(file);
  const scratch = await createScratchDb('cutovertest');
  const pool = createPool(scratch.url, 4);
  try {
    await fn({ store, pool });
  } finally {
    store.close();
    await pool.end();
    await scratch.drop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('the success path matches every table checksum and swaps authority', { skip }, async () => {
  await withFixture(async ({ store, pool }) => {
    const result = await runCutover({ store, pool, chunkSize: 100 });
    assert.equal(result.generation, 2);
    const source = await sqliteChecksums(store);
    const target = await pgChecksums(pool);
    assert.deepEqual(diffChecksums(source, target), []);
    const boot = store.readBoot();
    assert.equal(boot.provider, 'postgres');
    assert.equal(Number(boot.generation), 2);
    assert.equal(boot.state, 'active');
    const inspected = await inspectPgTarget(pool);
    assert.equal(inspected.marker.state, 'active');
    assert.equal(store.isGateClosed(), false);
    assert.throws(() =>
      store.systemWrite((tx) => {
        tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', 'after.swap', '{}', '2026-01-01T00:00:00.000Z');
      })
    );
    store.bootWrite((tx) => {
      tx.run('UPDATE "boot_record" SET "connection_ref" = ? WHERE "id" = 1', 'managed-target');
    });
  });
});

test('a throwing verify step rolls back with SQLite intact and PostgreSQL empty', { skip }, async () => {
  await withFixture(async ({ store, pool }) => {
    const before = await sqliteChecksums(store);
    await assert.rejects(
      runCutover({
        store,
        pool,
        chunkSize: 100,
        onStep: async (name, phase) => {
          if (name === 'verify' && phase === 'before') throw new Error('injected');
        }
      }),
      (error) => error instanceof CutoverFailed && error.rolledBack === true
    );
    assert.deepEqual(diffChecksums(before, await sqliteChecksums(store)), []);
    const inspected = await inspectPgTarget(pool);
    assert.equal(inspected.markerTable, false);
    assert.deepEqual(inspected.withRows, []);
    assert.equal(store.readBoot().state, 'active');
    assert.equal(store.isGateClosed(), false);
    store.systemWrite((tx) => {
      tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', 'after.rollback', '{}', '2026-01-01T00:00:00.000Z');
    });
  });
});