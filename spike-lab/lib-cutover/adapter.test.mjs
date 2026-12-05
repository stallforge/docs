// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import * as adapter from './adapter.mjs';
import { seedStore } from './seed.mjs';

function fresh(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutover-adapter-'));
  const file = path.join(dir, 'system.db');
  const store = adapter.openStore(file, { init: true, ...options });
  seedStore(store, { users: 5, audit: 20, secrets: 2, plugins: 2 });
  return {
    store,
    file,
    cleanup() {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

test('a wrong-typed insert into a STRICT table fails', () => {
  const { store, cleanup } = fresh();
  try {
    assert.throws(() =>
      store.systemWrite((tx) => {
        tx.run('INSERT INTO "rate_limit_counters" ("key", "count", "window_start") VALUES (?, ?, ?)', 'k', 'not-a-number', '2026-01-01T00:00:00.000Z');
      })
    );
  } finally {
    cleanup();
  }
});

test('a foreign-key violation fails and foreign keys are on for every connection', () => {
  const { store, cleanup } = fresh();
  try {
    assert.throws(
      () =>
        store.systemWrite((tx) => {
          tx.run('INSERT INTO "policies" ("id", "role_id", "rule_json", "created_at") VALUES (?, ?, ?, ?)', 'ffffffff-0000-7000-8000-000000000001', 'ffffffff-0000-7000-8000-0000000000aa', '{}', '2026-01-01T00:00:00.000Z');
        }),
      /FOREIGN KEY/i
    );
    const settings = store.connectionSettings();
    assert.equal(settings.main.foreign_keys, 1);
    assert.equal(settings.boot.foreign_keys, 1);
  } finally {
    cleanup();
  }
});

test('a closed gate throws GateClosed, reads still work, and the raw handle is not exported', () => {
  const { store, cleanup } = fresh();
  try {
    store.closeGate();
    assert.throws(() => store.systemWrite(() => {}), { name: 'GateClosed' });
    assert.equal(Number(store.read('SELECT count(*) AS n FROM "users"')[0].n), 5);
    assert.deepEqual(Object.keys(adapter).sort(), ['GateClosed', 'openStore']);
    assert.equal(Object.values(store).some((value) => value instanceof DatabaseSync), false);
    store.openGate();
    store.systemWrite((tx) => {
      tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', 'gate.test', '{}', '2026-01-01T00:00:00.000Z');
    });
  } finally {
    cleanup();
  }
});

test('the boot connection writes only the boot record, and query_only blocks the rest after the swap', () => {
  const { store, cleanup } = fresh();
  try {
    assert.throws(() =>
      store.bootWrite((tx) => {
        tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', 'x', '{}', '2026-01-01T00:00:00.000Z');
      })
    );
    store.setQueryOnly(true);
    assert.throws(() =>
      store.systemWrite((tx) => {
        tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', 'y', '{}', '2026-01-01T00:00:00.000Z');
      })
    );
    store.bootWrite((tx) => {
      tx.run('UPDATE "boot_record" SET "connection_ref" = ? WHERE "id" = 1', 'still-writable');
    });
    assert.equal(store.readBoot().connection_ref, 'still-writable');
  } finally {
    cleanup();
  }
});

test('a store reopened after the swap is read-only except for the boot record', () => {
  const { store, file, cleanup } = fresh();
  try {
    store.bootWrite((tx) => {
      tx.run('UPDATE "boot_record" SET "provider" = ?, "generation" = 2 WHERE "id" = 1', 'postgres');
    });
    store.close();
    const reopened = adapter.openStore(file);
    try {
      assert.equal(reopened.connectionSettings().main.query_only, 1);
      assert.throws(() =>
        reopened.systemWrite((tx) => {
          tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', 'z', '{}', '2026-01-01T00:00:00.000Z');
        })
      );
    } finally {
      reopened.close();
    }
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
});