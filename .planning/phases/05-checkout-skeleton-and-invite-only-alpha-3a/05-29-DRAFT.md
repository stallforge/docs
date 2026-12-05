# Draft code for plan 05-29 (numbering and purge, drafts, orders PostgreSQL proof)

**UNTESTED DRAFT.** Nothing here was run, type-checked or linted. `plugins/orders`, the host states and slot areas, `bootCommerce` and the e2e folder do not exist at the `active-dev` HEAD I read, so calls into them follow the earlier plans' text and are marked ASSUMED. The code builds on `05-27-DRAFT.md` (`applyOrderChange`, `listAll`, `fail`, `OrdersSdk`, the memory SDK helper) and on `05-28-DRAFT.md` (`placementPlan`). Read those first.

Findings from the real code that change the plan text:

1. The SDK `numbers.allocate` runs in its own transaction, so a number cannot join the order batch (`packages/contracts/specs/numbers.md:25`). "Allocate last" therefore means: allocate immediately before the order write, key it by the attempt id (a retry returns the same number), and accept that a crash between allocation and write leaves a number that the retry reuses. No gap appears because the retry gets the same number.
2. The series name `order-test` in the plan is not a valid series name. The contract allows lowercase letters, digits and `_` only (`packages/contracts/src/numbers/reference-series.mjs:5`, `packages/runtime/src/numbers/series.mjs:16`). The draft uses `order_test`.
3. The runtime numbers area at HEAD asks for `document_type` and `document_id` on `void` as well (`packages/runtime/src/numbers/area.mjs:12-18`), while the SDK `VoidInput` type has only `series`, `number`, `reason` (`packages/contracts/types/numbers.d.ts`). The draft passes all five fields and loosens the type in `OrdersSdk`.
4. The plan asks for a unique `(series, number)`. Plan 05-04 declared `number` unique alone. Two series with the same format would clash, so the single-column unique must be replaced by the pair, and `number` must become nullable because a draft has none.

## 1. Behavior list

Numbering and purge (`plugins/orders/test/numbering.test.ts`)

- `seriesFor('live')` is `order`; `seriesFor('test')` is `order_test`; the store setting `mode` defaults to `test`.
- Allocating twice for one attempt returns the same number with no gap before the next attempt's number.
- The live and test series count separately.
- An attempt that started in one mode keeps that mode after the setting changes.
- Purge with a missing or different confirm phrase is `bad_input` and deletes and voids nothing.
- Purge deletes only rows whose `is_test` is exactly true, with their lines, payments, transitions, changes and attempts, and leaves a live order and its rows.
- Every deleted order's number is voided with a reason, and the issued rows stay in the series.
- A voided number is never allocated again.
- A purge run twice, or after one number was already voided, still finishes.
- One call deletes at most 100 orders and reports whether more remain; children above 50 rows are deleted in several batches.
- The purge writes one audit entry with the counts.

Drafts (`plugins/orders/test/draft.test.ts`)

- `createDraft` writes a `draft` order with lines and snapshot, no number, no reservation, no payment row, one `draft_created` change; the same key twice returns the same draft.
- `convertDraft` reserves, authorizes, allocates, writes and commits; the order becomes `open` through the transition check, gets a number and an authorization row.
- A short stock line is `conflict`, the draft stays a draft, no number is issued, no payment call happens.
- A failed authorization releases the hold and leaves the draft.
- Converting a non-draft order is `conflict`; converting twice with the same key returns the same order and calls nothing again.
- `deleteDraft` removes a draft and its rows; any other state is `conflict`.

## 2. Failing tests first

### plugins/orders/test/numbering.test.ts

```ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { allocateOrderNumber, pickMode, purgeTestOrders, readMode, seriesFor } from '../src/numbering.ts';
import { initialChange } from '../src/transitions.ts';
import { memorySdk, SCOPE } from './support/memory-sdk.ts';

const manifest = JSON.parse(readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'));
const PHRASE = 'purge test orders';
const seriesDefs = [
  { name: 'order', prefix: 'ORD-', include_year: false, pad_width: 6, start: 1, scope_level: 'store' as const },
  { name: 'order_test', prefix: 'TEST-', include_year: false, pad_width: 6, start: 1, scope_level: 'store' as const },
];
const harness = (settings: Record<string, string> = {}) =>
  memorySdk({ plugin: 'orders', manifests: [manifest], settings, seriesDefs });
const rejectsCode = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: { code?: string }) => error.code === code);

// An order with a number and one row in every child table.
async function placed(h: ReturnType<typeof harness>, n: number, mode: 'test' | 'live') {
  const attemptId = `att_${n}`;
  const issued = await allocateOrderNumber(h.sdk, { attemptId, mode });
  const order = await h.seed('orders', {
    state: 'open',
    payment_state: 'authorized',
    fulfillment_state: 'unfulfilled',
    return_state: 'none',
    attempt_id: attemptId,
    number: issued.number,
    series: issued.series,
    is_test: mode === 'test',
  });
  await h.sdk.data.insert(initialChange(order.id, 'placed', '2030-01-01T00:00:00.000Z', 'system'));
  await h.seed('order_lines', { order_id: order.id });
  await h.seed('payments', { order_id: order.id, kind: 'authorization', status: 'succeeded', op_key: `auth:${attemptId}` });
  await h.seed('order_transitions', { order_id: order.id });
  await h.seed('checkout_attempts', { attempt_id: attemptId, order_id: order.id });
  return order;
}
const CHILD_TABLES = ['order_lines', 'payments', 'order_transitions', 'order_changes', 'checkout_attempts'];

describe('number series', () => {
  test('series names follow the mode and the mode defaults to test', async () => {
    assert.equal(seriesFor('live'), 'order');
    assert.equal(seriesFor('test'), 'order_test');
    assert.equal(await readMode(harness().sdk), 'test');
    assert.equal(await readMode(harness({ mode: 'live' }).sdk), 'live');
  });

  test('a retry returns the same number and leaves no gap', async () => {
    const h = harness();
    const first = await allocateOrderNumber(h.sdk, { attemptId: 'a1', mode: 'live' });
    const retry = await allocateOrderNumber(h.sdk, { attemptId: 'a1', mode: 'live' });
    const next = await allocateOrderNumber(h.sdk, { attemptId: 'a2', mode: 'live' });
    assert.equal(retry.number, first.number);
    assert.equal(next.number, 'ORD-000002');
  });

  test('live and test count separately', async () => {
    const h = harness();
    assert.equal((await allocateOrderNumber(h.sdk, { attemptId: 'a1', mode: 'live' })).number, 'ORD-000001');
    assert.equal((await allocateOrderNumber(h.sdk, { attemptId: 'a1', mode: 'test' })).number, 'TEST-000001');
  });

  test('an attempt keeps the mode it started with', async () => {
    const h = harness({ mode: 'live' });
    assert.equal(await pickMode(h.sdk, { is_test: true }), 'test');
    assert.equal(await pickMode(h.sdk, { is_test: false }), 'live');
    assert.equal(await pickMode(h.sdk, null), 'live');
  });

  test('the same number cannot be stored twice in one series', async () => {
    const h = harness();
    await h.seed('orders', { series: 'order', number: 'ORD-000001', attempt_id: 'x1' });
    await assert.rejects(h.seed('orders', { series: 'order', number: 'ORD-000001', attempt_id: 'x2' }), { code: 'conflict' });
  });
});

describe('purge of test orders', () => {
  test('a wrong or missing phrase deletes and voids nothing', async () => {
    const h = harness();
    await placed(h, 1, 'test');
    for (const confirm of [undefined, '', 'purge', 'PURGE TEST ORDERS']) {
      await rejectsCode(purgeTestOrders(h.sdk, { confirm, actor: 'staff' }), 'bad_input');
    }
    assert.equal(h.count('orders'), 1);
    assert.equal(h.numbers.issued(SCOPE, 'order_test').filter((n: { voided_at: unknown }) => n.voided_at).length, 0);
  });

  test('deletes only test rows, voids their numbers and keeps the live order', async () => {
    const h = harness();
    await placed(h, 1, 'test');
    await placed(h, 2, 'test');
    const live = await placed(h, 3, 'live');
    const result = await purgeTestOrders(h.sdk, { confirm: PHRASE, actor: 'staff' });
    assert.equal(result.orders, 2);
    assert.equal(result.numbers_voided, 2);
    assert.equal(result.remaining, false);
    assert.equal(h.count('orders'), 1);
    assert.equal((await h.sdk.data.get({ table: 'orders', id: live.id })).number, 'ORD-000001');
    for (const table of CHILD_TABLES) assert.equal(h.count(table), 1, table);
    const test = h.numbers.issued(SCOPE, 'order_test');
    assert.equal(test.length, 2);
    assert.ok(test.every((n: { voided_at: unknown; void_reason: unknown }) => n.voided_at && n.void_reason));
    assert.equal(h.numbers.issued(SCOPE, 'order')[0].voided_at, null);
  });

  test('a voided number is never allocated again', async () => {
    const h = harness();
    await placed(h, 1, 'test');
    await placed(h, 2, 'test');
    await purgeTestOrders(h.sdk, { confirm: PHRASE, actor: 'staff' });
    const next = await allocateOrderNumber(h.sdk, { attemptId: 'att_9', mode: 'test' });
    assert.equal(next.number, 'TEST-000003');
    assert.equal(h.numbers.issued(SCOPE, 'order_test').length, 3);
  });

  test('a second run, and a run after one number was already void, both finish', async () => {
    const h = harness();
    const order = await placed(h, 1, 'test');
    await h.sdk.numbers.void({
      series: 'order_test',
      number: order.number,
      reason: 'earlier run',
      document_type: 'order',
      document_id: 'att_1',
    });
    const first = await purgeTestOrders(h.sdk, { confirm: PHRASE, actor: 'staff' });
    const second = await purgeTestOrders(h.sdk, { confirm: PHRASE, actor: 'staff' });
    assert.equal(first.orders, 1);
    assert.deepEqual([second.orders, second.numbers_voided], [0, 0]);
  });

  test('one call takes at most 100 orders and says when more remain', async () => {
    const h = harness();
    for (let n = 1; n <= 105; n += 1) await h.seed('orders', { is_test: true, attempt_id: `b${n}` });
    const first = await purgeTestOrders(h.sdk, { confirm: PHRASE, actor: 'staff' });
    assert.deepEqual([first.orders, first.remaining], [100, true]);
    const second = await purgeTestOrders(h.sdk, { confirm: PHRASE, actor: 'staff' });
    assert.deepEqual([second.orders, second.remaining], [5, false]);
  });

  test('children above one batch are deleted in several batches', async () => {
    const h = harness();
    const order = await placed(h, 1, 'test');
    for (let seq = 2; seq <= 130; seq += 1)
      await h.seed('order_changes', { order_id: order.id, seq, kind: 'transition' });
    await purgeTestOrders(h.sdk, { confirm: PHRASE, actor: 'staff' });
    assert.equal(h.count('order_changes'), 0);
    assert.equal(h.count('orders'), 0);
  });

  test('writes one audit entry with the counts', async () => {
    const h = harness();
    await placed(h, 1, 'test');
    await purgeTestOrders(h.sdk, { confirm: PHRASE, actor: 'staff' });
    assert.equal(h.audit.length, 1);
    assert.equal(h.audit[0].action, 'orders.purge_test');
    assert.equal((h.audit[0].details as { orders: number }).orders, 1);
  });

  test('the source never deletes from the number series', () => {
    const text = readFileSync(new URL('../src/numbering.ts', import.meta.url), 'utf8');
    assert.doesNotMatch(text, /numbers\.(delete|update)/);
  });
});
```

### plugins/orders/test/draft.test.ts

```ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { convertDraft, createDraft, defaultConvertSteps, deleteDraft } from '../src/draft.ts';
import { memorySdk } from './support/memory-sdk.ts';

const manifest = JSON.parse(readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'));
const seriesDefs = [
  { name: 'order', prefix: 'ORD-', include_year: false, pad_width: 6, start: 1, scope_level: 'store' as const },
  { name: 'order_test', prefix: 'TEST-', include_year: false, pad_width: 6, start: 1, scope_level: 'store' as const },
];
const rejectsCode = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: { code?: string }) => error.code === code);

// ASSUMED snapshot shape: the cart service returns the priced cart; see the notes at the end of this file.
const snapshot = {
  currency: 'USD',
  lines: [
    { variant_id: 'v1', title: 'Mug', sku: 'MUG', unit_price: '500', quantity: 2, line_total: '1000', tax_class: 'standard', tax_lines: [] },
  ],
  subtotal: '1000',
  shipping_total: '0',
  tax_total: '0',
  total: '1000',
  ship_to: { country: 'US' },
  email: 'a@example.test',
  billing_address: { country: 'US' },
  customer_id: null,
};

function setup(options: { shortStock?: boolean; decline?: boolean; settings?: Record<string, string> } = {}) {
  const calls: string[] = [];
  const h = memorySdk({
    plugin: 'orders',
    manifests: [manifest],
    seriesDefs,
    settings: { capture_mode: 'manual', ...options.settings },
    services: {
      cart: { snapshot: () => snapshot },
      inventory: {
        reserve: () => {
          calls.push('reserve');
          if (options.shortStock) throw Object.assign(new Error('short'), { code: 'conflict' });
          return { ok: true };
        },
        release: () => {
          calls.push('release');
          return { ok: true };
        },
        commit: () => {
          calls.push('commit');
          return { ok: true };
        },
      },
    },
    slots: {
      prov: {
        createSession: (input) => {
          if (typeof input.test_mode !== 'boolean') throw Object.assign(new Error('test_mode'), { code: 'bad_input' });
          calls.push('createSession');
          return { session_id: 'ps_1', status: 'created' };
        },
        authorize: () => {
          calls.push('authorize');
          return options.decline ? { status: 'declined', code: 'card_declined', redirect_url: null } : { status: 'authorized', code: null, redirect_url: null };
        },
      },
    },
  });
  return { h, calls, steps: defaultConvertSteps(h.sdk) };
}
const payment = { provider: 'prov', token: 'tok' };

describe('createDraft', () => {
  test('writes a draft with lines, no number, no reservation, no payment and one change', async () => {
    const { h, calls } = setup();
    const draft = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    assert.deepEqual([draft.state, draft.payment_state, draft.number], ['draft', 'not_paid', null]);
    assert.equal(h.count('order_lines'), 1);
    assert.equal(h.count('payments'), 0);
    assert.deepEqual(calls, []);
    const changes = (await h.sdk.data.list({ table: 'order_changes', where: { order_id: draft.id } })).items;
    assert.deepEqual(changes.map((c) => [c.seq, c.kind]), [[1, 'draft_created']]);
    assert.equal(h.numbers.issued({ tenant: 't1', store: 's1' }, 'order').length, 0);
  });

  test('the same key twice returns the same draft', async () => {
    const { h } = setup();
    const a = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    const b = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    assert.equal(b.id, a.id);
    assert.equal(h.count('orders'), 1);
    assert.equal(h.count('order_lines'), 1);
  });
});

describe('convertDraft', () => {
  test('moves a draft to open with a number and an authorization row', async () => {
    const { h, calls, steps } = setup({ settings: { capture_mode: 'manual' } });
    const draft = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    const result = await convertDraft(h.sdk, steps, { orderId: draft.id, key: 'k2', payment, actor: 'staff' });
    assert.deepEqual([result.order.state, result.order.payment_state], ['open', 'authorized']);
    assert.equal(result.order.number, 'TEST-000001');
    assert.equal(result.order.series, 'order_test');
    assert.deepEqual(calls, ['reserve', 'createSession', 'authorize', 'commit']);
    const rows = (await h.sdk.data.list({ table: 'payments', where: { order_id: draft.id } })).items;
    assert.deepEqual(rows.map((r) => [r.kind, r.status, r.amount]), [['authorization', 'succeeded', '1000']]);
    const kinds = (await h.sdk.data.list({ table: 'order_changes', where: { order_id: draft.id }, order_by: { column: 'seq' } })).items.map((c) => c.kind);
    assert.deepEqual(kinds, ['draft_created', 'convert']);
    assert.ok(h.emitted.some((e) => e.name === 'order.placed'));
  });

  test('a short stock line is conflict, the draft stays and nothing is issued or authorized', async () => {
    const { h, calls, steps } = setup({ shortStock: true });
    const draft = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    await rejectsCode(convertDraft(h.sdk, steps, { orderId: draft.id, key: 'k2', payment, actor: 'staff' }), 'conflict');
    assert.equal((await h.sdk.data.get({ table: 'orders', id: draft.id })).state, 'draft');
    assert.deepEqual(calls, ['reserve']);
    assert.equal(h.numbers.issued({ tenant: 't1', store: 's1' }, 'order_test').length, 0);
  });

  test('a declined payment releases the hold and leaves the draft', async () => {
    const { h, calls, steps } = setup({ decline: true });
    const draft = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    await rejectsCode(convertDraft(h.sdk, steps, { orderId: draft.id, key: 'k2', payment, actor: 'staff' }), 'conflict');
    assert.equal((await h.sdk.data.get({ table: 'orders', id: draft.id })).state, 'draft');
    assert.ok(calls.includes('release'));
    assert.equal(h.count('payments'), 0);
  });

  test('converting an order that is not a draft is conflict', async () => {
    const { h, steps } = setup();
    const draft = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    await convertDraft(h.sdk, steps, { orderId: draft.id, key: 'k2', payment, actor: 'staff' });
    await rejectsCode(convertDraft(h.sdk, steps, { orderId: draft.id, key: 'other', payment, actor: 'staff' }), 'conflict');
  });

  test('the same key twice returns the same order and calls nothing again', async () => {
    const { h, calls, steps } = setup();
    const draft = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    const first = await convertDraft(h.sdk, steps, { orderId: draft.id, key: 'k2', payment, actor: 'staff' });
    const seen = calls.length;
    const again = await convertDraft(h.sdk, steps, { orderId: draft.id, key: 'k2', payment, actor: 'staff' });
    assert.equal(again.order.id, first.order.id);
    assert.equal(again.order.number, first.order.number);
    assert.equal(h.emitted.filter((e) => e.name === 'order.placed').length, 1);
    assert.deepEqual(calls.slice(seen).filter((c) => c !== 'commit'), []);
    assert.equal(h.count('payments'), 1);
  });
});

describe('deleteDraft', () => {
  test('removes a draft and its rows', async () => {
    const { h } = setup();
    const draft = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    await deleteDraft(h.sdk, { id: draft.id });
    assert.deepEqual([h.count('orders'), h.count('order_lines'), h.count('order_changes')], [0, 0, 0]);
  });

  test('any other state is conflict and deletes nothing', async () => {
    const { h, steps } = setup();
    const draft = await createDraft(h.sdk, { cartId: 'c1', key: 'k1', actor: 'staff' });
    await convertDraft(h.sdk, steps, { orderId: draft.id, key: 'k2', payment, actor: 'staff' });
    await rejectsCode(deleteDraft(h.sdk, { id: draft.id }), 'conflict');
    assert.equal(h.count('orders'), 1);
  });
});
```

## 3. Implementation

### plugins/orders/plugin.json (fragments to merge)

```json
{
  "capabilities": ["numbers:use", "audit:write"],
  "policies": [{ "resource": "orders", "operations": ["read", "write", "purge"] }],
  "tables": [
    {
      "name": "orders",
      "columns": [
        { "name": "number", "type": "text", "nullable": true },
        { "name": "series", "type": "text", "nullable": true },
        { "name": "is_test", "type": "boolean" }
      ],
      "unique": [["attempt_id"], ["series", "number"]],
      "indexes": [{ "columns": ["is_test"] }]
    },
    { "name": "order_lines", "indexes": [{ "columns": ["order_id"] }] },
    { "name": "order_changes", "unique": [["order_id", "seq"]] }
  ],
  "routes": [
    { "method": "POST", "path": "/orders/purge-test", "handler": "purgeTest", "policy": "orders:purge" },
    { "method": "POST", "path": "/orders/draft", "handler": "createDraftRoute", "policy": "orders:write" },
    { "method": "POST", "path": "/orders/:id/convert", "handler": "convertDraftRoute", "policy": "orders:write" },
    { "method": "DELETE", "path": "/orders/:id", "handler": "deleteDraftRoute", "policy": "orders:write" }
  ]
}
```

