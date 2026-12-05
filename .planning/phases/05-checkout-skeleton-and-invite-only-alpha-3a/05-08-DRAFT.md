# 05-08 DRAFT: manual tax rate table (matcher, classes, inclusive prices, tax lines in the cart snapshot)

UNTESTED DRAFT. Nothing here was run, type-checked or linted. Plan, phase, requirement and decision numbers appear only in this prose, never in the code blocks.

State of the repository when this was written: `plugins/` holds only `database-postgres`. `plugins/tax-manual`, `plugins/cart`, `@stallforge/plugin-sdk/money` and the tax contract 0.3.0 (fields `jurisdiction`, `rounding`) do not exist at HEAD. `packages/contracts/slot-shapes/tax.json` is contract 0.2.0 and `packages/plugin-sdk/fixtures/slots/tax/index.mjs` is the zero-tax reference. They arrive through earlier plans.

Covers: Task 1 (matcher, rate and class validation, `calculate`), Task 2 (inclusive split and tax lines in the cart snapshot; the pricing flag itself is trivial and only noted), Task 3 (outline with expected numbers).

## Finding that changes the plan text

The plan says an inclusive line computes `net = roundDiv(gross * 10000, 10000 + rate)` and `tax = gross - net`. The golden money vectors do the opposite: they round the tax and take `net = gross - tax` (`packages/contracts/src/money/reference.mjs`, policy `keep_gross`: `tax = roundDiv(taxable * rate, BP + rate)`, `total = taxable`). I ran both against the 20 inclusive lines in the 9 plain `keep_gross` half-up vectors (a scratch script outside the repository): rounding the tax matches the expected tax on 20 of 20 lines, the plan's net rounding disagrees on 5 of 20. The draft follows the vectors. The plan's own example (1000 at 1000 basis points: net 909, tax 91, total 1000) holds under both.

## Behavior list (tests)

Matcher (pure, `match.ts`):
1. A rule matches when country equals the destination, region is empty or equals the destination region, class equals the line's class (null means `standard`), the window contains now (start inclusive, end exclusive, null bounds open) and `active` is true.
2. Highest `priority` wins; a tie goes to the rule with a region, then the lowest id. One rule per line, no stacking.
3. No match gives tax `"0"`, `rate_bps` 0, name `No tax`, jurisdiction null, for that line; the call never fails for lack of a rule.
4. Tax per line is `amount * rate_bps / 10000` rounded half up through the SDK `roundDiv`; half-way cases round up (1 at 5000 basis points is 1; 1 at 4999 is 0).
5. `total_tax` equals the sum of line taxes plus `shipping_tax`, for random rule tables and random amounts (property test with a seeded generator), and each tax is never negative.
6. Shipping tax uses the rule for the `shipping_tax_class` setting (default `standard`) on the `shipping` amount; no `shipping` gives `"0"`.
7. The 23 plain exclusive half-up golden vectors reproduce their expected per-line and order tax.
8. Output lines come back one per input line, in input order, with `jurisdiction` from the rule and `rounding` `half_up`.

Plugin level:
9. Activation seeds `standard` once, also when run twice. `PUT /classes` adds a code made of `a-z0-9-`. Deleting `standard` is `conflict`; deleting a class a rule uses is `conflict`.
10. `PUT /rates` refuses `rate_bps` outside the integer range 0 to 100000, an unknown class, an end not after the start, and a malformed country.

Cart (pure parts only):
11. An inclusive 1000 line at 1000 basis points has net 909, tax 91 and the cart total is 1000.
12. The 9 plain inclusive golden vectors reproduce the expected tax per line and the expected grand total.
13. A mixed cart (one exclusive, one inclusive, taxed shipping) has total equal to subtotal plus shipping plus tax, and equal to the sum of the line totals plus shipping plus shipping tax.
14. An exclusive line's tax result is copied whole (name, jurisdiction, rate, rounding as the provider stated it); a provider that omits `rounding` leaves it null instead of the cart inventing one.
15. A tax result missing a line, or with a line that was not asked for, is `internal_error`.

## Failing tests first

### plugins/tax-manual/test/match.test.ts

```ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { calculateTax, pickRule, type TaxRule } from '../src/match.ts';

const NOW = Date.parse('2026-06-15T12:00:00.000Z');

let counter = 0;
function rule(extra: Partial<TaxRule> = {}): TaxRule {
  counter += 1;
  return {
    id: `r${String(counter).padStart(4, '0')}`,
    country: 'IN',
    region: '',
    tax_class: 'standard',
    rate_bps: 1800,
    name: 'GST 18',
    jurisdiction: 'IN',
    starts_at: null,
    ends_at: null,
    priority: 0,
    active: true,
    ...extra,
  };
}

const dest = (country = 'IN', region: string | null = null) => ({ country, region });

describe('pickRule', () => {
  test('country, region and class decide the candidates', () => {
    const country = rule({ rate_bps: 1800 });
    const regional = rule({ region: 'IN-KA', rate_bps: 1900 });
    const reduced = rule({ tax_class: 'reduced', rate_bps: 500 });
    const rules = [country, regional, reduced];
    assert.equal(pickRule(rules, dest('IN'), 'standard', NOW)?.id, country.id);
    assert.equal(pickRule(rules, dest('IN', 'IN-MH'), 'standard', NOW)?.id, country.id);
    assert.equal(pickRule(rules, dest('IN', 'IN-KA'), 'standard', NOW)?.id, regional.id);
    assert.equal(pickRule(rules, dest('IN', 'IN-KA'), 'reduced', NOW)?.id, reduced.id);
    assert.equal(pickRule(rules, dest('US'), 'standard', NOW), null);
    assert.equal(pickRule(rules, dest('IN'), 'zero', NOW), null);
  });

  test('a rule with a region never matches a destination without one', () => {
    assert.equal(pickRule([rule({ region: 'IN-KA' })], dest('IN', null), 'standard', NOW), null);
  });

  test('priority beats region; region beats id on a tie; the lowest id breaks the last tie', () => {
    const regional = rule({ region: 'IN-KA', priority: 0, rate_bps: 1900 });
    const strong = rule({ priority: 3, rate_bps: 2100 });
    assert.equal(pickRule([regional, strong], dest('IN', 'IN-KA'), 'standard', NOW)?.id, strong.id);
    const plain = rule({ priority: 3, rate_bps: 2000 });
    const withRegion = rule({ priority: 3, region: 'IN-KA', rate_bps: 2200 });
    assert.equal(pickRule([plain, withRegion], dest('IN', 'IN-KA'), 'standard', NOW)?.id, withRegion.id);
    const first = rule({ rate_bps: 1 });
    const second = rule({ rate_bps: 2 });
    assert.equal(pickRule([second, first], dest(), 'standard', NOW)?.id, first.id);
    assert.equal(pickRule([first, second], dest(), 'standard', NOW)?.id, first.id);
  });

  test('the window is start inclusive and end exclusive, and null bounds are open', () => {
    const windowed = rule({ starts_at: '2026-06-15T12:00:00.000Z', ends_at: '2026-06-16T12:00:00.000Z' });
    assert.equal(pickRule([windowed], dest(), 'standard', NOW - 1), null);
    assert.equal(pickRule([windowed], dest(), 'standard', NOW)?.id, windowed.id);
    assert.equal(pickRule([windowed], dest(), 'standard', Date.parse('2026-06-16T11:59:59.999Z'))?.id, windowed.id);
    assert.equal(pickRule([windowed], dest(), 'standard', Date.parse('2026-06-16T12:00:00.000Z')), null);
    assert.ok(pickRule([rule({ starts_at: null, ends_at: null })], dest(), 'standard', NOW));
  });

  test('an inactive, ended or not yet started rule is ignored even with a high priority', () => {
    const live = rule({ priority: 0, rate_bps: 1800 });
    const rules = [
      live,
      rule({ priority: 99, active: false }),
      rule({ priority: 98, ends_at: '2026-01-01T00:00:00.000Z' }),
      rule({ priority: 97, starts_at: '2027-01-01T00:00:00.000Z' }),
    ];
    assert.equal(pickRule(rules, dest(), 'standard', NOW)?.id, live.id);
  });
});

describe('calculateTax', () => {
  const base = (extra: Partial<Parameters<typeof calculateTax>[0]> = {}) => ({
    destination: dest(),
    lines: [{ line_id: 'l1', amount: '1000', tax_class: null, quantity: 1 }],
    shipping: null,
    shippingTaxClass: 'standard',
    rules: [rule({ rate_bps: 1800 })],
    now: NOW,
    ...extra,
  });

  test('a line with no matching rule gets zero tax and the call does not fail', () => {
    const result = calculateTax(base({ destination: dest('ZZ') }));
    assert.deepEqual(result, {
      lines: [{ line_id: 'l1', tax: '0', rate_bps: 0, name: 'No tax', jurisdiction: null, rounding: 'half_up' }],
      shipping_tax: '0',
      total_tax: '0',
    });
  });

  test('a null line class means standard and the rule supplies name and jurisdiction', () => {
    const result = calculateTax(base());
    assert.deepEqual(result.lines, [
      { line_id: 'l1', tax: '180', rate_bps: 1800, name: 'GST 18', jurisdiction: 'IN', rounding: 'half_up' },
    ]);
    assert.equal(result.total_tax, '180');
  });

  test('half-way amounts round up and everything else rounds to nearest', () => {
    const cases: Array<[string, number, string]> = [
      ['1999', 825, '165'], // 164.9175
      ['1', 5000, '1'], // 0.5 rounds up
      ['1', 4999, '0'], // 0.4999
      ['3', 1666, '0'], // 0.4998
      ['3', 1667, '1'], // 0.5001
      ['1000', 0, '0'],
      ['0', 1800, '0'],
      ['999999999999999', 100000, '9999999999999990'], // 1000 percent, far beyond a safe JS integer
    ];
    for (const [amount, rate, expected] of cases) {
      const result = calculateTax(
        base({
          lines: [{ line_id: 'l1', amount, tax_class: null, quantity: 1 }],
          rules: [rule({ rate_bps: rate })],
        }),
      );
      assert.equal(result.lines[0]?.tax, expected, `${amount} at ${rate}`);
    }
  });

  test('shipping uses the shipping class rule, and no shipping amount gives zero', () => {
    const rules = [rule({ rate_bps: 1800 }), rule({ tax_class: 'reduced', rate_bps: 500 })];
    const standard = calculateTax(base({ rules, shipping: '500' }));
    assert.equal(standard.shipping_tax, '90');
    assert.equal(standard.total_tax, '270');
    const reduced = calculateTax(base({ rules, shipping: '500', shippingTaxClass: 'reduced' }));
    assert.equal(reduced.shipping_tax, '25');
    assert.equal(reduced.total_tax, '205');
    assert.equal(calculateTax(base({ rules })).shipping_tax, '0');
  });

  test('results come back one per input line, in input order', () => {
    const rules = [rule({ rate_bps: 1800 }), rule({ tax_class: 'reduced', rate_bps: 500 })];
    const result = calculateTax(
      base({
        rules,
        lines: [
          { line_id: 'z', amount: '100', tax_class: 'reduced', quantity: 1 },
          { line_id: 'a', amount: '100', tax_class: null, quantity: 2 },
          { line_id: 'm', amount: '100', tax_class: 'unknown-class', quantity: 1 },
        ],
      }),
    );
    assert.deepEqual(
      result.lines.map((line) => [line.line_id, line.tax]),
      [
        ['z', '5'],
        ['a', '18'],
        ['m', '0'],
      ],
    );
  });
});

// A small seeded generator so a failure can be replayed.
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('sum rule', () => {
  test('total_tax equals the sum of the parts for random tables and amounts', () => {
    const next = generator(20260615);
    const pick = <T>(items: T[]): T => items[Math.floor(next() * items.length)] as T;
    const countries = ['IN', 'US', 'DE'];
    const regions = ['', '', 'IN-KA', 'IN-MH'];
    const classes = ['standard', 'reduced', 'zero'];
    for (let round = 0; round < 300; round += 1) {
      const rules: TaxRule[] = Array.from({ length: Math.floor(next() * 9) }, (_, index) => ({
        id: `p${String(index).padStart(3, '0')}`,
        country: pick(countries),
        region: pick(regions),
        tax_class: pick(classes),
        rate_bps: Math.floor(next() * 100001),
        name: `rule ${index}`,
        jurisdiction: next() < 0.5 ? null : 'J',
        starts_at: next() < 0.7 ? null : new Date(NOW + (next() - 0.5) * 86_400_000 * 10).toISOString(),
        ends_at: next() < 0.7 ? null : new Date(NOW + (next() - 0.5) * 86_400_000 * 10).toISOString(),
        priority: Math.floor(next() * 4),
        active: next() < 0.8,
      }));
      const destination = { country: pick(countries), region: next() < 0.5 ? null : pick(['IN-KA', 'IN-MH']) };
      const lines = Array.from({ length: 1 + Math.floor(next() * 6) }, (_, index) => ({
        line_id: `l${index}`,
        amount: (BigInt(Math.floor(next() * 1e9)) * BigInt(1 + Math.floor(next() * 1e6))).toString(),
        tax_class: next() < 0.2 ? null : pick(classes),
        quantity: 1 + Math.floor(next() * 5),
      }));
      const shipping = next() < 0.5 ? null : String(Math.floor(next() * 1e7));
      const shippingTaxClass = pick(classes);
      const result = calculateTax({ destination, lines, shipping, shippingTaxClass, rules, now: NOW });

      assert.equal(result.lines.length, lines.length);
      let sum = BigInt(result.shipping_tax);
      for (const [index, entry] of result.lines.entries()) {
        const input = lines[index];
        assert.ok(input);
        assert.equal(entry.line_id, input.line_id);
        const tax = BigInt(entry.tax);
        assert.ok(tax >= 0n, `negative tax in round ${round}`);
        // Independent reference: filter, order and round with plain BigInt arithmetic.
        const wanted = input.tax_class ?? 'standard';
        const winner = rules
          .filter(
            (candidate) =>
              candidate.active &&
              candidate.country === destination.country &&
              (candidate.region === '' || candidate.region === destination.region) &&
              candidate.tax_class === wanted &&
              (candidate.starts_at === null || Date.parse(candidate.starts_at) <= NOW) &&
              (candidate.ends_at === null || NOW < Date.parse(candidate.ends_at)),
          )
          .sort(
            (a, b) =>
              b.priority - a.priority ||
              Number(a.region === '') - Number(b.region === '') ||
              (a.id < b.id ? -1 : 1),
          )[0];
        const expected = winner === undefined ? 0n : (BigInt(input.amount) * BigInt(winner.rate_bps) * 2n + 10000n) / 20000n;
        assert.equal(tax, expected, `round ${round} line ${index}`);
        sum += tax;
      }
      assert.equal(BigInt(result.total_tax), sum, `round ${round}`);
    }
  });
});

type Vector = {
  id: string;
  inclusive_policy: string | null;
  rounding_mode: string;
  order_discount_fixed_minor: string | null;
  lines: Array<{ id: string; unit_price_minor: string; qty: number; rate_bp: number; discount_pct_bp: number | null; free_shipping: boolean }>;
  expected: { lines: Record<string, { tax: string }>; order: { tax_total: string } };
};

function loadVectors(): Vector[] {
  const raw: unknown = JSON.parse(
    fs.readFileSync(new URL('../../../packages/contracts/vectors/money-vectors.json', import.meta.url), 'utf8'),
  );
  assert.ok(Array.isArray(raw), 'the vector file is a list');
  return raw as Vector[]; // test-only read of a checked-in fixture
}

describe('golden vectors', () => {
  test('plain exclusive half-up vectors reproduce their tax', () => {
    const eligible = loadVectors().filter(
      (vector) =>
        vector.inclusive_policy === null &&
        vector.rounding_mode === 'half_up' &&
        vector.order_discount_fixed_minor === null &&
        vector.lines.every((line) => line.discount_pct_bp === null && !line.free_shipping),
    );
    assert.ok(eligible.length > 0, 'no eligible vectors found');
    for (const vector of eligible) {
      // One class per line so each line meets exactly its own rate.
      const rules = vector.lines.map((line, index) =>
        rule({ tax_class: `c${index}`, rate_bps: line.rate_bp, name: line.id }),
      );
      const result = calculateTax({
        destination: dest(),
        lines: vector.lines.map((line, index) => ({
          line_id: line.id,
          amount: (BigInt(line.unit_price_minor) * BigInt(line.qty)).toString(),
          tax_class: `c${index}`,
          quantity: line.qty,
        })),
        shipping: null,
        shippingTaxClass: 'standard',
        rules,
        now: NOW,
      });
      for (const line of result.lines) assert.equal(line.tax, vector.expected.lines[line.line_id]?.tax, `${vector.id} ${line.line_id}`);
      assert.equal(result.total_tax, vector.expected.order.tax_total, vector.id);
    }
  });
});
```

