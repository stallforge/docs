// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { isPgAvailable, resolvePgUrl } from '../lib/pgtest.mjs';
import { detectPooler } from './detect-pooler.mjs';
import { runLocalControl } from './pgbouncer.mjs';

const available = await isPgAvailable();
const skip = available ? false : 'NOT RUN: no PostgreSQL reachable';

test('the local PostgreSQL is classified direct', { skip }, async () => {
  const result = await detectPooler(resolvePgUrl(), { tls: false });
  assert.equal(result.verdict, 'direct');
  assert.equal(result.signals.distinctClientBackends, 5);
});

test('PgBouncer in transaction mode in front of it is classified pooled', { skip }, async (t) => {
  const control = await runLocalControl();
  if (!control.ran) {
    t.skip(`NOT RUN: ${control.reason}`);
    return;
  }
  assert.equal(control.directVerdict, 'direct');
  assert.equal(control.pooledVerdict, 'pooled');
  assert.equal(control.detected, true);
});