This shows only what the plan adds. In the real file, merge the columns into the existing `orders` table and replace the earlier single-column unique on `number` by the pair. Mark every route `idempotency: "required"` as the manifest work defines it (ASSUMED key). `is_test` must have a value on every insert; checkout writes it from the mode it picked. Also add to `checkout_attempts` a nullable boolean `is_test` so an attempt keeps its mode across a retry (see `pickMode`).

### plugins/orders/src/numbering.ts

```ts
// Customer-facing order numbers and the purge of test orders.
// A number is allocated last, just before the order write, with the attempt id as the document id: a retry gets
// the same number back, so a failed attempt leaves no gap. Allocation runs in its own transaction (a plugin has
// no transaction handle), so a crash between allocation and the order write leaves a number that the retry
// reuses. Issued numbers are never updated or deleted. Purging voids a number and never reissues it.
import { fail, listAll, type OrdersSdk, type Row } from './transitions.ts';

export type StoreMode = 'test' | 'live';
export const CONFIRM_PHRASE = 'purge test orders';
const ORDER_DOCUMENT = 'order';
// Series names allow letters, digits and underscore only.
const SERIES: Record<StoreMode, string> = { live: 'order', test: 'order_test' };

export const seriesFor = (mode: StoreMode): string => SERIES[mode];

export async function readMode(sdk: Pick<OrdersSdk, 'settings'>): Promise<StoreMode> {
  return (await sdk.settings.get('mode')) === 'live' ? 'live' : 'test';
}

// An attempt remembers the mode it started in, so a retry after a mode switch stays in the same series.
export async function pickMode(sdk: Pick<OrdersSdk, 'settings'>, attempt: { is_test?: unknown } | null): Promise<StoreMode> {
  if (typeof attempt?.is_test === 'boolean') return attempt.is_test ? 'test' : 'live';
  return readMode(sdk);
}

export async function allocateOrderNumber(
  sdk: Pick<OrdersSdk, 'numbers'>,
  input: { attemptId: string; mode: StoreMode },
): Promise<{ series: string; number: string; is_test: boolean }> {
  const issued = await sdk.numbers.allocate({
    series: seriesFor(input.mode),
    document_type: ORDER_DOCUMENT,
    document_id: input.attemptId,
  });
  return { series: issued.series, number: issued.number, is_test: input.mode === 'test' };
}

export type PurgeCounts = {
  orders: number;
  order_lines: number;
  payments: number;
  order_transitions: number;
  order_changes: number;
  checkout_attempts: number;
  numbers_voided: number;
  remaining: boolean;
};

const BATCH = 50;
const ORDERS_PER_CALL = 100;

async function deleteRows(sdk: OrdersSdk, table: string, rows: Row[]): Promise<number> {
  for (let at = 0; at < rows.length; at += BATCH) {
    await sdk.data.batch({
      operations: rows.slice(at, at + BATCH).map((row) => ({ op: 'delete', table, id: row.id })),
    });
  }
  return rows.length;
}

// Deletes up to 100 test orders with everything under them. Per order: void the number first (a repeat is
// harmless), delete the children, delete the order row last, so an interrupted run leaves a consistent subset
// that the next run finishes. The caller loops while `remaining` is true.
export async function purgeTestOrders(
  sdk: OrdersSdk,
  input: { confirm?: unknown; actor: string },
): Promise<PurgeCounts> {
  if (input.confirm !== CONFIRM_PHRASE) throw fail('bad_input', `confirm must be exactly "${CONFIRM_PHRASE}"`);
  const page = await sdk.data.list({ table: 'orders', where: { is_test: true }, limit: ORDERS_PER_CALL });
  const counts: PurgeCounts = {
    orders: 0,
    order_lines: 0,
    payments: 0,
    order_transitions: 0,
    order_changes: 0,
    checkout_attempts: 0,
    numbers_voided: 0,
    remaining: page.next_cursor !== null,
  };
  for (const order of page.items) {
    if (order.is_test !== true) continue; // never delete on anything but an exact true
    if (typeof order.number === 'string' && typeof order.series === 'string') {
      try {
        // The runtime numbers area asks for the document fields on void too.
        await sdk.numbers.void({
          series: order.series,
          number: order.number,
          reason: 'test order purged',
          document_type: ORDER_DOCUMENT,
          document_id: String(order.attempt_id),
        });
        counts.numbers_voided += 1;
      } catch (error) {
        const code = (error as { code?: string }).code;
        if (code !== 'conflict' && code !== 'not_found') throw error; // already void, or never issued
      }
    }
    for (const table of ['order_changes', 'order_transitions', 'payments', 'order_lines'] as const) {
      counts[table] += await deleteRows(sdk, table, await listAll(sdk, { table, where: { order_id: order.id } }));
    }
    counts.checkout_attempts += await deleteRows(
      sdk,
      'checkout_attempts',
      await listAll(sdk, { table: 'checkout_attempts', where: { attempt_id: order.attempt_id } }),
    );
    await sdk.data.delete({ table: 'orders', id: order.id });
    counts.orders += 1;
  }
  await sdk.audit.record({ action: 'orders.purge_test', details: { ...counts, actor: input.actor } });
  return counts;
}
```

`listAll`, `fail`, `OrdersSdk` and `Row` come from `transitions.ts` of the first draft. Route handler glue: `purgeTest` reads `body.confirm`, calls `purgeTestOrders`, returns the counts; the host enforces `orders:purge` and the idempotency key before the handler runs.

### plugins/orders/src/draft.ts

