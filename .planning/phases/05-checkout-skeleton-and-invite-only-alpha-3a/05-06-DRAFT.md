# 05-06 DRAFT: pricing (price table resolver, quantity rules, price.changed)

UNTESTED DRAFT. Nothing here was run, type-checked or linted. Treat it as a starting point that the executor makes pass, not as proven code. Plan, phase, requirement and decision numbers appear only in this prose, never in the code blocks.

State of the repository when this was written: `plugins/` holds only `database-postgres`. `plugins/pricing`, `@stallforge/plugin-sdk/money`, the `services` manifest key and `bootCommerce` do not exist at HEAD; they come from earlier plans. Every use of them below is marked ASSUMED in a code comment or in the list at the end.

Covers: Task 1 (resolver, PUT /prices validation), Task 2 (quantity rules, price.changed). Task 3 (e2e and docs) gets a short outline at the end.

## Behavior list (tests)

Resolver (pure, `pickPrice`):
1. Candidates: same variant and currency (already filtered by the read), `market` is any or equals the caller's, `customer_group` is any or equals the caller's, window contains `now` (start inclusive, end exclusive, open bounds), `min_quantity` at most the line quantity.
2. Precedence: customer group row, then market row, then highest `min_quantity`, then latest `starts_at`, then lowest id.
3. No candidate gives `null` here and `not_found` naming variant and currency in `priceLines`.
4. Tiers 1, 10, 100 pick 1 for quantity 1 to 9, 10 for 10 to 99, 100 from 100.
5. A sale window wins inside the window only.
6. A group row beats a market row beats a plain row, even when the plain row has a higher tier (documented consequence of the rule order).
7. Two identical rows differing only by id resolve to the lowest id on every call.

Quantity (pure, `checkQuantity`, `checkRuleShape`):
8. No rule: only a positive integer is valid (`not_positive`).
9. Rule `{min 2, max 10, increment 2}`: 1 is `below_min`, 2 and 4 pass, 3 is `not_increment`, 10 passes, 11 and 12 are `above_max`.
10. Rule shape: `min` at least 1, `max` null or at least `min`, `increment` at least 1.

Host level (testkit adapter):
11. `PUT /prices` refuses a JSON number amount, a negative string, a float string, a window with `ends_at` not after `starts_at`, `min_quantity` 0, an unknown currency, and a non-boolean `includes_tax`; a leading-zero amount is stored canonical (`"007"` becomes `"7"`).
12. A route body carrying `customer_group` is stored on the row, and `priceLines` ignores that row unless the service caller passes the same group.
13. `priceLines` with a broken quantity names the variant and the rule and does no price lookup (a variant with no price at all still reports the quantity failure first).
14. Each price write and delete emits exactly one `price.changed` with `variant_id` and `currency` only.

## Failing tests first

### plugins/pricing/test/resolve.test.ts

