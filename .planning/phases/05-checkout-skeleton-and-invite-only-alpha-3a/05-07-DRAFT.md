# 05-07 DRAFT: inventory (priority allocation, ledger, backorder, expiring holds)

UNTESTED DRAFT. Nothing here was run, type-checked or linted. Plan, phase, requirement and decision numbers appear only in this prose, never in the code blocks.

State of the repository when this was written: `plugins/` holds only `database-postgres`. `plugins/inventory`, `@stallforge/plugin-sdk/money`, the `services` manifest key and `bootCommerce` do not exist at HEAD; they come from earlier plans. The tracer shapes used here (tables `levels` and `reservations`, services `reserve`, `release`, `commit`, route `PUT /levels`) come only from the tracer plan text.

Covers: Task 1 (planner, guarded reserve, ledger, set level), Task 2 (expiry, `stock.changed`). Task 3 gets a full race test draft against `bootCommerce` (ASSUMED API) and a docs outline.

## Design decisions the draft makes (check each against intent)

- `levels.location_id` holds the location's `name` (unique, never renamed), not its host-generated id. This keeps the tracer's literal location `main` valid.
- One `data.batch` holds three operations per line (guarded `adjust`, reservation `insert`, movement `insert`). A batch takes at most 50 operations, so a hold takes at most 16 distinct variants (`MAX_LINES_PER_HOLD`). A bigger cart gets `bad_input`.
- Duplicate lines for one variant are merged before planning. Lines are planned in variant-id order.
- A variant is unmanaged (skipped entirely) when any of its level rows has `manage_inventory` false. A managed variant with no level rows cannot be covered and fails `conflict`.
- Backorder: the planner first takes the first location in priority order with enough stock. Only when none has enough does it take the first location in priority order whose level has `allow_backorder`, and then the reservation row is marked `backorder`.
- `reserve` is replay-safe per attempt: a second call with the same `attempt_id` returns the stored hold. This needs `unique [attempt_id, variant_id]` on `reservations` (added below), so two concurrent calls with one attempt id cannot both hold stock.
- `commit` on a hold that was already released (expired) fails `conflict` with `reason: "hold_released"`, so the checkout saga can re-take or refund.
- `expire` takes `now` as a service input (for tests and callers); the job handler `sweepHolds` takes `now` from the clock only.
- Expiry finds rows with `state = held` and `expires_at < now` through the index on `expires_at` (added below), instead of scanning every held row in code. This deviates from the plan text ("compare in code in pages of 100") because a scan of the first 100 held rows would miss expired rows behind 100 live ones.
- One run releases whole attempts, so a run can exceed its row limit by up to 15 rows.

## Behavior list (tests)

Planner (pure, `planHold`):
1. First active location in priority order that covers the line wins; input order of locations does not matter.
2. First location short and second covers: second wins.
3. No location covers the line alone (3 here plus 3 there for a line of 5): `ok: false` naming the variant; no split.
4. Backorder: with stock a normal pick; without stock and `allow_backorder`, a backorder pick at the first location in priority order that allows it.
5. `manage_inventory` false: no pick, `ok: true`.
6. Inactive locations are skipped.
7. Duplicate lines merge; picks come out in variant-id order.

Reserve, release, commit through the plugin:
8. Two-location fixture: the hold lands at the second location when the first is short; one `reserve` movement with delta `-quantity` and `ref` the attempt id.
9. A short line among good lines leaves every `available` and every movement count unchanged and fails `conflict` naming the short variant.
10. `release` twice: same result, stock restored once, one `release` movement.
11. `commit` twice: same result, stock unchanged by commit, one `commit` movement.
12. Hold length comes from the `kind` setting; `hold_seconds` from a service caller wins.
13. Eight concurrent holds for the last 3 units: exactly 3 succeed, 5 fail `conflict`, `available` is 0.
14. `PUT /levels` writes the difference and one `set` movement; it never overwrites.
15. Reserve with the same attempt id returns the stored hold.

Expiry:
16. An expired hold returns its stock once even when the sweep runs twice.
17. A committed hold is untouched by the sweep.
18. A sweep racing a `commit` for the same attempt ends consistent: either committed with stock still deducted, or released with stock restored and the commit refused.
19. The job handler uses the clock, not input.
20. `stock.changed` is emitted once per variant per operation with the new total across locations.
21. A run releases at most the row limit (plus the rest of a started attempt) and the next run takes the remainder.

## Failing tests first

### plugins/inventory/test/allocate.test.ts

