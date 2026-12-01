// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHost } from './host-fake.mjs';
import { createDirectTransport } from './transport-direct.mjs';
import { createLoopbackTransport } from './transport-loopback.mjs';

function attached() {
  const host = createHost();
  host.attachPlugin({ manifest: { name: 't', capabilities: [] }, handlers: {}, sdk: null });
  return host;
}

async function script(transport) {
  const inserted = await transport.call('t', 'data.insert', ['notes', { title: 'a', price: '1.50' }]);
  const fetched = await transport.call('t', 'data.get', ['notes', inserted.id]);
  const listed = await transport.call('t', 'data.list', ['notes', { limit: 5 }]);
  return { inserted, fetched, listed };
}

test('direct and loopback transports give deeply equal results', async () => {
  const direct = await script(createDirectTransport(attached()));
  const loopback = await script(createLoopbackTransport(attached()));
  assert.deepEqual(loopback, direct);
});

test('loopback rejects a function argument with a plain error and counts it', async () => {
  const transport = createLoopbackTransport(attached());
  await assert.rejects(
    () => transport.call('t', 'logger.info', ['m', () => 1]),
    (error) => error.code === 'not_plain' && Object.getPrototypeOf(error) === Object.prototype
  );
  assert.equal(transport.stats.rejected, 1);
});

test('loopback turns a host error into a plain code, message and details object', async () => {
  const transport = createLoopbackTransport(attached());
  await assert.rejects(
    () => transport.call('t', 'data.get', ['notes', 'missing']),
    (error) =>
      Object.getPrototypeOf(error) === Object.prototype &&
      error.code === 'not_found' &&
      typeof error.message === 'string' &&
      'details' in error
  );
});

test('loopback rejects a non-plain result from the host', async () => {
  const stub = { invoke: async () => new Date() };
  const transport = createLoopbackTransport(stub);
  await assert.rejects(() => transport.call('t', 'data.get', ['notes', '1']), (error) => error.code === 'not_plain');
});

test('loopback hands the host a copy, not the caller object', async () => {
  const host = attached();
  const transport = createLoopbackTransport(host);
  const row = { title: 'a', nested: { n: 1 } };
  const stored = await transport.call('t', 'data.insert', ['notes', row]);
  row.nested.n = 99;
  const fetched = await transport.call('t', 'data.get', ['notes', stored.id]);
  assert.equal(fetched.nested.n, 1);
});