```ts
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createTestkitAdapter } from '@stallforge/plugin-sdk/conformance';
import type { HostInstance } from '@stallforge/plugin-sdk/host-contract';
import { OPEN_START, type PriceRow, pickPrice } from '../src/resolve.ts';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const NOW = '2026-06-15T12:00:00.000Z';

function row(id: string, extra: Partial<PriceRow> = {}): PriceRow {
  return {
    id,
    variant_id: 'v1',
    currency: 'USD',
    market: '',
    customer_group: '',
    starts_at: OPEN_START,
    ends_at: null,
    min_quantity: 1,
    amount: '1000',
    includes_tax: false,
    ...extra,
  };
}

const context = (quantity: number, extra: { market?: string | null; customer_group?: string | null; now?: string } = {}) => ({
  quantity,
  market: extra.market ?? null,
  customer_group: extra.customer_group ?? null,
  now: extra.now ?? NOW,
});

describe('pickPrice', () => {
  const tiers = [
    row('a', { amount: '1000' }),
    row('b', { amount: '900', min_quantity: 10 }),
    row('c', { amount: '800', min_quantity: 100 }),
  ];

  test('tiers pick the highest minimum quantity the line reaches', () => {
    const cases: Array<[number, string]> = [
      [1, '1000'],
      [9, '1000'],
      [10, '900'],
      [99, '900'],
      [100, '800'],
      [250, '800'],
    ];
    for (const [quantity, amount] of cases) {
      assert.equal(pickPrice(tiers, context(quantity))?.amount, amount, `quantity ${quantity}`);
    }
  });

  test('a sale window applies only inside the window, start inclusive and end exclusive', () => {
    const rows = [
      row('a', { amount: '1000' }),
      row('b', { amount: '700', starts_at: '2026-06-10T00:00:00.000Z', ends_at: '2026-06-20T00:00:00.000Z' }),
    ];
    assert.equal(pickPrice(rows, context(1, { now: '2026-06-09T23:59:59.000Z' }))?.amount, '1000');
    assert.equal(pickPrice(rows, context(1, { now: '2026-06-10T00:00:00.000Z' }))?.amount, '700');
    assert.equal(pickPrice(rows, context(1, { now: '2026-06-19T23:59:59.000Z' }))?.amount, '700');
    assert.equal(pickPrice(rows, context(1, { now: '2026-06-20T00:00:00.000Z' }))?.amount, '1000');
  });

  test('a market row applies only to that market', () => {
    const rows = [row('a', { amount: '1000' }), row('b', { amount: '850', market: 'eu' })];
    assert.equal(pickPrice(rows, context(1, { market: 'eu' }))?.amount, '850');
    assert.equal(pickPrice(rows, context(1, { market: 'us' }))?.amount, '1000');
    assert.equal(pickPrice(rows, context(1))?.amount, '1000');
  });

  test('a group row beats a market row, and a market row beats a plain row with a higher tier', () => {
    const rows = [
      row('a', { amount: '1000' }),
      row('b', { amount: '500', min_quantity: 10 }),
      row('c', { amount: '850', market: 'eu' }),
      row('d', { amount: '600', customer_group: 'trade' }),
    ];
    assert.equal(pickPrice(rows, context(10, { market: 'eu', customer_group: 'trade' }))?.id, 'd');
    assert.equal(pickPrice(rows, context(10, { market: 'eu' }))?.id, 'c');
    assert.equal(pickPrice(rows, context(10))?.id, 'b');
    assert.equal(pickPrice(rows, context(10, { customer_group: 'other' }))?.id, 'b');
  });

  test('ties resolve to the lowest id regardless of input order', () => {
    const rows = [row('c', { amount: '3' }), row('a', { amount: '1' }), row('b', { amount: '2' })];
    assert.equal(pickPrice(rows, context(1))?.id, 'a');
    assert.equal(pickPrice([...rows].reverse(), context(1))?.id, 'a');
  });

  test('a later start beats an earlier start at the same tier', () => {
    const rows = [
      row('a', { amount: '1000' }),
      row('b', { amount: '900', starts_at: '2026-01-01T00:00:00.000Z' }),
      row('c', { amount: '800', starts_at: '2026-03-01T00:00:00.000Z' }),
    ];
    assert.equal(pickPrice(rows, context(1))?.id, 'c');
  });

  test('no candidate gives null and no row is partly applied', () => {
    const rows = [row('a', { min_quantity: 5 }), row('b', { market: 'eu' })];
    assert.equal(pickPrice(rows, context(1)), null);
    assert.equal(pickPrice([], context(1)), null);
  });
});

function record(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === 'object' && value !== null && !Array.isArray(value), 'expected an object');
  return Object.fromEntries(Object.entries(value));
}

async function failure(run: () => Promise<unknown>): Promise<{ code: unknown; details: unknown }> {
  try {
    await run();
  } catch (error) {
    const found = record(error);
    return { code: found.code, details: found.details };
  }
  throw new Error('expected the call to fail');
}

async function withHost(run: (host: HostInstance) => Promise<void>): Promise<void> {
  const host = await createTestkitAdapter().create();
  try {
    const loaded = await host.load(dir);
    assert.equal(loaded.state, 'active', loaded.errors.join('; '));
    await run(host);
  } finally {
    await host.close();
  }
}

function firstLine(result: unknown): Record<string, unknown> {
  const lines = record(result).lines;
  assert.ok(Array.isArray(lines) && lines.length > 0, 'expected at least one line');
  return record(lines[0]);
}

const put = (host: HostInstance, body: Record<string, unknown>) =>
  host.callRoute('pricing', { method: 'PUT', path: '/prices', params: {}, query: {}, headers: {}, body });

const base = { variant_id: 'v1', currency: 'USD', amount: '1000' };

describe('price writes and lines', () => {
  test('PUT /prices refuses a JSON number, a negative amount and a float string', async () => {
    await withHost(async (host) => {
      for (const amount of [1000, '-5', '10.50', '', null]) {
        const answer = await put(host, { ...base, amount });
        assert.equal(answer.status, 400, `amount ${String(amount)}`);
        assert.equal(record(record(answer.body).error).code, 'bad_input');
      }
    });
  });

  test('PUT /prices refuses a bad window, a low minimum quantity, an unknown currency and a non-boolean flag', async () => {
    await withHost(async (host) => {
      const bad: Array<Record<string, unknown>> = [
        { ...base, starts_at: '2026-06-10T00:00:00.000Z', ends_at: '2026-06-10T00:00:00.000Z' },
        { ...base, starts_at: '2026-06-10T00:00:00.000Z', ends_at: '2026-06-09T00:00:00.000Z' },
        { ...base, ends_at: 'tomorrow' },
        { ...base, min_quantity: 0 },
        { ...base, min_quantity: 1.5 },
        { ...base, includes_tax: 'yes' },
        { ...base, surprise: true },
      ];
      for (const body of bad) assert.equal((await put(host, body)).status, 400, JSON.stringify(body));
      const unknown = await put(host, { ...base, currency: 'XXX' });
      assert.equal(record(record(unknown.body).error).code, 'unknown_currency');
    });
  });

  test('an amount with leading zeros is stored in canonical form', async () => {
    await withHost(async (host) => {
      const answer = await put(host, { ...base, amount: '007' });
      assert.ok(answer.status < 300);
      assert.equal(record(answer.body).amount, '7');
    });
  });

  test('a route body cannot choose the group or market used for resolution', async () => {
    await withHost(async (host) => {
      assert.ok((await put(host, { ...base, amount: '1000' })).status < 300);
      assert.ok((await put(host, { ...base, amount: '400', customer_group: 'trade' })).status < 300);
      const lines = [{ variant_id: 'v1', quantity: 1 }];
      const plain = await host.callHandler('pricing', 'priceLines', { currency: 'USD', lines });
      assert.equal(firstLine(plain).unit_price, '1000');
      const asTrade = await host.callHandler('pricing', 'priceLines', {
        currency: 'USD',
        lines,
        customer_group: 'trade',
      });
      assert.equal(firstLine(asTrade).unit_price, '400');
    });
  });

  test('priceLines returns the flag and the matched row id, and uses the now parameter', async () => {
    await withHost(async (host) => {
      await put(host, { ...base, amount: '1000', includes_tax: true });
      const sale = record((await put(host, { ...base, amount: '700', starts_at: '2026-06-10T00:00:00.000Z', ends_at: '2026-06-20T00:00:00.000Z' })).body);
      const lines = [{ variant_id: 'v1', quantity: 1 }];
      const during = await host.callHandler('pricing', 'priceLines', { currency: 'USD', lines, now: '2026-06-15T00:00:00.000Z' });
      const first = firstLine(during);
      assert.equal(first.unit_price, '700');
      assert.equal(first.price_id, sale.id);
      const after = await host.callHandler('pricing', 'priceLines', { currency: 'USD', lines, now: '2026-07-01T00:00:00.000Z' });
      const second = firstLine(after);
      assert.equal(second.unit_price, '1000');
      assert.equal(second.includes_tax, true);
    });
  });

  test('priceLines fails not_found naming the variant and currency', async () => {
    await withHost(async (host) => {
      const error = await failure(() =>
        host.callHandler('pricing', 'priceLines', { currency: 'USD', lines: [{ variant_id: 'ghost', quantity: 1 }] }),
      );
      assert.equal(error.code, 'not_found');
      assert.deepEqual(error.details, { variant_id: 'ghost', currency: 'USD' });
    });
  });
});
```