```ts
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createTestkitAdapter } from '@stallforge/plugin-sdk/conformance';
import type { HostInstance } from '@stallforge/plugin-sdk/host-contract';
import { type Level, type Location, planHold } from '../src/allocate.ts';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const location = (name: string, priority: number, active = true): Location => ({ name, priority, active });
const level = (variant: string, loc: string, available: number, extra: Partial<Level> = {}): Level => ({
  id: `${variant}@${loc}`,
  variant_id: variant,
  location_id: loc,
  available,
  manage_inventory: true,
  allow_backorder: false,
  ...extra,
});

describe('planHold', () => {
  const places = [location('overflow', 5), location('main', 0), location('far', 9)];

  test('the first location in priority order that covers the line wins, whatever the input order', () => {
    const levels = [level('v1', 'overflow', 10), level('v1', 'main', 10), level('v1', 'far', 10)];
    const plan = planHold([{ variant_id: 'v1', quantity: 3 }], places, levels);
    assert.ok(plan.ok);
    assert.deepEqual(
      plan.picks.map((pick) => [pick.location_id, pick.backorder]),
      [['main', false]],
    );
  });

  test('when the first location is short the second covers the line', () => {
    const levels = [level('v1', 'main', 2), level('v1', 'overflow', 4)];
    const plan = planHold([{ variant_id: 'v1', quantity: 3 }], places, levels);
    assert.ok(plan.ok);
    assert.equal(plan.picks[0]?.location_id, 'overflow');
  });

  test('a line is never split across locations', () => {
    const levels = [level('v1', 'main', 3), level('v1', 'overflow', 3)];
    const plan = planHold([{ variant_id: 'v1', quantity: 5 }], places, levels);
    assert.deepEqual(plan, { ok: false, variant_id: 'v1' });
  });

  test('backorder takes the first location that allows it only when nothing has enough stock', () => {
    const levels = [
      level('v1', 'main', 0),
      level('v1', 'overflow', 0, { allow_backorder: true }),
      level('v1', 'far', 0, { allow_backorder: true }),
    ];
    const short = planHold([{ variant_id: 'v1', quantity: 2 }], places, levels);
    assert.ok(short.ok);
    assert.deepEqual(
      short.picks.map((pick) => [pick.location_id, pick.backorder]),
      [['overflow', true]],
    );
    const stocked = planHold([{ variant_id: 'v1', quantity: 2 }], places, [
      level('v1', 'main', 5, { allow_backorder: true }),
    ]);
    assert.ok(stocked.ok);
    assert.equal(stocked.picks[0]?.backorder, false);
  });

  test('a variant that does not manage inventory is skipped, and one with no level cannot be covered', () => {
    const skipped = planHold([{ variant_id: 'v1', quantity: 9 }], places, [
      level('v1', 'main', 0, { manage_inventory: false }),
    ]);
    assert.deepEqual(skipped, { ok: true, picks: [] });
    assert.deepEqual(planHold([{ variant_id: 'ghost', quantity: 1 }], places, []), { ok: false, variant_id: 'ghost' });
  });

  test('inactive locations are never used', () => {
    const inactive = [location('main', 0, false), location('overflow', 1)];
    const levels = [level('v1', 'main', 10), level('v1', 'overflow', 10)];
    const plan = planHold([{ variant_id: 'v1', quantity: 1 }], inactive, levels);
    assert.ok(plan.ok);
    assert.equal(plan.picks[0]?.location_id, 'overflow');
  });

  test('duplicate lines merge and picks follow variant-id order', () => {
    const levels = [level('b', 'main', 10), level('a', 'main', 10)];
    const plan = planHold(
      [
        { variant_id: 'b', quantity: 1 },
        { variant_id: 'a', quantity: 2 },
        { variant_id: 'a', quantity: 3 },
      ],
      [location('main', 0)],
      levels,
    );
    assert.ok(plan.ok);
    assert.deepEqual(
      plan.picks.map((pick) => [pick.variant_id, pick.quantity]),
      [
        ['a', 5],
        ['b', 1],
      ],
    );
  });
});

function record(value: unknown): Record<string, unknown> {
  assert.ok(typeof value === 'object' && value !== null && !Array.isArray(value), 'expected an object');
  return Object.fromEntries(Object.entries(value));
}

function list(value: unknown): Record<string, unknown>[] {
  assert.ok(Array.isArray(value), 'expected a list');
  return value.map(record);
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

const route = (host: HostInstance, method: string, path: string, body: unknown = null, query: Record<string, string> = {}) =>
  host.callRoute('inventory', { method, path, params: {}, query, headers: {}, body });

async function stock(host: HostInstance, variant: string, location: string, available: number, extra = {}) {
  const answer = await route(host, 'PUT', '/levels', { variant_id: variant, location_id: location, available, ...extra });
  assert.ok(answer.status < 300, JSON.stringify(answer.body));
}

async function availableOf(host: HostInstance, variant: string): Promise<Record<string, number>> {
  const answer = await route(host, 'GET', '/levels', null, { variant_id: variant });
  const found: Record<string, number> = {};
  for (const item of list(record(answer.body).items)) found[String(item.location_id)] = Number(item.available);
  return found;
}

async function movementsOf(host: HostInstance, variant: string) {
  const answer = await route(host, 'GET', '/movements', null, { variant_id: variant });
  return list(record(answer.body).items);
}

const reserve = (host: HostInstance, input: Record<string, unknown>) => host.callHandler('inventory', 'reserve', input);

describe('reserve, release and commit', () => {
  test('a hold lands at the second location when the first is short and writes one ledger row', async () => {
    await withHost(async (host) => {
      await route(host, 'PUT', '/locations', { name: 'overflow', priority: 1, active: true });
      await stock(host, 'v1', 'main', 1);
      await stock(host, 'v1', 'overflow', 5);
      const hold = record(await reserve(host, { attempt_id: 'a1', lines: [{ variant_id: 'v1', quantity: 3 }] }));
      assert.equal(hold.state, 'held');
      assert.deepEqual(list(hold.lines).map((line) => [line.location_id, line.quantity, line.backorder]), [['overflow', 3, false]]);
      assert.deepEqual(await availableOf(host, 'v1'), { main: 1, overflow: 2 });
      const reserved = (await movementsOf(host, 'v1')).filter((row) => row.reason === 'reserve');
      assert.deepEqual(reserved.map((row) => [row.location_id, row.delta, row.ref]), [['overflow', -3, 'a1']]);
    });
  });

  test('a short line changes nothing and names the variant', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 5);
      await stock(host, 'v2', 'main', 1);
      const before = [(await movementsOf(host, 'v1')).length, (await movementsOf(host, 'v2')).length];
      const error = await failure(() =>
        reserve(host, {
          attempt_id: 'a1',
          lines: [
            { variant_id: 'v1', quantity: 2 },
            { variant_id: 'v2', quantity: 2 },
          ],
        }),
      );
      assert.equal(error.code, 'conflict');
      assert.deepEqual(error.details, { variant_id: 'v2' });
      assert.deepEqual(await availableOf(host, 'v1'), { main: 5 });
      assert.deepEqual(await availableOf(host, 'v2'), { main: 1 });
      assert.deepEqual([(await movementsOf(host, 'v1')).length, (await movementsOf(host, 'v2')).length], before);
    });
  });

  test('backorder goes below zero and marks the reservation; an unmanaged variant is never held', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 1, { allow_backorder: true });
      await stock(host, 'v2', 'main', 0, { manage_inventory: false });
      const hold = record(
        await reserve(host, {
          attempt_id: 'a1',
          lines: [
            { variant_id: 'v1', quantity: 4 },
            { variant_id: 'v2', quantity: 9 },
          ],
        }),
      );
      assert.deepEqual(list(hold.lines).map((line) => [line.variant_id, line.backorder]), [['v1', true]]);
      assert.deepEqual(await availableOf(host, 'v1'), { main: -3 });
      assert.deepEqual(await availableOf(host, 'v2'), { main: 0 });
    });
  });

  test('release twice restores stock once and returns the same result', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 5);
      await reserve(host, { attempt_id: 'a1', lines: [{ variant_id: 'v1', quantity: 2 }] });
      const first = await host.callHandler('inventory', 'release', { attempt_id: 'a1' });
      const second = await host.callHandler('inventory', 'release', { attempt_id: 'a1' });
      assert.deepEqual(second, first);
      assert.equal(record(first).state, 'released');
      assert.deepEqual(await availableOf(host, 'v1'), { main: 5 });
      assert.equal((await movementsOf(host, 'v1')).filter((row) => row.reason === 'release').length, 1);
    });
  });

  test('commit twice leaves stock alone, writes one commit movement and returns the same result', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 5);
      await reserve(host, { attempt_id: 'a1', lines: [{ variant_id: 'v1', quantity: 2 }] });
      const first = await host.callHandler('inventory', 'commit', { attempt_id: 'a1' });
      const second = await host.callHandler('inventory', 'commit', { attempt_id: 'a1' });
      assert.deepEqual(second, first);
      assert.equal(record(first).state, 'committed');
      assert.deepEqual(await availableOf(host, 'v1'), { main: 3 });
      assert.deepEqual(
        (await movementsOf(host, 'v1')).filter((row) => row.reason === 'commit').map((row) => row.delta),
        [0],
      );
    });
  });

  test('a released hold cannot be committed', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 5);
      await reserve(host, { attempt_id: 'a1', lines: [{ variant_id: 'v1', quantity: 2 }] });
      await host.callHandler('inventory', 'release', { attempt_id: 'a1' });
      const error = await failure(() => host.callHandler('inventory', 'commit', { attempt_id: 'a1' }));
      assert.equal(error.code, 'conflict');
      assert.deepEqual(error.details, { attempt_id: 'a1', reason: 'hold_released' });
    });
  });

  test('the same attempt id returns the stored hold and holds nothing twice', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 5);
      const input = { attempt_id: 'a1', lines: [{ variant_id: 'v1', quantity: 2 }] };
      const first = await reserve(host, input);
      const second = await reserve(host, input);
      assert.deepEqual(second, first);
      assert.deepEqual(await availableOf(host, 'v1'), { main: 3 });
    });
  });

  test('hold length follows the kind setting and a service override wins', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 9);
      const now = '2026-06-15T12:00:00.000Z';
      const seconds = async (input: Record<string, unknown>) => {
        const hold = record(await reserve(host, { lines: [{ variant_id: 'v1', quantity: 1 }], now, ...input }));
        return (Date.parse(String(hold.expires_at)) - Date.parse(now)) / 1000;
      };
      assert.equal(await seconds({ attempt_id: 'd1' }), 900);
      assert.equal(await seconds({ attempt_id: 'd2', kind: 'pending' }), 259200);
      await host.setSetting('inventory', 'hold_checkout_seconds', 60);
      assert.equal(await seconds({ attempt_id: 'd3' }), 60);
      assert.equal(await seconds({ attempt_id: 'd4', hold_seconds: 5 }), 5);
    });
  });

  test('concurrent holds for the last units never oversell', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 3);
      const outcomes = await Promise.allSettled(
        Array.from({ length: 8 }, (_, index) =>
          reserve(host, { attempt_id: `race-${index}`, lines: [{ variant_id: 'v1', quantity: 1 }] }),
        ),
      );
      const won = outcomes.filter((outcome) => outcome.status === 'fulfilled');
      const lost = outcomes.filter((outcome) => outcome.status === 'rejected');
      assert.equal(won.length, 3);
      assert.equal(lost.length, 5);
      for (const outcome of lost) assert.equal(record(outcome.reason).code, 'conflict');
      assert.deepEqual(await availableOf(host, 'v1'), { main: 0 });
      const ledger = (await movementsOf(host, 'v1')).reduce((sum, row) => sum + Number(row.delta), 0);
      assert.equal(ledger, 3 - 3); // set +3, three reserves of -1
    });
  });
});

describe('PUT /levels', () => {
  test('writes the difference as an adjustment and one set movement', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 'main', 10);
      await stock(host, 'v1', 'main', 4);
      await stock(host, 'v1', 'main', 4);
      assert.deepEqual(await availableOf(host, 'v1'), { main: 4 });
      const sets = (await movementsOf(host, 'v1')).filter((row) => row.reason === 'set');
      assert.deepEqual(sets.map((row) => row.delta).sort((a, b) => Number(a) - Number(b)), [-6, 10]);
    });
  });

  test('refuses an unknown location', async () => {
    await withHost(async (host) => {
      const answer = await route(host, 'PUT', '/levels', { variant_id: 'v1', location_id: 'nowhere', available: 1 });
      assert.equal(answer.status, 404);
    });
  });

  test('activation seeds one main location and a second activation adds no duplicate', async () => {
    await withHost(async (host) => {
      await host.unload('inventory');
      assert.equal((await host.load(dir)).state, 'active');
      const answer = await route(host, 'GET', '/locations');
      assert.deepEqual(list(record(answer.body).items).map((row) => row.name), ['main']);
    });
  });
});
```