The vector test uses one `as Vector` cast on a checked-in fixture file read in a test. If the repository's cast grep is strict (`as <Type>` on external input), replace it with a small field-by-field validator.

### plugins/tax-manual/test/tax-manual.test.ts (additions)

Keep the slot suite case that already runs. Add these cases to the same file.

```ts
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createTestkitAdapter } from '@stallforge/plugin-sdk/conformance';
import type { HostInstance } from '@stallforge/plugin-sdk/host-contract';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = 'tax-manual'; // ASSUMED: the manifest name

function record(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === 'object' && value !== null && !Array.isArray(value), 'expected an object');
  return Object.fromEntries(Object.entries(value));
}

function list(value: unknown): Record<string, unknown>[] {
  assert.ok(Array.isArray(value), 'expected a list');
  return value.map(record);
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
  host.callRoute(PLUGIN, { method, path, params: {}, query: {}, headers: {}, body });

const rateBody = (extra: Record<string, unknown> = {}) => ({
  country: 'IN',
  tax_class: 'standard',
  rate_bps: 1800,
  name: 'GST 18',
  jurisdiction: 'IN',
  ...extra,
});

describe('tax classes', () => {
  test('standard exists once, also after a second activation', async () => {
    await withHost(async (host) => {
      await host.unload(PLUGIN);
      assert.equal((await host.load(dir)).state, 'active');
      const answer = await route(host, 'GET', '/classes');
      assert.deepEqual(list(record(answer.body).items).map((row) => row.code), ['standard']);
    });
  });

  test('a class code takes a to z, digits and dashes only', async () => {
    await withHost(async (host) => {
      assert.ok((await route(host, 'PUT', '/classes', { code: 'reduced-5', label: 'Reduced' })).status < 300);
      for (const code of ['Reduced', 'has space', '', 'under_score', 'x'.repeat(40)]) {
        assert.equal((await route(host, 'PUT', '/classes', { code, label: 'x' })).status, 400, code);
      }
    });
  });

  test('standard cannot be deleted and a class that a rule uses cannot be deleted', async () => {
    await withHost(async (host) => {
      const refused = await host.callRoute(PLUGIN, { method: 'DELETE', path: '/classes/standard', params: { code: 'standard' }, query: {}, headers: {}, body: null });
      assert.equal(refused.status, 409);
      await route(host, 'PUT', '/classes', { code: 'reduced', label: 'Reduced' });
      await route(host, 'PUT', '/rates', rateBody({ tax_class: 'reduced', rate_bps: 500 }));
      const used = await host.callRoute(PLUGIN, { method: 'DELETE', path: '/classes/reduced', params: { code: 'reduced' }, query: {}, headers: {}, body: null });
      assert.equal(used.status, 409);
      await route(host, 'PUT', '/classes', { code: 'spare', label: 'Spare' });
      const free = await host.callRoute(PLUGIN, { method: 'DELETE', path: '/classes/spare', params: { code: 'spare' }, query: {}, headers: {}, body: null });
      assert.ok(free.status < 300);
    });
  });
});

describe('rates', () => {
  test('rate_bps is an integer from 0 to 100000', async () => {
    await withHost(async (host) => {
      for (const rate_bps of [-1, 100001, 1.5, '1800', null]) {
        assert.equal((await route(host, 'PUT', '/rates', rateBody({ rate_bps }))).status, 400, String(rate_bps));
      }
      for (const rate_bps of [0, 1, 100000]) {
        assert.ok((await route(host, 'PUT', '/rates', rateBody({ rate_bps, name: `r${rate_bps}` }))).status < 300);
      }
    });
  });

  test('an unknown class, a bad country and an end before the start are refused', async () => {
    await withHost(async (host) => {
      const bad: Array<Record<string, unknown>> = [
        rateBody({ tax_class: 'nope' }),
        rateBody({ country: 'india' }),
        rateBody({ starts_at: '2026-06-10T00:00:00.000Z', ends_at: '2026-06-10T00:00:00.000Z' }),
        rateBody({ starts_at: '2026-06-10T00:00:00.000Z', ends_at: '2026-06-09T00:00:00.000Z' }),
        rateBody({ priority: -1 }),
        rateBody({ active: 'yes' }),
      ];
      for (const body of bad) assert.equal((await route(host, 'PUT', '/rates', body)).status, 400, JSON.stringify(body));
    });
  });
});

describe('calculate', () => {
  const ask = (host: HostInstance, extra: Record<string, unknown> = {}) =>
    host.callHandler(PLUGIN, 'calculate', {
      currency: 'INR',
      ship_to: { country: 'IN', region: 'IN-KA' },
      lines: [{ line_id: 'l1', amount: '1000', tax_class: null, quantity: 1 }],
      ...extra,
    });

  test('a destination with no rule is taxed at zero', async () => {
    await withHost(async (host) => {
      const result = record(await ask(host));
      assert.equal(result.total_tax, '0');
      assert.equal(result.shipping_tax, '0');
    });
  });

  test('the regional rule with the higher priority wins and the line carries jurisdiction and rounding', async () => {
    await withHost(async (host) => {
      await route(host, 'PUT', '/rates', rateBody({ name: 'GST 18', rate_bps: 1800 }));
      await route(host, 'PUT', '/rates', rateBody({ name: 'GST KA', region: 'IN-KA', rate_bps: 2000, priority: 1, jurisdiction: 'IN-KA' }));
      const result = record(await ask(host));
      assert.deepEqual(list(result.lines), [
        { line_id: 'l1', tax: '200', rate_bps: 2000, name: 'GST KA', jurisdiction: 'IN-KA', rounding: 'half_up' },
      ]);
      assert.equal(result.total_tax, '200');
    });
  });

  test('shipping tax follows the shipping_tax_class setting', async () => {
    await withHost(async (host) => {
      await route(host, 'PUT', '/classes', { code: 'reduced', label: 'Reduced' });
      await route(host, 'PUT', '/rates', rateBody({ rate_bps: 1800 }));
      await route(host, 'PUT', '/rates', rateBody({ tax_class: 'reduced', rate_bps: 500, name: 'Reduced' }));
      assert.equal(record(await ask(host, { shipping: '1000' })).shipping_tax, '180');
      await host.setSetting(PLUGIN, 'shipping_tax_class', 'reduced');
      assert.equal(record(await ask(host, { shipping: '1000' })).shipping_tax, '50');
    });
  });

  test('a bad amount is bad_input', async () => {
    await withHost(async (host) => {
      await assert.rejects(
        () => ask(host, { lines: [{ line_id: 'l1', amount: '-5', tax_class: null, quantity: 1 }] }),
        (error: unknown) => record(error).code === 'bad_input',
      );
    });
  });
});

```

