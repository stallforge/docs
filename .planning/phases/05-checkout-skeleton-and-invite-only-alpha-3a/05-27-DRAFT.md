# Draft code for plan 05-27 (order state dimensions, transition log, change ledger, payment ledger, capture modes)

**UNTESTED DRAFT.** Nothing here was run, type-checked or linted. The plan paths `plugins/orders/*`, `plugins/cart/*` and the host states area do not exist at the `active-dev` HEAD I read, so every call into them is written against the API the earlier plans declare and is marked ASSUMED. The executor must treat the code as a starting point and let the real tests decide.

Two decisions in this draft come from reading real code and differ from the plan text. Both are listed again at the end.

1. A plugin cannot choose a row id, so the order row and the rows that point at it cannot be created in one `data.batch`. The change ledger therefore keys on `(order_id, seq)` and `seq` always equals the order row version after the write. Every later write to an order goes through one function, `applyOrderChange`, which updates the order and appends the transition rows and the change row in one batch.
2. `data.batch` failures on a `version_is` precondition come back as `precondition_failed`, and `data.update` stale versions as `version_conflict`. The plan says the caller sees `conflict`. The draft maps both to `conflict` with `details.reason = "stale_version"`.

## 1. Behavior list

Transitions and ledger (`plugins/orders/test/transitions.test.ts`)

- The manifest declares the four dimensions with the default state sets and the allowed pairs; nothing leaves `canceled` (order), `completed` (order), `refunded` (payment), `canceled` (fulfillment).
- A state another plugin adds to a dimension, with its own transitions, passes `states.check`.
- `placementStates` gives open/authorized, open/captured, pending/not_paid and draft/not_paid, always fulfillment `unfulfilled` and return `none`.
- `transitionOrder` updates the order, appends one transition row and one change row in one batch; the change `seq` equals the new order version.
- A disallowed pair is `conflict` and writes no row.
- A stale order read is `conflict` with reason `stale_version` and writes no row.
- Two parallel transitions from one read: exactly one wins, the ledger holds seq 1 and 2.
- Ten sequential transitions leave the change seq values 1 to 11 without a gap, equal to the order version.
- The same `(order_id, seq)` cannot be inserted twice.
- `order_transitions` and `order_changes` are only ever inserted by the source (source scan).

Payments (`plugins/orders/test/payments.test.ts`)

- Ledger table: rows to totals to payment state; failed rows and pending rows do not count as money.
- A refund above captured minus refunded is `bad_input` and no provider call happens.
- Capture amount defaults to the remaining authorization; above it is `bad_input`.
- `createSession` input always carries a boolean `test_mode`, true when the store mode is `test`.
- automatic: capture after placement uses the attempt id as key; a second call is a replay with no second provider call.
- automatic failure: the order stays authorized, a `capture` row with status `failed` exists, `payment.capture_failed` is emitted.
- manual: nothing is captured after placement; a partial capture gives `partially_captured`; the rest gives `captured`.
- on_fulfillment: a move to `partially_fulfilled` captures nothing; the first move to `fulfilled` or `shipped` captures once.
- refund: calls the provider with `refund_key`, writes a ledger row, moves the payment state, writes an audit entry; the same key twice is a replay.

## 2. Failing tests first

### plugins/orders/test/support/memory-sdk.ts

New helper, not in the plan's file list (the plan lists no shared test support). Plans 05-28 and 05-29 reuse it. It wraps the repository's own reference store and number series, so the data semantics (versions, preconditions, filter allow-list, unique keys) are the real contract, not a hand-written copy. If the executor prefers, inline it into each test file instead.

```ts
// An in-memory SDK for unit tests of the orders and inventory plugins. It backs `data` with the contract
// reference store and `numbers` with the reference series, reads the plugin's real manifest for its tables,
// and answers `states.check` from the union of the manifests it is given, like the host does.
import { createReferenceStore } from '#contracts/src/data-api/reference-store.mjs';
import { createReferenceNumbers } from '#contracts/src/numbers/reference-series.mjs';

type Fn = (input: Record<string, unknown>) => unknown | Promise<unknown>;
type Manifest = {
  name: string;
  tables?: { name: string; columns: { name: string; type: string; nullable?: boolean }[] }[];
  settings?: { key: string; default?: string | number | boolean }[];
  states?: Record<string, { add?: string[]; transitions?: { from: string; to: string }[] }>;
};
type SeriesDef = {
  name: string;
  prefix?: string;
  include_year: boolean;
  pad_width: number;
  start: number;
  scope_level: 'store' | 'tenant';
};

const coded = (code: string, message: string, details: Record<string, unknown> | null = null) =>
  Object.assign(new Error(message), { code, details });

export const SCOPE = { tenant: 't1', store: 's1' };

export function memorySdk(options: {
  plugin: string;
  manifests: Manifest[];
  settings?: Record<string, string | number | boolean>;
  seriesDefs?: SeriesDef[];
  slots?: Record<string, Record<string, Fn>>;
  services?: Record<string, Record<string, Fn>>;
}) {
  const own = options.manifests.find((manifest) => manifest.name === options.plugin);
  if (!own) throw new Error(`no manifest for ${options.plugin}`);
  const store = createReferenceStore();
  store.declare(options.plugin, own.tables ?? []);
  const numbers = createReferenceNumbers();
  for (const def of options.seriesDefs ?? []) numbers.define(SCOPE, def);
  const emitted: { name: string; payload: unknown }[] = [];
  const audit: { action: string; target?: string; details?: unknown }[] = [];
  const calls: { kind: 'slot' | 'service'; target: string; name: string; input: unknown }[] = [];

  const run = <T>(fn: () => T): Promise<T> => Promise.resolve().then(fn);
  const data = Object.fromEntries(
    ['get', 'list', 'insert', 'insert_if_absent', 'update', 'delete', 'batch', 'adjust'].map((op) => [
      op,
      (input: unknown) => run(() => store.execute(SCOPE, options.plugin, op, input)),
    ]),
  );

  const sdk = {
    data,
    numbers: {
      allocate: (input: unknown) => run(() => numbers.allocate(SCOPE, input)),
      void: (input: unknown) => run(() => numbers.void(SCOPE, input)),
    },
    settings: {
      get: (key: string) =>
        run(() => options.settings?.[key] ?? own.settings?.find((item) => item.key === key)?.default ?? null),
    },
    events: {
      emit: (name: string, payload?: unknown) =>
        run(() => {
          emitted.push({ name, payload });
          return { delivered: 0 };
        }),
    },
    audit: {
      record: (input: { action: string; target?: string; details?: unknown }) =>
        run(() => {
          audit.push(input);
          return { recorded: true };
        }),
    },
    states: {
      check: ({ dimension, from, to }: { dimension: string; from: string; to: string }) =>
        run(() => {
          const machines = options.manifests.map((m) => m.states?.[dimension]).filter((m) => m !== undefined);
          const known = new Set(machines.flatMap((m) => m?.add ?? []));
          const pairs = machines.flatMap((m) => m?.transitions ?? []);
          if (known.has(from) && known.has(to) && pairs.some((p) => p.from === from && p.to === to))
            return { allowed: true as const };
          const next = pairs.filter((p) => p.from === from).map((p) => p.to);
          throw coded('conflict', `${dimension} cannot move from ${from} to ${to}`, { allowed: next.sort() });
        }),
    },
    slots: {
      call: (input: { slot: string; handler: string; input: unknown; provider?: string }) =>
        run(async () => {
          const handler = options.slots?.[input.provider ?? '']?.[input.handler];
          if (!handler) throw coded('not_found', `no ${input.slot} provider ${input.provider} handler ${input.handler}`);
          calls.push({ kind: 'slot', target: input.provider ?? '', name: input.handler, input: input.input });
          return structuredClone(await handler(structuredClone(input.input) as Record<string, unknown>));
        }),
    },
    plugins: {
      call: (input: { plugin: string; service: string; input: unknown }) =>
        run(async () => {
          const handler = options.services?.[input.plugin]?.[input.service];
          if (!handler) throw coded('not_found', `no service ${input.plugin}.${input.service}`);
          calls.push({ kind: 'service', target: input.plugin, name: input.service, input: input.input });
          return structuredClone(await handler(structuredClone(input.input) as Record<string, unknown>));
        }),
    },
  };

  const defaults: Record<string, unknown> = {
    text: 'x',
    integer: 0,
    bigint_string: '0',
    money: '0',
    boolean: false,
    json: {},
    timestamp_iso: '2030-01-01T00:00:00.000Z',
  };

  return {
    sdk,
    store,
    numbers,
    emitted,
    audit,
    calls,
    count: (table: string) => store.rowCount(SCOPE, options.plugin, table),
    // Inserts a row, filling every required column of the real manifest table with a neutral value.
    async seed(table: string, overrides: Record<string, unknown> = {}) {
      const declared = own.tables?.find((item) => item.name === table);
      if (!declared) throw new Error(`table ${table} is not in the manifest`);
      const row: Record<string, unknown> = {};
      for (const column of declared.columns) if (!column.nullable) row[column.name] = defaults[column.type];
      return store.execute(SCOPE, options.plugin, 'insert', { table, row: { ...row, ...overrides } });
    },
  };
}

export type MemorySdk = ReturnType<typeof memorySdk>;
```