### plugins/pricing/test/quantity.test.ts

```ts
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createTestkitAdapter } from '@stallforge/plugin-sdk/conformance';
import type { HostInstance } from '@stallforge/plugin-sdk/host-contract';
import { checkQuantity, checkRuleShape } from '../src/quantity.ts';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('checkQuantity', () => {
  test('without a rule only a positive integer is valid', () => {
    assert.equal(checkQuantity(1, null), null);
    assert.equal(checkQuantity(7, null), null);
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(checkQuantity(bad, null), 'not_positive', String(bad));
    }
  });

  test('min, max and increment are each reported by name', () => {
    const rule = { min: 2, max: 10, increment: 2 };
    const cases: Array<[number, ReturnType<typeof checkQuantity>]> = [
      [1, 'below_min'],
      [2, null],
      [3, 'not_increment'],
      [4, null],
      [9, 'not_increment'],
      [10, null],
      [11, 'above_max'],
      [12, 'above_max'],
    ];
    for (const [quantity, expected] of cases) assert.equal(checkQuantity(quantity, rule), expected, `quantity ${quantity}`);
  });

  test('a rule with no maximum allows any quantity on the increment grid', () => {
    const rule = { min: 1, max: null, increment: 5 };
    assert.equal(checkQuantity(1, rule), null);
    assert.equal(checkQuantity(2, rule), 'not_increment');
    assert.equal(checkQuantity(6, rule), null);
    assert.equal(checkQuantity(1001, rule), null);
  });

  test('the increment grid starts at the minimum, not at zero', () => {
    const rule = { min: 3, max: null, increment: 3 };
    assert.equal(checkQuantity(3, rule), null);
    assert.equal(checkQuantity(6, rule), null);
    assert.equal(checkQuantity(4, rule), 'not_increment');
    const offset = { min: 5, max: null, increment: 4 };
    assert.equal(checkQuantity(9, offset), null);
    assert.equal(checkQuantity(8, offset), 'not_increment');
  });
});

describe('checkRuleShape', () => {
  test('accepts a sound rule and names the broken field otherwise', () => {
    assert.equal(checkRuleShape({ min: 1, max: null, increment: 1 }), null);
    assert.equal(checkRuleShape({ min: 2, max: 2, increment: 1 }), null);
    assert.equal(checkRuleShape({ min: 0, max: null, increment: 1 }), 'min');
    assert.equal(checkRuleShape({ min: 3, max: 2, increment: 1 }), 'max');
    assert.equal(checkRuleShape({ min: 1, max: null, increment: 0 }), 'increment');
    assert.equal(checkRuleShape({ min: 1.5, max: null, increment: 1 }), 'min');
  });
});

function record(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === 'object' && value !== null && !Array.isArray(value), 'expected an object');
  return Object.fromEntries(Object.entries(value));
}

async function failure(run: () => Promise<unknown>): Promise<{ code: unknown; details: unknown }> {
  try {
    await run();
  } catch (error) {
    const found = record(error);
    return { code: found.code, details: found.details };
  }
  throw new Error('expected the call to fail');
}

async function withHost(run: (host: HostInstance) => Promise<void>): Promise<void> {
  const host = await createTestkitAdapter().create();
  try {
    const loaded = await host.load(dir);
    assert.equal(loaded.state, 'active', loaded.errors.join('; '));
    await run(host);
  } finally {
    await host.close();
  }
}

const route = (host: HostInstance, method: string, path: string, body: unknown = null) =>
  host.callRoute('pricing', { method, path, params: {}, query: {}, headers: {}, body });

describe('quantity rules through the plugin', () => {
  test('PUT /quantity-rules stores a rule and refuses a broken one', async () => {
    await withHost(async (host) => {
      const ok = await route(host, 'PUT', '/quantity-rules/v1', { min: 2, max: 10, increment: 2 });
      assert.ok(ok.status < 300);
      const defaults = await route(host, 'PUT', '/quantity-rules/v2', { min: 1 });
      assert.ok(defaults.status < 300);
      assert.equal(record(defaults.body).increment, 1);
      assert.equal(record(defaults.body).max, null);
      for (const body of [{ min: 0 }, { min: 3, max: 2 }, { min: 1, increment: 0 }, { min: '2' }]) {
        const bad = await route(host, 'PUT', '/quantity-rules/v3', body);
        assert.equal(bad.status, 400, JSON.stringify(body));
      }
    });
  });

  test('priceLines names the variant and each broken rule, and reports it before any price lookup', async () => {
    await withHost(async (host) => {
      await route(host, 'PUT', '/prices', { variant_id: 'v1', currency: 'USD', amount: '1000' });
      await route(host, 'PUT', '/quantity-rules/v1', { min: 2, max: 10, increment: 2 });
      const call = (quantity: number, variant = 'v1') => () =>
        host.callHandler('pricing', 'priceLines', { currency: 'USD', lines: [{ variant_id: variant, quantity }] });
      const cases: Array<[number, string]> = [
        [1, 'below_min'],
        [3, 'not_increment'],
        [12, 'above_max'],
      ];
      for (const [quantity, rule] of cases) {
        const error = await failure(call(quantity));
        assert.equal(error.code, 'bad_input');
        assert.deepEqual(error.details, { variant_id: 'v1', rule });
      }
      const ok = record(await call(4)());
      assert.equal(ok.lines instanceof Array ? ok.lines.length : 0, 1);
      // A variant that has a rule but no price still reports the quantity failure, not not_found.
      await route(host, 'PUT', '/quantity-rules/noprice', { min: 5 });
      const early = await failure(call(1, 'noprice'));
      assert.deepEqual(early.details, { variant_id: 'noprice', rule: 'below_min' });
    });
  });

  test('a non-integer or non-positive quantity is bad_input even with no rule row', async () => {
    await withHost(async (host) => {
      await route(host, 'PUT', '/prices', { variant_id: 'v1', currency: 'USD', amount: '1000' });
      for (const quantity of [0, -2, 1.5]) {
        const error = await failure(() =>
          host.callHandler('pricing', 'priceLines', { currency: 'USD', lines: [{ variant_id: 'v1', quantity }] }),
        );
        assert.equal(error.code, 'bad_input', String(quantity));
      }
    });
  });

  test('each price write and delete emits one price.changed carrying ids and currency only', async () => {
    await withHost(async (host) => {
      const created = record((await route(host, 'PUT', '/prices', { variant_id: 'v1', currency: 'USD', amount: '1000' })).body);
      const changed = async () => (await host.emitted()).filter((event) => event.name === 'price.changed');
      assert.equal((await changed()).length, 1);
      assert.deepEqual((await changed())[0]?.payload, { variant_id: 'v1', currency: 'USD' });
      await route(host, 'PUT', '/prices', { variant_id: 'v1', currency: 'USD', amount: '900' });
      assert.equal((await changed()).length, 2);
      const gone = await host.callRoute('pricing', {
        method: 'DELETE',
        path: `/prices/${String(created.id)}`,
        params: {},
        query: {},
        headers: {},
        body: null,
      });
      assert.ok(gone.status < 300);
      assert.equal((await changed()).length, 3);
      for (const event of await changed()) assert.deepEqual(Object.keys(record(event.payload)).sort(), ['currency', 'variant_id']);
    });
  });
});
```