### plugins/cart/test/cart.test.ts (additions)

Append to the existing file. These tests import the pure helpers from `../src/index.ts`. Tests for the whole snapshot through the multi-plugin host depend on the composition work and the cart plan; they are not drafted.

```ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { applyTax, splitInclusive, type PricedLine, type SlotTaxLine } from '../src/index.ts';

const priced = (id: string, unit: string, quantity: number, includesTax: boolean, cls: string | null = null): PricedLine => ({
  line_id: id,
  unit_price: unit,
  quantity,
  includes_tax: includesTax,
  tax_class: cls,
});

const slot = (id: string, bps: number, tax: string, extra: Partial<SlotTaxLine> = {}): SlotTaxLine => ({
  line_id: id,
  tax,
  rate_bps: bps,
  name: 'GST',
  jurisdiction: 'IN',
  rounding: 'half_up',
  ...extra,
});

describe('inclusive prices', () => {
  test('an inclusive 1000 line at 1000 basis points has net 909, tax 91 and a cart total of 1000', () => {
    assert.deepEqual(splitInclusive(1000n, 1000), { net: 909n, tax: 91n });
    const cart = applyTax([priced('a', '1000', 1, true)], [slot('a', 1000, '100')], null);
    assert.equal(cart.lines[0]?.net, '909');
    assert.equal(cart.lines[0]?.tax, '91');
    assert.equal(cart.lines[0]?.line_total, '1000');
    assert.equal(cart.total, '1000');
    assert.equal(cart.subtotal, '909');
    assert.equal(cart.tax_total, '91');
  });

  test('the tax of an inclusive line is rounded, and net is gross minus tax', () => {
    // 1005 * 1000 / 11000 = 91.36 -> 91, so net is 914 (rounding the net would also give 914).
    assert.deepEqual(splitInclusive(1005n, 1000), { net: 914n, tax: 91n });
    // 55 * 1000 / 11000 = 5 exactly.
    assert.deepEqual(splitInclusive(55n, 1000), { net: 50n, tax: 5n });
    // 11 * 5000 / 15000 = 3.666 -> 4
    assert.deepEqual(splitInclusive(11n, 5000), { net: 7n, tax: 4n });
    assert.deepEqual(splitInclusive(1000n, 0), { net: 1000n, tax: 0n });
  });

  test('a mixed cart adds up: subtotal plus shipping plus tax equals the sum of the line totals plus shipping and its tax', () => {
    const cart = applyTax(
      [priced('x', '1000', 2, false), priced('i', '1000', 1, true)],
      [slot('x', 800, '160'), slot('i', 1000, '100')],
      { amount: '500', tax: '40' },
    );
    // exclusive: net 2000, tax 160, total 2160. inclusive: net 909, tax 91, total 1000.
    assert.equal(cart.subtotal, '2909');
    assert.equal(cart.tax_total, String(160 + 91 + 40));
    assert.equal(cart.total, String(2909 + 500 + 291));
    const lineTotals = cart.lines.reduce((sum, line) => sum + BigInt(line.line_total), 0n);
    assert.equal(BigInt(cart.total), lineTotals + BigInt(cart.shipping) + BigInt(cart.shipping_tax));
  });

  test('an exclusive line keeps the provider result whole and invents no rounding mode', () => {
    const cart = applyTax(
      [priced('x', '1000', 1, false, 'reduced')],
      [{ line_id: 'x', tax: '50', rate_bps: 500, name: 'Reduced', jurisdiction: null }],
      null,
    );
    assert.deepEqual(cart.lines[0]?.tax_lines, [{ jurisdiction: null, rate_bps: 500, tax: '50', rounding: null, name: 'Reduced' }]);
    assert.equal(cart.lines[0]?.tax_class, 'reduced');
  });

  test('an inclusive line records the rate the provider named and the half-up rounding the cart used', () => {
    const cart = applyTax([priced('i', '1000', 1, true)], [slot('i', 1000, '100', { rounding: 'half_even' })], null);
    assert.deepEqual(cart.lines[0]?.tax_lines, [{ jurisdiction: 'IN', rate_bps: 1000, tax: '91', rounding: 'half_up', name: 'GST' }]);
  });

  test('a missing or extra tax result is an internal error', () => {
    const lines = [priced('a', '100', 1, false), priced('b', '100', 1, false)];
    assert.throws(() => applyTax(lines, [slot('a', 0, '0')], null), (error: unknown) => (error as { code?: string }).code === 'internal_error');
    assert.throws(
      () => applyTax(lines, [slot('a', 0, '0'), slot('b', 0, '0'), slot('c', 0, '0')], null),
      (error: unknown) => (error as { code?: string }).code === 'internal_error',
    );
  });
});

describe('inclusive golden vectors', () => {
  test('plain keep_gross half-up vectors reproduce tax per line and the grand total', () => {
    const raw: unknown = JSON.parse(
      fs.readFileSync(new URL('../../../packages/contracts/vectors/money-vectors.json', import.meta.url), 'utf8'),
    );
    assert.ok(Array.isArray(raw));
    type Vector = {
      id: string;
      inclusive_policy: string | null;
      rounding_mode: string;
      order_discount_fixed_minor: string | null;
      lines: Array<{ id: string; unit_price_minor: string; qty: number; rate_bp: number; discount_pct_bp: number | null; free_shipping: boolean }>;
      expected: { lines: Record<string, { tax: string; total: string }>; order: { grand_total: string; tax_total: string } };
    };
    const eligible = (raw as Vector[]).filter(
      (vector) =>
        vector.inclusive_policy === 'keep_gross' &&
        vector.rounding_mode === 'half_up' &&
        vector.order_discount_fixed_minor === null &&
        vector.lines.every((line) => line.discount_pct_bp === null && !line.free_shipping),
    );
    assert.ok(eligible.length > 0);
    for (const vector of eligible) {
      const lines = vector.lines.map((line) => priced(line.id, line.unit_price_minor, line.qty, true));
      const results = vector.lines.map((line) => slot(line.id, line.rate_bp, '0'));
      const cart = applyTax(lines, results, null);
      for (const line of cart.lines) {
        assert.equal(line.tax, vector.expected.lines[line.line_id]?.tax, `${vector.id} ${line.line_id}`);
        assert.equal(line.line_total, vector.expected.lines[line.line_id]?.total, `${vector.id} ${line.line_id}`);
      }
      assert.equal(cart.total, vector.expected.order.grand_total, vector.id);
      assert.equal(cart.tax_total, vector.expected.order.tax_total, vector.id);
    }
  });
});
```