### plugins/orders/test/transitions.test.ts

```ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { initialChange, placementStates, transitionOrder, applyOrderChange } from '../src/transitions.ts';
import { memorySdk } from './support/memory-sdk.ts';

const manifest = JSON.parse(readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'));
const rejectsCode = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: { code?: string }) => error.code === code);

async function newOrder(h: ReturnType<typeof memorySdk>, overrides: Record<string, unknown> = {}) {
  const order = await h.seed('orders', {
    state: 'open',
    payment_state: 'authorized',
    fulfillment_state: 'unfulfilled',
    return_state: 'none',
    ...overrides,
  });
  await h.sdk.data.insert(initialChange(order.id, 'placed', '2030-01-01T00:00:00.000Z', 'system'));
  return order;
}
const harness = (extra: Record<string, unknown> = {}) => memorySdk({ plugin: 'orders', manifests: [manifest], ...extra });

describe('default state sets', () => {
  test('the manifest declares four dimensions', () => {
    assert.deepEqual(Object.keys(manifest.states).sort(), ['fulfillment', 'order', 'payment', 'return']);
    assert.ok(manifest.states.order.add.includes('draft'));
    assert.deepEqual(manifest.states.return.add, ['none']);
  });

  for (const [dimension, from, to, allowed] of [
    ['order', 'open', 'completed', true],
    ['order', 'open', 'canceled', true],
    ['order', 'pending', 'open', true],
    ['order', 'draft', 'open', true],
    ['order', 'canceled', 'open', false],
    ['order', 'completed', 'open', false],
    ['payment', 'authorized', 'captured', true],
    ['payment', 'authorized', 'voided', true],
    ['payment', 'captured', 'refunded', true],
    ['payment', 'partially_refunded', 'partially_refunded', true],
    ['payment', 'refunded', 'captured', false],
    ['payment', 'refunded', 'partially_refunded', false],
    ['fulfillment', 'unfulfilled', 'fulfilled', true],
    ['fulfillment', 'canceled', 'fulfilled', false],
  ] as const) {
    test(`${dimension}: ${from} to ${to} is ${allowed ? 'allowed' : 'refused'}`, async () => {
      const h = harness();
      const check = h.sdk.states.check({ dimension, from, to });
      if (allowed) assert.deepEqual(await check, { allowed: true });
      else await rejectsCode(check, 'conflict');
    });
  }

  test('a state added by another plugin joins the union', async () => {
    const extra = { name: 'disputes', states: { payment: { add: ['disputed'], transitions: [{ from: 'captured', to: 'disputed' }] } } };
    const h = memorySdk({ plugin: 'orders', manifests: [manifest, extra] });
    assert.deepEqual(await h.sdk.states.check({ dimension: 'payment', from: 'captured', to: 'disputed' }), { allowed: true });
  });
});

describe('placement states', () => {
  test('each authorization outcome maps to its dimensions', () => {
    const rest = { fulfillment_state: 'unfulfilled', return_state: 'none' };
    assert.deepEqual(placementStates({ authorization: 'authorized' }), { state: 'open', payment_state: 'authorized', ...rest });
    assert.deepEqual(placementStates({ authorization: 'captured' }), { state: 'open', payment_state: 'captured', ...rest });
    assert.deepEqual(placementStates({ authorization: 'pending' }), { state: 'pending', payment_state: 'not_paid', ...rest });
    assert.deepEqual(placementStates({ authorization: 'draft' }), { state: 'draft', payment_state: 'not_paid', ...rest });
  });
});

describe('transitionOrder', () => {
  test('writes the order, one transition row and one change row together', async () => {
    const h = harness();
    const order = await newOrder(h);
    const next = await transitionOrder(h.sdk, { orderId: order.id, dimension: 'order', to: 'completed', reason: 'done', actor: 'staff-1' });
    assert.equal(next.state, 'completed');
    assert.equal(next.version, 2);
    const transitions = (await h.sdk.data.list({ table: 'order_transitions', where: { order_id: order.id } })).items;
    assert.equal(transitions.length, 1);
    assert.deepEqual(
      [transitions[0].dimension, transitions[0].from_state, transitions[0].to_state, transitions[0].actor, transitions[0].reason],
      ['order', 'open', 'completed', 'staff-1', 'done'],
    );
    const changes = (await h.sdk.data.list({ table: 'order_changes', where: { order_id: order.id }, order_by: { column: 'seq' } })).items;
    assert.deepEqual(changes.map((c) => [c.seq, c.kind]), [[1, 'placed'], [2, 'transition']]);
    assert.equal(changes[1].seq, next.version);
  });

  test('a disallowed pair is conflict and writes nothing', async () => {
    const h = harness();
    const order = await newOrder(h, { state: 'canceled' });
    await rejectsCode(transitionOrder(h.sdk, { orderId: order.id, dimension: 'order', to: 'open', actor: 'staff-1' }), 'conflict');
    assert.equal(h.count('order_transitions'), 0);
    assert.equal(h.count('order_changes'), 1);
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).version, 1);
  });

  test('a stale order is conflict with a stale_version reason and writes nothing', async () => {
    const h = harness();
    const order = await newOrder(h);
    await transitionOrder(h.sdk, { orderId: order.id, dimension: 'fulfillment', to: 'fulfilled', actor: 'a' });
    const before = [h.count('order_transitions'), h.count('order_changes')];
    await assert.rejects(
      applyOrderChange(h.sdk, { order, transitions: [{ dimension: 'order', to: 'completed' }], kind: 'transition', actor: 'a' }),
      (error: { code?: string; details?: { reason?: string } }) => error.code === 'conflict' && error.details?.reason === 'stale_version',
    );
    assert.deepEqual([h.count('order_transitions'), h.count('order_changes')], before);
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).state, 'open');
  });

  test('two parallel transitions from one read: one wins', async () => {
    const h = harness();
    const order = await newOrder(h);
    const results = await Promise.allSettled([
      transitionOrder(h.sdk, { orderId: order.id, dimension: 'order', to: 'completed', actor: 'a' }),
      transitionOrder(h.sdk, { orderId: order.id, dimension: 'order', to: 'canceled', actor: 'b' }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
    assert.equal(h.count('order_changes'), 2);
    assert.equal(h.count('order_transitions'), 1);
  });

  test('ten transitions leave gapless change versions equal to the order version', async () => {
    const h = harness();
    const order = await newOrder(h);
    await transitionOrder(h.sdk, { orderId: order.id, dimension: 'fulfillment', to: 'partially_fulfilled', actor: 'a' });
    for (let i = 0; i < 9; i += 1)
      await transitionOrder(h.sdk, { orderId: order.id, dimension: 'fulfillment', to: 'partially_fulfilled', actor: 'a' });
    const changes = (await h.sdk.data.list({ table: 'order_changes', where: { order_id: order.id }, order_by: { column: 'seq' }, limit: 50 })).items;
    assert.deepEqual(changes.map((c) => c.seq), Array.from({ length: 11 }, (_, i) => i + 1));
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).version, 11);
  });

  test('the same seq cannot be written twice for one order', async () => {
    const h = harness();
    const order = await newOrder(h);
    await rejectsCode(h.sdk.data.insert(initialChange(order.id, 'placed', '2030-01-01T00:00:00.000Z', 'system')), 'conflict');
  });
});

describe('append-only ledgers', () => {
  test('the source only inserts into order_transitions and order_changes', () => {
    for (const file of ['transitions.ts', 'payments.ts']) {
      const text = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
      for (const match of text.matchAll(/table: 'order_(transitions|changes)'/g)) {
        const before = text.slice(Math.max(0, (match.index ?? 0) - 120), match.index);
        assert.match(before, /op: 'insert'|function initialChange/, `${file} touches ${match[0]} without an insert`);
      }
    }
  });
});
```

