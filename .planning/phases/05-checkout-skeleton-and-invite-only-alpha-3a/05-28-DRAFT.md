# Draft code for plan 05-28 (pending orders, payment_event, inventory extend_hold)

**UNTESTED DRAFT.** Nothing here was run, type-checked or linted. `plugins/inventory`, `plugins/orders` and the host `states`, `slots` and `plugins` areas do not exist at the `active-dev` HEAD I read. Calls into them follow the earlier plans' text and are marked ASSUMED. This draft builds on the helpers drafted in `05-27-DRAFT.md` (`applyOrderChange`, `withFreshOrder`, `placementStates`, `listAll`, `fail`, the memory SDK test helper). Read that file first.

## 1. Behavior list

Inventory (`plugins/inventory/test/inventory.test.ts`, new `describe` block)

- `extend_hold({ attempt_id, kind: "pending" })` sets `expires_at` of every held reservation of the attempt to now plus the pending hold setting (259200 seconds by default) and marks it with the hold kind.
- A second call, even with a later clock, changes nothing and reports the same expiry.
- Reservations that are `committed` or `released` are left alone.
- An unknown attempt id is `not_found`.
- A hold is never shortened.
- A kind other than `checkout` or `pending`, or a missing attempt id, is `bad_input`.

Orders (`plugins/orders/test/payments.test.ts`, new `describe` blocks; one case for `checkout.test.ts`)

- An authorize answer of `pending` plans: order `pending`, payment `not_paid`, an `authorization` ledger row with status `pending`, an extended hold, no capture.
- An answer of `authorized` or `captured` plans an open order and no extended hold; anything else is `conflict`.
- Checkout calls inventory `extend_hold` with kind `pending` for the attempt.
- `captureAfterPlacement` on a pending order calls no provider.
- `payment_event` with `authorized` opens a pending order (order `open`, payment `authorized`, ledger row `succeeded`) and commits the hold.
- `payment_event` with `captured` opens it with payment `captured` and a `capture` ledger row.
- `payment_event` with `failed` cancels it (order `canceled`, payment `failed`, row `failed`) and releases the hold.
- A repeated event of any kind changes no row (counts, versions, change seq unchanged).
- Two identical events at once apply once.
- An unknown `provider_ref` is `not_found`; a bad status is `bad_input`.
- A `failed` event for an order that is not pending changes nothing.

## 2. Failing tests first

### plugins/inventory/test/inventory.test.ts

Append this block. It needs the memory SDK helper from the orders drafts. Copy `plugins/orders/test/support/memory-sdk.ts` to `plugins/inventory/test/support/memory-sdk.ts` unchanged (it reads the manifest it is given, so nothing in it names orders). The `reservations` table and its columns `attempt_id`, `state`, `expires_at` are ASSUMED to match what the stock work declared; `hold_kind` is the one new nullable text column.

```ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { extendHold } from '../src/index.ts';
import { memorySdk } from './support/memory-sdk.ts';

const inventoryManifest = JSON.parse(readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'));
const NOW = '2030-01-01T00:00:00.000Z';
const plus = (iso: string, seconds: number) => new Date(Date.parse(iso) + seconds * 1000).toISOString();
const rejectsCode = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: { code?: string }) => error.code === code);

const harness = (settings: Record<string, number> = {}) =>
  memorySdk({ plugin: 'inventory', manifests: [inventoryManifest], settings });
const hold = (h: ReturnType<typeof harness>, overrides: Record<string, unknown> = {}) =>
  h.seed('reservations', { attempt_id: 'a1', state: 'held', expires_at: plus(NOW, 900), ...overrides });

describe('extend_hold', () => {
  test('pending extends every held reservation by the pending hold length', async () => {
    const h = harness();
    await hold(h);
    await hold(h);
    const result = await extendHold(h.sdk, { attempt_id: 'a1', kind: 'pending', now: NOW });
    assert.equal(result.extended, 2);
    assert.equal(result.expires_at, plus(NOW, 259200));
    const rows = (await h.sdk.data.list({ table: 'reservations', where: { attempt_id: 'a1' } })).items;
    assert.deepEqual([...new Set(rows.map((r) => r.expires_at))], [plus(NOW, 259200)]);
    assert.deepEqual([...new Set(rows.map((r) => r.hold_kind))], ['pending']);
  });

  test('the setting decides the length', async () => {
    const h = harness({ hold_pending_seconds: 7200 });
    await hold(h);
    const result = await extendHold(h.sdk, { attempt_id: 'a1', kind: 'pending', now: NOW });
    assert.equal(result.expires_at, plus(NOW, 7200));
  });

  test('calling twice, with a later clock, sees the same expiry', async () => {
    const h = harness();
    await hold(h);
    const first = await extendHold(h.sdk, { attempt_id: 'a1', kind: 'pending', now: NOW });
    const second = await extendHold(h.sdk, { attempt_id: 'a1', kind: 'pending', now: plus(NOW, 3600) });
    assert.equal(second.expires_at, first.expires_at);
    assert.equal(second.extended, 0);
  });

  test('committed and released reservations are not extended', async () => {
    const h = harness();
    await hold(h, { state: 'committed' });
    await hold(h, { state: 'released' });
    const live = await hold(h);
    const result = await extendHold(h.sdk, { attempt_id: 'a1', kind: 'pending', now: NOW });
    assert.equal(result.extended, 1);
    const rows = (await h.sdk.data.list({ table: 'reservations', where: { attempt_id: 'a1' } })).items;
    for (const row of rows.filter((r) => r.id !== live.id)) assert.equal(row.expires_at, plus(NOW, 900));
  });

  test('a hold is never shortened', async () => {
    const h = harness();
    await hold(h, { expires_at: plus(NOW, 999999) });
    const result = await extendHold(h.sdk, { attempt_id: 'a1', kind: 'pending', now: NOW });
    assert.equal(result.extended, 0);
    assert.equal(result.expires_at, plus(NOW, 999999));
  });

  test('an unknown attempt is not_found and bad input is bad_input', async () => {
    const h = harness();
    await rejectsCode(extendHold(h.sdk, { attempt_id: 'nope', kind: 'pending', now: NOW }), 'not_found');
    await rejectsCode(extendHold(h.sdk, { attempt_id: 'a1', kind: 'forever', now: NOW }), 'bad_input');
    await rejectsCode(extendHold(h.sdk, { kind: 'pending' }), 'bad_input');
  });
});
```

### plugins/orders/test/payments.test.ts

Append these blocks to the file drafted for the previous plan (they reuse its imports and its `manifest`, `rejectsCode` constants). Extra imports needed: `extendPendingHold`, `paymentEvent`, `placementPlan` from `../src/payments.ts`.