The vector test and the `(error as ...)` helpers use casts for brevity; replace them with a type guard if the cast grep is enforced on tests.

## Implementation

### plugins/tax-manual/src/match.ts

```ts
import { parseMinor, roundDiv } from '@stallforge/plugin-sdk/money'; // ASSUMED: the money subpath exists

export const DEFAULT_CLASS = 'standard';
const NO_TAX = 'No tax';
const BP = 10000n;

// `region` is an empty string for a rule that covers the whole country.
export type TaxRule = {
  id: string;
  country: string;
  region: string;
  tax_class: string;
  rate_bps: number;
  name: string;
  jurisdiction: string | null;
  starts_at: string | null;
  ends_at: string | null;
  priority: number;
  active: boolean;
};

export type Destination = { country: string; region: string | null };
export type TaxLineInput = { line_id: string; amount: string; tax_class?: string | null; quantity: number };
export type LineTax = {
  line_id: string;
  tax: string;
  rate_bps: number;
  name: string;
  jurisdiction: string | null;
  rounding: 'half_up';
};
export type TaxResult = { lines: LineTax[]; shipping_tax: string; total_tax: string };

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

export function isInstant(value: unknown): value is string {
  if (typeof value !== 'string' || !INSTANT.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 19) === value.slice(0, 19);
}

export const classOf = (taxClass: string | null | undefined): string =>
  taxClass === null || taxClass === undefined || taxClass === '' ? DEFAULT_CLASS : taxClass;

export function ruleMatches(rule: TaxRule, destination: Destination, taxClass: string, now: number): boolean {
  if (!rule.active) return false;
  if (rule.country !== destination.country) return false;
  if (rule.region !== '' && rule.region !== destination.region) return false;
  if (rule.tax_class !== taxClass) return false;
  if (rule.starts_at !== null && Date.parse(rule.starts_at) > now) return false;
  if (rule.ends_at !== null && now >= Date.parse(rule.ends_at)) return false;
  return true;
}

// Highest priority, then a rule with a region, then the lowest id. Exactly one rule applies; rules never stack.
export function pickRule(rules: TaxRule[], destination: Destination, taxClass: string, now: number): TaxRule | null {
  let best: TaxRule | null = null;
  for (const rule of rules) {
    if (!ruleMatches(rule, destination, taxClass, now)) continue;
    if (best === null || beats(rule, best)) best = rule;
  }
  return best;
}

function beats(a: TaxRule, b: TaxRule): boolean {
  if (a.priority !== b.priority) return a.priority > b.priority;
  const aRegion = a.region !== '';
  const bRegion = b.region !== '';
  if (aRegion !== bRegion) return aRegion;
  return a.id < b.id;
}

// amount * rate_bps / 10000, rounded half up. Amounts are BigInt, so nothing passes through a float.
export const taxOn = (amount: bigint, rateBps: number): bigint => roundDiv(amount * BigInt(rateBps), BP, 'half_up');

export type CalculateInput = {
  destination: Destination;
  lines: TaxLineInput[];
  shipping: string | null;
  shippingTaxClass: string;
  rules: TaxRule[];
  now: number;
};

// A destination with no rule is taxed at zero; the call never fails for lack of a rule.
export function calculateTax(input: CalculateInput): TaxResult {
  let total = 0n;
  const lines = input.lines.map((line): LineTax => {
    const amount = parseMinor(line.amount, 'amount');
    const rule = pickRule(input.rules, input.destination, classOf(line.tax_class), input.now);
    const tax = rule === null ? 0n : taxOn(amount, rule.rate_bps);
    total += tax;
    return {
      line_id: line.line_id,
      tax: tax.toString(),
      rate_bps: rule === null ? 0 : rule.rate_bps,
      name: rule === null ? NO_TAX : rule.name,
      jurisdiction: rule === null ? null : rule.jurisdiction,
      rounding: 'half_up',
    };
  });
  let shippingTax = 0n;
  if (input.shipping !== null) {
    const rule = pickRule(input.rules, input.destination, classOf(input.shippingTaxClass), input.now);
    if (rule !== null) shippingTax = taxOn(parseMinor(input.shipping, 'shipping'), rule.rate_bps);
  }
  total += shippingTax;
  return { lines, shipping_tax: shippingTax.toString(), total_tax: total.toString() };
}
```

### plugins/tax-manual/src/index.ts (additions)

Keep the existing `export default` module object and the `record` handler (`{ recorded: true }`). `GET` and `DELETE /rates`, `GET /classes` and `DELETE /rates/:id` are plain CRUD and are not drafted. The tests above assume `GET /classes` answers `{ items: [{ code, label }] }`.