### plugins/orders/test/payments.test.ts

```ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import {
  captureAfterPlacement,
  captureOnFulfillment,
  captureOrder,
  derivePaymentState,
  refundOrder,
  sessionInput,
  summarize,
} from '../src/payments.ts';
import { initialChange, transitionOrder } from '../src/transitions.ts';
import { memorySdk } from './support/memory-sdk.ts';

const manifest = JSON.parse(readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'));
const rejectsCode = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: { code?: string }) => error.code === code);

// A scripted payment provider that follows the payment contract. It records every call.
function provider(options: { failCapture?: boolean } = {}) {
  const log: { handler: string; input: Record<string, unknown> }[] = [];
  const captured = new Map<string, bigint>();
  const refunds = new Map<string, string>();
  const note = (handler: string, input: Record<string, unknown>) => log.push({ handler, input });
  return {
    log,
    handlers: {
      createSession(input: Record<string, unknown>) {
        note('createSession', input);
        if (typeof input.test_mode !== 'boolean') throw Object.assign(new Error('test_mode is required'), { code: 'bad_input' });
        return { session_id: 'ps_1', status: 'created' };
      },
      capture(input: Record<string, unknown>) {
        note('capture', input);
        if (options.failCapture) throw Object.assign(new Error('provider down'), { code: 'unavailable' });
        const now = (captured.get(String(input.session_id)) ?? 0n) + BigInt(String(input.amount));
        captured.set(String(input.session_id), now);
        return { status: 'captured', captured: String(now) };
      },
      refund(input: Record<string, unknown>) {
        note('refund', input);
        const key = String(input.refund_key);
        if (refunds.has(key)) return { status: 'refunded', refunded: refunds.get(key) };
        refunds.set(key, String(input.amount));
        return { status: 'refunded', refunded: String(input.amount) };
      },
    },
  };
}

async function authorizedOrder(h: ReturnType<typeof memorySdk>, amount = '1000') {
  const order = await h.seed('orders', {
    state: 'open',
    payment_state: 'authorized',
    fulfillment_state: 'unfulfilled',
    return_state: 'none',
    attempt_id: 'att_1',
    total: amount,
    currency: 'USD',
  });
  await h.sdk.data.insert(initialChange(order.id, 'placed', '2030-01-01T00:00:00.000Z', 'system'));
  await h.seed('payments', { order_id: order.id, provider: 'prov', kind: 'authorization', amount, status: 'succeeded', provider_ref: 'ps_1' });
  return order;
}
const setup = (settings: Record<string, string> = {}, p = provider()) => ({
  p,
  h: memorySdk({ plugin: 'orders', manifests: [manifest], settings, slots: { prov: p.handlers } }),
});
const ledger = async (h: ReturnType<typeof memorySdk>, orderId: string) =>
  (await h.sdk.data.list({ table: 'payments', where: { order_id: orderId } })).items;

describe('ledger arithmetic', () => {
  const row = (kind: string, amount: string, status = 'succeeded') => ({ kind, amount, status });
  for (const [name, rows, state] of [
    ['empty', [], 'not_paid'],
    ['authorized', [row('authorization', '1000')], 'authorized'],
    ['partly captured', [row('authorization', '1000'), row('capture', '400')], 'partially_captured'],
    ['captured', [row('authorization', '1000'), row('capture', '1000')], 'captured'],
    ['partly refunded', [row('authorization', '1000'), row('capture', '1000'), row('refund', '300')], 'partially_refunded'],
    ['refunded', [row('authorization', '1000'), row('capture', '1000'), row('refund', '1000')], 'refunded'],
    ['failed capture does not count', [row('authorization', '1000'), row('capture', '1000', 'failed')], 'authorized'],
    ['pending capture does not count', [row('authorization', '1000'), row('capture', '1000', 'pending')], 'authorized'],
    ['voided', [row('authorization', '1000'), row('void', '1000')], 'voided'],
  ] as const)
    test(name, () => assert.equal(derivePaymentState(summarize([...rows])), state));

  test('totals are exact for amounts beyond the safe integer range', () => {
    const t = summarize([row('authorization', '9007199254740993'), row('capture', '9007199254740993')]);
    assert.equal(t.captured, 9007199254740993n);
  });
});

describe('session input', () => {
  test('test_mode follows the store mode and the capture method follows the capture mode', () => {
    const base = { orderId: 'o1', amount: '500', currency: 'USD' };
    assert.deepEqual(sessionInput({ ...base, mode: 'test', captureMode: 'automatic' }), {
      order_id: 'o1', amount: '500', currency: 'USD', capture_method: 'automatic', test_mode: true,
    });
    const live = sessionInput({ ...base, mode: 'live', captureMode: 'manual' });
    assert.equal(live.test_mode, false);
    assert.equal(live.capture_method, 'manual');
  });
});

describe('capture modes', () => {
  test('automatic: captures after placement and a second call is a replay', async () => {
    const { h, p } = setup({ capture_mode: 'automatic' });
    const order = await authorizedOrder(h);
    const first = await captureAfterPlacement(h.sdk, { orderId: order.id, attemptId: 'att_1' });
    assert.equal(first?.captured, true);
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).payment_state, 'captured');
    const again = await captureAfterPlacement(h.sdk, { orderId: order.id, attemptId: 'att_1' });
    assert.equal(again?.replayed, true);
    assert.equal(p.log.filter((c) => c.handler === 'capture').length, 1);
  });

  test('automatic: a provider failure keeps the order authorized and records the failure', async () => {
    const { h } = setup({ capture_mode: 'automatic' }, provider({ failCapture: true }));
    const order = await authorizedOrder(h);
    const result = await captureAfterPlacement(h.sdk, { orderId: order.id, attemptId: 'att_1' });
    assert.equal(result?.captured, false);
    const fresh = await h.sdk.data.get({ table: 'orders', id: order.id });
    assert.deepEqual([fresh.state, fresh.payment_state], ['open', 'authorized']);
    const failed = (await ledger(h, order.id)).filter((r) => r.kind === 'capture');
    assert.deepEqual(failed.map((r) => r.status), ['failed']);
    assert.deepEqual(h.emitted.map((e) => e.name), ['payment.capture_failed']);
  });

  test('manual: nothing is captured after placement; partial then rest', async () => {
    const { h } = setup({ capture_mode: 'manual' });
    const order = await authorizedOrder(h);
    assert.equal(await captureAfterPlacement(h.sdk, { orderId: order.id, attemptId: 'att_1' }), null);
    await captureOrder(h.sdk, { orderId: order.id, amount: '400', opKey: 'k1' });
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).payment_state, 'partially_captured');
    await rejectsCode(captureOrder(h.sdk, { orderId: order.id, amount: '700', opKey: 'k2' }), 'bad_input');
    await captureOrder(h.sdk, { orderId: order.id, opKey: 'k3' });
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).payment_state, 'captured');
    assert.equal(summarize(await ledger(h, order.id)).captured, 1000n);
  });

  test('on_fulfillment: captures at the first fulfilled or shipped state only', async () => {
    const { h, p } = setup({ capture_mode: 'on_fulfillment' });
    const order = await authorizedOrder(h);
    assert.equal(await captureAfterPlacement(h.sdk, { orderId: order.id, attemptId: 'att_1' }), null);
    await transitionOrder(h.sdk, { orderId: order.id, dimension: 'fulfillment', to: 'partially_fulfilled', actor: 'a' });
    assert.equal(await captureOnFulfillment(h.sdk, { orderId: order.id, dimension: 'fulfillment', from: 'unfulfilled', to: 'partially_fulfilled' }), null);
    await transitionOrder(h.sdk, { orderId: order.id, dimension: 'fulfillment', to: 'fulfilled', actor: 'a' });
    const done = await captureOnFulfillment(h.sdk, { orderId: order.id, dimension: 'fulfillment', from: 'partially_fulfilled', to: 'fulfilled' });
    assert.equal(done?.captured, true);
    assert.equal(p.log.filter((c) => c.handler === 'capture').length, 1);
    await transitionOrder(h.sdk, { orderId: order.id, dimension: 'fulfillment', to: 'shipped', actor: 'a' });
    assert.equal(await captureOnFulfillment(h.sdk, { orderId: order.id, dimension: 'fulfillment', from: 'fulfilled', to: 'shipped' }), null);
  });
});

describe('refunds', () => {
  async function capturedOrder() {
    const s = setup({ capture_mode: 'manual' });
    const order = await authorizedOrder(s.h);
    await captureOrder(s.h.sdk, { orderId: order.id, opKey: 'cap' });
    return { ...s, order };
  }

  test('a refund above the captured amount is bad_input and calls no provider', async () => {
    const { h, p, order } = await capturedOrder();
    await rejectsCode(refundOrder(h.sdk, { orderId: order.id, amount: '1001', refundKey: 'r1', actor: 'a' }), 'bad_input');
    assert.equal(p.log.filter((c) => c.handler === 'refund').length, 0);
  });

  test('partial then full refund moves the payment state and audits', async () => {
    const { h, p, order } = await capturedOrder();
    await refundOrder(h.sdk, { orderId: order.id, amount: '300', refundKey: 'r1', actor: 'a' });
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).payment_state, 'partially_refunded');
    await rejectsCode(refundOrder(h.sdk, { orderId: order.id, amount: '701', refundKey: 'r2', actor: 'a' }), 'bad_input');
    await refundOrder(h.sdk, { orderId: order.id, amount: '700', refundKey: 'r3', actor: 'a' });
    assert.equal((await h.sdk.data.get({ table: 'orders', id: order.id })).payment_state, 'refunded');
    assert.deepEqual(p.log.filter((c) => c.handler === 'refund').map((c) => c.input.refund_key), ['r1', 'r3']);
    assert.equal(h.audit.length, 2);
  });

  test('the same refund key twice is a replay', async () => {
    const { h, p, order } = await capturedOrder();
    await refundOrder(h.sdk, { orderId: order.id, amount: '300', refundKey: 'r1', actor: 'a' });
    const again = await refundOrder(h.sdk, { orderId: order.id, amount: '300', refundKey: 'r1', actor: 'a' });
    assert.equal(again.replayed, true);
    assert.equal(p.log.filter((c) => c.handler === 'refund').length, 1);
  });

  test('a provider refusal marks the row failed and rethrows the provider code', async () => {
    const s = await capturedOrder();
    s.p.handlers.refund = () => {
      throw Object.assign(new Error('no'), { code: 'refund_rejected' });
    };
    await rejectsCode(refundOrder(s.h.sdk, { orderId: s.order.id, amount: '100', refundKey: 'r1', actor: 'a' }), 'refund_rejected');
    const refund = (await ledger(s.h, s.order.id)).find((r) => r.kind === 'refund');
    assert.equal(refund?.status, 'failed');
  });
});
```