```ts
// A pending order as checkout leaves it: unpaid, with a pending authorization row and a held reservation.
async function pendingOrder(h: ReturnType<typeof memorySdk>) {
  const order = await h.seed('orders', {
    state: 'pending',
    payment_state: 'not_paid',
    fulfillment_state: 'unfulfilled',
    return_state: 'none',
    attempt_id: 'att_p',
    total: '1000',
    currency: 'USD',
  });
  await h.sdk.data.insert(initialChange(order.id, 'placed', '2030-01-01T00:00:00.000Z', 'system'));
  await h.seed('payments', {
    order_id: order.id,
    provider: 'prov',
    kind: 'authorization',
    amount: '1000',
    status: 'pending',
    provider_ref: 'ps_9',
    op_key: 'auth:att_p',
  });
  return order;
}

function inventoryService() {
  const seen: { service: string; input: Record<string, unknown> }[] = [];
  const record = (service: string) => (input: Record<string, unknown>) => {
    seen.push({ service, input });
    return { ok: true };
  };
  return { seen, services: { inventory: { extend_hold: record('extend_hold'), release: record('release'), commit: record('commit') } } };
}

const pendingSetup = (settings: Record<string, string> = {}) => {
  const inv = inventoryService();
  const p = provider();
  const h = memorySdk({ plugin: 'orders', manifests: [manifest], settings, slots: { prov: p.handlers }, services: inv.services });
  return { h, inv, p };
};
const snapshot = async (h: ReturnType<typeof memorySdk>, orderId: string) => ({
  order: await h.sdk.data.get({ table: 'orders', id: orderId }),
  payments: (await h.sdk.data.list({ table: 'payments', where: { order_id: orderId } })).items.map((r) => [r.id, r.version, r.status]),
  changes: h.count('order_changes'),
  transitions: h.count('order_transitions'),
});

describe('pending placement', () => {
  test('a pending authorization plans an unpaid pending order with an extended hold', () => {
    const plan = placementPlan('pending');
    assert.deepEqual(plan.states, {
      state: 'pending',
      payment_state: 'not_paid',
      fulfillment_state: 'unfulfilled',
      return_state: 'none',
    });
    assert.equal(plan.authorizationStatus, 'pending');
    assert.equal(plan.extendHold, true);
  });

  test('authorized and captured answers plan an open order with no extended hold', () => {
    assert.equal(placementPlan('authorized').states.state, 'open');
    assert.equal(placementPlan('captured').states.payment_state, 'captured');
    assert.equal(placementPlan('authorized').extendHold, false);
  });

  test('any other answer does not place an order', () => {
    for (const status of ['declined', 'requires_action', 'created']) assert.throws(() => placementPlan(status), { code: 'conflict' });
  });

  test('checkout extends the hold with kind pending for the attempt', async () => {
    const { h, inv } = pendingSetup();
    await extendPendingHold(h.sdk, 'att_p');
    assert.deepEqual(inv.seen, [{ service: 'extend_hold', input: { attempt_id: 'att_p', kind: 'pending' } }]);
  });

  test('a pending order is never captured after placement', async () => {
    const { h, p } = pendingSetup({ capture_mode: 'automatic' });
    const order = await pendingOrder(h);
    const result = await captureAfterPlacement(h.sdk, { orderId: order.id, attemptId: 'att_p' });
    assert.equal(result?.captured, false);
    assert.equal(p.log.filter((c) => c.handler === 'capture').length, 0);
  });
});

describe('payment_event', () => {
  test('authorized opens a pending order and commits the hold', async () => {
    const { h, inv } = pendingSetup();
    const order = await pendingOrder(h);
    const result = await paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'ps_9', status: 'authorized' });
    assert.equal(result.applied, true);
    const fresh = await h.sdk.data.get({ table: 'orders', id: order.id });
    assert.deepEqual([fresh.state, fresh.payment_state], ['open', 'authorized']);
    const [auth] = (await h.sdk.data.list({ table: 'payments', where: { order_id: order.id } })).items;
    assert.equal(auth.status, 'succeeded');
    assert.deepEqual(inv.seen, [{ service: 'commit', input: { attempt_id: 'att_p' } }]);
    assert.equal(h.count('order_transitions'), 2);
  });

  test('captured opens it with payment captured and a capture row', async () => {
    const { h } = pendingSetup();
    const order = await pendingOrder(h);
    await paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'ps_9', status: 'captured' });
    const fresh = await h.sdk.data.get({ table: 'orders', id: order.id });
    assert.deepEqual([fresh.state, fresh.payment_state], ['open', 'captured']);
    const rows = (await h.sdk.data.list({ table: 'payments', where: { order_id: order.id } })).items;
    assert.deepEqual(rows.map((r) => [r.kind, r.status]).sort(), [['authorization', 'succeeded'], ['capture', 'succeeded']]);
    assert.equal(summarize(rows).captured, 1000n);
  });

  test('failed cancels the order and releases the hold', async () => {
    const { h, inv } = pendingSetup();
    const order = await pendingOrder(h);
    await paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'ps_9', status: 'failed' });
    const fresh = await h.sdk.data.get({ table: 'orders', id: order.id });
    assert.deepEqual([fresh.state, fresh.payment_state], ['canceled', 'failed']);
    const [auth] = (await h.sdk.data.list({ table: 'payments', where: { order_id: order.id } })).items;
    assert.equal(auth.status, 'failed');
    assert.deepEqual(inv.seen, [{ service: 'release', input: { attempt_id: 'att_p' } }]);
  });

  for (const status of ['authorized', 'captured', 'failed']) {
    test(`a repeated ${status} event changes nothing`, async () => {
      const { h } = pendingSetup();
      const order = await pendingOrder(h);
      await paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'ps_9', status });
      const before = await snapshot(h, order.id);
      const again = await paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'ps_9', status });
      assert.equal(again.applied, false);
      assert.deepEqual(await snapshot(h, order.id), before);
    });
  }

  test('two identical events at once apply once', async () => {
    const { h } = pendingSetup();
    const order = await pendingOrder(h);
    const event = { provider: 'prov', provider_ref: 'ps_9', status: 'authorized' };
    const results = await Promise.all([paymentEvent(h.sdk, event), paymentEvent(h.sdk, event)]);
    assert.deepEqual(results.map((r) => r.applied).sort(), [false, true]);
    assert.equal(h.count('order_changes'), 2);
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).state, 'open');
  });

  test('a failed event on an order that is not pending changes nothing', async () => {
    const { h } = pendingSetup();
    const order = await pendingOrder(h);
    await paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'ps_9', status: 'authorized' });
    const before = await snapshot(h, order.id);
    const result = await paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'ps_9', status: 'failed' });
    assert.equal(result.applied, false);
    assert.deepEqual(await snapshot(h, order.id), before);
  });

  test('an unknown reference is not_found and a bad status is bad_input', async () => {
    const { h } = pendingSetup();
    await pendingOrder(h);
    await rejectsCode(paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'nope', status: 'authorized' }), 'not_found');
    await rejectsCode(paymentEvent(h.sdk, { provider: 'prov', provider_ref: 'ps_9', status: 'paid' }), 'bad_input');
    await rejectsCode(paymentEvent(h.sdk, { provider: 'prov', status: 'authorized' }), 'bad_input');
  });
});
```