## Implementation

### plugins/pricing/src/resolve.ts

```ts
// Price resolution over the rows of one variant and one currency. The function is pure: the clock is a
// parameter, so the same input always gives the same answer.
//
// Stored markers: `market` and `customer_group` hold an empty string for "any", and `starts_at` holds
// OPEN_START for "no start", because a null column is skipped by a unique key and would let duplicate
// rows in. `ends_at` is not part of the unique key, so null means "no end".

export const OPEN_START = '1970-01-01T00:00:00.000Z';

export type PriceRow = {
  id: string;
  variant_id: string;
  currency: string;
  market: string;
  customer_group: string;
  starts_at: string;
  ends_at: string | null;
  min_quantity: number;
  amount: string;
  includes_tax: boolean;
};

export type PriceContext = {
  quantity: number;
  market: string | null;
  customer_group: string | null;
  now: string;
};

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

export function isInstant(value: unknown): value is string {
  if (typeof value !== 'string' || !INSTANT.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === value.slice(0, 19);
}

const at = (instant: string): number => Date.parse(instant);

// A window is [starts_at, ends_at). An end that is not after the start is refused at write time.
export function windowIsValid(startsAt: string, endsAt: string | null): boolean {
  return endsAt === null || at(endsAt) > at(startsAt);
}

export function isCandidate(row: PriceRow, context: PriceContext): boolean {
  if (row.market !== '' && row.market !== context.market) return false;
  if (row.customer_group !== '' && row.customer_group !== context.customer_group) return false;
  const now = at(context.now);
  if (at(row.starts_at) > now) return false;
  if (row.ends_at !== null && now >= at(row.ends_at)) return false;
  return row.min_quantity <= context.quantity;
}

// Negative when `a` wins. Order: group row, market row, highest minimum quantity, latest start, lowest id.
export function compareRows(a: PriceRow, b: PriceRow): number {
  const ranks = (row: PriceRow): number[] => [
    row.customer_group === '' ? 0 : 1,
    row.market === '' ? 0 : 1,
    row.min_quantity,
    at(row.starts_at),
  ];
  const left = ranks(a);
  const right = ranks(b);
  for (let i = 0; i < left.length; i += 1) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;
    if (l !== r) return r - l;
  }
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

export function pickPrice(rows: PriceRow[], context: PriceContext): PriceRow | null {
  let best: PriceRow | null = null;
  for (const row of rows) {
    if (!isCandidate(row, context)) continue;
    if (best === null || compareRows(row, best) < 0) best = row;
  }
  return best;
}
```