### plugins/inventory/test/expiry.test.ts

```ts
import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createTestkitAdapter } from '@stallforge/plugin-sdk/conformance';
import type { HostInstance } from '@stallforge/plugin-sdk/host-contract';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const T0 = '2026-06-15T12:00:00.000Z';
const AFTER_CHECKOUT_HOLD = '2026-06-15T12:15:01.000Z'; // 15 minutes and one second after T0
const BEFORE_EXPIRY = '2026-06-15T12:10:00.000Z';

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

const route = (host: HostInstance, method: string, path: string, body: unknown = null, query: Record<string, string> = {}) =>
  host.callRoute('inventory', { method, path, params: {}, query, headers: {}, body });

async function stock(host: HostInstance, variant: string, available: number) {
  const answer = await route(host, 'PUT', '/levels', { variant_id: variant, location_id: 'main', available });
  assert.ok(answer.status < 300);
}

async function availableOf(host: HostInstance, variant: string): Promise<number> {
  const answer = await route(host, 'GET', '/levels', null, { variant_id: variant });
  return list(record(answer.body).items).reduce((sum, item) => sum + Number(item.available), 0);
}

async function movementReasons(host: HostInstance, variant: string): Promise<string[]> {
  const answer = await route(host, 'GET', '/movements', null, { variant_id: variant });
  return list(record(answer.body).items).map((row) => String(row.reason));
}

const hold = (host: HostInstance, attempt: string, variant: string, quantity: number, now = T0) =>
  host.callHandler('inventory', 'reserve', { attempt_id: attempt, lines: [{ variant_id: variant, quantity }], now });

const expire = (host: HostInstance, now: string, extra: Record<string, unknown> = {}) =>
  host.callHandler('inventory', 'expire', { now, ...extra });

const stockChanged = async (host: HostInstance) => (await host.emitted()).filter((event) => event.name === 'stock.changed');

describe('hold expiry', () => {
  test('an expired hold returns its stock once even when the sweep runs twice', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 5);
      await hold(host, 'a1', 'v1', 2);
      assert.equal(await availableOf(host, 'v1'), 3);
      assert.equal(record(await expire(host, BEFORE_EXPIRY)).released, 0);
      assert.equal(await availableOf(host, 'v1'), 3);
      assert.equal(record(await expire(host, AFTER_CHECKOUT_HOLD)).released, 1);
      assert.equal(record(await expire(host, AFTER_CHECKOUT_HOLD)).released, 0);
      assert.equal(await availableOf(host, 'v1'), 5);
      assert.equal((await movementReasons(host, 'v1')).filter((reason) => reason === 'release').length, 1);
    });
  });

  test('a committed hold is untouched by the sweep', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 5);
      await hold(host, 'a1', 'v1', 2);
      await host.callHandler('inventory', 'commit', { attempt_id: 'a1' });
      assert.equal(record(await expire(host, AFTER_CHECKOUT_HOLD)).released, 0);
      assert.equal(await availableOf(host, 'v1'), 3);
      assert.equal((await movementReasons(host, 'v1')).includes('release'), false);
    });
  });

  test('a sweep racing a commit ends consistent', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 5);
      await hold(host, 'a1', 'v1', 2);
      const [swept, committed] = await Promise.allSettled([
        expire(host, AFTER_CHECKOUT_HOLD),
        host.callHandler('inventory', 'commit', { attempt_id: 'a1' }),
      ]);
      assert.equal(swept.status, 'fulfilled');
      const reasons = await movementReasons(host, 'v1');
      if (committed.status === 'fulfilled') {
        assert.equal(await availableOf(host, 'v1'), 3);
        assert.equal(reasons.includes('release'), false);
      } else {
        assert.equal(record(committed.reason).code, 'conflict');
        assert.equal(await availableOf(host, 'v1'), 5);
        assert.equal(reasons.filter((reason) => reason === 'release').length, 1);
        assert.equal(reasons.includes('commit'), false);
      }
    });
  });

  test('the job handler takes its time from the clock, never from input', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 5);
      await hold(host, 'old', 'v1', 1, '2020-01-01T00:00:00.000Z');
      await hold(host, 'fresh', 'v1', 1, new Date().toISOString());
      const result = record(await host.runJob('inventory', 'sweep-holds'));
      assert.equal(result.released, 1);
      assert.equal(await availableOf(host, 'v1'), 4);
      // A now field in the job input is ignored: the handler is run with no input at all.
      const direct = record(await host.callHandler('inventory', 'sweepHolds', { now: '2999-01-01T00:00:00.000Z' }));
      assert.equal(direct.released, 0);
    });
  });

  test('one run is bounded by its limit and the next run takes the rest', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 10);
      for (const attempt of ['a1', 'a2', 'a3']) await hold(host, attempt, 'v1', 1);
      assert.equal(record(await expire(host, AFTER_CHECKOUT_HOLD, { limit: 2 })).released, 2);
      assert.equal(record(await expire(host, AFTER_CHECKOUT_HOLD, { limit: 2 })).released, 1);
      assert.equal(await availableOf(host, 'v1'), 10);
    });
  });
});

describe('stock.changed', () => {
  test('is emitted once per variant per operation with the new total across locations', async () => {
    await withHost(async (host) => {
      await route(host, 'PUT', '/locations', { name: 'overflow', priority: 1, active: true });
      await stock(host, 'v1', 5);
      await route(host, 'PUT', '/levels', { variant_id: 'v1', location_id: 'overflow', available: 4 });
      await stock(host, 'v2', 2);
      const setup = (await stockChanged(host)).length;
      assert.equal(setup, 3);

      await host.callHandler('inventory', 'reserve', {
        attempt_id: 'a1',
        now: T0,
        lines: [
          { variant_id: 'v1', quantity: 2 },
          { variant_id: 'v2', quantity: 1 },
        ],
      });
      const afterReserve = (await stockChanged(host)).slice(setup);
      assert.deepEqual(
        afterReserve.map((event) => event.payload),
        [
          { variant_id: 'v1', available: 7 },
          { variant_id: 'v2', available: 1 },
        ],
      );

      await expire(host, AFTER_CHECKOUT_HOLD);
      const afterSweep = (await stockChanged(host)).slice(setup + 2);
      assert.deepEqual(
        afterSweep.map((event) => event.payload),
        [
          { variant_id: 'v1', available: 9 },
          { variant_id: 'v2', available: 2 },
        ],
      );
    });
  });

  test('a failed hold emits nothing', async () => {
    await withHost(async (host) => {
      await stock(host, 'v1', 1);
      const before = (await stockChanged(host)).length;
      await assert.rejects(() => hold(host, 'a1', 'v1', 5));
      assert.equal((await stockChanged(host)).length, before);
    });
  });
});
```