`checkout.test.ts` (existing multi-plugin fake host, not drafted): add one case. A scripted provider whose `authorize` answers `{ status: 'pending', code: null, redirect_url: null }` for a token `tok_pending`. Assert one `extend_hold` service call with kind `pending`, order state `pending`, payment state `not_paid`, one `authorization` ledger row with status `pending`, no `capture` provider call and no `order.placed` event (see the open question below).

## 3. Implementation

### plugins/inventory/plugin.json (fragments to merge)

```json
{
  "capabilities": ["settings:read"],
  "services": [{ "name": "extend_hold", "handler": "extendHold" }],
  "settings": [
    { "key": "hold_checkout_seconds", "type": "number", "default": 900, "label": "Checkout hold in seconds" },
    { "key": "hold_pending_seconds", "type": "number", "default": 259200, "label": "Pending payment hold in seconds" }
  ],
  "tables": [
    {
      "name": "reservations",
      "columns": [{ "name": "hold_kind", "type": "text", "nullable": true }]
    }
  ]
}
```

The settings already exist if the stock work declared them; do not add them twice. `hold_kind` is a new column merged into the existing `reservations` table. `settings:read` is needed only if it is not already declared.

### plugins/inventory/src/index.ts (addition)

```ts
// Gives the held reservations of one attempt a longer expiry. Used when a payment is pending and the stock
// must wait for the provider. Safe to call twice: a reservation already marked with the same hold kind is
// skipped, so the answer does not move with the clock. A hold is never shortened. Only `held` rows change;
// the update carries the row version, so a row that was committed or released in between is re-read and
// skipped.
import type { Handlers } from '@stallforge/plugin-sdk';

type Row = { id: string; version: number; [column: string]: unknown };
type HoldSdk = {
  data: {
    get(input: Record<string, unknown>): Promise<Row>;
    list(input: Record<string, unknown>): Promise<{ items: Row[]; next_cursor: string | null }>;
    update(input: Record<string, unknown>): Promise<Row>;
  };
  settings: { get(key: string): Promise<string | number | boolean | null> };
};

const HOLD_SETTING = { checkout: 'hold_checkout_seconds', pending: 'hold_pending_seconds' } as const;
const HOLD_DEFAULT = { checkout: 900, pending: 259200 } as const;
type HoldKind = keyof typeof HOLD_SETTING;

const fail = (code: string, message: string) => Object.assign(new Error(message), { code });

export async function extendHold(sdk: HoldSdk, input: Record<string, unknown>) {
  const attemptId = input.attempt_id;
  const kind = input.kind as HoldKind;
  if (typeof attemptId !== 'string' || attemptId === '' || attemptId.length > 200) throw fail('bad_input', 'attempt_id is required');
  if (kind !== 'checkout' && kind !== 'pending') throw fail('bad_input', 'kind must be checkout or pending');
  // The clock can be set only by a service caller; no route reaches this function.
  const from = typeof input.now === 'string' && !Number.isNaN(Date.parse(input.now)) ? Date.parse(input.now) : Date.now();
  const configured = await sdk.settings.get(HOLD_SETTING[kind]);
  const seconds = typeof configured === 'number' && Number.isInteger(configured) && configured > 0 ? configured : HOLD_DEFAULT[kind];
  const target = from + seconds * 1000;

  const rows: Row[] = [];
  let cursor: string | null = null;
  do {
    const page = await sdk.data.list({ table: 'reservations', where: { attempt_id: attemptId }, limit: 200, cursor });
    rows.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor);
  if (rows.length === 0) throw fail('not_found', `no reservation for attempt ${attemptId}`);

  let extended = 0;
  let skipped = 0;
  const expiries: number[] = [];
  for (const first of rows) {
    let row = first;
    for (let tries = 0; ; tries += 1) {
      if (row.state !== 'held') {
        skipped += 1;
        break;
      }
      if (row.hold_kind === kind) {
        expiries.push(Date.parse(String(row.expires_at)));
        skipped += 1;
        break;
      }
      const keep = Date.parse(String(row.expires_at)) >= target;
      try {
        const next = await sdk.data.update({
          table: 'reservations',
          id: row.id,
          patch: keep ? { hold_kind: kind } : { expires_at: new Date(target).toISOString(), hold_kind: kind },
          expected_version: row.version,
        });
        expiries.push(Date.parse(String(next.expires_at)));
        if (keep) skipped += 1;
        else extended += 1;
        break;
      } catch (error) {
        if ((error as { code?: string }).code !== 'version_conflict' || tries >= 1) throw error;
        row = await sdk.data.get({ table: 'reservations', id: row.id });
      }
    }
  }
  return {
    attempt_id: attemptId,
    kind,
    extended,
    skipped,
    expires_at: expiries.length > 0 ? new Date(Math.max(...expiries)).toISOString() : null,
  };
}

// Add this entry to the existing exported handlers object.
export const handlersAddition: Handlers = {
  async extendHold(input, ctx) {
    return extendHold(ctx.sdk as unknown as HoldSdk, input) as never;
  },
};
```