```ts
// Staff-created orders before payment. A draft holds the priced snapshot and nothing else: no number, no
// reservation, no payment row. Converting runs the same steps as checkout (reserve, authorize, allocate,
// write, commit, emit) and moves the order from draft to open through the transition check. The attempt row
// records progress exactly as checkout does, so a retry with the same key finishes what is left.
import type { Plain } from '@stallforge/plugin-sdk';
import { allocateOrderNumber, pickMode, readMode, type StoreMode } from './numbering.ts';
import { captureAfterPlacement, extendPendingHold, placementPlan, sessionInput, readCaptureMode } from './payments.ts';
import {
  applyOrderChange,
  fail,
  initialChange,
  listAll,
  placementStates,
  type OrdersSdk,
  type Row,
} from './transitions.ts';

// The steps conversion borrows from checkout. checkout.ts should export the real ones; this shape lets the
// logic here be tested with plain fakes. ASSUMED service names: inventory.reserve, release, commit.
export type ConvertSteps = {
  reserve(input: { attemptId: string; lines: Row[] }): Promise<void>;
  release(attemptId: string): Promise<void>;
  authorize(input: {
    order: Row;
    attemptId: string;
    payment: { provider: string; token: string };
  }): Promise<{ provider: string; provider_ref: string; status: string }>;
  commit(attemptId: string): Promise<void>;
};

export function defaultConvertSteps(sdk: OrdersSdk): ConvertSteps {
  return {
    async reserve({ attemptId, lines }) {
      await sdk.plugins.call({
        plugin: 'inventory',
        service: 'reserve',
        input: {
          attempt_id: attemptId,
          kind: 'checkout',
          lines: lines.map((line) => ({ variant_id: String(line.variant_id), quantity: Number(line.quantity) })),
        },
      });
    },
    async release(attemptId) {
      await sdk.plugins.call({ plugin: 'inventory', service: 'release', input: { attempt_id: attemptId } });
    },
    async authorize({ order, attemptId, payment }) {
      const session = (await sdk.slots.call({
        slot: 'payment',
        provider: payment.provider,
        handler: 'createSession',
        input: sessionInput({
          orderId: order.id,
          amount: String(order.total),
          currency: String(order.currency),
          mode: order.is_test === true ? 'test' : 'live',
          captureMode: await readCaptureMode(sdk),
        }),
      })) as { session_id: string };
      // The token goes to the provider and is never stored or logged here.
      const answer = (await sdk.slots.call({
        slot: 'payment',
        provider: payment.provider,
        handler: 'authorize',
        input: { session_id: session.session_id, token: payment.token },
      })) as { status: string };
      void attemptId;
      return { provider: payment.provider, provider_ref: session.session_id, status: answer.status };
    },
    async commit(attemptId) {
      await sdk.plugins.call({ plugin: 'inventory', service: 'commit', input: { attempt_id: attemptId } });
    },
  };
}

type Snapshot = {
  currency: string;
  lines: Record<string, Plain>[];
  subtotal: string;
  shipping_total: string;
  tax_total: string;
  total: string;
  ship_to: Plain;
  email?: string | null;
  billing_address?: Plain;
  customer_id?: string | null;
};

// ASSUMED column names; checkout already maps a snapshot to rows, so reuse that mapping when it exists.
function orderColumns(snap: Snapshot, attemptId: string, mode: StoreMode): Record<string, unknown> {
  return {
    ...placementStates({ authorization: 'draft' }),
    currency: snap.currency,
    subtotal: snap.subtotal,
    shipping_total: snap.shipping_total,
    tax_total: snap.tax_total,
    total: snap.total,
    ship_to: snap.ship_to,
    exchange_rate: '1',
    snapshot_version: 1,
    attempt_id: attemptId,
    placed_at: null,
    number: null,
    series: null,
    is_test: mode === 'test',
    email: snap.email ?? null,
    billing_address: snap.billing_address ?? null,
    customer_id: snap.customer_id ?? null,
  };
}

const lineColumns = (orderId: string, line: Record<string, Plain>) => ({
  order_id: orderId,
  variant_id: line.variant_id,
  title: line.title,
  sku: line.sku,
  unit_price: line.unit_price,
  quantity: line.quantity,
  line_total: line.line_total,
  tax_class: line.tax_class ?? null,
  tax_lines: line.tax_lines ?? [],
});

export async function createDraft(
  sdk: OrdersSdk,
  input: { cartId: string; key: string; actor: string; now?: string },
): Promise<Row> {
  if (typeof input.cartId !== 'string' || input.cartId === '') throw fail('bad_input', 'cart_id is required');
  const at = input.now ?? new Date().toISOString();
  const snap = (await sdk.plugins.call({ plugin: 'cart', service: 'snapshot', input: { cart_id: input.cartId } })) as unknown as Snapshot;
  const attemptId = `draft:${input.key}`;
  const claim = await sdk.data.insert_if_absent({
    table: 'orders',
    key: ['attempt_id'],
    row: orderColumns(snap, attemptId, await readMode(sdk)),
  });
  const order = claim.row;
  // A crash after the order insert and before this batch is repaired by a repeat: no change row means no lines yet.
  const changes = await sdk.data.list({ table: 'order_changes', where: { order_id: order.id }, limit: 1 });
  if (changes.items.length === 0) {
    await sdk.data.batch({
      operations: [
        ...snap.lines.map((line) => ({ op: 'insert', table: 'order_lines', row: lineColumns(order.id, line) })),
        { op: 'insert', ...initialChange(order.id, 'draft_created', at, input.actor) },
      ],
    });
  }
  return order;
}

export async function convertDraft(
  sdk: OrdersSdk,
  steps: ConvertSteps,
  input: { orderId: string; key: string; payment: { provider: string; token: string }; actor: string; now?: string },
): Promise<{ order: Row; replayed: boolean }> {
  const attemptId = input.key;
  const order = await sdk.data.get({ table: 'orders', id: input.orderId });
  const found = (await sdk.data.list({ table: 'checkout_attempts', where: { attempt_id: attemptId }, limit: 1 })).items[0];

  // A repeat of a conversion that already wrote the order: finish what is left and return it.
  if (found && found.state === 'placed' && found.order_id === order.id) {
    await finalize(sdk, steps, found, order);
    return { order: await sdk.data.get({ table: 'orders', id: order.id }), replayed: true };
  }
  if (order.state !== 'draft') throw fail('conflict', `order is ${String(order.state)}, only a draft can be converted`);

  const mode = await pickMode(sdk, { is_test: order.is_test });
  const claim = await sdk.data.insert_if_absent({
    table: 'checkout_attempts',
    key: ['attempt_id'],
    row: { attempt_id: attemptId, state: 'started', order_id: order.id, committed: false, emitted: false, error_code: null, is_test: mode === 'test' },
  });
  const lines = await listAll(sdk, { table: 'order_lines', where: { order_id: order.id } });

  // 1. reserve. A short line fails here and nothing else has happened.
  await steps.reserve({ attemptId, lines });
  // 2. authorize. Never retried; a failure gives the stock back.
  let auth: { provider: string; provider_ref: string; status: string };
  try {
    auth = await steps.authorize({ order, attemptId, payment: input.payment });
    if (auth.status !== 'authorized' && auth.status !== 'captured') {
      throw fail('conflict', `the payment answered ${auth.status}`);
    }
  } catch (error) {
    await steps.release(attemptId).catch(() => null);
    await sdk.data
      .update({ table: 'checkout_attempts', id: claim.row.id, patch: { state: 'failed', error_code: (error as { code?: string }).code ?? 'internal_error' }, expected_version: claim.row.version })
      .catch(() => null);
    throw error;
  }
  const plan = placementPlan(auth.status);
  // 3. allocate last, 4. write order, ledger and attempt progress in one batch.
  const issued = await allocateOrderNumber(sdk, { attemptId, mode });
  const at = input.now ?? new Date().toISOString();
  const ledger: Record<string, unknown>[] = [
    {
      op: 'insert',
      table: 'payments',
      row: { order_id: order.id, provider: auth.provider, kind: 'authorization', amount: String(order.total), status: plan.authorizationStatus === 'succeeded' ? 'succeeded' : 'pending', provider_ref: auth.provider_ref, op_key: `auth:${attemptId}` },
    },
  ];
  if (auth.status === 'captured')
    ledger.push({
      op: 'insert',
      table: 'payments',
      row: { order_id: order.id, provider: auth.provider, kind: 'capture', amount: String(order.total), status: 'succeeded', provider_ref: auth.provider_ref, op_key: `capture:${attemptId}` },
    });
  await applyOrderChange(sdk, {
    order,
    patch: { number: issued.number, series: issued.series, is_test: issued.is_test, placed_at: at },
    transitions: [
      { dimension: 'order', to: 'open' },
      { dimension: 'payment', to: auth.status === 'captured' ? 'captured' : 'authorized' },
    ],
    kind: 'convert',
    summary: { attempt_id: attemptId },
    actor: input.actor,
    now: at,
    extraOps: [
      ...ledger,
      { op: 'update', table: 'checkout_attempts', id: claim.row.id, patch: { state: 'placed' }, expected_version: claim.row.version },
    ],
  });
  const placed = (await sdk.data.list({ table: 'checkout_attempts', where: { attempt_id: attemptId }, limit: 1 })).items[0] as Row;
  await finalize(sdk, steps, placed, order);
  return { order: await sdk.data.get({ table: 'orders', id: order.id }), replayed: false };
}

// Commit the hold, announce the order and capture in automatic mode, each once. The attempt row remembers what
// was done, so a repeat skips finished steps.
async function finalize(sdk: OrdersSdk, steps: ConvertSteps, attempt: Row, order: Row): Promise<void> {
  let row = attempt;
  if (row.committed !== true) {
    await steps.commit(String(row.attempt_id));
    row = await sdk.data.update({ table: 'checkout_attempts', id: row.id, patch: { committed: true }, expected_version: row.version });
  }
  if (row.emitted !== true) {
    const fresh = await sdk.data.get({ table: 'orders', id: order.id });
    await sdk.events.emit('order.placed', { order_id: order.id, number: String(fresh.number) });
    row = await sdk.data.update({ table: 'checkout_attempts', id: row.id, patch: { emitted: true }, expected_version: row.version });
    await captureAfterPlacement(sdk, { orderId: order.id, attemptId: String(row.attempt_id) });
  }
}

const DELETE_BATCH = 50;

// Only a draft can be deleted. Its rows go with it; this and the purge are the only places that delete
// ledger rows, because a draft was never an issued order.
export async function deleteDraft(sdk: OrdersSdk, input: { id: string }): Promise<{ deleted: true }> {
  const order = await sdk.data.get({ table: 'orders', id: input.id });
  if (order.state !== 'draft') throw fail('conflict', 'only a draft can be deleted');
  const children: { table: string; id: string }[] = [];
  for (const table of ['order_lines', 'order_changes', 'order_transitions']) {
    for (const row of await listAll(sdk, { table, where: { order_id: order.id } })) children.push({ table, id: row.id });
  }
  for (let at = 0; at < children.length; at += DELETE_BATCH) {
    await sdk.data.batch({ operations: children.slice(at, at + DELETE_BATCH).map((c) => ({ op: 'delete', ...c })) });
  }
  await sdk.data.batch({
    operations: [{ op: 'delete', table: 'orders', id: order.id, expected_version: order.version }],
    preconditions: [{ kind: 'version_is', table: 'orders', id: order.id, version: order.version }],
  });
  return { deleted: true };
}
```