### plugins/inventory/test/inventory.test.ts

Keep the tracer cases. Only two edits are needed: the tracer's `reserve` calls passed `hold_seconds`, which still works (override wins). The tracer's route test for `PUT /levels` posts without a `location_id` if the tracer allowed it; the handler below defaults to `main` so it still passes (ASSUMED, see the list at the end).

## Implementation

### plugins/inventory/src/allocate.ts

```ts
import type { Sdk } from '@stallforge/plugin-sdk';

type Row = Awaited<ReturnType<Sdk['data']['get']>>;
type Operation = Parameters<Sdk['data']['batch']>[0]['operations'][number];
type Where = NonNullable<Parameters<Sdk['data']['list']>[0]['where']>;

// A batch takes 50 operations and each held line needs three (adjust, reservation, movement).
export const MAX_LINES_PER_HOLD = 16;
const MAX_ATTEMPTS = 3;

export const DEFAULT_HOLD_SECONDS = { checkout: 900, pending: 259200 } as const;

export type Location = { name: string; priority: number; active: boolean };
export type Level = {
  id: string;
  variant_id: string;
  location_id: string;
  available: number;
  manage_inventory: boolean;
  allow_backorder: boolean;
};
export type HoldRequestLine = { variant_id: string; quantity: number };
export type Pick = { variant_id: string; quantity: number; level_id: string; location_id: string; backorder: boolean };
export type HoldPlan = { ok: true; picks: Pick[] } | { ok: false; variant_id: string };
export type HoldLine = { variant_id: string; location_id: string; quantity: number; backorder: boolean };
export type HoldState = 'none' | 'held' | 'released' | 'committed';
export type HoldResult = { attempt_id: string; state: HoldState; expires_at: string | null; lines: HoldLine[] };

export function fail(code: string, message: string, details: Record<string, unknown> | null = null, cause?: unknown): Error {
  return Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { code, details });
}

function errorCode(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null;
  return typeof error.code === 'string' ? error.code : null;
}

function batchIndex(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('details' in error)) return null;
  const details = error.details;
  if (typeof details !== 'object' || details === null || !('batch_index' in details)) return null;
  return typeof details.batch_index === 'number' ? details.batch_index : null;
}

// Another writer changed a row between our read and our guarded write. The read was only a hint.
const isRace = (error: unknown): boolean => {
  const code = errorCode(error);
  return code === 'precondition_failed' || code === 'version_conflict' || code === 'conflict';
};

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

const toLocation = (row: Row): Location => ({
  name: text(row, 'name'),
  priority: whole(row, 'priority'),
  active: row.active === true,
});

const toLevel = (row: Row): Level => ({
  id: row.id,
  variant_id: text(row, 'variant_id'),
  location_id: text(row, 'location_id'),
  available: whole(row, 'available'),
  manage_inventory: row.manage_inventory === true,
  allow_backorder: row.allow_backorder === true,
});

async function listAll(sdk: Sdk, table: string, where?: Where): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<Sdk['data']['list']>> = await sdk.data.list({
      table,
      ...(where === undefined ? {} : { where }),
      limit: 200,
      cursor,
    });
    rows.push(...page.items);
    cursor = page.next_cursor;
  } while (cursor !== null);
  return rows;
}

// ---- planning (pure) ------------------------------------------------------------------------------

export function mergeLines(lines: HoldRequestLine[]): HoldRequestLine[] {
  const totals = new Map<string, number>();
  for (const line of lines) totals.set(line.variant_id, (totals.get(line.variant_id) ?? 0) + line.quantity);
  return [...totals]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([variant_id, quantity]) => ({ variant_id, quantity }));
}

// Levels and locations in, operations out. The levels are a hint: the guard in the batch decides.
export function planHold(lines: HoldRequestLine[], locations: Location[], levels: Level[]): HoldPlan {
  const rank = new Map<string, number>();
  [...locations]
    .filter((place) => place.active)
    .sort((a, b) => a.priority - b.priority || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .forEach((place, index) => {
      rank.set(place.name, index);
    });
  const picks: Pick[] = [];
  for (const line of mergeLines(lines)) {
    const own = levels.filter((candidate) => candidate.variant_id === line.variant_id);
    if (own.some((candidate) => !candidate.manage_inventory)) continue;
    const ranked = own
      .filter((candidate) => rank.has(candidate.location_id))
      .sort((a, b) => (rank.get(a.location_id) ?? 0) - (rank.get(b.location_id) ?? 0));
    const fit = ranked.find((candidate) => candidate.available >= line.quantity);
    const chosen = fit ?? ranked.find((candidate) => candidate.allow_backorder);
    if (chosen === undefined) return { ok: false, variant_id: line.variant_id };
    picks.push({
      variant_id: line.variant_id,
      quantity: line.quantity,
      level_id: chosen.id,
      location_id: chosen.location_id,
      backorder: fit === undefined,
    });
  }
  return { ok: true, picks };
}

export function holdOperations(picks: Pick[], attemptId: string, expiresAt: string): Operation[] {
  const operations: Operation[] = [];
  for (const pick of picks) {
    operations.push({
      op: 'adjust',
      table: 'levels',
      id: pick.level_id,
      ...(pick.backorder ? {} : { require: [{ field: 'available', op: 'gte' as const, value: pick.quantity }] }),
      add: { available: -pick.quantity },
    });
    operations.push({
      op: 'insert',
      table: 'reservations',
      row: {
        attempt_id: attemptId,
        variant_id: pick.variant_id,
        location_id: pick.location_id,
        quantity: pick.quantity,
        state: 'held',
        expires_at: expiresAt,
        backorder: pick.backorder,
      },
    });
    operations.push({
      op: 'insert',
      table: 'movements',
      row: {
        variant_id: pick.variant_id,
        location_id: pick.location_id,
        delta: -pick.quantity,
        reason: 'reserve',
        ref: attemptId,
      },
    });
  }
  return operations;
}

// ---- reading and reporting ------------------------------------------------------------------------

export function summarize(attemptId: string, rows: Row[]): HoldResult {
  const states = rows.map((row) => text(row, 'state'));
  let state: HoldState = 'none';
  if (rows.length > 0) {
    if (states.includes('held')) state = 'held';
    else if (states.includes('released')) state = 'released';
    else state = 'committed';
  }
  const lines = rows
    .map((row) => ({
      variant_id: text(row, 'variant_id'),
      location_id: text(row, 'location_id'),
      quantity: whole(row, 'quantity'),
      backorder: row.backorder === true,
    }))
    .sort((a, b) => (a.variant_id < b.variant_id ? -1 : a.variant_id > b.variant_id ? 1 : 0));
  return { attempt_id: attemptId, state, expires_at: rows[0] === undefined ? null : text(rows[0], 'expires_at'), lines };
}

// One event per variant, after the batch succeeded, carrying the total across locations.
export async function announce(sdk: Sdk, variantIds: string[]): Promise<void> {
  const distinct = [...new Set(variantIds)];
  if (distinct.length === 0) return;
  const rows = await listAll(sdk, 'levels', { variant_id: { in: distinct } });
  for (const variantId of distinct) {
    const total = rows
      .filter((row) => text(row, 'variant_id') === variantId)
      .reduce((sum, row) => sum + whole(row, 'available'), 0);
    await sdk.events.emit('stock.changed', { variant_id: variantId, available: total });
  }
}

export function parseHoldLines(value: unknown): HoldRequestLine[] {
  if (!Array.isArray(value) || value.length === 0) throw fail('bad_input', 'lines must be a non-empty list');
  return value.map((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw fail('bad_input', `line ${index} must be an object`);
    }
    const variant = 'variant_id' in entry ? entry.variant_id : undefined;
    const quantity = 'quantity' in entry ? entry.quantity : undefined;
    if (typeof variant !== 'string' || variant === '') throw fail('bad_input', `line ${index} needs a variant_id`);
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 1) {
      throw fail('bad_input', `line ${index} needs a positive integer quantity`, { variant_id: variant });
    }
    return { variant_id: variant, quantity };
  });
}

export async function holdSeconds(sdk: Sdk, kind: 'checkout' | 'pending', override?: number): Promise<number> {
  if (override !== undefined) {
    if (!Number.isSafeInteger(override) || override < 1) throw fail('bad_input', 'hold_seconds must be a positive integer');
    return override;
  }
  const configured = await sdk.settings.get(kind === 'pending' ? 'hold_pending_seconds' : 'hold_checkout_seconds');
  return typeof configured === 'number' && Number.isSafeInteger(configured) && configured >= 1
    ? configured
    : DEFAULT_HOLD_SECONDS[kind];
}

// ---- reserve --------------------------------------------------------------------------------------

export async function reserveHold(
  sdk: Sdk,
  input: { attempt_id: string; lines: HoldRequestLine[]; expires_at: string },
): Promise<HoldResult> {
  const stored = async () => listAll(sdk, 'reservations', { attempt_id: input.attempt_id });
  const earlier = await stored();
  if (earlier.length > 0) return summarize(input.attempt_id, earlier);

  const lines = mergeLines(input.lines);
  if (lines.length > MAX_LINES_PER_HOLD) {
    throw fail('bad_input', `a hold takes at most ${MAX_LINES_PER_HOLD} different variants`);
  }
  const variantIds = lines.map((line) => line.variant_id);

  let shortVariant: string | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const locations = (await listAll(sdk, 'locations')).map(toLocation);
    const levels = (await listAll(sdk, 'levels', { variant_id: { in: variantIds } })).map(toLevel);
    const plan = planHold(lines, locations, levels);
    if (!plan.ok) {
      throw fail('conflict', `not enough stock for variant ${plan.variant_id}`, { variant_id: plan.variant_id });
    }
    if (plan.picks.length === 0) return summarize(input.attempt_id, []);
    try {
      await sdk.data.batch({ operations: holdOperations(plan.picks, input.attempt_id, input.expires_at) });
    } catch (error) {
      const code = errorCode(error);
      if (code === 'precondition_failed') {
        const at = batchIndex(error);
        shortVariant = plan.picks[at === null ? 0 : Math.floor(at / 3)]?.variant_id ?? null;
        continue;
      }
      if (code === 'conflict') {
        // A duplicate attempt row means a concurrent call with the same attempt id won: return its hold.
        const raced = await stored();
        if (raced.length > 0) return summarize(input.attempt_id, raced);
      }
      throw error;
    }
    await announce(sdk, plan.picks.map((pick) => pick.variant_id));
    return summarize(input.attempt_id, await stored());
  }
  throw fail('conflict', `stock for variant ${shortVariant} changed while it was being held`, { variant_id: shortVariant });
}

// ---- release and commit ---------------------------------------------------------------------------

export async function settleHold(
  sdk: Sdk,
  attemptId: string,
  to: 'released' | 'committed',
  options: { expiredBefore?: number } = {},
): Promise<{ result: HoldResult; changed: number }> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const rows = await listAll(sdk, 'reservations', { attempt_id: attemptId });
    if (to === 'committed' && rows.some((row) => text(row, 'state') === 'released')) {
      throw fail('conflict', 'the hold was released before it was committed', {
        attempt_id: attemptId,
        reason: 'hold_released',
      });
    }
    const held = rows.filter((row) => {
      if (text(row, 'state') !== 'held') return false;
      return options.expiredBefore === undefined || Date.parse(text(row, 'expires_at')) < options.expiredBefore;
    });
    if (held.length === 0) return { result: summarize(attemptId, rows), changed: 0 };

    const levels = to === 'released' ? (await listAll(sdk, 'levels', { variant_id: { in: held.map((row) => text(row, 'variant_id')) } })).map(toLevel) : [];
    const operations: Operation[] = [];
    for (const row of held) {
      const variantId = text(row, 'variant_id');
      const locationId = text(row, 'location_id');
      const quantity = whole(row, 'quantity');
      operations.push({
        op: 'update',
        table: 'reservations',
        id: row.id,
        patch: { state: to },
        expected_version: row.version,
      });
      if (to === 'released') {
        const target = levels.find((candidate) => candidate.variant_id === variantId && candidate.location_id === locationId);
        if (target === undefined) throw fail('internal_error', `no level for variant ${variantId} at ${locationId}`);
        operations.push({ op: 'adjust', table: 'levels', id: target.id, add: { available: quantity } });
      }
      operations.push({
        op: 'insert',
        table: 'movements',
        row: {
          variant_id: variantId,
          location_id: locationId,
          delta: to === 'released' ? quantity : 0,
          reason: to === 'released' ? 'release' : 'commit',
          ref: attemptId,
        },
      });
    }
    try {
      await sdk.data.batch({
        preconditions: held.map((row) => ({
          kind: 'version_is' as const,
          table: 'reservations',
          id: row.id,
          version: row.version,
        })),
        operations,
      });
    } catch (error) {
      // Someone else (the sweep, a commit, a second release) changed a reservation first: read again.
      if (isRace(error)) continue;
      throw error;
    }
    if (to === 'released') await announce(sdk, held.map((row) => text(row, 'variant_id')));
    return { result: summarize(attemptId, await listAll(sdk, 'reservations', { attempt_id: attemptId })), changed: held.length };
  }
  throw fail('conflict', 'the hold changed too often to settle', { attempt_id: attemptId });
}

// ---- levels ---------------------------------------------------------------------------------------

export type LevelInput = {
  variant_id: string;
  location_id: string;
  available: number;
  manage_inventory?: boolean;
  allow_backorder?: boolean;
};

// Sets stock by writing the difference as a guarded adjustment plus a ledger row, never by overwriting.
export async function setLevel(sdk: Sdk, input: LevelInput): Promise<void> {
  const places = await sdk.data.list({ table: 'locations', where: { name: input.location_id }, limit: 1 });
  if (places.items.length === 0) {
    throw fail('not_found', `location ${input.location_id} does not exist`, { location_id: input.location_id });
  }
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const found = await sdk.data.list({
      table: 'levels',
      where: { variant_id: input.variant_id, location_id: input.location_id },
      limit: 1,
    });
    const existing = found.items[0];
    const movement = (delta: number): Operation => ({
      op: 'insert',
      table: 'movements',
      row: { variant_id: input.variant_id, location_id: input.location_id, delta, reason: 'set', ref: '' },
    });
    try {
      if (existing === undefined) {
        await sdk.data.batch({
          operations: [
            {
              op: 'insert',
              table: 'levels',
              row: {
                variant_id: input.variant_id,
                location_id: input.location_id,
                available: input.available,
                manage_inventory: input.manage_inventory ?? true,
                allow_backorder: input.allow_backorder ?? false,
              },
            },
            movement(input.available),
          ],
        });
      } else {
        const current = whole(existing, 'available');
        const delta = input.available - current;
        const flags = {
          ...(input.manage_inventory === undefined ? {} : { manage_inventory: input.manage_inventory }),
          ...(input.allow_backorder === undefined ? {} : { allow_backorder: input.allow_backorder }),
        };
        const operations: Operation[] = [
          {
            op: 'adjust',
            table: 'levels',
            id: existing.id,
            require: [{ field: 'available', op: 'eq', value: current }],
            add: { available: delta },
            ...(Object.keys(flags).length > 0 ? { set: flags } : {}),
          },
        ];
        if (delta !== 0) operations.push(movement(delta));
        await sdk.data.batch({ operations });
      }
    } catch (error) {
      if (isRace(error)) continue;
      throw error;
    }
    await announce(sdk, [input.variant_id]);
    return;
  }
  throw fail('conflict', `stock for variant ${input.variant_id} changed while it was being set`, {
    variant_id: input.variant_id,
  });
}
```

