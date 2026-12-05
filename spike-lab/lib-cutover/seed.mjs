// UNTESTED DRAFT
// Deterministic seeding. Sizes are parameters; the same seed always gives the same rows.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { int, mulberry32 } from '../lib/rng.mjs';
import { openStore } from './adapter.mjs';

const BASE_MS = Date.UTC(2026, 0, 1);
const iso = (ms) => new Date(ms).toISOString();

function hexDigits(rng, count) {
  let out = '';
  for (let index = 0; index < count; index += 1) out += int(rng, 0, 15).toString(16);
  return out;
}

export function uuidv7(rng, ms) {
  const time = ms.toString(16).padStart(12, '0');
  const variant = '89ab'[int(rng, 0, 3)];
  return `${time.slice(0, 8)}-${time.slice(8, 12)}-7${hexDigits(rng, 3)}-${variant}${hexDigits(rng, 3)}-${hexDigits(rng, 12)}`;
}

function randomBytesFrom(rng, length) {
  return Buffer.from(Array.from({ length }, () => int(rng, 0, 255)));
}

function inChunks(total, size, fn) {
  for (let start = 0; start < total; start += size) fn(start, Math.min(total, start + size));
}

export function seedStore(store, { seed = 1, users = 200, audit = 20000, secrets = 20, plugins = 10, chunk = 5000 } = {}) {
  const rng = mulberry32(seed);
  const id = (offsetMs) => uuidv7(rng, BASE_MS + offsetMs);
  const roleNames = ['admin', 'manager', 'support', 'viewer', 'plugin'];
  const roleIds = roleNames.map((_, index) => id(index));
  const userIds = Array.from({ length: users }, (_, index) => id(1000 + index));
  const sessionIds = Array.from({ length: users }, (_, index) => id(5_000_000 + index));
  const storeIds = Array.from({ length: 4 }, (_, index) => id(9_000 + index));

  store.bootWrite((tx) => {
    tx.run(
      'INSERT INTO "boot_record" ("id", "provider", "connection_ref", "generation", "state", "migration_id", "source_checksum", "target_checksum") VALUES (1, ?, ?, ?, ?, NULL, NULL, NULL)',
      'sqlite',
      'local-file',
      1,
      'active'
    );
  });

  store.systemWrite((tx) => {
    roleIds.forEach((roleId, index) => {
      tx.run('INSERT INTO "roles" ("id", "name", "created_at") VALUES (?, ?, ?)', roleId, roleNames[index], iso(BASE_MS + index));
    });
    for (let index = 0; index < 10; index += 1) {
      tx.run(
        'INSERT INTO "policies" ("id", "role_id", "rule_json", "created_at") VALUES (?, ?, ?, ?)',
        id(100 + index),
        roleIds[index % roleIds.length],
        JSON.stringify({ resource: `resource-${index}`, effect: 'allow', actions: ['read'] }),
        iso(BASE_MS + index)
      );
    }
    for (let index = 0; index < 20; index += 1) {
      tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', `setting.${index}`, JSON.stringify({ v: index }), iso(BASE_MS + index));
    }
    for (let index = 0; index < 3; index += 1) {
      tx.run('INSERT INTO "rate_limit_counters" ("key", "count", "window_start") VALUES (?, ?, ?)', `seed.${index}`, index + 1, iso(BASE_MS + index));
      tx.run(
        'INSERT INTO "lockouts" ("id", "subject", "reason", "locked_at", "until") VALUES (?, ?, ?, ?, ?)',
        id(200 + index),
        `subject-${index}`,
        'too many attempts',
        iso(BASE_MS + index),
        iso(BASE_MS + 60_000 + index)
      );
      tx.run('INSERT INTO "scheduler_ticks" ("id", "job", "ticked_at") VALUES (?, ?, ?)', id(300 + index), 'sweep', iso(BASE_MS + index));
    }
    for (let index = 0; index < secrets; index += 1) {
      tx.run(
        'INSERT INTO "secrets" ("id", "name", "nonce", "ciphertext", "created_at") VALUES (?, ?, ?, ?, ?)',
        id(400 + index),
        `secret.${index}`,
        randomBytesFrom(rng, 12),
        randomBytesFrom(rng, 32),
        iso(BASE_MS + index)
      );
    }
    for (let index = 0; index < plugins; index += 1) {
      tx.run(
        'INSERT INTO "plugin_registry" ("id", "name", "version", "enabled", "manifest_json", "installed_at") VALUES (?, ?, ?, ?, ?, ?)',
        id(500 + index),
        `plugin-${index}`,
        '1.0.0',
        index % 2,
        JSON.stringify({ name: `plugin-${index}`, slots: ['a', 'b'], entry: 'index.mjs' }),
        iso(BASE_MS + index)
      );
    }
  });

  inChunks(users, 1000, (start, end) => {
    store.systemWrite((tx) => {
      for (let index = start; index < end; index += 1) {
        tx.run(
          'INSERT INTO "users" ("id", "email", "display_name", "active", "created_at", "profile_json") VALUES (?, ?, ?, ?, ?, ?)',
          userIds[index],
          `user${index}@example.test`,
          `User ${index}`,
          index % 10 === 0 ? 0 : 1,
          iso(BASE_MS + index * 1000),
          JSON.stringify({ zeta: index, alpha: { y: 2, b: [index, 'x'] }, locale: 'en' })
        );
        tx.run('INSERT INTO "role_assignments" ("user_id", "role_id", "assigned_at") VALUES (?, ?, ?)', userIds[index], roleIds[index % roleIds.length], iso(BASE_MS + index));
        tx.run(
          'INSERT INTO "sessions" ("id", "user_id", "token_hash", "created_at", "last_seen_at", "revoked") VALUES (?, ?, ?, ?, ?, 0)',
          sessionIds[index],
          userIds[index],
          createHash('sha256').update(`token-${seed}-${index}`).digest('hex'),
          iso(BASE_MS + index * 1000),
          iso(BASE_MS + index * 1000 + 500)
        );
      }
    });
  });

  const auditBase = 10_000_000;
  const actions = ['login', 'logout', 'update', 'delete', 'create'];
  inChunks(audit, chunk, (start, end) => {
    store.systemWrite((tx) => {
      for (let index = start; index < end; index += 1) {
        tx.run(
          'INSERT INTO "audit_entries" ("id", "at", "actor", "action", "target", "before_json", "after_json", "store_id") VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          id(auditBase + index),
          iso(BASE_MS + auditBase + index * 37),
          `user-${index % Math.max(1, users)}`,
          actions[index % actions.length],
          `resource/${index % 1000}`,
          index % 3 === 0 ? null : JSON.stringify({ n: index - 1, k: 'v' }),
          JSON.stringify({ n: index, flag: index % 2 === 0 }),
          index % 4 === 0 ? storeIds[index % storeIds.length] : null
        );
      }
    });
  });

  return {
    counts: { users, audit_entries: audit, sessions: users, secrets, plugin_registry: plugins },
    userIds,
    sessionIds
  };
}

export function buildTemplate(file, options = {}) {
  fs.rmSync(file, { force: true });
  fs.rmSync(`${file}-wal`, { force: true });
  fs.rmSync(`${file}-shm`, { force: true });
  const store = openStore(file, { init: true });
  try {
    const seeded = seedStore(store, options);
    store.checkpoint();
    return seeded;
  } finally {
    store.close();
  }
}

export function copyDatabase(from, to) {
  fs.copyFileSync(from, to);
  fs.rmSync(`${to}-wal`, { force: true });
  fs.rmSync(`${to}-shm`, { force: true });
}