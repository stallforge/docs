// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPool, createScratchDb, isPgAvailable } from '../lib/pgtest.mjs';
import { openStore } from './adapter.mjs';
import { insertSql, pgDdl, tableByName, toPgValue } from './schema.mjs';
import { diffChecksums, pgChecksums, sqliteChecksums } from './serialize.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'NOT RUN: no PostgreSQL reachable';
const TABLES = ['users', 'secrets', 'audit_entries'].map(tableByName);

test('the same logical rows give the same checksum from SQLite and from PostgreSQL', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutover-serialize-'));
  const store = openStore(path.join(dir, 'system.db'), { init: true });
  const scratch = await createScratchDb('serialize');
  const pool = createPool(scratch.url, 2);
  try {
    store.systemWrite((tx) => {
      tx.run('INSERT INTO "users" ("id", "email", "display_name", "active", "created_at", "profile_json") VALUES (?, ?, ?, ?, ?, ?)', '0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeee', 'a@example.test', 'Ann', 1, '2026-02-03T04:05:06.007Z', '{"b":1,"a":{"d":2,"c":[3]}}');
      tx.run('INSERT INTO "users" ("id", "email", "display_name", "active", "created_at", "profile_json") VALUES (?, ?, ?, ?, ?, ?)', '0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeeeef', 'b@example.test', 'Bob', 0, '2026-02-03T04:05:07.000Z', '{"z":null}');
      tx.run('INSERT INTO "secrets" ("id", "name", "nonce", "ciphertext", "created_at") VALUES (?, ?, ?, ?, ?)', '0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeee01', 's', Buffer.from([0, 1, 254, 255]), Buffer.from('deadbeef', 'hex'), '2026-02-03T04:05:06.007Z');
      tx.run('INSERT INTO "audit_entries" ("id", "at", "actor", "action", "target", "before_json", "after_json", "store_id") VALUES (?, ?, ?, ?, ?, NULL, ?, NULL)', '0190aaaa-bbbb-7ccc-8ddd-eeeeeeeeee02', '2026-02-03T04:05:06.999Z', 'x', 'login', 't', '{"k":[1,2,{"y":1,"x":2}]}');
    });
    for (const table of TABLES) {
      await pool.query(pgDdl(table));
      const rows = store.readPage(table.name, null, 100);
      const values = rows.map((row) => table.cols.map((column) => toPgValue(column.type, row[column.name])));
      await pool.query(insertSql(table, values.length), values.flat());
    }
    const left = await sqliteChecksums(store, TABLES);
    const right = await pgChecksums(pool, TABLES);
    assert.deepEqual(diffChecksums(left, right), []);
    await pool.query(`UPDATE "users" SET "display_name" = 'Tampered' WHERE "email" = 'a@example.test'`);
    const tampered = await pgChecksums(pool, TABLES);
    assert.deepEqual(diffChecksums(left, tampered), ['users']);
  } finally {
    store.close();
    await pool.end();
    await scratch.drop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});