### plugins/inventory/src/expiry.ts

```ts
import type { Sdk } from '@stallforge/plugin-sdk';
import { settleHold } from './allocate.ts';

export const DEFAULT_SWEEP_LIMIT = 100;

// Releases held reservations whose expiry is before `now`. Safe to run twice and while a commit runs:
// every release is guarded on the reservation version, and a reservation that is no longer held is skipped.
// The limit counts reservation rows; a started attempt is released whole, so a run can pass it by up to 15.
export async function expireHolds(
  sdk: Sdk,
  now: Date,
  limit: number = DEFAULT_SWEEP_LIMIT,
): Promise<{ released: number; attempts: number }> {
  const bounded = Math.min(Math.max(Math.trunc(limit), 1), DEFAULT_SWEEP_LIMIT);
  const page = await sdk.data.list({
    table: 'reservations',
    where: { state: 'held', expires_at: { lt: now.toISOString() } },
    limit: bounded,
  });
  const attempts = [
    ...new Set(
      page.items.map((row) => {
        const attempt = row.attempt_id;
        if (typeof attempt !== 'string') throw new Error('reservation without an attempt id');
        return attempt;
      }),
    ),
  ];
  let released = 0;
  for (const attemptId of attempts) {
    const settled = await settleHold(sdk, attemptId, 'released', { expiredBefore: now.getTime() });
    released += settled.changed;
  }
  return { released, attempts: attempts.length };
}
```