The last block is a pointer: merge `extendHold` into the plugin's real `handlers` export instead of exporting `handlersAddition`.

### plugins/orders/plugin.json (fragments to merge)

```json
{
  "services": [{ "name": "payment_event", "handler": "paymentEvent" }],
  "dependencies": [{ "plugin": "inventory", "range": "*" }]
}
```

Use the dependency range style the other manifests use; `inventory` is probably already listed. `payment_event` has no route.

### plugins/orders/src/payments.ts (additions)

Add these exports to the file from the previous plan. They use its `OrdersSdk`, `applyOrderChange`, `withFreshOrder` and `fail` imports (import `placementStates` too).

```ts
export type PlacementPlan = {
  states: ReturnType<typeof placementStates>;
  authorizationStatus: 'succeeded' | 'pending';
  extendHold: boolean;
};

// What checkout writes after the provider answered `authorize`. A pending answer is an order state, not a
// payment state: the order waits as `pending`, payment stays `not_paid`, and the hold gets the long length.
// Checkout must skip captureAfterPlacement when `extendHold` is true.
export function placementPlan(authorizeStatus: string): PlacementPlan {
  switch (authorizeStatus) {
    case 'pending':
      return { states: placementStates({ authorization: 'pending' }), authorizationStatus: 'pending', extendHold: true };
    case 'authorized':
      return { states: placementStates({ authorization: 'authorized' }), authorizationStatus: 'succeeded', extendHold: false };
    case 'captured':
      return { states: placementStates({ authorization: 'captured' }), authorizationStatus: 'succeeded', extendHold: false };
    default:
      throw fail('conflict', `an authorization answer of ${authorizeStatus} does not place an order`);
  }
}

export async function extendPendingHold(sdk: Pick<OrdersSdk, 'plugins'>, attemptId: string): Promise<void> {
  await sdk.plugins.call({ plugin: 'inventory', service: 'extend_hold', input: { attempt_id: attemptId, kind: 'pending' } });
}

const EVENT_STATUSES = new Set(['authorized', 'captured', 'failed']);
export type PaymentEventResult = { applied: boolean; reason?: string; order_id: string };

// A provider says what happened to a payment it accepted as pending. Nothing here is reachable by a route;
// only the host can call the service. Every state change goes through applyOrderChange.
export async function paymentEvent(sdk: OrdersSdk, input: Record<string, unknown>): Promise<PaymentEventResult> {
  const { provider, provider_ref: ref, status } = input;
  if (typeof provider !== 'string' || provider === '') throw fail('bad_input', 'provider is required');
  if (typeof ref !== 'string' || ref === '') throw fail('bad_input', 'provider_ref is required');
  if (typeof status !== 'string' || !EVENT_STATUSES.has(status)) throw fail('bad_input', 'status must be authorized, captured or failed');
  const hits = await sdk.data.list({ table: 'payments', where: { provider_ref: ref }, limit: 20 });
  const auth = hits.items.find((row) => row.kind === 'authorization' && row.provider === provider);
  if (!auth) throw fail('not_found', 'no payment with this provider reference');
  const orderId = String(auth.order_id);

  const outcome = await withFreshOrder(sdk, orderId, async (order) => {
    const row = await sdk.data.get({ table: 'payments', id: auth.id });
    const pending = order.state === 'pending';
    const base = { order_id: orderId, attemptId: String(order.attempt_id) };
    const summary = { status, provider_ref: ref };

    if (status === 'failed') {
      if (!pending) return { ...base, applied: false, reason: 'not_pending' };
      // Release first: it is safe to repeat, and a lost race below then retries cleanly.
      await sdk.plugins.call({ plugin: 'inventory', service: 'release', input: { attempt_id: base.attemptId } });
      await applyOrderChange(sdk, {
        order,
        transitions: [
          { dimension: 'order', to: 'canceled' },
          { dimension: 'payment', to: 'failed' },
        ],
        kind: 'payment_event',
        summary,
        actor: 'provider',
        extraOps: [{ op: 'update', table: 'payments', id: row.id, patch: { status: 'failed' }, expected_version: row.version }],
      });
      return { ...base, applied: true };
    }

    const wantsCaptured = status === 'captured';
    const laterCapture = !pending && wantsCaptured && order.payment_state === 'authorized';
    if (!pending && !laterCapture) return { ...base, applied: false, reason: 'already_applied' };
    const target = wantsCaptured ? 'captured' : 'authorized';
    const extraOps: Record<string, unknown>[] = [];
    if (row.status === 'pending')
      extraOps.push({ op: 'update', table: 'payments', id: row.id, patch: { status: 'succeeded' }, expected_version: row.version });
    if (wantsCaptured)
      extraOps.push({
        op: 'insert',
        table: 'payments',
        row: {
          order_id: orderId,
          kind: 'capture',
          provider,
          amount: row.amount,
          status: 'succeeded',
          provider_ref: ref,
          op_key: `event:${ref}:captured`,
        },
      });
    await applyOrderChange(sdk, {
      order,
      transitions: pending
        ? [
            { dimension: 'order', to: 'open' },
            { dimension: 'payment', to: target },
          ]
        : [{ dimension: 'payment', to: target }],
      kind: 'payment_event',
      summary,
      actor: 'provider',
      extraOps,
    });
    return { ...base, applied: true, opened: pending };
  });

  // The hold stays held until commit. A repeat of the same event calls commit again and ignores a failure,
  // so a crash between the write and the commit is repaired by the provider's own retry.
  if (status !== 'failed') {
    try {
      await sdk.plugins.call({ plugin: 'inventory', service: 'commit', input: { attempt_id: outcome.attemptId } });
    } catch (error) {
      if (outcome.applied) throw error;
    }
  }
  return { applied: outcome.applied, ...(outcome.reason ? { reason: outcome.reason } : {}), order_id: orderId };
}
```