```ts
import type { Handlers, PluginContext, PluginModule } from '@stallforge/plugin-sdk';
import { calculateTax, DEFAULT_CLASS, isInstant, type TaxLineInput, type TaxRule } from './match.ts';

type Sdk = PluginContext['sdk'];
type Row = Awaited<ReturnType<Sdk['data']['get']>>;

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

function toRule(row: Row): TaxRule {
  const start = row.starts_at;
  const end = row.ends_at;
  const juris = row.jurisdiction;
  return {
    id: row.id,
    country: text(row, 'country'),
    region: text(row, 'region'),
    tax_class: text(row, 'tax_class'),
    rate_bps: whole(row, 'rate_bps'),
    name: text(row, 'name'),
    jurisdiction: typeof juris === 'string' ? juris : null,
    starts_at: typeof start === 'string' ? start : null,
    ends_at: typeof end === 'string' ? end : null,
    priority: whole(row, 'priority'),
    active: row.active === true,
  };
}

// The read filters on the indexed country and active columns; class, region and window are matched in code.
async function readRules(sdk: Sdk, country: string): Promise<TaxRule[]> {
  const rules: TaxRule[] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<Sdk['data']['list']>> = await sdk.data.list({
      table: 'tax_rates',
      where: { country, active: true },
      limit: 200,
      cursor,
    });
    for (const item of page.items) rules.push(toRule(item));
    cursor = page.next_cursor;
  } while (cursor !== null);
  return rules;
}

function readLines(value: unknown): TaxLineInput[] {
  if (!Array.isArray(value)) throw fail('bad_input', 'lines must be a list');
  return value.map((entry, index) => {
    if (!isRecord(entry) || typeof entry.line_id !== 'string' || typeof entry.amount !== 'string') {
      throw fail('bad_input', `line ${index} needs line_id and amount`);
    }
    if (!/^[0-9]+$/.test(entry.amount)) throw fail('bad_input', `line ${index} amount must be digits`);
    const taxClass = entry.tax_class === undefined || entry.tax_class === null ? null : entry.tax_class;
    if (taxClass !== null && typeof taxClass !== 'string') throw fail('bad_input', `line ${index} tax_class must be a string`);
    const quantity = typeof entry.quantity === 'number' ? entry.quantity : 1;
    return { line_id: entry.line_id, amount: entry.amount, tax_class: taxClass, quantity };
  });
}

export default {
  async activate(ctx: PluginContext) {
    await ctx.sdk.data.insert_if_absent({
      table: 'tax_classes',
      key: ['code'],
      row: { code: DEFAULT_CLASS, label: 'Standard' },
    });
  },
  async dispose() {},
} satisfies PluginModule;

const CLASS_CODE = /^[a-z0-9-]{1,32}$/;
const COUNTRY = /^[A-Z]{2}$/;
const REGION = /^[A-Z0-9-]{1,10}$/;
const RATE_FIELDS = [
  'id',
  'country',
  'region',
  'tax_class',
  'rate_bps',
  'name',
  'jurisdiction',
  'starts_at',
  'ends_at',
  'priority',
  'active',
];

export const handlers: Handlers = {
  async calculate(input, ctx) {
    if (!isRecord(input.ship_to) || typeof input.ship_to.country !== 'string') {
      throw fail('bad_input', 'ship_to.country is required');
    }
    const region = input.ship_to.region;
    const destination = {
      country: input.ship_to.country.toUpperCase(),
      region: typeof region === 'string' && region !== '' ? region.toUpperCase() : null,
    };
    const lines = readLines(input.lines);
    if (input.shipping !== undefined && (typeof input.shipping !== 'string' || !/^[0-9]+$/.test(input.shipping))) {
      throw fail('bad_input', 'shipping must be a string of minor units');
    }
    const configured = await ctx.sdk.settings.get('shipping_tax_class');
    return calculateTax({
      destination,
      lines,
      shipping: typeof input.shipping === 'string' ? input.shipping : null,
      shippingTaxClass: typeof configured === 'string' && configured !== '' ? configured : DEFAULT_CLASS,
      rules: await readRules(ctx.sdk, destination.country),
      now: Date.now(),
    });
  },

  async putRate(request, ctx) {
    const body = request.body;
    if (!isRecord(body)) throw fail('bad_input', 'the body must be an object');
    for (const key of Object.keys(body)) if (!RATE_FIELDS.includes(key)) throw fail('bad_input', `unknown field ${key}`);

    const country = typeof body.country === 'string' ? body.country : '';
    if (!COUNTRY.test(country)) throw fail('bad_input', 'country must be two capital letters');
    const region = body.region === undefined || body.region === null ? '' : body.region;
    if (typeof region !== 'string' || (region !== '' && !REGION.test(region))) {
      throw fail('bad_input', 'region must be empty or an ISO 3166-2 style code in capitals');
    }
    const rate = body.rate_bps;
    if (typeof rate !== 'number' || !Number.isSafeInteger(rate) || rate < 0 || rate > 100000) {
      throw fail('bad_input', 'rate_bps must be an integer from 0 to 100000');
    }
    if (typeof body.name !== 'string' || body.name === '' || body.name.length > 100) {
      throw fail('bad_input', 'name is required and at most 100 characters');
    }
    const jurisdiction = body.jurisdiction === undefined || body.jurisdiction === null ? null : body.jurisdiction;
    if (jurisdiction !== null && (typeof jurisdiction !== 'string' || jurisdiction.length > 100)) {
      throw fail('bad_input', 'jurisdiction must be a short string or null');
    }
    const startsAt = body.starts_at === undefined ? null : body.starts_at;
    const endsAt = body.ends_at === undefined ? null : body.ends_at;
    if (startsAt !== null && !isInstant(startsAt)) throw fail('bad_input', 'starts_at must be an ISO timestamp or null');
    if (endsAt !== null && !isInstant(endsAt)) throw fail('bad_input', 'ends_at must be an ISO timestamp or null');
    if (startsAt !== null && endsAt !== null && Date.parse(endsAt) <= Date.parse(startsAt)) {
      throw fail('bad_input', 'ends_at must be after starts_at');
    }
    const priority = body.priority === undefined ? 0 : body.priority;
    if (typeof priority !== 'number' || !Number.isSafeInteger(priority) || priority < 0 || priority > 1000) {
      throw fail('bad_input', 'priority must be an integer from 0 to 1000');
    }
    const active = body.active === undefined ? true : body.active;
    if (typeof active !== 'boolean') throw fail('bad_input', 'active must be true or false');
    const taxClass = body.tax_class === undefined ? DEFAULT_CLASS : body.tax_class;
    if (typeof taxClass !== 'string') throw fail('bad_input', 'tax_class must be a string');
    const known = await ctx.sdk.data.list({ table: 'tax_classes', where: { code: taxClass }, limit: 1 });
    if (known.items.length === 0) throw fail('bad_input', `tax class ${taxClass} does not exist`, { tax_class: taxClass });

    const row = {
      country,
      region,
      tax_class: taxClass,
      rate_bps: rate,
      name: body.name,
      jurisdiction,
      starts_at: startsAt,
      ends_at: endsAt,
      priority,
      active,
    };
    if (typeof body.id === 'string') {
      const current = await ctx.sdk.data.get({ table: 'tax_rates', id: body.id });
      const updated = await ctx.sdk.data.update({
        table: 'tax_rates',
        id: current.id,
        patch: row,
        expected_version: current.version,
      });
      return { status: 200, body: { id: updated.id, ...row } };
    }
    const created = await ctx.sdk.data.insert({ table: 'tax_rates', row });
    return { status: 201, body: { id: created.id, ...row } };
  },

  async putClass(request, ctx) {
    const body = request.body;
    if (!isRecord(body) || typeof body.code !== 'string' || !CLASS_CODE.test(body.code)) {
      throw fail('bad_input', 'code must be 1 to 32 characters from a to z, digits and dashes');
    }
    if (typeof body.label !== 'string' || body.label === '' || body.label.length > 100) {
      throw fail('bad_input', 'label is required and at most 100 characters');
    }
    const stored = await ctx.sdk.data.insert_if_absent({
      table: 'tax_classes',
      key: ['code'],
      row: { code: body.code, label: body.label },
    });
    if (!stored.inserted) {
      await ctx.sdk.data.update({
        table: 'tax_classes',
        id: stored.row.id,
        patch: { label: body.label },
        expected_version: stored.row.version,
      });
    }
    return { status: stored.inserted ? 201 : 200, body: { code: body.code, label: body.label } };
  },

  async deleteClass(request, ctx) {
    const params = request.params;
    const code = isRecord(params) && typeof params.code === 'string' ? params.code : '';
    if (code === DEFAULT_CLASS) throw fail('conflict', 'the standard class cannot be deleted', { code });
    const found = await ctx.sdk.data.list({ table: 'tax_classes', where: { code }, limit: 1 });
    const row = found.items[0];
    if (row === undefined) throw fail('not_found', `tax class ${code} does not exist`, { code });
    const used = await ctx.sdk.data.list({ table: 'tax_rates', where: { tax_class: code }, limit: 1 });
    if (used.items.length > 0) throw fail('conflict', `tax class ${code} is used by a rate`, { code });
    await ctx.sdk.data.delete({ table: 'tax_classes', id: row.id });
    return { status: 200, body: { deleted: true } };
  },
};
```