### plugins/inventory/src/index.ts (additions)

Keep the tracer's `dispose`. Wire the manifest `services` entries `reserve`, `release`, `commit`, `expire` to these handlers, and the job `sweep-holds` to `sweepHolds`. `PUT|GET /locations`, `GET /levels` and `GET /movements` are plain list and upsert handlers and are not drafted; the tests assume every GET answers `{ status: 200, body: { items: [...] } }` and filters by `query.variant_id` (an indexed column).

```ts
import type { Handlers, PluginContext, PluginModule } from '@stallforge/plugin-sdk';
import {
  fail,
  holdSeconds,
  type LevelInput,
  parseHoldLines,
  reserveHold,
  setLevel,
  settleHold,
} from './allocate.ts';
import { DEFAULT_SWEEP_LIMIT, expireHolds } from './expiry.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function attemptOf(input: Record<string, unknown>): string {
  const attempt = input.attempt_id;
  if (typeof attempt !== 'string' || attempt === '' || attempt.length > 200) {
    throw fail('bad_input', 'attempt_id is required');
  }
  return attempt;
}

// `now` is accepted only by service handlers. No route maps to these handlers.
function instantOf(value: unknown): Date {
  if (value === undefined || value === null) return new Date();
  const parsed = typeof value === 'string' ? new Date(value) : new Date(Number.NaN);
  if (Number.isNaN(parsed.getTime())) throw fail('bad_input', 'now must be an ISO timestamp');
  return parsed;
}

export default {
  async activate(ctx: PluginContext) {
    await ctx.sdk.data.insert_if_absent({
      table: 'locations',
      key: ['name'],
      row: { name: 'main', priority: 0, active: true },
    });
  },
  async dispose() {},
} satisfies PluginModule;

export const handlers: Handlers = {
  async reserve(input, ctx) {
    const kind = input.kind === undefined ? 'checkout' : input.kind;
    if (kind !== 'checkout' && kind !== 'pending') throw fail('bad_input', 'kind must be checkout or pending');
    const override = typeof input.hold_seconds === 'number' ? input.hold_seconds : undefined;
    if (input.hold_seconds !== undefined && override === undefined) throw fail('bad_input', 'hold_seconds must be a number');
    const seconds = await holdSeconds(ctx.sdk, kind, override);
    const expiresAt = new Date(instantOf(input.now).getTime() + seconds * 1000).toISOString();
    return await reserveHold(ctx.sdk, {
      attempt_id: attemptOf(input),
      lines: parseHoldLines(input.lines),
      expires_at: expiresAt,
    });
  },

  async release(input, ctx) {
    return (await settleHold(ctx.sdk, attemptOf(input), 'released')).result;
  },

  async commit(input, ctx) {
    return (await settleHold(ctx.sdk, attemptOf(input), 'committed')).result;
  },

  // Service: tests and callers pass `now`.
  async expire(input, ctx) {
    const limit = typeof input.limit === 'number' ? input.limit : DEFAULT_SWEEP_LIMIT;
    return await expireHolds(ctx.sdk, instantOf(input.now), limit);
  },

  // Job: the clock only. Any input is ignored.
  async sweepHolds(_input, ctx) {
    return await expireHolds(ctx.sdk, new Date());
  },

  async putLevel(request, ctx) {
    const body = request.body;
    if (!isRecord(body)) throw fail('bad_input', 'the body must be an object');
    for (const key of Object.keys(body)) {
      if (!['variant_id', 'location_id', 'available', 'manage_inventory', 'allow_backorder'].includes(key)) {
        throw fail('bad_input', `unknown field ${key}`);
      }
    }
    if (typeof body.variant_id !== 'string' || body.variant_id === '') throw fail('bad_input', 'variant_id is required');
    if (typeof body.available !== 'number' || !Number.isSafeInteger(body.available)) {
      throw fail('bad_input', 'available must be an integer');
    }
    for (const flag of ['manage_inventory', 'allow_backorder']) {
      if (body[flag] !== undefined && typeof body[flag] !== 'boolean') throw fail('bad_input', `${flag} must be true or false`);
    }
    const level: LevelInput = {
      variant_id: body.variant_id,
      location_id: typeof body.location_id === 'string' ? body.location_id : 'main', // ASSUMED default, keeps the earlier route valid
      available: body.available,
      ...(typeof body.manage_inventory === 'boolean' ? { manage_inventory: body.manage_inventory } : {}),
      ...(typeof body.allow_backorder === 'boolean' ? { allow_backorder: body.allow_backorder } : {}),
    };
    await setLevel(ctx.sdk, level);
    return { status: 200, body: { variant_id: level.variant_id, location_id: level.location_id, available: level.available } };
  },
};
```