## 3. Implementation

### plugins/orders/plugin.json (fragments to merge, not a whole file)

The `states` key, settings, tables and policies. Table fragments show only what this plan adds; the columns plan 05-04 already declared stay. Column and key names are ASSUMED to fit what plan 05-04 chose (`orders`, `payments`, `checkout_attempts`). Every filtered column is part of an index or unique key because the data API filters only those.

```json
{
  "states": {
    "order": {
      "add": ["draft", "pending", "open", "completed", "canceled"],
      "transitions": [
        { "from": "draft", "to": "open" },
        { "from": "pending", "to": "open" },
        { "from": "pending", "to": "canceled" },
        { "from": "open", "to": "completed" },
        { "from": "open", "to": "canceled" }
      ]
    },
    "payment": {
      "add": ["not_paid", "authorized", "partially_captured", "captured", "partially_refunded", "refunded", "failed", "voided"],
      "transitions": [
        { "from": "not_paid", "to": "authorized" },
        { "from": "not_paid", "to": "captured" },
        { "from": "not_paid", "to": "failed" },
        { "from": "authorized", "to": "partially_captured" },
        { "from": "authorized", "to": "captured" },
        { "from": "authorized", "to": "voided" },
        { "from": "authorized", "to": "failed" },
        { "from": "partially_captured", "to": "partially_captured" },
        { "from": "partially_captured", "to": "captured" },
        { "from": "partially_captured", "to": "partially_refunded" },
        { "from": "partially_captured", "to": "refunded" },
        { "from": "captured", "to": "partially_refunded" },
        { "from": "captured", "to": "refunded" },
        { "from": "partially_refunded", "to": "partially_refunded" },
        { "from": "partially_refunded", "to": "refunded" }
      ]
    },
    "fulfillment": {
      "add": ["unfulfilled", "partially_fulfilled", "fulfilled", "shipped", "delivered", "canceled"],
      "transitions": [
        { "from": "unfulfilled", "to": "partially_fulfilled" },
        { "from": "unfulfilled", "to": "fulfilled" },
        { "from": "unfulfilled", "to": "shipped" },
        { "from": "unfulfilled", "to": "canceled" },
        { "from": "partially_fulfilled", "to": "partially_fulfilled" },
        { "from": "partially_fulfilled", "to": "fulfilled" },
        { "from": "partially_fulfilled", "to": "shipped" },
        { "from": "partially_fulfilled", "to": "canceled" },
        { "from": "fulfilled", "to": "shipped" },
        { "from": "fulfilled", "to": "delivered" },
        { "from": "shipped", "to": "delivered" }
      ]
    },
    "return": { "add": ["none"], "transitions": [] }
  },
  "settings": [
    { "key": "mode", "type": "enum", "values": ["test", "live"], "default": "test", "label": "Store mode" },
    { "key": "capture_mode", "type": "enum", "values": ["automatic", "on_fulfillment", "manual"], "default": "automatic", "label": "When to capture payment" }
  ],
  "policies": [{ "resource": "orders", "operations": ["read", "write"] }],
  "events": { "emits": ["payment.capture_failed"] },
  "tables": [
    {
      "name": "order_transitions",
      "columns": [
        { "name": "order_id", "type": "text" },
        { "name": "dimension", "type": "text" },
        { "name": "from_state", "type": "text" },
        { "name": "to_state", "type": "text" },
        { "name": "actor", "type": "text" },
        { "name": "reason", "type": "text", "nullable": true },
        { "name": "at", "type": "timestamp_iso" }
      ],
      "indexes": [{ "columns": ["order_id"] }]
    },
    {
      "name": "order_changes",
      "columns": [
        { "name": "order_id", "type": "text" },
        { "name": "seq", "type": "integer" },
        { "name": "kind", "type": "text" },
        { "name": "summary", "type": "json" },
        { "name": "actor", "type": "text" },
        { "name": "at", "type": "timestamp_iso" }
      ],
      "unique": [["order_id", "seq"]]
    }
  ]
}
```