Notes for the executor on `draft.ts`: remove the unused `extendPendingHold` and `Plain` imports if lint flags them; `{ op: 'insert', ...initialChange(...) }` works because `initialChange` returns `{ table, row }`. Pending conversion is refused with `conflict` because the plan defines no draft state for it. The route handlers (`createDraftRoute`, `convertDraftRoute`, `deleteDraftRoute`) only read the body, build `defaultConvertSteps(ctx.sdk)` and call these functions; the idempotency key is the attempt id.

### packages/runtime/test/fixtures/pending-payment/plugin.json

Test-only fixture, not `required`. The `sdk` range, `entry` path and the `dependencies` range are copied from the nearest sibling fixture by the executor.

```json
{
  "manifest_version": 0,
  "name": "pending-payment",
  "version": "0.1.0",
  "license": "Apache-2.0",
  "type": "payment",
  "sdk": "^0.4.0",
  "entry": "src/index.ts",
  "capabilities": ["data:own", "events:emit", "plugins:call"],
  "dependencies": [{ "plugin": "orders", "range": "*" }],
  "slots": [{ "slot": "payment", "mode": "multi" }],
  "policies": [{ "resource": "pending-payment", "operations": ["write"] }],
  "tables": [
    {
      "name": "sessions",
      "columns": [
        { "name": "order_id", "type": "text" },
        { "name": "status", "type": "text" },
        { "name": "amount", "type": "money" },
        { "name": "currency", "type": "text" },
        { "name": "captured", "type": "money" }
      ],
      "indexes": [{ "columns": ["order_id"] }]
    }
  ],
  "routes": [{ "method": "POST", "path": "/settle", "handler": "settle", "policy": "pending-payment:write" }],
  "events": { "emits": ["payment.status_changed"] }
}
```

### packages/runtime/test/fixtures/pending-payment/src/index.ts