### plugins/inventory/plugin.json (fragments to merge)

```json
{
  "capabilities": ["data:own", "events:emit", "settings:read"],
  "settings": [
    { "key": "hold_checkout_seconds", "type": "number", "label": "Checkout hold in seconds", "default": 900 },
    { "key": "hold_pending_seconds", "type": "number", "label": "Pending payment hold in seconds", "default": 259200 }
  ],
  "tables": [
    {
      "name": "locations",
      "columns": [
        { "name": "name", "type": "text" },
        { "name": "priority", "type": "integer" },
        { "name": "active", "type": "boolean" }
      ],
      "unique": [["name"]],
      "indexes": [{ "columns": ["priority"] }]
    },
    {
      "name": "levels",
      "columns": [
        { "name": "variant_id", "type": "text" },
        { "name": "location_id", "type": "text" },
        { "name": "available", "type": "integer" },
        { "name": "manage_inventory", "type": "boolean" },
        { "name": "allow_backorder", "type": "boolean" }
      ],
      "unique": [["variant_id", "location_id"]]
    },
    {
      "name": "reservations",
      "columns": [
        { "name": "attempt_id", "type": "text" },
        { "name": "variant_id", "type": "text" },
        { "name": "location_id", "type": "text" },
        { "name": "quantity", "type": "integer" },
        { "name": "state", "type": "text" },
        { "name": "expires_at", "type": "timestamp_iso" },
        { "name": "backorder", "type": "boolean" }
      ],
      "unique": [["attempt_id", "variant_id"]],
      "indexes": [{ "columns": ["attempt_id"] }, { "columns": ["state"] }, { "columns": ["expires_at"] }]
    },
    {
      "name": "movements",
      "columns": [
        { "name": "variant_id", "type": "text" },
        { "name": "location_id", "type": "text" },
        { "name": "delta", "type": "integer" },
        { "name": "reason", "type": "text" },
        { "name": "ref", "type": "text" }
      ],
      "indexes": [{ "columns": ["variant_id"] }, { "columns": ["ref"] }]
    }
  ],
  "events": { "emits": ["stock.changed"] },
  "jobs": [{ "id": "sweep-holds", "handler": "sweepHolds", "every_ms": 60000 }]
}
```

## Task 3 draft: `packages/runtime/test/e2e/inventory-race.e2e.test.mjs`

There is no route for `reserve` (it is a service), so the draft drives the race through the real checkout route from the earlier checkout plan, with distinct idempotency keys. Every call shape is ASSUMED: `bootCommerce(t)` returns `{ h, admin, call }`, `call(method, path, { body, headers })` answers `{ status, body }`, and routes live under `/plugins/<name>/`. The seeding helpers (`seedVariant`, `seedCart`) must come from the checkout e2e test's setup; their names here are placeholders.

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { bootCommerce } from '../setup/commerce.mjs';
// ASSUMED: the checkout e2e test exposes these seeding helpers, or the executor extracts them from it.
import { seedCart, seedVariant } from '../setup/commerce-seed.mjs';

const levelOf = async (call, variantId) => {
  const answer = await call('GET', `/plugins/inventory/levels?variant_id=${variantId}`);
  return answer.body.items.map((item) => ({ location: item.location_id, available: item.available }));
};