### plugins/pricing/src/quantity.ts

```ts
export type QuantityRule = { min: number; max: number | null; increment: number };
export type QuantityFailure = 'not_positive' | 'below_min' | 'above_max' | 'not_increment';

// A quantity is valid when quantity >= min, quantity <= max if set, and (quantity - min) % increment === 0.
// Without a rule row only a positive integer is required.
export function checkQuantity(quantity: number, rule: QuantityRule | null): QuantityFailure | null {
  if (!Number.isSafeInteger(quantity) || quantity < 1) return 'not_positive';
  if (rule === null) return null;
  if (quantity < rule.min) return 'below_min';
  if (rule.max !== null && quantity > rule.max) return 'above_max';
  if ((quantity - rule.min) % rule.increment !== 0) return 'not_increment';
  return null;
}

// Returns the name of the first field that breaks the shape, or null.
export function checkRuleShape(rule: { min: number; max: number | null; increment: number }): string | null {
  if (!Number.isSafeInteger(rule.min) || rule.min < 1) return 'min';
  if (rule.max !== null && (!Number.isSafeInteger(rule.max) || rule.max < rule.min)) return 'max';
  if (!Number.isSafeInteger(rule.increment) || rule.increment < 1) return 'increment';
  return null;
}
```

### plugins/pricing/src/index.ts (additions)

Keep the tracer's `activate`, `dispose` and its `PUT /prices` route wiring. Replace the tracer's `priceLines` and the price write with the versions below. `deletePrice`, `putQuantityRule` and the two GET handlers are plain CRUD and are sketched, not argued.