```ts
// A test-only payment provider that accepts a payment as pending. The token tok_pending leaves the session
// pending; any other token authorizes. A staff call to /settle plays the provider's later answer and hands it to
// the orders service, which is how a real provider's webhook handler would do it.
import type { Handlers, PluginModule } from '@stallforge/plugin-sdk';

const fail = (code: string, message: string) => Object.assign(new Error(message), { code });

export default {
  async activate() {},
  async dispose() {},
} satisfies PluginModule;

export const handlers: Handlers = {
  async createSession(input, ctx) {
    if (typeof input.test_mode !== 'boolean') throw fail('bad_input', 'test_mode is required');
    const row = await ctx.sdk.data.insert({
      table: 'sessions',
      row: {
        order_id: String(input.order_id),
        status: 'created',
        amount: String(input.amount),
        currency: String(input.currency),
        captured: '0',
      },
    });
    return { session_id: row.id, status: 'created' };
  },
  async authorize(input, ctx) {
    const row = await ctx.sdk.data.get({ table: 'sessions', id: String(input.session_id) });
    const status = input.token === 'tok_pending' ? 'pending' : 'authorized';
    await ctx.sdk.data.update({ table: 'sessions', id: row.id, patch: { status }, expected_version: row.version });
    return { status, code: null, redirect_url: null };
  },
  async capture(input, ctx) {
    const row = await ctx.sdk.data.get({ table: 'sessions', id: String(input.session_id) });
    const amount = input.amount === undefined ? String(row.amount) : String(input.amount);
    await ctx.sdk.data.update({
      table: 'sessions',
      id: row.id,
      patch: { status: 'captured', captured: amount },
      expected_version: row.version,
    });
    return { status: 'captured', captured: amount };
  },
  async voidPayment(input, ctx) {
    const row = await ctx.sdk.data.get({ table: 'sessions', id: String(input.session_id) });
    await ctx.sdk.data.update({ table: 'sessions', id: row.id, patch: { status: 'canceled' }, expected_version: row.version });
    return { status: 'canceled' };
  },
  async refund(input, ctx) {
    const row = await ctx.sdk.data.get({ table: 'sessions', id: String(input.session_id) });
    if (BigInt(String(input.amount)) > BigInt(String(row.captured))) throw fail('refund_rejected', 'more than captured');
    return { status: 'refunded', refunded: String(input.amount) };
  },
  async getStatus(input, ctx) {
    const row = await ctx.sdk.data.get({ table: 'sessions', id: String(input.session_id) });
    return {
      session_id: row.id,
      order_id: row.order_id,
      status: row.status,
      amount: row.amount,
      currency: row.currency,
      captured: row.captured,
    } as Record<string, never>;
  },
  // Plays the provider's later answer for a pending session.
  async settle(input, ctx) {
    const body = (input.body ?? {}) as { session_id?: string; status?: string };
    if (typeof body.session_id !== 'string' || !['authorized', 'captured', 'failed'].includes(String(body.status)))
      throw fail('bad_input', 'session_id and a status of authorized, captured or failed are required');
    const row = await ctx.sdk.data.get({ table: 'sessions', id: body.session_id });
    await ctx.sdk.data.update({ table: 'sessions', id: row.id, patch: { status: body.status }, expected_version: row.version });
    const result = await ctx.sdk.plugins.call({
      plugin: 'orders',
      service: 'payment_event',
      input: { provider: ctx.plugin.name, provider_ref: row.id, status: body.status },
    });
    return { status: 200, headers: {}, body: result };
  },
};
```

### packages/runtime/test/e2e/orders.e2e.test.mjs

`bootCommerce`, its option names, the signed-in request helper and the routes of the other plugins are ASSUMED; they come from earlier plans. Adapt the helper block at the top to the real return value of `bootCommerce` and keep the scenarios. Seeding a product, price, stock, shipping option and cart is the same as in the checkout e2e test; it is reduced to one `seedCart` helper here.

```js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bootCommerce } from '../setup/commerce.mjs';

const fixture = new URL('../fixtures/pending-payment/', import.meta.url).pathname;

// ASSUMED helpers: `kernel.staff` is a signed-in request function, `kernel.setSetting(plugin, key, value)`
// writes a store setting through the host settings route, `seedCart` builds a priced cart with stock.
async function boot(t) {
  const kernel = await bootCommerce(t, { extraPlugins: [fixture] });
  const post = (path, body, key) =>
    kernel.staff('POST', `/plugins/${path}`, body, key ? { 'idempotency-key': key } : {});
  const get = (path) => kernel.staff('GET', `/plugins/${path}`);
  return { kernel, post, get };
}
const checkout = (post, cartId, token, key) =>
  post('orders/checkout', { cart_id: cartId, payment: { provider: 'payment-manual', token } }, key);

test('one checkout shows its states, ledger, transition log and gapless change versions', async (t) => {
  const { kernel, post, get } = await boot(t);
  const cart = await kernel.seedCart();
  const placed = await checkout(post, cart.id, 'test', 'k-1');
  assert.equal(placed.status, 201);
  const order = placed.body;
  assert.equal(order.state, 'open');
  const transition = await post(`orders/orders/${order.id}/transition`, { dimension: 'order', to: 'completed', reason: 'done' }, 'k-2');
  assert.equal(transition.status, 200);
  const bad = await post(`orders/orders/${order.id}/transition`, { dimension: 'order', to: 'open' }, 'k-3');
  assert.equal(bad.status, 409);
  const changes = await kernel.rows('orders', 'order_changes', { order_id: order.id }); // ASSUMED test read helper
  const seqs = changes.map((row) => row.seq).sort((a, b) => a - b);
  assert.deepEqual(seqs, seqs.map((_, i) => i + 1));
  assert.equal((await get(`orders/orders/${order.id}`)).body.state, 'completed');
});

test('a pending payment makes a pending order that payment_event opens', async (t) => {
  const { kernel, post, get } = await boot(t);
  const cart = await kernel.seedCart();
  const placed = await post(
    'orders/checkout',
    { cart_id: cart.id, payment: { provider: 'pending-payment', token: 'tok_pending' } },
    'k-p1',
  );
  assert.equal(placed.status, 201);
  assert.deepEqual([placed.body.state, placed.body.payment_state], ['pending', 'not_paid']);
  const hold = await kernel.rows('inventory', 'reservations', { attempt_id: 'k-p1' });
  assert.ok(hold.every((row) => row.hold_kind === 'pending'));
  const session = await kernel.rows('pending-payment', 'sessions', { order_id: placed.body.id });
  const settle = (status) => post('pending-payment/settle', { session_id: session[0].id, status }, `s-${status}`);
  assert.equal((await settle('authorized')).status, 200);
  const opened = (await get(`orders/orders/${placed.body.id}`)).body;
  assert.deepEqual([opened.state, opened.payment_state], ['open', 'authorized']);
  const again = await post('pending-payment/settle', { session_id: session[0].id, status: 'authorized' }, 's-again');
  assert.equal(again.body.applied, false);
});

test('the three capture modes, partial capture and a refund', async (t) => {
  const { kernel, post, get } = await boot(t);
  for (const [mode, expected] of [['automatic', 'captured'], ['manual', 'authorized'], ['on_fulfillment', 'authorized']]) {
    await kernel.setSetting('orders', 'capture_mode', mode);
    const cart = await kernel.seedCart();
    const placed = await checkout(post, cart.id, 'test', `cm-${mode}`);
    assert.equal(placed.body.payment_state, expected, mode);
  }
  await kernel.setSetting('orders', 'capture_mode', 'manual');
  const placed = await checkout(post, (await kernel.seedCart()).id, 'test', 'cm-partial');
  const id = placed.body.id;
  const partial = await post(`orders/orders/${id}/capture`, { amount: '100' }, 'cap-1');
  assert.equal(partial.status, 200);
  assert.equal((await get(`orders/orders/${id}`)).body.payment_state, 'partially_captured');
  await post(`orders/orders/${id}/capture`, {}, 'cap-2');
  const refund = await post(`orders/orders/${id}/refund`, { amount: '50', refund_key: 'ref-1' }, 'ref-1');
  assert.equal(refund.status, 200);
  assert.equal((await get(`orders/orders/${id}`)).body.payment_state, 'partially_refunded');
  const over = await post(`orders/orders/${id}/refund`, { amount: '99999999', refund_key: 'ref-2' }, 'ref-2');
  assert.equal(over.status, 400);
});

test('test orders use the test series and purge removes them while a live order survives', async (t) => {
  const { kernel, post, get } = await boot(t);
  await kernel.setSetting('orders', 'mode', 'test');
  const testOrder = (await checkout(post, (await kernel.seedCart()).id, 'test', 'n-test')).body;
  await kernel.setSetting('orders', 'mode', 'live');
  const liveOrder = (await checkout(post, (await kernel.seedCart()).id, 'test', 'n-live')).body;
  assert.notEqual(testOrder.number, liveOrder.number);
  const wrong = await post('orders/orders/purge-test', { confirm: 'yes' }, 'pg-0');
  assert.equal(wrong.status, 400);
  const purged = await post('orders/orders/purge-test', { confirm: 'purge test orders' }, 'pg-1');
  assert.equal(purged.status, 200);
  assert.equal((await get(`orders/orders/${testOrder.id}`)).status, 404);
  assert.equal((await get(`orders/orders/${liveOrder.id}`)).status, 200);
  await kernel.setSetting('orders', 'mode', 'test');
  const next = (await checkout(post, (await kernel.seedCart()).id, 'test', 'n-test-2')).body;
  assert.notEqual(next.number, testOrder.number);
});

test('a draft converts to an open order', async (t) => {
  const { kernel, post, get } = await boot(t);
  const cart = await kernel.seedCart();
  const draft = (await post('orders/orders/draft', { cart_id: cart.id }, 'd-1')).body;
  assert.equal(draft.state, 'draft');
  assert.equal(draft.number, null);
  const converted = await post(`orders/orders/${draft.id}/convert`, { payment: { provider: 'payment-manual', token: 'test' } }, 'd-2');
  assert.equal(converted.status, 200);
  const order = (await get(`orders/orders/${draft.id}`)).body;
  assert.equal(order.state, 'open');
  assert.ok(order.number);
  const del = await kernel.staff('DELETE', `/plugins/orders/orders/${draft.id}`, undefined, { 'idempotency-key': 'd-3' });
  assert.equal(del.status, 409);
});
```