test('twenty concurrent checkouts for five units sell exactly five', async (t) => {
  const { call } = await bootCommerce(t);
  const variantId = await seedVariant(call, { stock: 5 });
  const carts = await Promise.all(Array.from({ length: 20 }, () => seedCart(call, { variantId, quantity: 1 })));

  const answers = await Promise.all(
    carts.map((cartId, index) =>
      call('POST', '/plugins/orders/checkout', {
        body: { cart_id: cartId, payment: { provider: 'payment-manual', token: 'test' } },
        headers: { 'idempotency-key': `race-${index}` },
      }),
    ),
  );

  const placed = answers.filter((answer) => answer.status === 201);
  const refused = answers.filter((answer) => answer.status !== 201);
  assert.equal(placed.length, 5);
  assert.equal(refused.length, 15);
  for (const answer of refused) assert.equal(answer.body.error.code, 'conflict');

  assert.deepEqual(await levelOf(call, variantId), [{ location: 'main', available: 0 }]);
  const ledger = (await call('GET', `/plugins/inventory/movements?variant_id=${variantId}`)).body.items;
  const sum = ledger.reduce((total, row) => total + row.delta, 0);
  assert.equal(sum, 0, 'set +5 and five reserves of -1 cancel out');
  assert.equal(ledger.filter((row) => row.reason === 'reserve').length, 5);
});

test('priority order and no split hold under concurrency', async (t) => {
  const { call } = await bootCommerce(t);
  await call('PUT', '/plugins/inventory/locations', { body: { name: 'overflow', priority: 1, active: true } });
  const variantId = await seedVariant(call, { stock: 0 });
  await call('PUT', '/plugins/inventory/levels', { body: { variant_id: variantId, location_id: 'main', available: 2 } });
  await call('PUT', '/plugins/inventory/levels', { body: { variant_id: variantId, location_id: 'overflow', available: 3 } });

  const carts = await Promise.all(Array.from({ length: 6 }, () => seedCart(call, { variantId, quantity: 2 })));
  const answers = await Promise.all(
    carts.map((cartId, index) =>
      call('POST', '/plugins/orders/checkout', {
        body: { cart_id: cartId, payment: { provider: 'payment-manual', token: 'test' } },
        headers: { 'idempotency-key': `split-${index}` },
      }),
    ),
  );
  // Two units at main cover one order. Three at overflow cover one more (never two units from each place for
  // one line). The rest are refused.
  assert.equal(answers.filter((answer) => answer.status === 201).length, 2);
  const levels = await levelOf(call, variantId);
  assert.ok(levels.every((level) => level.available >= 0));
  assert.deepEqual(levels.map((level) => level.available).sort(), [0, 1]);
});

test('an expired hold returns its stock when the sweep runs', async (t) => {
  const { call, h } = await bootCommerce(t);
  const variantId = await seedVariant(call, { stock: 1 });
  // ASSUMED: a store setting route or helper lets the test shorten the checkout hold to one second.
  await h.setPluginSetting('inventory', 'hold_checkout_seconds', 1);
  const cartId = await seedCart(call, { variantId, quantity: 1 });
  // ASSUMED: the checkout saga exposes a way to stop after the hold (for example a payment token that stays pending).
  await call('POST', '/plugins/orders/checkout', {
    body: { cart_id: cartId, payment: { provider: 'payment-manual', token: 'pending' } },
    headers: { 'idempotency-key': 'expire-1' },
  });
  assert.deepEqual(await levelOf(call, variantId), [{ location: 'main', available: 0 }]);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  // ASSUMED: bootCommerce exposes the kernel host, as the conformance adapter does with host().jobs.runJob.
  await h.host.jobs.runJob('inventory', 'sweep-holds');
  assert.deepEqual(await levelOf(call, variantId), [{ location: 'main', available: 1 }]);
});
```

The third test depends on two seams I could not find in the repository (a way to set a plugin setting and a way to run a job from `bootCommerce`). If neither exists, drop that test and keep expiry proven by the unit tests, and say so in the summary as NOT RUN.

Docs page outline (`docs/plugins/inventory.md`): front matter, locations and priority rule, the ledger (reasons `set`, `reserve`, `release`, `commit`), backorder and unmanaged flags, the 16-variant limit per hold, hold settings with defaults and the `kind` input, replay by attempt id, the expiry job and its row limit, the `stock.changed` event payload (`variant_id`, `available`), and the fact that `location_id` on a level is the location name.

## Not verified / assumed

- `plugins/inventory` does not exist at HEAD; the tracer plan defines it. Column names and the `reserve`, `release`, `commit` service names are from that plan.
- Guard semantics and batch behavior were read in the reference store: `adjust` needs the row `id`, guards are `{ field, op, value }` (`packages/contracts/src/data-api/reference-store.mjs:312-360`); an integer column may go negative (`addDelta`, `:76-86`), so backorder works; a failing batch operation reports `details.batch_index` and rolls back (`:487-509`); `version_is` and `row_absent` preconditions are checked first (`:455-470`); `list` filters only on indexed or unique columns and supports `in` up to 50 values and `lt` (`specs/data-api.md` section 3). I did not read `plugins/database-postgres/src/adjust.ts`, so the PostgreSQL error shape (`code`, `details.batch_index`) is assumed equal.
- Batch limit 50 operations and 20 preconditions is from `packages/contracts/schemas/data-api.schema.json` (`batch_input`: `maxItems` 50 operations and 20 preconditions).
- Error reading: `precondition_failed`, `version_conflict` and `conflict` are all treated as "someone else wrote first". The fake host passes plain `code` and `details` to plugin code; the real transport is not read.
- Testkit seams used: `createTestkitAdapter().create()`, `host.load`, `callHandler`, `callRoute`, `runJob`, `emitted`, `setSetting`, `unload` (`packages/plugin-sdk/src/conformance/testkit-adapter.mjs:12-45`, `types/host-contract.d.ts:41-59`). The fake host runs manifest jobs through `runJob` and registers them from the manifest (`host-fake.mjs:391-399`, `:439-443`). Whether `unload` then `load` keeps rows in the fake store is assumed from the store's "declaring again keeps the data" comment (`reference-store.mjs`, `declare`).
- The concurrency test relies on interleaving at `await` points in the fake host. The reference store is synchronous per operation, so it proves the guard-and-replan path, not row locking; the PostgreSQL race test is the real proof.
- `sdk.settings.get` returns the manifest default when no value is set: assumed from `host-fake.mjs:499-505`, not fully read.
- `PUT /levels` body shape and the default location `main` are assumed. `PUT /locations` body `{ name, priority, active }` and every GET answering `{ items }` are assumed.
- The e2e draft depends on `bootCommerce`, the checkout route and seeding helpers that do not exist yet. The 15 refusals are expected as `conflict` with status other than 201; the checkout plan may map a held-stock failure to another status.
- Job id `sweep-holds` and `every_ms` 60000 follow the manifest `Job` type (`packages/contracts/types/manifest.d.ts`); a job needs no capability in the fake host, unverified for the runtime host.
- Biome formatting (line width) was not run; several lines exceed 120 columns and need `npm run format`.