Also add to `orders`: `return_state` text, `email` text, `billing_address` json, `customer_id` text nullable (all three nullable except `return_state`); to `payments`: `op_key` text nullable with `"unique": [["op_key"]]` and an index on `provider_ref` and on `order_id` (if 05-04 did not index them). Checkout should write `op_key: "auth:<attempt id>"` on its authorization row.

Routes `POST /orders/:id/transition`, `POST /orders/:id/capture`, `POST /orders/:id/refund` are thin: parse the body, call the function below, return `{ order }` fields. `transition` calls `captureOnFulfillment` after a successful fulfillment transition and swallows its error because the transition already committed. The actor id and the Idempotency-Key header reach a handler through fields I could not verify (see the assumed list); use `actorOf(input)` below.

### plugins/orders/src/transitions.ts

```ts
// The transition engine. Every write to an order goes through applyOrderChange, which checks each state move
// against the host states area, then writes the order update, the transition rows and one change row in a
// single batch guarded by the order version. The change seq equals the order version after the write, so
// seq values never repeat or skip as long as nothing else updates an order.
import type { Plain } from '@stallforge/plugin-sdk';

export type Row = { id: string; version: number; [column: string]: unknown };
type Op = Record<string, unknown>;

// The calls this plugin makes. Method syntax keeps the real SDK object assignable to this shape.
export type OrdersSdk = {
  data: {
    get(input: Op): Promise<Row>;
    list(input: Op): Promise<{ items: Row[]; next_cursor: string | null }>;
    insert(input: Op): Promise<Row>;
    insert_if_absent(input: Op): Promise<{ inserted: boolean; row: Row }>;
    update(input: Op): Promise<Row>;
    delete(input: Op): Promise<unknown>;
    batch(input: { operations: Op[]; preconditions?: Op[] }): Promise<{ results: unknown[] }>;
  };
  settings: { get(key: string): Promise<string | number | boolean | null> };
  events: { emit(name: string, payload?: Plain): Promise<unknown> };
  audit: { record(input: { action: string; target?: string; details?: Plain }): Promise<unknown> };
  numbers: {
    allocate(input: Op): Promise<{ series: string; number: string; value: number; issued_at: string; created: boolean }>;
    void(input: Op): Promise<unknown>;
  };
  // ASSUMED shapes, added to the SDK by earlier work: states.check, slots.call, plugins.call.
  states: { check(input: { dimension: string; from: string; to: string }): Promise<{ allowed: true }> };
  slots: { call(input: { slot: string; handler: string; input: Plain; provider?: string }): Promise<Plain> };
  plugins: { call(input: { plugin: string; service: string; input: Plain }): Promise<Plain> };
};

export const DIMENSIONS = ['order', 'payment', 'fulfillment', 'return'] as const;
export type Dimension = (typeof DIMENSIONS)[number];

// The order column that holds each dimension.
export const STATE_COLUMN: Record<Dimension, string> = {
  order: 'state',
  payment: 'payment_state',
  fulfillment: 'fulfillment_state',
  return: 'return_state',
};

export function fail(code: string, message: string, details: Record<string, Plain> | null = null): Error {
  return Object.assign(new Error(message), { code, details });
}

export const isCode = (error: unknown, ...codes: string[]): boolean =>
  codes.includes((error as { code?: string } | null)?.code ?? '');

export const isStale = (error: unknown): boolean =>
  isCode(error, 'conflict') && (error as { details?: { reason?: string } | null }).details?.reason === 'stale_version';

// ASSUMED: the host may pass the signed-in actor in the route input. Until that is confirmed, fall back to a
// fixed label so the ledger column is never empty.
export function actorOf(input: Record<string, unknown>): string {
  const actor = input.actor as { id?: unknown } | undefined;
  return typeof actor?.id === 'string' && actor.id !== '' ? actor.id : 'staff';
}

export function placementStates(input: { authorization: 'authorized' | 'captured' | 'pending' | 'draft' }) {
  const rest = { fulfillment_state: 'unfulfilled', return_state: 'none' };
  switch (input.authorization) {
    case 'authorized':
      return { state: 'open', payment_state: 'authorized', ...rest };
    case 'captured':
      return { state: 'open', payment_state: 'captured', ...rest };
    case 'pending':
      return { state: 'pending', payment_state: 'not_paid', ...rest };
    case 'draft':
      return { state: 'draft', payment_state: 'not_paid', ...rest };
  }
}

// The first change row of an order, written right after the order row exists.
export function initialChange(orderId: string, kind: string, at: string, actor: string): Op {
  return { table: 'order_changes', row: { order_id: orderId, seq: 1, kind, summary: {}, actor, at } };
}

export async function listAll(sdk: Pick<OrdersSdk, 'data'>, input: Op): Promise<Row[]> {
  const items: Row[] = [];
  let cursor: string | null = null;
  do {
    const page = await sdk.data.list({ ...input, limit: 200, cursor });
    items.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor);
  return items;
}

export type ChangeInput = {
  order: Row;
  transitions?: { dimension: Dimension; to: string }[];
  patch?: Record<string, unknown>;
  kind: string;
  summary?: Record<string, Plain>;
  actor: string;
  reason?: string | null;
  now?: string;
  extraOps?: Op[];
  extraPreconditions?: Op[];
};

// Checks every move, then writes the order, the transition rows, the change row and any extra operations in
// one batch. A stale order or a disallowed pair writes nothing.
export async function applyOrderChange(sdk: OrdersSdk, input: ChangeInput): Promise<Row> {
  const { order } = input;
  const at = input.now ?? new Date().toISOString();
  const patch: Record<string, unknown> = { ...(input.patch ?? {}) };
  const log: Op[] = [];
  const moves: Plain[] = [];
  for (const step of input.transitions ?? []) {
    const column = STATE_COLUMN[step.dimension];
    if (column in patch) throw fail('bad_input', `${column} is set twice in one change`);
    const from = String(order[column]);
    await sdk.states.check({ dimension: step.dimension, from, to: step.to });
    patch[column] = step.to;
    moves.push({ dimension: step.dimension, from, to: step.to });
    log.push({
      op: 'insert',
      table: 'order_transitions',
      row: {
        order_id: order.id,
        dimension: step.dimension,
        from_state: from,
        to_state: step.to,
        actor: input.actor,
        reason: input.reason ?? null,
        at,
      },
    });
  }
  if (Object.keys(patch).length === 0) throw fail('bad_input', 'an order change needs a patch or a transition');
  const operations: Op[] = [
    { op: 'update', table: 'orders', id: order.id, patch, expected_version: order.version },
    ...log,
    {
      op: 'insert',
      table: 'order_changes',
      row: {
        order_id: order.id,
        seq: order.version + 1,
        kind: input.kind,
        summary: { ...(input.summary ?? {}), moves },
        actor: input.actor,
        at,
      },
    },
    ...(input.extraOps ?? []),
  ];
  try {
    await sdk.data.batch({
      operations,
      preconditions: [
        { kind: 'version_is', table: 'orders', id: order.id, version: order.version },
        ...(input.extraPreconditions ?? []),
      ],
    });
  } catch (error) {
    if (isCode(error, 'precondition_failed', 'version_conflict'))
      throw fail('conflict', 'the order changed while this change was prepared', { reason: 'stale_version' });
    throw error;
  }
  return sdk.data.get({ table: 'orders', id: order.id });
}

export async function transitionOrder(
  sdk: OrdersSdk,
  input: { orderId: string; dimension: Dimension; to: string; reason?: string | null; actor: string; now?: string },
): Promise<Row> {
  const order = await sdk.data.get({ table: 'orders', id: input.orderId });
  const from = String(order[STATE_COLUMN[input.dimension]]);
  return applyOrderChange(sdk, {
    order,
    transitions: [{ dimension: input.dimension, to: input.to }],
    kind: 'transition',
    summary: { dimension: input.dimension, from, to: input.to },
    actor: input.actor,
    reason: input.reason ?? null,
    now: input.now,
  });
}

// Re-reads the order and runs `run` again when the write lost a race, up to `attempts` times. A disallowed
// move is never retried.
export async function withFreshOrder<T>(
  sdk: OrdersSdk,
  orderId: string,
  run: (order: Row) => Promise<T>,
  attempts = 3,
): Promise<T> {
  for (let tries = 1; ; tries += 1) {
    const order = await sdk.data.get({ table: 'orders', id: orderId });
    try {
      return await run(order);
    } catch (error) {
      if (tries >= attempts || !isStale(error)) throw error;
    }
  }
}

const TRANSITION_KEYS = new Set(['dimension', 'to', 'reason']);

export function parseTransitionBody(body: unknown): { dimension: Dimension; to: string; reason: string | null } {
  const input = (body ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(input)) if (!TRANSITION_KEYS.has(key)) throw fail('bad_input', `unknown field ${key}`);
  if (!DIMENSIONS.includes(input.dimension as Dimension)) throw fail('bad_input', 'dimension is not known');
  if (typeof input.to !== 'string' || !/^[a-z][a-z0-9_]{0,40}$/.test(input.to)) throw fail('bad_input', 'to is not a state name');
  if (input.reason !== undefined && (typeof input.reason !== 'string' || input.reason.length > 500))
    throw fail('bad_input', 'reason must be text up to 500 characters');
  return { dimension: input.dimension as Dimension, to: input.to, reason: (input.reason as string | undefined) ?? null };
}
```