The skip rule of the repository's PostgreSQL tests (`not run: no Docker and no PG_TEST_ADMIN_URL`, see `plugins/database-postgres/test/adjust.test.ts:6-8`) is how `bootCommerce` should report a missing server; the executor keeps whatever `bootCommerce` does. Docs addition for `docs/plugins/orders.md` ("Try It" and links to `cart.md` and `start-here.md`) is prose only and not drafted.

## 4. Verified against real code

- Numbers contract: allocate is idempotent per document until voided, a voided number is never reissued, void never removes the row, allocation runs in its own transaction, series name pattern: `packages/contracts/specs/numbers.md:6-25`; `packages/contracts/src/numbers/reference-series.mjs:5,69-117`.
- Runtime numbers area wants `document_type` and `document_id` on `void`, name pattern allows hyphen at the area but the definition does not: `packages/runtime/src/numbers/area.mjs:6-17`; `packages/runtime/src/numbers/series.mjs:16`.
- SDK exposes `numbers.void` and `audit.record`, capabilities `numbers:use` and `audit:write`: `packages/plugin-sdk/types/sdk.d.ts` (NumbersArea, AuditArea); `packages/plugin-sdk/src/facade.mjs:12-13,24`.
- Batch limit 50 operations and delete operation shape: `packages/contracts/specs/data-api.md:20-22`; `packages/contracts/types/data-api.d.ts` (BatchOperation, DeleteInput).
- A route handler receives `{ method, path, params, query, headers, body }`: `packages/plugin-sdk/src/host-fake.mjs:356-365`; `packages/plugin-sdk/types/host-contract.d.ts` (RouteRequest). Handler answers `{ status, headers, body }` via `normalizeRouteAnswer`.
- Fixture style (plugin.json shape, handlers, `data:own`, slot claim `multi`): `packages/plugin-sdk/fixtures/fake-payment/plugin.json`, `.../index.mjs`; TypeScript fixture style `packages/plugin-sdk/fixtures/hello/index.ts`.
- PostgreSQL test skip convention: `plugins/database-postgres/test/adjust.test.ts:6-8`.
- Checkout attempt columns `state`, `order_id`, `committed`, `emitted`, `error_code` and the saga order: the checkout plan text only, not code.

## 5. Not verified / assumed

- Everything under `plugins/orders` (column names, `checkout_attempts` shape, whether `placed_at` can be null for a draft), `plugins/inventory` service names `reserve`, `release`, `commit`, and the `cart.snapshot` result fields (`variant_id`, `title`, `sku`, `tax_class`, `email`, `billing_address`, `customer_id`). `placed_at` and `number` must be nullable for drafts.
- Who defines the series `order` and `order_test` per store. No SDK call defines a series and no plan I read does; the memory test helper defines them itself. Their format (prefix, padding) is a guess; the test series needs a different prefix or the pair unique key is what keeps them apart.
- How `bootCommerce` returns requests, settings writes and row reads (`kernel.staff`, `kernel.setSetting`, `kernel.rows`, `kernel.seedCart`, option `extraPlugins`). The e2e file is a scenario outline in code, not a runnable file. The e2e file was not run and PostgreSQL was not available to me.
- The e2e route paths (`/plugins/orders/orders/...`) copy the plan text; plan 05-04 lists `/plugins/orders/orders/:id` for reads, but the transition and draft paths in the plan have no `/orders` prefix repeat, so the real mount may differ.
- Whether the host passes the route Idempotency-Key into the handler or only enforces it before the handler. Conversion uses its own `key` argument; the route glue must pass the header value.
- Crash safety of `convertDraft` after `allocateOrderNumber` and before the batch: a retry reuses the number (allocation is keyed by the attempt id); a retry also repeats `reserve` and `authorize`, so reserve must be idempotent per attempt and authorize may be called twice. Checkout has the same exposure.
- Purge deletes ledger rows (changes, transitions) of test orders and of drafts, as the plan requires. That is the only exception to append-only and it lives in `purgeTestOrders` and `deleteDraft`.
- `numbers.void` may reject with codes other than `conflict` and `not_found` for an unknown series; the draft rethrows them.
- A draft recreated after a crash between order insert and the lines batch is filled from a fresh snapshot, which can differ from the first read if prices moved.
- The docs additions ("Try It", links) and the `docs/plugins/orders.md` sections for all three plans are not drafted.
