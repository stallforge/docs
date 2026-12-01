// UNTESTED DRAFT
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlugin } from '../lib-sdk/loader.mjs';
import { assertPlain } from '../lib-sdk/plain.mjs';
import { createFixture } from '../lib-sdk/test-fixture.mjs';
import { toPlainError } from '../lib-sdk/transport-loopback.mjs';
import { startFakePay } from './fake-pay/server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.join(here, 'plugin-fake-pay');
const JSON_HEADERS = { 'content-type': 'application/json' };

// A fresh provider, a fresh host and the plugin loaded through the loopback transport.
async function withWorld(fn) {
  const secret = randomBytes(16).toString('hex');
  const fake = await startFakePay({ webhookSecret: secret });
  const fixture = createFixture({ transport: 'loopback' });
  try {
    const loaded = await loadPlugin({ dir: PLUGIN_DIR, ...fixture });
    assert.equal(loaded.state, 'active', loaded.errors.join('; '));
    fixture.host.setSetting('fake-pay', 'apiBase', fake.url);
    fixture.host.setSetting('fake-pay', 'webhookSecret', secret);

    // The core side also talks to the plugin with plain data only.
    const call = async (handler, input) => {
      assertPlain(input);
      try {
        const result = await fixture.host.callHandler('fake-pay', handler, input);
        assertPlain(result);
        return structuredClone(result);
      } catch (error) {
        throw toPlainError(error);
      }
    };
    const relay = async () => {
      const results = [];
      for (const delivery of fake.drainWebhooks()) {
        results.push(await call('handleWebhook', { headers: delivery.headers, rawBody: delivery.rawBody }));
      }
      return results;
    };
    return await fn({ call, relay, fake, fixture });
  } finally {
    await fake.close();
    fixture.auditStore.close();
  }
}

async function newSession(world, { amount = '1000', captureMethod = 'automatic', orderId } = {}) {
  const created = await world.call('createSession', {
    orderId: orderId ?? `order-${randomBytes(3).toString('hex')}`,
    amount,
    currency: 'EUR',
    captureMethod
  });
  return created.sessionId;
}

async function postJson(url, body = {}) {
  const response = await fetch(url, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(body) });
  assert.ok(response.ok, `provider call failed with ${response.status}`);
  return response.json();
}