The class-delete check reads then deletes, so a rate created between the two steps could point at a deleted class. The data API has no cross-table guard. The window is small and `calculate` still works (it matches the class string), so the draft accepts it; say so in the docs page.

### plugins/tax-manual/plugin.json (fragments to merge)

Keep slot `tax` (`exclusive`, `required: true`, no network capability).

```json
{
  "capabilities": ["data:own", "settings:read"],
  "settings": [{ "key": "shipping_tax_class", "type": "string", "label": "Tax class used for shipping", "default": "standard" }],
  "policies": [{ "resource": "tax", "operations": ["read", "write"] }],
  "tables": [
    {
      "name": "tax_rates",
      "columns": [
        { "name": "country", "type": "text" },
        { "name": "region", "type": "text" },
        { "name": "tax_class", "type": "text" },
        { "name": "rate_bps", "type": "integer" },
        { "name": "name", "type": "text" },
        { "name": "jurisdiction", "type": "text", "nullable": true },
        { "name": "starts_at", "type": "timestamp_iso", "nullable": true },
        { "name": "ends_at", "type": "timestamp_iso", "nullable": true },
        { "name": "priority", "type": "integer" },
        { "name": "active", "type": "boolean" }
      ],
      "indexes": [{ "columns": ["country"] }, { "columns": ["active"] }, { "columns": ["tax_class"] }]
    },
    {
      "name": "tax_classes",
      "columns": [
        { "name": "code", "type": "text" },
        { "name": "label", "type": "text" }
      ],
      "unique": [["code"]]
    }
  ],
  "routes": [
    { "method": "PUT", "path": "/rates", "handler": "putRate", "policy": "tax:write" },
    { "method": "PUT", "path": "/classes", "handler": "putClass", "policy": "tax:write" },
    { "method": "DELETE", "path": "/classes/:code", "handler": "deleteClass", "policy": "tax:write" }
  ]
}
```

The index on `tax_class` is not in the plan text; the class-in-use check needs it because `data.list` refuses a filter on an unindexed column.

### plugins/cart/src/index.ts (additions)

Add these exports to the cart module, and call `applyTax` from the snapshot service after it has called the tax slot with each line's gross amount (`unit_price * quantity`) and the shipping amount. For an inclusive line the slot is only asked for the rate; its `tax` value is ignored. Do not change the stored cart schema.

```ts
import { parseMinor, roundDiv } from '@stallforge/plugin-sdk/money'; // ASSUMED: the money subpath exists

const BP = 10000n;

function fail(code: string, message: string, details: Record<string, unknown> | null = null): Error {
  return Object.assign(new Error(message), { code, details });
}

export type PricedLine = {
  line_id: string;
  unit_price: string;
  quantity: number;
  includes_tax: boolean;
  tax_class: string | null;
};
export type SlotTaxLine = {
  line_id: string;
  tax: string;
  rate_bps: number;
  name: string;
  jurisdiction?: string | null;
  rounding?: string;
};
export type TaxLine = { jurisdiction: string | null; rate_bps: number; tax: string; rounding: string | null; name: string };
export type TaxedLine = {
  line_id: string;
  quantity: number;
  unit_price: string;
  includes_tax: boolean;
  tax_class: string | null;
  net: string;
  tax: string;
  line_total: string;
  tax_lines: TaxLine[];
};
export type TaxedCart = {
  lines: TaxedLine[];
  subtotal: string;
  shipping: string;
  shipping_tax: string;
  tax_total: string;
  total: string;
};

// A price that includes tax: the tax is the rounded share of the gross amount and net is what is left. This
// follows the golden money vectors (round the tax, never the net), so the two always add back to the gross.
export function splitInclusive(gross: bigint, rateBps: number): { net: bigint; tax: bigint } {
  const rate = BigInt(rateBps);
  const tax = roundDiv(gross * rate, BP + rate, 'half_up');
  return { net: gross - tax, tax };
}

// Combines priced lines with the tax slot answer. The customer pays the listed price for inclusive lines and
// the listed price plus tax for exclusive lines. total = subtotal + shipping + tax_total, and it equals the sum
// of the line totals plus shipping plus shipping tax.
export function applyTax(
  lines: PricedLine[],
  slotLines: SlotTaxLine[],
  shipping: { amount: string; tax: string } | null,
): TaxedCart {
  if (slotLines.length !== lines.length) {
    throw fail('internal_error', 'the tax provider answered for a different set of lines');
  }
  const byId = new Map(slotLines.map((entry) => [entry.line_id, entry]));
  if (byId.size !== slotLines.length) throw fail('internal_error', 'the tax provider repeated a line');

  let subtotal = 0n;
  let taxTotal = 0n;
  const taxed = lines.map((line): TaxedLine => {
    const answer = byId.get(line.line_id);
    if (answer === undefined) throw fail('internal_error', `the tax provider gave no result for line ${line.line_id}`);
    const gross = parseMinor(line.unit_price, 'unit_price') * BigInt(line.quantity);
    let net = gross;
    let tax: bigint;
    let taxLine: TaxLine;
    if (line.includes_tax) {
      const split = splitInclusive(gross, answer.rate_bps);
      net = split.net;
      tax = split.tax;
      taxLine = {
        jurisdiction: answer.jurisdiction ?? null,
        rate_bps: answer.rate_bps,
        tax: tax.toString(),
        rounding: 'half_up',
        name: answer.name,
      };
    } else {
      tax = parseMinor(answer.tax, 'tax');
      taxLine = {
        jurisdiction: answer.jurisdiction ?? null,
        rate_bps: answer.rate_bps,
        tax: answer.tax,
        rounding: answer.rounding ?? null,
        name: answer.name,
      };
    }
    subtotal += net;
    taxTotal += tax;
    return {
      line_id: line.line_id,
      quantity: line.quantity,
      unit_price: line.unit_price,
      includes_tax: line.includes_tax,
      tax_class: line.tax_class,
      net: net.toString(),
      tax: tax.toString(),
      line_total: (net + tax).toString(),
      tax_lines: [taxLine],
    };
  });

  const shippingAmount = shipping === null ? 0n : parseMinor(shipping.amount, 'shipping');
  const shippingTax = shipping === null ? 0n : parseMinor(shipping.tax, 'shipping_tax');
  taxTotal += shippingTax;
  return {
    lines: taxed,
    subtotal: subtotal.toString(),
    shipping: shippingAmount.toString(),
    shipping_tax: shippingTax.toString(),
    tax_total: taxTotal.toString(),
    total: (subtotal + shippingAmount + taxTotal).toString(),
  };
}
```

