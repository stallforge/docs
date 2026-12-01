// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import {
  assertScratchName,
  createScratchDb,
  dropScratchDb,
  isPgAvailable,
  parsePgEnv,
  resolvePgUrl
} from './pgtest.mjs';

const SCHEME = 'postgres' + 'ql://';
const fakeUrl = (host, port = 1, database = 'postgres') => `${SCHEME}tester:secretvalue@${host}:${port}/${database}`;

const liveUrl = resolvePgUrl();
const live = liveUrl ? await isPgAvailable(liveUrl) : false;
const skipLive = live ? false : 'NOT RUN: no PostgreSQL reachable (run infra/pg-up.sh); this is skipped, not passed';
if (!live) console.log('NOT RUN: no PostgreSQL reachable; the database tests below are skipped, not passed');

test('assertScratchName accepts only names that start with spike_', () => {
  assert.doesNotThrow(() => assertScratchName('spike_unit_0123456789'));
  for (const bad of ['postgres', 'template1', 'prod_db', 'Spike_x', 'spike_', 'spike_UP', 'spike-x', 'xspike_x', '', null, undefined]) {
    assert.throws(() => assertScratchName(bad), /spike_/);
  }
});

test('drop refuses a name without the prefix before any connection is made', async () => {
  await assert.rejects(() => dropScratchDb('postgres', { url: fakeUrl('127.0.0.1') }), /spike_/);
});

test('create and drop refuse a non-loopback host unless allowed, without naming it', async () => {
  const remote = fakeUrl('db.example.test');
  await assert.rejects(
    () => createScratchDb('x', { url: remote }),
    (error) => {
      assert.match(error.message, /loopback/);
      assert.ok(!/example|secretvalue|tester/.test(error.message));
      return true;
    }
  );
  await assert.rejects(() => dropScratchDb('spike_x_1', { url: remote }), /loopback/);
});

test('errors never contain the connection string, the host or the password', async () => {
  await assert.rejects(
    () => createScratchDb('leak', { url: fakeUrl('127.0.0.1', 1) }),
    (error) => {
      assert.ok(!/secretvalue|127\.0\.0\.1|tester/.test(error.message));
      return true;
    }
  );
  assert.equal(await isPgAvailable(fakeUrl('127.0.0.1', 1)), false);
});

test('a missing setting gives an error with the not-run code', async () => {
  await assert.rejects(
    () => createScratchDb('x', { url: null }),
    (error) => error.code === 'SPIKE_NO_PG'
  );
});

test('parsePgEnv reads KEY=VALUE lines and ignores the rest', () => {
  const parsed = parsePgEnv('# comment\nA=1\nB=two words\n\nnot a pair\n');
  assert.deepEqual(parsed, { A: '1', B: 'two words' });
});

test('resolvePgUrl prefers the environment variable, then the file, then null', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgtest-'));
  const file = path.join(dir, 'pg.env');
  const fromFile = fakeUrl('127.0.0.1', 2);
  const fromEnv = fakeUrl('127.0.0.1', 3);
  fs.writeFileSync(file, `POSTGRES_PASSWORD=x\nSPIKE_PG_URL=${fromFile}\n`);
  assert.equal(resolvePgUrl({ env: { SPIKE_PG_URL: fromEnv }, envFile: file }), fromEnv);
  assert.equal(resolvePgUrl({ env: {}, envFile: file }), fromFile);
  assert.equal(resolvePgUrl({ env: {}, envFile: path.join(dir, 'missing.env') }), null);
});

test('creates a scratch database, uses it and drops it', { skip: skipLive }, async () => {
  const scratch = await createScratchDb('unit', { url: liveUrl });
  assert.match(scratch.name, /^spike_unit_[0-9a-f]{10}$/);
  const client = new pg.Client({ connectionString: scratch.url });
  await client.connect();
  const current = await client.query('select current_database() as name');
  assert.equal(current.rows[0].name, scratch.name);
  await client.end();
  await scratch.drop();
  const admin = new pg.Client({ connectionString: liveUrl });
  await admin.connect();
  const gone = await admin.query('select 1 from pg_database where datname = $1', [scratch.name]);
  await admin.end();
  assert.equal(gone.rowCount, 0);
});

test('drop refuses non-spike names even when the server is reachable', { skip: skipLive }, async () => {
  await assert.rejects(() => dropScratchDb('postgres', { url: liveUrl }), /spike_/);
  await assert.rejects(() => dropScratchDb('template1', { url: liveUrl }), /spike_/);
});