export const SCENARIOS = [
  {
    id: 'automatic-capture-success',
    run: (world) =>
      withWorld(async (w) => {
        const id = await newSession(w, { amount: '2500' });
        const auth = await w.call('authorize', { sessionId: id, token: 'tok_ok' });
        assert.equal(auth.status, 'captured');
        const hooks = await w.relay();
        assert.deepEqual(hooks.map((hook) => hook.type), ['intent.succeeded']);
        const status = await w.call('getStatus', { sessionId: id });
        assert.equal(status.status, 'captured');
        assert.equal(status.captured, '2500');
      })
  },
  {
    id: 'manual-capture-later',
    run: () =>
      withWorld(async (w) => {
        const id = await newSession(w, { captureMethod: 'manual' });
        const auth = await w.call('authorize', { sessionId: id, token: 'tok_ok' });
        assert.equal(auth.status, 'authorized');
        assert.deepEqual(await w.relay(), []);
        const captured = await w.call('capture', { sessionId: id });
        assert.deepEqual(captured, { status: 'captured', captured: '1000' });
        await w.relay();
        assert.equal((await w.call('getStatus', { sessionId: id })).status, 'captured');
      })
  },
  {
    id: 'requires-action-then-completion',
    run: () =>
      withWorld(async (w) => {
        const id = await newSession(w);
        const auth = await w.call('authorize', { sessionId: id, token: 'tok_3ds' });
        assert.equal(auth.status, 'requires_action');
        assert.ok(auth.redirectUrl.startsWith(w.fake.url));
        await postJson(auth.redirectUrl);
        const done = await w.call('completeAction', { sessionId: id });
        assert.equal(done.status, 'captured');
      })
  },
  {
    id: 'declined-card',
    run: () =>
      withWorld(async (w) => {
        const id = await newSession(w);
        const auth = await w.call('authorize', { sessionId: id, token: 'tok_decline' });
        assert.equal(auth.status, 'declined');
        assert.equal(auth.code, 'card_declined');
        assert.equal((await w.call('getStatus', { sessionId: id })).status, 'declined');
      })
  },
  {
    id: 'webhook-before-browser-return',
    run: () =>
      withWorld(async (w) => {
        const id = await newSession(w);
        const auth = await w.call('authorize', { sessionId: id, token: 'tok_3ds' });
        assert.equal(auth.status, 'requires_action');
        const first = await w.relay();
        assert.deepEqual(first.map((hook) => hook.type), ['intent.requires_action']);
        await postJson(auth.redirectUrl);
        const second = await w.relay();
        assert.deepEqual(second.map((hook) => hook.type), ['intent.succeeded']);
        assert.equal((await w.call('getStatus', { sessionId: id })).status, 'captured');
        const done = await w.call('completeAction', { sessionId: id });
        assert.equal(done.status, 'captured');
        const changes = w.fixture.host.emitted.filter(
          (event) => event.name === 'payment.status_changed' && event.payload.status === 'captured'
        );
        assert.equal(changes.length, 1);
      })
  },
  {
    id: 'duplicate-webhook',
    run: () =>
      withWorld(async (w) => {
        w.fake.setOptions({ duplicateWebhooks: true });
        const id = await newSession(w);
        await w.call('authorize', { sessionId: id, token: 'tok_ok' });
        const hooks = await w.relay();
        assert.deepEqual(hooks.map((hook) => hook.duplicate), [false, true]);
        const status = await w.call('getStatus', { sessionId: id });
        assert.equal(status.captured, '1000');
      })
  },
  {
    id: 'two-partial-refunds-up-to-the-cap',
    run: () =>
      withWorld(async (w) => {
        const id = await newSession(w);
        await w.call('authorize', { sessionId: id, token: 'tok_ok' });
        const first = await w.call('refund', { sessionId: id, amount: '400', refundKey: 'refund-1' });
        assert.deepEqual(first, { status: 'partially_refunded', refunded: '400' });
        const second = await w.call('refund', { sessionId: id, amount: '600', refundKey: 'refund-2' });
        assert.deepEqual(second, { status: 'refunded', refunded: '1000' });
        await w.relay();
        const status = await w.call('getStatus', { sessionId: id });
        assert.equal(status.refundStatus, 'refunded');
      })
  },
  {
    id: 'over-refund-rejected',
    run: () =>
      withWorld(async (w) => {
        const id = await newSession(w);
        await w.call('authorize', { sessionId: id, token: 'tok_ok' });
        await assert.rejects(
          () => w.call('refund', { sessionId: id, amount: '1001', refundKey: 'too-much' }),
          (error) => error.code === 'refund_rejected'
        );
        const status = await w.call('getStatus', { sessionId: id });
        assert.equal(status.refunded, '0');
        const once = await w.call('refund', { sessionId: id, amount: '300', refundKey: 'same-key' });
        const again = await w.call('refund', { sessionId: id, amount: '300', refundKey: 'same-key' });
        assert.deepEqual(again, once);
        assert.equal(again.refunded, '300');
      })
  },
  {
    id: 'dispute-event-recorded',
    run: () =>
      withWorld(async (w) => {
        const id = await newSession(w);
        await w.call('authorize', { sessionId: id, token: 'tok_ok' });
        await w.relay();
        await postJson(`${w.fake.url}/v1/intents/${id}/dispute`);
        const hooks = await w.relay();
        assert.deepEqual(hooks.map((hook) => hook.type), ['dispute.created']);
        assert.equal((await w.call('getStatus', { sessionId: id })).disputed, true);
      })
  },
  {
    id: 'session-creation-is-idempotent',
    run: () =>
      withWorld(async (w) => {
        const first = await newSession(w, { orderId: 'order-fixed' });
        const second = await newSession(w, { orderId: 'order-fixed' });
        assert.equal(first, second);
      })
  },
  {
    id: 'tampered-webhook-rejected',
    run: () =>
      withWorld(async (w) => {
        const id = await newSession(w);
        await w.call('authorize', { sessionId: id, token: 'tok_ok' });
        const [delivery] = w.fake.drainWebhooks();
        await assert.rejects(
          () => w.call('handleWebhook', { headers: delivery.headers, rawBody: `${delivery.rawBody} ` }),
          (error) => error.code === 'invalid_signature'
        );
      })
  }
];

export async function runScenarios() {
  const outcomes = [];
  for (const scenario of SCENARIOS) {
    try {
      await scenario.run();
      outcomes.push({ id: scenario.id, ok: true, error: null });
    } catch (error) {
      outcomes.push({ id: scenario.id, ok: false, error: String(error?.message ?? error).slice(0, 200) });
    }
  }
  return outcomes;
}