```ts
import type { Handlers, Plain, PluginContext, PluginModule } from '@stallforge/plugin-sdk';
import { exponentFor, parseMinor } from '@stallforge/plugin-sdk/money'; // ASSUMED: the money subpath and these names exist
import { checkQuantity, checkRuleShape, type QuantityRule } from './quantity.ts';
import { isInstant, OPEN_START, type PriceRow, pickPrice, windowIsValid } from './resolve.ts';

type Sdk = PluginContext['sdk'];
type Row = Awaited<ReturnType<Sdk['data']['get']>>;

const MAX_MINOR = 9223372036854775807n;
const PRICE_KEY = ['variant_id', 'currency', 'market', 'customer_group', 'min_quantity', 'starts_at'];
const PRICE_FIELDS = [
  'variant_id',
  'currency',
  'amount',
  'market',
  'customer_group',
  'starts_at',
  'ends_at',
  'min_quantity',
  'includes_tax',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function fail(code: string, message: string, details: Record<string, unknown> | null = null, cause?: unknown): Error {
  return Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { code, details });
}

function text(row: Row, name: string): string {
  const value = row[name];
  if (typeof value !== 'string') throw fail('internal_error', `column ${name} is not text`);
  return value;
}
function whole(row: Row, name: string): number {
  const value = row[name];
  if (typeof value !== 'number') throw fail('internal_error', `column ${name} is not an integer`);
  return value;
}

function toPriceRow(row: Row): PriceRow {
  const ends = row.ends_at;
  return {
    id: row.id,
    variant_id: text(row, 'variant_id'),
    currency: text(row, 'currency'),
    market: text(row, 'market'),
    customer_group: text(row, 'customer_group'),
    starts_at: text(row, 'starts_at'),
    ends_at: typeof ends === 'string' ? ends : null,
    min_quantity: whole(row, 'min_quantity'),
    amount: text(row, 'amount'),
    includes_tax: row.includes_tax === true,
  };
}

async function readPrices(sdk: Sdk, variantId: string, currency: string): Promise<PriceRow[]> {
  const rows: PriceRow[] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<Sdk['data']['list']>> = await sdk.data.list({
      table: 'prices',
      where: { variant_id: variantId, currency },
      limit: 200,
      cursor,
    });
    for (const item of page.items) rows.push(toPriceRow(item));
    cursor = page.next_cursor;
  } while (cursor !== null);
  return rows;
}

async function readRule(sdk: Sdk, variantId: string): Promise<QuantityRule | null> {
  const page = await sdk.data.list({ table: 'quantity_rules', where: { variant_id: variantId }, limit: 1 });
  const found = page.items[0];
  if (found === undefined) return null;
  const max = found.max;
  return { min: whole(found, 'min'), max: typeof max === 'number' ? max : null, increment: whole(found, 'increment') };
}

// Digit strings only. The canonical form is stored, so "007" becomes "7" and the column check never sees a
// non-canonical value. A JSON number never reaches parseMinor.
function readAmount(value: unknown): string {
  if (typeof value !== 'string') throw fail('bad_input', 'amount must be a string of minor units');
  let amount: bigint;
  try {
    amount = parseMinor(value, 'amount');
  } catch (error) {
    throw fail('bad_input', 'amount must be a string of decimal digits', null, error);
  }
  if (amount > MAX_MINOR) throw fail('amount_out_of_range', 'amount is larger than the maximum');
  return amount.toString();
}

function readCurrency(value: unknown): string {
  if (typeof value !== 'string') throw fail('bad_input', 'currency must be a string');
  try {
    exponentFor(value);
  } catch (error) {
    throw fail('unknown_currency', `currency ${value} is not known`, null, error);
  }
  return value;
}

function readLabel(value: unknown, name: string): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > 64) throw fail('bad_input', `${name} must be a short string`);
  return value;
}

export function readPriceBody(body: unknown) {
  if (!isRecord(body)) throw fail('bad_input', 'the body must be an object');
  for (const key of Object.keys(body)) {
    if (!PRICE_FIELDS.includes(key)) throw fail('bad_input', `unknown field ${key}`);
  }
  if (typeof body.variant_id !== 'string' || body.variant_id === '') throw fail('bad_input', 'variant_id is required');
  const minQuantity = body.min_quantity === undefined ? 1 : body.min_quantity;
  if (typeof minQuantity !== 'number' || !Number.isSafeInteger(minQuantity) || minQuantity < 1) {
    throw fail('bad_input', 'min_quantity must be an integer of at least 1');
  }
  const startsAt = body.starts_at === undefined || body.starts_at === null ? OPEN_START : body.starts_at;
  const endsAt = body.ends_at === undefined ? null : body.ends_at;
  if (!isInstant(startsAt)) throw fail('bad_input', 'starts_at must be an ISO timestamp');
  if (endsAt !== null && !isInstant(endsAt)) throw fail('bad_input', 'ends_at must be an ISO timestamp or null');
  if (!windowIsValid(startsAt, endsAt)) throw fail('bad_input', 'ends_at must be after starts_at');
  const includesTax = body.includes_tax === undefined ? false : body.includes_tax;
  if (typeof includesTax !== 'boolean') throw fail('bad_input', 'includes_tax must be true or false');
  return {
    variant_id: body.variant_id,
    currency: readCurrency(body.currency),
    amount: readAmount(body.amount),
    market: readLabel(body.market, 'market'),
    customer_group: readLabel(body.customer_group, 'customer_group'),
    starts_at: startsAt,
    ends_at: endsAt,
    min_quantity: minQuantity,
    includes_tax: includesTax,
  };
}

type LineInput = { variant_id: string; quantity: number };

function readLines(value: unknown): LineInput[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) {
    throw fail('bad_input', 'lines must be a list of 1 to 100 entries');
  }
  return value.map((entry, index) => {
    if (!isRecord(entry) || typeof entry.variant_id !== 'string' || typeof entry.quantity !== 'number') {
      throw fail('bad_input', `line ${index} needs variant_id and quantity`);
    }
    return { variant_id: entry.variant_id, quantity: entry.quantity };
  });
}

function optionalLabel(value: unknown, name: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw fail('bad_input', `${name} must be a string`);
  return value;
}

export const handlers: Handlers = {
  // A service, never a route: market, customer group and now come from a trusted plugin caller only.
  async priceLines(input, ctx) {
    const currency = readCurrency(input.currency);
    const lines = readLines(input.lines);
    const market = optionalLabel(input.market, 'market');
    const customerGroup = optionalLabel(input.customer_group, 'customer_group');
    const now = input.now === undefined || input.now === null ? new Date().toISOString() : input.now;
    if (!isInstant(now)) throw fail('bad_input', 'now must be an ISO timestamp');

    // Every quantity is checked before any price is read, so a broken line never reaches a lookup.
    for (const line of lines) {
      const verdict = checkQuantity(line.quantity, await readRule(ctx.sdk, line.variant_id));
      if (verdict !== null) {
        const rule = verdict === 'not_positive' ? 'not_positive' : verdict;
        throw fail('bad_input', `variant ${line.variant_id} breaks the quantity rule ${rule}`, {
          variant_id: line.variant_id,
          rule,
        });
      }
    }

    const priced: Plain[] = [];
    for (const line of lines) {
      const rows = await readPrices(ctx.sdk, line.variant_id, currency);
      const best = pickPrice(rows, { quantity: line.quantity, market, customer_group: customerGroup, now });
      if (best === null) {
        throw fail('not_found', `variant ${line.variant_id} has no price in ${currency}`, {
          variant_id: line.variant_id,
          currency,
        });
      }
      priced.push({
        variant_id: line.variant_id,
        quantity: line.quantity,
        unit_price: best.amount,
        includes_tax: best.includes_tax,
        price_id: best.id,
      });
    }
    return { lines: priced };
  },

  async putPrice(request, ctx) {
    const price = readPriceBody(request.body);
    const stored = await ctx.sdk.data.insert_if_absent({
      table: 'prices',
      key: PRICE_KEY,
      row: { ...price },
    });
    let row = stored.row;
    if (!stored.inserted) {
      row = await ctx.sdk.data.update({
        table: 'prices',
        id: row.id,
        patch: { amount: price.amount, ends_at: price.ends_at, includes_tax: price.includes_tax },
        expected_version: row.version,
      });
    }
    await ctx.sdk.events.emit('price.changed', { variant_id: price.variant_id, currency: price.currency });
    return { status: stored.inserted ? 201 : 200, body: presentPrice(row) };
  },

  async deletePrice(request, ctx) {
    const params = request.params;
    const id = isRecord(params) && typeof params.id === 'string' ? params.id : '';
    if (id === '') throw fail('bad_input', 'id is required');
    const row = await ctx.sdk.data.get({ table: 'prices', id });
    await ctx.sdk.data.delete({ table: 'prices', id });
    await ctx.sdk.events.emit('price.changed', { variant_id: text(row, 'variant_id'), currency: text(row, 'currency') });
    return { status: 200, body: { deleted: true } };
  },

  async putQuantityRule(request, ctx) {
    const params = request.params;
    const variantId = isRecord(params) && typeof params.variant_id === 'string' ? params.variant_id : '';
    const body = request.body;
    if (variantId === '' || !isRecord(body)) throw fail('bad_input', 'variant_id and a body are required');
    for (const key of Object.keys(body)) {
      if (!['min', 'max', 'increment'].includes(key)) throw fail('bad_input', `unknown field ${key}`);
    }
    const rule = {
      min: body.min,
      max: body.max === undefined ? null : body.max,
      increment: body.increment === undefined ? 1 : body.increment,
    };
    if (typeof rule.min !== 'number' || typeof rule.increment !== 'number') {
      throw fail('bad_input', 'min and increment must be integers');
    }
    if (rule.max !== null && typeof rule.max !== 'number') throw fail('bad_input', 'max must be an integer or null');
    const broken = checkRuleShape({ min: rule.min, max: rule.max, increment: rule.increment });
    if (broken !== null) throw fail('bad_input', `${broken} breaks the quantity rule shape`, { field: broken });
    const stored = await ctx.sdk.data.insert_if_absent({
      table: 'quantity_rules',
      key: ['variant_id'],
      row: { variant_id: variantId, min: rule.min, max: rule.max, increment: rule.increment },
    });
    let row = stored.row;
    if (!stored.inserted) {
      row = await ctx.sdk.data.update({
        table: 'quantity_rules',
        id: row.id,
        patch: { min: rule.min, max: rule.max, increment: rule.increment },
        expected_version: row.version,
      });
    }
    return { status: 200, body: { variant_id: variantId, min: rule.min, max: rule.max, increment: rule.increment } };
  },
};

function presentPrice(row: Row): Plain {
  const price = toPriceRow(row);
  return { ...price };
}
```

