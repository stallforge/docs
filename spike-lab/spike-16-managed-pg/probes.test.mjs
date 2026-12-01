// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPool, isPgAvailable, resolvePgUrl } from '../lib/pgtest.mjs';
import { EXTENSIONS, probeProvider, readProviders, runExtensionProbe, runLockProbe, runRoleProbe, sanitizeLabel } from './probes.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'NOT RUN: no PostgreSQL reachable';

test('provider variables: all six are required and the label is sanitised', () => {
  const none = readProviders({});
  assert.equal(none.providers.length, 0);
  assert.equal(none.missing.length, 6);
  const full = readProviders({
    SPIKE16_A_LABEL: 'alpha',
    SPIKE16_A_DIRECT_URL: 'x',
    SPIKE16_A_POOLED_URL: 'y',
    SPIKE16_B_LABEL: 'https://leak.example',
    SPIKE16_B_DIRECT_URL: 'x',
    SPIKE16_B_POOLED_URL: 'y'
  });
  assert.deepEqual(full.missing, []);
  assert.equal(full.providers[0].label, 'alpha');
  assert.equal(full.providers[1].label, 'provider-B');
  assert.equal(sanitizeLabel('ok name', 'A'), 'ok name');
});

test('the transaction-scoped lock keeps two migrators apart and the session lock excludes on a direct connection', { skip }, async () => {
  const url = resolvePgUrl();
  const transaction = await runLockProbe({ directUrl: url, pooledUrl: url, tls: false, mode: 'transaction', holdMs: 400 });
  assert.equal(transaction.completed, true);
  assert.equal(transaction.holds, true);
  const session = await runLockProbe({ directUrl: url, pooledUrl: url, tls: false, mode: 'session', holdMs: 400 });
  assert.equal(session.holds, true);
});

test('the role probe proves the runtime role cannot create or drop and cleans up', { skip }, async () => {
  const result = await runRoleProbe({ directUrl: resolvePgUrl(), tls: false });
  assert.equal(result.ownerCreated, true);
  assert.equal(result.runtimeCreated, true);
  assert.equal(result.runtimeReadWrite, true);
  assert.equal(result.runtimeCannotCreate, true);
  assert.equal(result.runtimeCannotDrop, true);
  assert.equal(result.ok, true);
  assert.equal(result.cleanedUp, true);
});

test('everything created is dropped even after a forced failure', { skip }, async () => {
  const result = await runRoleProbe({
    directUrl: resolvePgUrl(),
    tls: false,
    onStep: async (name) => {
      if (name === 'owner_created') throw Object.assign(new Error('forced'), { code: 'FORCED' });
    }
  });
  assert.equal(result.ok, false);
  assert.equal(result.ownerCreated, true);
  assert.equal(result.sqlstate, 'FORCED');
  assert.equal(result.cleanedUp, true);
  const pool = createPool(resolvePgUrl(), 1);
  try {
    const left = await pool.query(`SELECT count(*)::int AS n FROM pg_roles WHERE rolname LIKE 'spk16\\_own\\_%' OR rolname LIKE 'spk16\\_rt\\_%'`);
    assert.equal(left.rows[0].n, 0);
  } finally {
    await pool.end();
  }
});

test('the extension probe records availability for five extensions and the uuidv7 check', { skip }, async () => {
  const result = await runExtensionProbe({ directUrl: resolvePgUrl(), tls: false });
  assert.equal(result.recorded, true);
  assert.deepEqual(Object.keys(result.table).sort(), [...EXTENSIONS].sort());
  assert.equal(typeof result.uuidv7, 'boolean');
});

test('a provider record never holds a URL, host name or user name', { skip }, async () => {
  const url = resolvePgUrl();
  const parsed = new URL(url);
  const record = await probeProvider({ key: 'A', label: 'local', directUrl: url, pooledUrl: url, tls: false, holdMs: 300 });
  const text = JSON.stringify(record);
  assert.equal(text.includes('://'), false);
  assert.equal(text.includes(parsed.hostname), false);
  assert.equal(text.includes(parsed.username), false);
  if (parsed.password) assert.equal(text.includes(parsed.password), false);
  assert.equal(record.reachable, true);
});