### plugins/orders/src/payments.ts

```ts
// The payment ledger: authorizations, captures, refunds and voids as rows, capture timing and refunds.
// Provider calls go through the payment slot. A ledger row is claimed first (status pending) under a unique
// op_key, the provider is called, then the row and the order state move together in one batch.
// Amounts are digit strings of minor units; sums use BigInt so they are exact. Provider payloads and tokens
// are never written to a table.
import type { Plain } from '@stallforge/plugin-sdk';
import {
  applyOrderChange,
  fail,
  listAll,
  type OrdersSdk,
  type Row,
  withFreshOrder,
} from './transitions.ts';

export type LedgerRow = { kind: unknown; status: unknown; amount: unknown; op_key?: unknown };
export type Totals = { authorized: bigint; captured: bigint; refunded: bigint; voided: bigint; pendingRefunds: bigint };
export type CaptureMode = 'automatic' | 'on_fulfillment' | 'manual';

const POSITIVE = /^[1-9][0-9]{0,18}$/;

// Only rows whose status is `succeeded` count as money. A pending refund is tracked on its own so two
// refunds at once cannot spend the same balance.
export function summarize(rows: LedgerRow[], options: { ignoreOpKey?: string } = {}): Totals {
  const totals: Totals = { authorized: 0n, captured: 0n, refunded: 0n, voided: 0n, pendingRefunds: 0n };
  for (const row of rows) {
    const amount = BigInt(String(row.amount));
    if (row.status === 'succeeded') {
      if (row.kind === 'authorization') totals.authorized += amount;
      else if (row.kind === 'capture') totals.captured += amount;
      else if (row.kind === 'refund') totals.refunded += amount;
      else if (row.kind === 'void') totals.voided += amount;
    } else if (row.status === 'pending' && row.kind === 'refund' && row.op_key !== options.ignoreOpKey) {
      totals.pendingRefunds += amount;
    }
  }
  return totals;
}

export function derivePaymentState(t: Totals): string {
  if (t.refunded > 0n) return t.refunded >= t.captured ? 'refunded' : 'partially_refunded';
  if (t.captured > 0n) return t.captured >= t.authorized ? 'captured' : 'partially_captured';
  if (t.voided > 0n && t.voided >= t.authorized) return 'voided';
  return t.authorized > 0n ? 'authorized' : 'not_paid';
}

function positive(value: unknown, label: string): bigint {
  if (typeof value !== 'string' || !POSITIVE.test(value)) throw fail('bad_input', `${label} must be a string of minor units above zero`);
  return BigInt(value);
}

export function captureAmount(t: Totals, requested?: string): bigint {
  const remaining = t.authorized - t.captured;
  if (remaining <= 0n) throw fail('bad_input', 'nothing is left to capture');
  if (requested === undefined) return remaining;
  const amount = positive(requested, 'amount');
  if (amount > remaining) throw fail('bad_input', 'capture is more than the authorized amount', { remaining: String(remaining) });
  return amount;
}

export function refundAmount(t: Totals, requested: unknown): bigint {
  const amount = positive(requested, 'amount');
  const balance = t.captured - t.refunded - t.pendingRefunds;
  if (amount > balance) throw fail('bad_input', 'refund is more than the captured amount left', { balance: String(balance) });
  return amount;
}

export function sessionInput(input: { orderId: string; amount: string; currency: string; mode: string; captureMode: string }) {
  return {
    order_id: input.orderId,
    amount: input.amount,
    currency: input.currency,
    capture_method: input.captureMode === 'automatic' ? 'automatic' : 'manual',
    test_mode: input.mode !== 'live',
  };
}

export async function readCaptureMode(sdk: Pick<OrdersSdk, 'settings'>): Promise<CaptureMode> {
  const value = await sdk.settings.get('capture_mode');
  return value === 'manual' || value === 'on_fulfillment' ? value : 'automatic';
}

export type CaptureResult = { captured: boolean; replayed?: boolean; amount?: string };

export async function captureOrder(
  sdk: OrdersSdk,
  input: { orderId: string; amount?: string; opKey: string; actor?: string; now?: string },
): Promise<CaptureResult> {
  const order = await sdk.data.get({ table: 'orders', id: input.orderId });
  if (order.state === 'canceled') throw fail('conflict', 'a canceled order cannot be captured');
  if (order.payment_state !== 'authorized' && order.payment_state !== 'partially_captured')
    throw fail('conflict', `payment is ${String(order.payment_state)} and cannot be captured`);
  const rows = await listAll(sdk, { table: 'payments', where: { order_id: order.id } });
  const existing = rows.find((row) => row.op_key === input.opKey);
  if (existing?.status === 'succeeded') return { captured: true, replayed: true, amount: String(existing.amount) };
  if (existing?.status === 'failed') throw fail('conflict', 'a capture with this key failed; send a new key');
  const auth = rows.find((row) => row.kind === 'authorization' && row.status === 'succeeded');
  if (!auth) throw fail('conflict', 'the order has no authorization to capture');
  const amount = existing ? BigInt(String(existing.amount)) : captureAmount(summarize(rows), input.amount);
  const claim = await sdk.data.insert_if_absent({
    table: 'payments',
    key: ['op_key'],
    row: {
      order_id: order.id,
      kind: 'capture',
      provider: auth.provider,
      amount: String(amount),
      status: 'pending',
      provider_ref: auth.provider_ref,
      op_key: input.opKey,
    },
  });
  try {
    const answer = (await sdk.slots.call({
      slot: 'payment',
      provider: String(auth.provider),
      handler: 'capture',
      input: { session_id: String(auth.provider_ref), amount: String(amount) },
    })) as { status?: string };
    if (answer.status !== 'captured') throw fail('conflict', `the provider answered ${String(answer.status)} to a capture`);
  } catch (error) {
    await sdk.data
      .update({ table: 'payments', id: claim.row.id, patch: { status: 'failed' }, expected_version: claim.row.version })
      .catch(() => null);
    await sdk.events.emit('payment.capture_failed', {
      order_id: order.id,
      op_key: input.opKey,
      code: (error as { code?: string }).code ?? 'internal_error',
    });
    throw error;
  }
  // The provider has captured. Finalize in a loop that survives a lost version race without calling it again.
  await withFreshOrder(sdk, order.id, async (fresh) => {
    const ledger = await listAll(sdk, { table: 'payments', where: { order_id: order.id } });
    const mine = ledger.find((row) => row.op_key === input.opKey) as Row;
    const target = derivePaymentState(summarize(ledger.map((row) => (row.id === mine.id ? { ...row, status: 'succeeded' } : row))));
    return applyOrderChange(sdk, {
      order: fresh,
      transitions: [{ dimension: 'payment', to: target }],
      kind: 'capture',
      summary: { amount: String(amount), op_key: input.opKey },
      actor: input.actor ?? 'system',
      now: input.now,
      extraOps: [{ op: 'update', table: 'payments', id: mine.id, patch: { status: 'succeeded' }, expected_version: mine.version }],
    });
  });
  return { captured: true, amount: String(amount) };
}

// Automatic mode: capture right after the order write, keyed by the attempt id so a retry is a replay. A
// failure leaves the order open and authorized; captureOrder has already written the failed row and event.
export async function captureAfterPlacement(
  sdk: OrdersSdk,
  input: { orderId: string; attemptId: string },
): Promise<CaptureResult | null> {
  if ((await readCaptureMode(sdk)) !== 'automatic') return null;
  try {
    return await captureOrder(sdk, { orderId: input.orderId, opKey: `capture:${input.attemptId}` });
  } catch {
    return { captured: false };
  }
}

const CAPTURE_STATES = new Set(['fulfilled', 'shipped']);
const PAST_STATES = new Set(['fulfilled', 'shipped', 'delivered']);

// on_fulfillment mode: capture when the fulfillment dimension first reaches fulfilled or shipped.
export async function captureOnFulfillment(
  sdk: OrdersSdk,
  input: { orderId: string; dimension: string; from: string; to: string },
): Promise<CaptureResult | null> {
  if ((await readCaptureMode(sdk)) !== 'on_fulfillment') return null;
  if (input.dimension !== 'fulfillment' || !CAPTURE_STATES.has(input.to) || PAST_STATES.has(input.from)) return null;
  try {
    return await captureOrder(sdk, { orderId: input.orderId, opKey: `fulfil:${input.orderId}` });
  } catch {
    return { captured: false };
  }
}

export type RefundResult = { refunded: string; replayed?: boolean };

export async function refundOrder(
  sdk: OrdersSdk,
  input: { orderId: string; amount: unknown; refundKey: string; actor: string; now?: string },
): Promise<RefundResult> {
  if (typeof input.refundKey !== 'string' || input.refundKey === '') throw fail('bad_input', 'refund_key is required');
  const opKey = `refund:${input.refundKey}`;
  const order = await sdk.data.get({ table: 'orders', id: input.orderId });
  const rows = await listAll(sdk, { table: 'payments', where: { order_id: order.id } });
  const existing = rows.find((row) => row.op_key === opKey);
  if (existing?.status === 'succeeded') return { refunded: String(existing.amount), replayed: true };
  if (existing?.status === 'failed') throw fail('conflict', 'a refund with this key failed; send a new key');
  const amount = existing ? BigInt(String(existing.amount)) : refundAmount(summarize(rows, { ignoreOpKey: opKey }), input.amount);
  const capture = rows.find((row) => row.kind === 'capture' && row.status === 'succeeded');
  if (!capture) throw fail('bad_input', 'nothing is captured to refund');
  const claim = await sdk.data.insert_if_absent({
    table: 'payments',
    key: ['op_key'],
    row: {
      order_id: order.id,
      kind: 'refund',
      provider: capture.provider,
      amount: String(amount),
      status: 'pending',
      provider_ref: capture.provider_ref,
      op_key: opKey,
    },
  });
  try {
    await sdk.slots.call({
      slot: 'payment',
      provider: String(capture.provider),
      handler: 'refund',
      input: { session_id: String(capture.provider_ref), amount: String(amount), refund_key: input.refundKey },
    });
  } catch (error) {
    await sdk.data
      .update({ table: 'payments', id: claim.row.id, patch: { status: 'failed' }, expected_version: claim.row.version })
      .catch(() => null);
    throw error;
  }
  await withFreshOrder(sdk, order.id, async (fresh) => {
    const ledger = await listAll(sdk, { table: 'payments', where: { order_id: order.id } });
    const mine = ledger.find((row) => row.op_key === opKey) as Row;
    const target = derivePaymentState(summarize(ledger.map((row) => (row.id === mine.id ? { ...row, status: 'succeeded' } : row))));
    return applyOrderChange(sdk, {
      order: fresh,
      transitions: [{ dimension: 'payment', to: target }],
      kind: 'refund',
      summary: { amount: String(amount), op_key: opKey },
      actor: input.actor,
      now: input.now,
      extraOps: [{ op: 'update', table: 'payments', id: mine.id, patch: { status: 'succeeded' }, expected_version: mine.version }],
    });
  });
  await sdk.audit.record({ action: 'orders.refund', target: order.id, details: { amount: String(amount), refund_key: input.refundKey } });
  return { refunded: String(amount) };
}
```