Add `export default { async activate() {}, async dispose() {} } satisfies PluginModule;` as in the tracer (unchanged).

### plugins/pricing/plugin.json (fragments to merge)

```json
{
  "capabilities": ["data:own", "events:emit"],
  "tables": [
    {
      "name": "prices",
      "columns": [
        { "name": "variant_id", "type": "text" },
        { "name": "currency", "type": "text" },
        { "name": "market", "type": "text" },
        { "name": "customer_group", "type": "text" },
        { "name": "starts_at", "type": "timestamp_iso" },
        { "name": "ends_at", "type": "timestamp_iso", "nullable": true },
        { "name": "min_quantity", "type": "integer" },
        { "name": "amount", "type": "money" },
        { "name": "includes_tax", "type": "boolean" }
      ],
      "unique": [["variant_id", "currency", "market", "customer_group", "min_quantity", "starts_at"]]
    },
    {
      "name": "quantity_rules",
      "columns": [
        { "name": "variant_id", "type": "text" },
        { "name": "min", "type": "integer" },
        { "name": "max", "type": "integer", "nullable": true },
        { "name": "increment", "type": "integer" }
      ],
      "unique": [["variant_id"]]
    }
  ],
  "events": { "emits": ["price.changed"] }
}
```

The old unique key `[variant_id, currency]` must be replaced, not kept beside the new one: with the old key a second tier row for the same variant and currency would conflict. The unique key above covers `variant_id` and `currency` as members, so `data.list` can still filter on both (the allow-list accepts any column of a unique key).