The pricing side of the flag (`includes_tax` boolean column on `prices`, accepted by `PUT /prices`, returned by `priceLines`) is plain wiring and is drafted inside the pricing draft, because the pricing plan keeps it as is.

## Task 3 outline (`packages/runtime/test/e2e/tax.e2e.test.mjs`)

Call shapes are ASSUMED as in the other drafts (`bootCommerce(t)` gives `{ call }`, checkout is `POST /plugins/orders/checkout` with an idempotency key, orders store `tax_lines` per line and a `tax_total`). Expected numbers, destination India:

1. Create class `reduced`. Rules: IN standard 1800 (jurisdiction `IN`, priority 0); IN-KA standard 2000 (jurisdiction `IN-KA`, priority 1); IN reduced 500; IN standard 5000 with `ends_at` in the past (must not apply).
2. Cart to `IN` / `IN-KA`: standard line 1000 (tax 200 at 2000, jurisdiction `IN-KA`) and reduced line 2000 (tax 100 at 500, jurisdiction `IN`). Assert each order line's `tax_lines[0]` has jurisdiction, `rate_bps`, `tax` and `rounding: "half_up"`, and the order `tax_total` is `300`.
3. Cart to `US` with no rule: every line tax `"0"`, `tax_total` `"0"`.
4. Inclusive price: price 1000 with `includes_tax: true`, destination `IN` without a region (1800): the line has net 847 and tax 153 (`1000 * 1800 / 11800 = 152.54`, rounds to 153), order total 1000 (plus shipping).

Docs page outline (`docs/plugins/tax-manual.md`): matching order and priority, classes, the no-rule zero rule, includes-tax and the rounding choice (tax rounded, net is the remainder), `half_up` as the only mode, the shipping tax class setting and why it exists, and the small window in the class delete check.

## Not verified / assumed

- `plugins/tax-manual` does not exist at HEAD, so its manifest name (`tax-manual`), its current `calculate` and `record` handlers and its slot test file are taken from the plan text and from `packages/plugin-sdk/fixtures/slots/tax/` (zero-tax reference, `index.mjs:1-24`).
- Tax contract 0.3.0 (`jurisdiction`, `rounding`, `ship_to.postal_code`) is not at HEAD: `packages/contracts/slot-shapes/tax.json` is 0.2.0 and its output line has only `line_id`, `tax`, `rate_bps`, `name`. The 0.3.0 field shapes (`jurisdiction` string or null, `rounding` in `half_up`, `half_even`, `down`) come from the plan for the contract change, not from a file. The `calculate` handler only returns them after that change; before it, the slot suite would reject the extra fields if the schema forbids additions.
- `@stallforge/plugin-sdk/money` is not at HEAD. I used `parseMinor(value, label)` and `roundDiv(n, d, mode)` with the semantics of `packages/contracts/src/money/reference.mjs:83-100` (`roundDiv` needs `n >= 0n` and `d > 0n`; `parseMinor` accepts any digit string, including leading zeros and values above the 64-bit maximum).
- Region matching is exact string equality after upper-casing. The destination region format (ISO 3166-2 such as `IN-KA` versus a bare `KA`) is set by the contract change plan; if shipping addresses store bare subdivision codes, rules must use the same form.
- A rule's window is start inclusive and end exclusive. The plan says only "window contains now"; I chose the same convention as the pricing draft.
- The inclusive rounding differs from the plan text, as explained above; the 20 of 20 and 5 of 20 figures come from a scratch script I ran against `packages/contracts/vectors/money-vectors.json` and `reference.mjs` outside the repository. The vector counts (23 plain exclusive half-up vectors found by the filter in the scratch check, 9 plain inclusive) were counted the same way; the tests assert only that the lists are not empty.
- `rounding` handling for inclusive lines: the cart records `half_up` because it did the rounding. For exclusive lines it copies what the provider returned, or null when the provider omitted it (contract 0.3.0 makes the field optional by the plan text; not verified).
- The cart snapshot service, the multi-plugin fake host tests and the whole-cart checks in the plan (`snapshot({ cart_id })`, `slots.call`) are not drafted because the composition API they use does not exist yet.
- Handlers for `GET /rates`, `DELETE /rates/:id` and `GET /classes` are not drafted. The route test for `DELETE /classes/:code` passes `params` directly; the fake host re-derives params from the path (`host-fake.mjs:356-370`), so the `params` field in those requests is redundant and harmless.
- Error statuses used in the route tests (400 `bad_input`, 404 `not_found`, 409 `conflict`) are from `packages/contracts/error-codes.json`.
- The property test's independent reference uses plain BigInt arithmetic (`(amount * rate * 2n + 10000n) / 20000n`), which equals half-up rounding for non-negative operands.
- Two casts in the test code (`raw as Vector[]`, `(error as { code?: string })`) read a checked-in fixture and an error object; replace them if the cast grep is enforced on tests. Biome formatting was not run and several lines exceed 120 columns.