Handler glue for the executor (not drafted as code): the capture route passes `opKey` equal to the Idempotency-Key and an optional `amount`; the refund route passes the same key as `refundKey`; both call `actorOf(input)`.

## 4. Verified against real code

- Data API shapes, error codes `precondition_failed` and `version_conflict`, batch limit 50, `version_is` precondition, filter allow-list: `packages/contracts/specs/data-api.md:17-24,38-41`; `packages/contracts/src/data-api/reference-store.mjs:291,368,451-464,511-514`; `packages/contracts/types/data-api.d.ts` (BatchInput, Precondition, UpdateInput).
- Column types and money as digit strings: `packages/contracts/specs/data-api.md:5`; manifest `states` key shape and name patterns: `packages/contracts/schemas/plugin-manifest.schema.json` (states, state_name, policies, settings); `packages/contracts/types/manifest.d.ts:57-60,79`.
- Handler and error style (`Object.assign(new Error(..), { code })`, `data.list` for lookup, `row_absent` batch): `packages/plugin-sdk/fixtures/fake-payment/index.mjs:16-18,24-34,152-163`.
- Payment slot handlers, `refund_key` as refund idempotency key, `refund_rejected`: `packages/contracts/slot-shapes/payment.json` and `packages/contracts/specs/slot-payment.md:19,37`.
- Fake host and reference store reuse (`createReferenceStore.declare/execute/rowCount`, `createReferenceNumbers.define/allocate/void/issued`): `packages/contracts/src/data-api/reference-store.mjs:511-547`; `packages/contracts/src/numbers/reference-series.mjs:61-117`.
- Style (single quotes, semicolons, 120 columns, erasable TypeScript, `.ts` imports): `biome.json:18-30`, `packages/plugin-sdk/fixtures/hello/index.ts:1-3`, `plugins/database-postgres/test/adjust.test.ts:1-5`.