## Task 3 outline (`packages/runtime/test/e2e/pricing.e2e.test.mjs`)

Only the steps; every call shape depends on `bootCommerce` and the checkout route from earlier plans (ASSUMED: `call(method, path, { body, headers })` answers `{ status, body }`, routes live under `/plugins/<name>/`, checkout is `POST /plugins/orders/checkout` with `Idempotency-Key`).

1. Seed a product and variant, stock 20, a shipping option, a cart per case.
2. `PUT /plugins/pricing/prices` base `1000` and `{ min_quantity: 10, amount: '900' }`.
3. Check out 1 unit: the order line `unit_price` is `1000`. Check out 10 units: `unit_price` is `900`, `line_total` is `9000`.
4. `PUT /plugins/pricing/quantity-rules/<variant>` `{ min: 2, increment: 2 }`. Check out quantity 3: answer is 400 `bad_input`; assert no new order row, no reservation row for that attempt and `available` unchanged (read through the inventory levels route).
5. `PUT` a new price, then list the catalog sorted by `price_asc` and filtered by price range and assert the product moves, which proves `price.changed` reached the catalog handler.

## Not verified / assumed

- `plugins/pricing` does not exist at HEAD. Tracer shapes (table `prices`, handler `priceLines`, the unique key `variant_id`+`currency`, the `PUT /prices` route) come only from the tracer plan text.
- `@stallforge/plugin-sdk/money` is not at HEAD (`packages/plugin-sdk/package.json` exports have no `./money`). I assumed `parseMinor(value, label)` throws on non-strings and non-digit strings, as the reference at `packages/contracts/src/money/reference.mjs:83-88` does, and that the SDK type accepts a `string`.
- The tracer `priceLines` output shape is not defined anywhere I could read. I return `{ lines: [{ variant_id, quantity, unit_price, includes_tax, price_id }] }`. The cart snapshot code from the checkout plans may read different field names; reconcile when both exist.
- Plan text says null markers are stored as an empty string. That cannot work for `starts_at`: `timestamp_iso` is validated by `isIsoTimestamp` and rejects `""` (`packages/contracts/src/data-api/reference-store.mjs:51-55`). Unique keys skip rows that hold a null (`reference-store.mjs:143-146`, `:222-229`). I used `OPEN_START` (the epoch) as the stored marker for an open start, `""` for `market` and `customer_group`, and null only for `ends_at`. Docs page must say so.
- Retrying `PUT /prices` is safe (upsert on the unique key). I did not declare route idempotency.
- Event emission after the write is a separate step, not part of the data batch. If the process dies between them the catalog misses an update until the next price write. The host outbox only covers the emit once it is called.
- The error answer shape for the route tests (`status` 400, `body.error.code`) follows `errorAnswer` in `packages/plugin-sdk/src/host-contract.mjs:106-112`. `callHandler` rejections are read through `.code` and `.details`; the fake host throws `HostError` with those properties (`host-fake.mjs:190-197`), not verified for the PostgreSQL host.
- `GET /prices` and `GET /quantity-rules/:variant_id` handlers are not drafted; the e2e outline avoids needing them.
- Migration of existing tracer rows when five new non-nullable columns are added is not verified. In the alpha there is only test data; confirm how the host applies a changed table declaration before relying on it.
- Biome rules (`noDefaultExport`, import order) were not run; the tracer's `export default` module object is kept because the loader needs it.