Handler glue: `export const handlers = { ..., async paymentEvent(input, ctx) { return paymentEvent(ctx.sdk, input); } }`. In `checkout.ts`, after the provider answered `authorize`, call `placementPlan(answer.status)`, write the order with `plan.states` and an authorization row with `status: plan.authorizationStatus` and `op_key: "auth:<attempt id>"`, then `extendPendingHold` when `plan.extendHold`, and call `captureAfterPlacement` only when it is false.

## 4. Verified against real code

- Reservation and hold-length facts (states `held`, `committed`, `released`, settings `hold_checkout_seconds` 900 and `hold_pending_seconds` 259200, expiry release guarded by `version_is`): plan text of the stock work only, not code. Nothing in `git ls-files` at HEAD.
- `data.update` stale version gives `version_conflict`: `packages/contracts/specs/data-api.md:17`; `packages/contracts/src/data-api/reference-store.mjs:291,368`.
- A list filter works only on indexed or unique columns, so `attempt_id` on reservations and `provider_ref` on payments must be indexed: `packages/contracts/specs/data-api.md:38-41`; `packages/contracts/src/data-api/reference-store.mjs:148-155`.
- Payment slot has no `pending` status and no `test_mode` input at HEAD (`packages/contracts/slot-shapes/payment.json` status enum is `created,requires_action,authorized,captured,declined,canceled,refunded`). The earlier contract work is said to add `pending`; this draft reads `authorize` answers as strings and does not rely on the enum.
- Event idempotence by one batch with `row_absent` on the event id is the repository's webhook pattern (`packages/plugin-sdk/fixtures/fake-payment/index.mjs:152-163`). `payment_event` uses the order version and the order state as its idempotence guard instead, because the event has no provider event id.

## 5. Not verified / assumed

- Inventory service names `release` and `commit`, their input `{ attempt_id }`, and that both are safe to repeat. `extend_hold` has no `lock` and trusts the version check.
- The `reservations` table name and its `attempt_id`, `state`, `expires_at` columns. `hold_kind` is my addition.
- Open question for the owner: which event announces a pending order that later opens. The plan names none. This draft emits no `order.placed` for it and leaves that out of the manifest events. If the placed event should fire when the order opens, add it in the first-apply branch of `paymentEvent`.
- Pending branch of checkout is drafted as pure functions (`placementPlan`, `extendPendingHold`) because the saga in `checkout.ts` does not exist at HEAD.
- `partially captured` provider events (an event with an amount) are not handled: a `captured` event captures the whole authorization amount.
- A hold extended after the reservation already expired and was swept is `released`, so it is skipped; the order then waits with no stock. The plan has no rule for that case.
- `dependencies` range syntax for orders to inventory.