## 5. Not verified / assumed

- `plugins/orders`, `plugins/cart`, `plugins/inventory`, `packages/runtime/src/host/states.mjs`, `sdk.states`, `sdk.slots`, `sdk.plugins` do not exist at HEAD. `Sdk` in `packages/plugin-sdk/types/sdk.d.ts` has none of the last three. Their input and result shapes follow the earlier plans' text only.
- Real column names of `orders`, `payments`, `checkout_attempts` (I assumed `attempt_id`, `state`, `payment_state`, `fulfillment_state`, `total`, `currency`, `provider`, `kind`, `amount`, `status`, `provider_ref`) and that `payments.order_id` and `provider_ref` are indexed. Tests seed rows from the real manifest, so a missing column fails loudly.
- How the host passes the actor and the Idempotency-Key to a route handler. HEAD's route request has `method, path, params, query, headers, body` (`packages/plugin-sdk/types/host-contract.d.ts:RouteRequest`), no actor.
- That plan 05-04's checkout can write the order row and its change row 1 as two steps. A plugin cannot choose a row id, so one batch cannot create an order and rows that point at it. Checkout must call `initialChange` after the order insert, and must not update an order outside `applyOrderChange`.
- The provider `capture` answer carries no key; capture idempotency lives in the ledger `op_key`, not in the provider. If a crash happens between the provider call and the finalize batch, a retry with the same key calls the provider capture again; a real provider rejects the second capture and the row ends `failed` while the money moved. A `getStatus` reconciliation is not drafted.
- Whether the memory-sdk's `.mjs` imports pass `tsc` (database-postgres tests import `.mjs` from `.ts`, so I expect yes; `packages/runtime/types/numbers-shim.d.ts` suggests shims exist for some).
- `settings` of type `enum` with `default` is accepted by the manifest schema (read only the first 1200 characters of the settings definition).
- The plan text uses `from` and `to` as column names for transitions; I used `from_state` and `to_state` to avoid reserved words. Change it if the executor prefers.
