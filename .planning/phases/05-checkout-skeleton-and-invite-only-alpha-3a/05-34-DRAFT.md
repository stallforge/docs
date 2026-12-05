# Draft code for plan 34 (reconciliation job, controllable provider fixture, the three race tests)

**Status: UNTESTED DRAFT.** Nothing here was run, type-checked or linted. The only check done is `node --check` on a scratch copy of the plan 33 files (syntax only). This draft builds on `05-33-DRAFT.md`: it imports `completeAttempt`, `releaseHold` and the `Ctx`, `Ports` and `text` helpers from there, and reuses its `test/support/stub-ctx.ts`. Symbols that do not exist at `active-dev` HEAD are marked `ASSUMED` in code comments and listed at the end.

Plan IDs, phase numbers and decision numbers appear only in this prose.

## Design in one page

- Reconciliation does not own a lease. The host already serializes job ticks (`createJobs({ tickLock })` in `packages/runtime/src/host/jobs.mjs`, lines 100-116: the handler runs only for the instance that wins the tick). Overlap that still happens (a slow run, a service call by an operator) is safe because every resolution goes through `completeAttempt`, whose steps are guarded by the attempt row version. The reconciliation code therefore holds no state and takes no lock.
- `reconcileCheckouts` lists `authorized` and `session_open` attempts through the indexed `state` filter, pages with the cursor, and skips rows that are younger than `reconcile_after_seconds` by comparing `updated_at` in code. It stops after 100 rows have been resolved in one run.
- Resolution is `completeAttempt(..., source: 'reconcile')` for both states. For `session_open` that call reads the provider status: paid goes on to the order, `declined` or `canceled` ends the attempt, anything else comes back as `pending`. The job then abandons a `pending` attempt older than 30 minutes (hold released, state `abandoned`).
- One failing attempt never stops the run: the error is written to the audit log with its code and counted.
- Tests cannot wait for a 60 second timer and the real host has no "run this job now" call. The reconciliation handler is therefore registered twice in the orders manifest: as the job `reconcile-checkouts` and as the service `reconcile_checkouts` (service names allow underscores, job ids do not). The service takes an optional `{ now }` ISO string so a test moves time without touching the clock. A small test-only probe plugin calls the service, the inventory sweep and the inventory reserve call through `plugins.call`.

## Findings that change the plan text

1. The plan names the job `reconcile_checkouts`. The manifest schema requires job ids to match `^[a-z][a-z0-9-]{0,40}$` (`packages/contracts/schemas/plugin-manifest.schema.json:498-500`); the underscore name is refused. Use the id `reconcile-checkouts` and keep `reconcile_checkouts` for the service.
2. A plugin cannot write a marker file. The scanner forbids `fs` (`packages/plugin-sdk/src/scan.mjs:23-40`) and plugins have no file area. The fixture reports "authorization reached" through a data row that `GET /control` returns, and the test polls that route.
3. The fixture cannot hold module-level gate state safely (the host may load the module more than once). The gate is a row in the fixture's own table, polled with a short sleep, so it also behaves the same in a child process.
4. The plan says the kill happens "after authorization". The fixture blocks inside `getStatus`, the first call `completeAttempt` makes after it has written the authorization to the attempt row. That is the exact window the test needs: provider authorized, attempt row `authorized`, no order yet. A one-shot flag in the fixture table makes the block fire once, so the restarted process does not block again.
5. A webhook route is public by design and answers inside the handler. The fixture webhook only verifies, dedupes, updates its session and emits; it makes no provider call.
6. The kill test needs two things `bootCommerce` does not offer in the plan that creates it: booting against an existing data directory and PostgreSQL database (restart after a kill), and a way to read rows of a plugin table. Both are listed as assumed below with the shape this draft uses.
7. The controllable fixture must not depend on `orders` or `inventory` (a payment plugin that `orders` calls through a slot must not be called back by dependency). The probe lives in its own plugin `race-probe`. If the earlier seam probe fixture still exists, add the route there instead.

## Part 1: reconciliation job

### plugins/orders/src/reconcile.ts

```ts
// Finds checkouts that were paid but have no order, or whose payment session went quiet, and resolves them through
// the same convergence function as the browser and the webhook. Holds no state and takes no lock: the host
// serializes job ticks, and every step of completeAttempt is guarded by the attempt row version.
import { completeAttempt, releaseHold } from './attempt.ts';
import { type Ctx, codeOf, loadAttempt, type Ports, type Row, text } from './types.ts';

const MAX_PER_RUN = 100;
const PAGE = 100;
const DEFAULT_AFTER_SECONDS = 120;
const SESSION_LIFETIME_MS = 30 * 60 * 1000;
const STATES = ['authorized', 'session_open'] as const;

export type ReconcileSummary = {
  scanned: number; // rows looked at, including rows that were too young
  resolved: number; // attempts that ended `placed`
  failed: number; // attempts that ended `failed`
  abandoned: number;
  open: number; // still waiting (provider has not paid yet, or an undo is still failing)
  errors: number;
};

async function afterMs(ctx: Ctx): Promise<number> {
  const value = await ctx.sdk.settings.get('reconcile_after_seconds');
  const seconds = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : DEFAULT_AFTER_SECONDS;
  return seconds * 1000;
}

// `input.now` is for the service call only (tests and operators); the job passes null and the wall clock is used.
export async function reconcileCheckouts(
  ctx: Ctx,
  ports: Ports,
  input: { now?: string } | null,
): Promise<ReconcileSummary> {
  const parsed = input?.now === undefined ? Number.NaN : Date.parse(input.now);
  const now = Number.isNaN(parsed) ? Date.now() : parsed;
  const quiet = await afterMs(ctx);
  const summary: ReconcileSummary = { scanned: 0, resolved: 0, failed: 0, abandoned: 0, open: 0, errors: 0 };
  let handled = 0;

  for (const state of STATES) {
    let cursor: string | null = null;
    do {
      const page = await ctx.sdk.data.list({ table: 'checkout_attempts', where: { state }, limit: PAGE, cursor });
      for (const row of page.items) {
        if (handled >= MAX_PER_RUN) return summary;
        summary.scanned += 1;
        if (now - Date.parse(text(row, 'updated_at')) < quiet) continue;
        handled += 1;
        await resolveOne(ctx, ports, row, now, summary);
      }
      cursor = page.next_cursor;
    } while (cursor !== null);
  }
  return summary;
}

async function resolveOne(ctx: Ctx, ports: Ports, row: Row, now: number, summary: ReconcileSummary): Promise<void> {
  const attemptId = text(row, 'attempt_id');
  try {
    const result = await completeAttempt(ctx, ports, { attempt_id: attemptId, source: 'reconcile' });
    if (result.state === 'placed') summary.resolved += 1;
    else if (result.state === 'failed' && result.undone) summary.failed += 1;
    else if (result.state === 'failed') summary.open += 1; // the undo is still failing; the next run retries it
    else if (now - Date.parse(text(row, 'created_at')) > SESSION_LIFETIME_MS && (await abandon(ctx, attemptId))) {
      summary.abandoned += 1;
    } else summary.open += 1;
  } catch (error) {
    // One bad attempt must not stop the run. The failure is recorded, not swallowed.
    summary.errors += 1;
    await ctx.sdk.audit.record({
      action: 'reconcile_attempt_failed',
      target: attemptId,
      details: { code: codeOf(error) },
    });
  }
}

// session_open to abandoned, only if the row is still session_open. The hold is released after the state change, so
// a failed release leaves a hold that expires on its own.
async function abandon(ctx: Ctx, attemptId: string): Promise<boolean> {
  const row = await loadAttempt(ctx, attemptId);
  if (text(row, 'state') !== 'session_open') return false;
  try {
    await ctx.sdk.data.update({
      table: 'checkout_attempts',
      id: row.id,
      patch: { state: 'abandoned' },
      expected_version: row.version,
    });
  } catch (error) {
    if (codeOf(error) === 'version_conflict') return false; // another caller moved it; leave it to them
    throw error;
  }
  await releaseHold(ctx, attemptId);
  return true;
}
```

`index.ts` wiring (not drafted in full):

```ts
// ASSUMED names; `ports` is the object index.ts already builds for the attempt handlers.
export const handlers: Handlers = {
  // ...
  async reconcileCheckoutsJob(_input, ctx) {
    return { ...(await reconcileCheckouts(ctx, ports, null)) };
  },
  async reconcileCheckoutsService(input, ctx) {
    const now = typeof input.now === 'string' ? input.now : undefined;
    return { ...(await reconcileCheckouts(ctx, ports, now === undefined ? null : { now })) };
  },
};
```

### plugins/orders/plugin.json (additions only)

```json
{
  "capabilities": ["settings:read", "audit:write"],
  "jobs": [{ "id": "reconcile-checkouts", "handler": "reconcileCheckoutsJob", "every_ms": 60000 }],
  "services": [{ "name": "reconcile_checkouts", "handler": "reconcileCheckoutsService" }],
  "settings": [
    { "key": "reconcile_after_seconds", "type": "number", "label": "Seconds before an unfinished checkout is reconciled", "default": 120 }
  ]
}
```

(`settings:read` and `audit:write` are already added by the previous plan's draft; list them once.) The `checkout_attempts.state` column needs a declared index so the filter is allowed.

### plugins/orders/test/support/fake-ports.ts

The stand-in for the real place step. The same function is inlined in the previous plan's `attempt.test.ts`; move it here once and import it from both.

```ts
import type { Ctx, Ports, Row } from '../../src/types.ts';
import { text } from '../../src/types.ts';

export function fakePorts(extra: Partial<Ports> = {}) {
  const log = { placed: 0, finished: 0, events: [] as string[] };
  const ports: Ports = {
    async placeOrder(ctx: Ctx, attempt: Row) {
      const orderId = `ord_${text(attempt, 'attempt_id')}`;
      await ctx.sdk.data.batch({
        preconditions: [{ kind: 'version_is', table: 'checkout_attempts', id: attempt.id, version: attempt.version }],
        operations: [
          { op: 'insert', table: 'orders', row: { attempt_id: text(attempt, 'attempt_id') } },
          {
            op: 'update',
            table: 'checkout_attempts',
            id: attempt.id,
            patch: { state: 'placed', order_id: orderId },
            expected_version: attempt.version,
          },
        ],
      });
      log.placed += 1;
      return { order_id: orderId };
    },
    async finishPlaced() {
      log.finished += 1;
    },
    async paymentEvent(_ctx, input) {
      log.events.push(`${input.provider}:${input.provider_ref}:${input.status}`);
    },
    ...extra,
  };
  return { ports, log };
}
```

### plugins/orders/test/reconcile.test.ts (write first, watch it fail)

```ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { reconcileCheckouts } from '../src/reconcile.ts';
import { fakePorts } from './support/fake-ports.ts';
import { createStub } from './support/stub-ctx.ts';

const MIN = 60_000;

type Stub = ReturnType<typeof createStub>;

// Inserts an attempt row that looks `ageMs` old by moving the stub clock while the row is written.
async function seed(s: Stub, id: string, state: string, ageMs: number, extra: Record<string, unknown> = {}) {
  const saved = s.clock.now;
  s.clock.now = saved - ageMs;
  await s.ctx.sdk.data.insert({
    table: 'checkout_attempts',
    row: {
      attempt_id: id,
      state,
      cart_id: 'cart-1',
      provider: 'p',
      session_id: 'ps_1',
      provider_ref: 'ps_1',
      amount: '1000',
      currency: 'USD',
      lines: [{ variant_id: 'v1', quantity: 1 }],
      payment_status: 'authorized',
      committed: false,
      emitted: false,
      ...extra,
    },
  });
  s.clock.now = saved;
}

const run = (s: Stub, ports = fakePorts().ports) =>
  reconcileCheckouts(s.ctx, ports, { now: new Date(s.clock.now).toISOString() });
const stateOf = (s: Stub, id: string) => s.table('checkout_attempts').find((row) => row.attempt_id === id)?.state;

describe('reconcileCheckouts', () => {
  test('an authorized attempt past the quiet time gets its order', async () => {
    const s = createStub();
    s.stock.held = true;
    s.provider.status = 'authorized';
    await seed(s, 'a1', 'authorized', 5 * MIN);
    const summary = await run(s);
    assert.equal(summary.resolved, 1);
    assert.equal(stateOf(s, 'a1'), 'placed');
    assert.equal(s.table('orders').length, 1);
  });

  test('an authorized attempt younger than the quiet time is left alone', async () => {
    const s = createStub();
    s.provider.status = 'authorized';
    await seed(s, 'a1', 'authorized', 30_000);
    const summary = await run(s);
    assert.equal(summary.resolved, 0);
    assert.equal(stateOf(s, 'a1'), 'authorized');
    assert.equal(s.calls.length, 0);
  });

  test('an authorized attempt whose stock is gone is undone and ends failed', async () => {
    const s = createStub();
    s.stock.held = false;
    s.stock.reserveConflict = true;
    s.provider.status = 'authorized';
    await seed(s, 'a1', 'authorized', 5 * MIN);
    const summary = await run(s);
    assert.equal(summary.failed, 1);
    assert.equal(stateOf(s, 'a1'), 'failed');
    assert.equal(s.slotCalls('voidPayment').length, 1);
    assert.equal(s.table('orders').length, 0);
  });

  test('a session_open attempt that the provider says is paid gets its order', async () => {
    const s = createStub();
    s.stock.held = true;
    s.provider.status = 'captured';
    await seed(s, 'a1', 'session_open', 5 * MIN);
    assert.equal((await run(s)).resolved, 1);
    assert.equal(stateOf(s, 'a1'), 'placed');
    assert.equal(s.slotCalls('authorize').length, 0);
  });

  test('a session_open attempt the provider says is declined ends failed and releases the hold', async () => {
    const s = createStub();
    s.stock.held = true;
    s.provider.status = 'declined';
    await seed(s, 'a1', 'session_open', 5 * MIN);
    assert.equal((await run(s)).failed, 1);
    assert.equal(stateOf(s, 'a1'), 'failed');
    assert.equal(s.stock.held, false);
  });

  test('a session_open attempt not yet paid and younger than the session lifetime stays open', async () => {
    const s = createStub();
    s.stock.held = true;
    s.provider.status = 'requires_action';
    await seed(s, 'a1', 'session_open', 10 * MIN);
    const summary = await run(s);
    assert.equal(summary.open, 1);
    assert.equal(stateOf(s, 'a1'), 'session_open');
    assert.equal(s.stock.held, true);
  });

  test('a session_open attempt not paid after the session lifetime is abandoned and its hold released', async () => {
    const s = createStub();
    s.stock.held = true;
    s.provider.status = 'created';
    await seed(s, 'a1', 'session_open', 31 * MIN);
    const summary = await run(s);
    assert.equal(summary.abandoned, 1);
    assert.equal(stateOf(s, 'a1'), 'abandoned');
    assert.equal(s.stock.held, false);
  });

  test('a placed attempt is left alone and no payment is touched', async () => {
    const s = createStub();
    await seed(s, 'a1', 'placed', 60 * MIN, { order_id: 'ord_a1' });
    const summary = await run(s);
    assert.equal(summary.scanned, 0);
    assert.equal(s.calls.length, 0);
    assert.equal(s.table('orders').length, 0);
    assert.equal(s.table('payments').length, 0);
  });

  test('two overlapping runs make one order', async () => {
    const s = createStub();
    s.stock.held = true;
    s.provider.status = 'authorized';
    await seed(s, 'a1', 'authorized', 5 * MIN);
    const { ports, log } = fakePorts();
    await Promise.all([run(s, ports), run(s, ports)]);
    assert.equal(s.table('orders').length, 1);
    assert.equal(log.placed, 1);
    assert.equal(stateOf(s, 'a1'), 'placed');
  });

  test('one run resolves at most 100 attempts and the next run takes the rest', async () => {
    const s = createStub();
    s.stock.held = true;
    s.provider.status = 'authorized';
    for (let i = 0; i < 120; i += 1) await seed(s, `a${i}`, 'authorized', 5 * MIN);
    const { ports } = fakePorts();
    assert.equal((await run(s, ports)).resolved, 100);
    assert.equal(s.table('orders').length, 100);
    assert.equal((await run(s, ports)).resolved, 20);
    assert.equal(s.table('orders').length, 120);
  });

  test('a failing attempt is audited and counted and does not stop the others', async () => {
    const s = createStub();
    s.stock.held = true;
    s.provider.status = 'authorized';
    s.provider.failNext.set('getStatus', 'unavailable');
    await seed(s, 'a1', 'authorized', 5 * MIN);
    await seed(s, 'a2', 'authorized', 5 * MIN);
    const summary = await run(s);
    assert.equal(summary.errors, 1);
    assert.equal(summary.resolved, 1);
    assert.equal(s.audits.length, 1);
    assert.deepEqual(s.audits[0], { action: 'reconcile_attempt_failed', target: 'a1', details: { code: 'unavailable' } });
  });

  test('an attempt with an unfinished undo is retried and finishes', async () => {
    const s = createStub();
    s.provider.status = 'authorized';
    s.provider.voidSupported = false;
    await seed(s, 'a1', 'authorized', 5 * MIN, { undo_reason: 'hold_expired' });
    const summary = await run(s);
    assert.equal(summary.failed, 1);
    assert.equal(stateOf(s, 'a1'), 'failed');
    assert.equal(s.slotCalls('capture').length, 1);
    assert.equal(s.slotCalls('refund').length, 1);
  });
});
```

Check on the 120-attempt test: all rows share the stub's single provider session and stock, which is fine for the logic under test. The stub's `list` ignores the cursor and returns rows that still match, so placed rows drop out of the next page; the real host pages by cursor.

## Part 2: controllable provider fixture

### packages/runtime/test/fixtures/controllable-payment/plugin.json

```json
{
  "manifest_version": 0,
  "name": "controllable-payment",
  "version": "0.1.0",
  "license": "Apache-2.0",
  "type": "payment",
  "sdk": "^0.4.0",
  "entry": "src/index.ts",
  "capabilities": ["data:own", "events:emit", "crypto:use"],
  "slots": [{ "slot": "payment", "mode": "multi" }],
  "settings": [{ "key": "webhook_secret", "type": "secret", "label": "Webhook secret", "required": true }],
  "policies": [{ "resource": "control", "operations": ["read", "write"] }],
  "routes": [
    { "method": "POST", "path": "/control", "handler": "postControl", "policy": "control:write" },
    { "method": "GET", "path": "/control", "handler": "getControl", "policy": "control:read" }
  ],
  "webhooks": [{ "name": "events", "handler": "handleWebhook" }],
  "events": { "emits": ["payment.status_changed"] },
  "tables": [
    {
      "name": "sessions",
      "columns": [
        { "name": "session_id", "type": "text" },
        { "name": "order_id", "type": "text" },
        { "name": "status", "type": "text" },
        { "name": "amount", "type": "money" },
        { "name": "currency", "type": "text" },
        { "name": "captured", "type": "money" }
      ],
      "unique": [["session_id"]],
      "indexes": [{ "columns": ["order_id"] }]
    },
    { "name": "events", "columns": [{ "name": "event_id", "type": "text" }], "unique": [["event_id"]] },
    { "name": "refunds", "columns": [{ "name": "refund_key", "type": "text" }, { "name": "amount", "type": "money" }], "unique": [["refund_key"]] },
    {
      "name": "knobs",
      "columns": [{ "name": "name", "type": "text" }, { "name": "value", "type": "text" }],
      "unique": [["name"]]
    },
    {
      "name": "calls",
      "columns": [{ "name": "handler", "type": "text" }, { "name": "session_id", "type": "text" }],
      "indexes": [{ "columns": ["handler"] }]
    }
  ]
}
```

### packages/runtime/test/fixtures/controllable-payment/src/index.ts

Single file with no relative import, so the plugin scanner accepts it unbundled.

```ts
// A payment provider the test controls. It is test code and not a required plugin.
// Knobs (all set through POST /control, stored in the `knobs` table so they also work across processes):
//   gate                  'closed' makes authorize wait until the value is 'open'
//   outcome               'authorized' (default), 'captured' or 'declined': what authorize settles to
//   void_supported        '0' makes voidPayment fail with not_supported
//   block_get_status_once '1' makes the first getStatus on an authorized session block until 'unblock' is '1'
// Markers the test reads from GET /control: authorize_waiting, blocked, and the count of calls per handler.
import type { Handlers, Plain, PluginContext, PluginModule } from '@stallforge/plugin-sdk';

const WEBHOOK_TOLERANCE_SECONDS = 300;
const POLL_MS = 25;
const MAX_POLLS = 800; // 20 seconds, then the call fails instead of hanging a test run forever
const MINOR = /^(0|[1-9][0-9]{0,18})$/;

const fail = (code: string, message: string) => Object.assign(new Error(message), { code });
const codeOf = (error: unknown): string =>
  typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : 'internal_error';
const str = (value: Plain | undefined): string => (typeof value === 'string' ? value : '');
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function knob(ctx: PluginContext, name: string): Promise<string | null> {
  const page = await ctx.sdk.data.list({ table: 'knobs', where: { name }, limit: 1 });
  const value = page.items[0]?.value;
  return typeof value === 'string' ? value : null;
}

async function setKnob(ctx: PluginContext, name: string, value: string): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    const made = await ctx.sdk.data.insert_if_absent({ table: 'knobs', key: ['name'], row: { name, value } });
    if (made.inserted) return;
    try {
      await ctx.sdk.data.update({
        table: 'knobs',
        id: made.row.id,
        patch: { value },
        expected_version: made.row.version,
      });
      return;
    } catch (error) {
      if (codeOf(error) !== 'version_conflict') throw error;
    }
  }
  throw fail('conflict', `knob ${name} kept changing`);
}

async function waitWhile(check: () => Promise<boolean>, what: string): Promise<void> {
  for (let i = 0; i < MAX_POLLS; i += 1) {
    if (!(await check())) return;
    await sleep(POLL_MS);
  }
  throw fail('unavailable', `${what} did not open in time`);
}

async function note(ctx: PluginContext, handler: string, sessionId: string): Promise<void> {
  await ctx.sdk.data.insert({ table: 'calls', row: { handler, session_id: sessionId } });
}

async function load(ctx: PluginContext, sessionId: string) {
  const page = await ctx.sdk.data.list({ table: 'sessions', where: { session_id: sessionId }, limit: 1 });
  const row = page.items[0];
  if (row === undefined) throw fail('not_found', `session ${sessionId} was not found`);
  return row;
}

async function settle(ctx: PluginContext, sessionId: string, patch: Record<string, string>) {
  const row = await load(ctx, sessionId); // read again: another caller may have moved the version
  const next = await ctx.sdk.data.update({
    table: 'sessions',
    id: row.id,
    patch,
    expected_version: row.version,
  });
  await ctx.sdk.events.emit('payment.status_changed', { session_id: sessionId, status: str(next.status as string) });
  return next;
}

export default {
  async activate() {},
  async dispose() {},
} satisfies PluginModule;

export const handlers: Handlers = {
  async createSession(input, ctx) {
    const amount = str(input.amount);
    if (!MINOR.test(amount)) throw fail('bad_input', 'amount must be a string of minor units');
    const suffix = (await ctx.sdk.crypto.random_bytes({ length: 9 })).replace(/[^A-Za-z0-9]/g, 'x');
    const sessionId = `ps_${suffix}`;
    await ctx.sdk.data.insert({
      table: 'sessions',
      row: {
        session_id: sessionId,
        order_id: str(input.order_id),
        status: 'created',
        amount,
        currency: str(input.currency),
        captured: '0',
      },
    });
    await note(ctx, 'createSession', sessionId);
    await ctx.sdk.events.emit('payment.status_changed', { session_id: sessionId, status: 'created' });
    // ASSUMED: the payment contract answers `client` after the contract change.
    return { session_id: sessionId, status: 'created', client: { session_id: sessionId } };
  },

  async authorize(input, ctx) {
    const sessionId = str(input.session_id);
    await load(ctx, sessionId);
    await note(ctx, 'authorize', sessionId);
    await setKnob(ctx, 'authorize_waiting', '1');
    await waitWhile(async () => (await knob(ctx, 'gate')) === 'closed', 'the authorize gate');
    const outcome = (await knob(ctx, 'outcome')) ?? 'authorized';
    if (outcome === 'declined') {
      await settle(ctx, sessionId, { status: 'declined' });
      return { status: 'declined', code: 'card_declined', redirect_url: null };
    }
    if (outcome === 'captured') {
      const row = await load(ctx, sessionId);
      await settle(ctx, sessionId, { status: 'captured', captured: str(row.amount as string) });
      return { status: 'captured', code: null, redirect_url: null };
    }
    await settle(ctx, sessionId, { status: 'authorized' });
    return { status: 'authorized', code: null, redirect_url: null };
  },

  async completeAction(input, ctx) {
    return { status: str((await load(ctx, str(input.session_id))).status as string) };
  },

  async capture(input, ctx) {
    const sessionId = str(input.session_id);
    const row = await load(ctx, sessionId);
    await note(ctx, 'capture', sessionId);
    if (row.status !== 'authorized') throw fail('bad_input', 'only an authorized session can be captured');
    const amount = typeof input.amount === 'string' ? input.amount : str(row.amount as string);
    if (amount !== row.amount) throw fail('bad_input', 'capture must equal the authorized amount');
    await settle(ctx, sessionId, { status: 'captured', captured: amount });
    return { status: 'captured', captured: amount };
  },

  async voidPayment(input, ctx) {
    const sessionId = str(input.session_id);
    await load(ctx, sessionId);
    await note(ctx, 'voidPayment', sessionId);
    if ((await knob(ctx, 'void_supported')) === '0') throw fail('not_supported', 'this provider cannot void');
    await settle(ctx, sessionId, { status: 'canceled' });
    return { status: 'canceled' };
  },

  async refund(input, ctx) {
    const sessionId = str(input.session_id);
    const row = await load(ctx, sessionId);
    await note(ctx, 'refund', sessionId);
    const key = str(input.refund_key);
    const made = await ctx.sdk.data.insert_if_absent({
      table: 'refunds',
      key: ['refund_key'],
      row: { refund_key: key, amount: str(input.amount) },
    });
    if (!made.inserted) return { status: str(row.status as string), refunded: str(made.row.amount as string) };
    if (row.status !== 'captured') throw fail('refund_rejected', 'only a captured session can be refunded');
    if (BigInt(str(input.amount)) > BigInt(str(row.captured as string))) {
      throw fail('refund_rejected', 'the refund is more than the captured amount');
    }
    await settle(ctx, sessionId, { status: 'refunded' });
    return { status: 'refunded', refunded: str(input.amount) };
  },

  async getStatus(input, ctx) {
    const sessionId = str(input.session_id);
    const row = await load(ctx, sessionId);
    await note(ctx, 'getStatus', sessionId);
    if (
      row.status === 'authorized' &&
      (await knob(ctx, 'block_get_status_once')) === '1' &&
      (await knob(ctx, 'blocked')) !== '1'
    ) {
      // The window the kill test needs: the provider authorized, the attempt row says so, no order yet.
      await setKnob(ctx, 'blocked', '1');
      await waitWhile(async () => (await knob(ctx, 'unblock')) !== '1', 'the status block');
    }
    const fresh = await load(ctx, sessionId);
    return {
      session_id: sessionId,
      order_id: str(fresh.order_id as string),
      status: str(fresh.status as string),
      amount: str(fresh.amount as string),
      currency: str(fresh.currency as string),
      captured: str(fresh.captured as string),
    };
  },

  async handleWebhook(input, ctx) {
    const headers = input.headers;
    const timestamp = headers !== null && typeof headers === 'object' && !Array.isArray(headers) ? str(headers['x-fixture-timestamp']) : '';
    const signature = headers !== null && typeof headers === 'object' && !Array.isArray(headers) ? str(headers['x-fixture-signature']) : '';
    if (timestamp === '' || signature === '') return { status: 401, body_text: '{"error":"missing_signature"}' };

    // The signature is checked over the raw body text before anything is parsed.
    const expected = await ctx.sdk.crypto.hmac({ secret: 'webhook_secret', data_text: `${timestamp}.${str(input.body_text)}` });
    if (!(await ctx.sdk.crypto.compare({ a: expected, b: signature }))) {
      return { status: 401, body_text: '{"error":"bad_signature"}' };
    }
    const age = Math.abs(Date.now() / 1000 - Number(timestamp));
    if (!Number.isFinite(age) || age > WEBHOOK_TOLERANCE_SECONDS) {
      return { status: 401, body_text: '{"error":"stale_event"}' };
    }

    let event: unknown;
    try {
      event = JSON.parse(str(input.body_text));
    } catch {
      return { status: 400, body_text: '{"error":"bad_json"}' };
    }
    if (event === null || typeof event !== 'object') return { status: 400, body_text: '{"error":"bad_event"}' };
    const id = 'id' in event ? event.id : undefined;
    const sessionId = 'session_id' in event ? event.session_id : undefined;
    const status = 'status' in event ? event.status : undefined;
    if (typeof id !== 'string' || typeof sessionId !== 'string' || typeof status !== 'string' || id === '') {
      return { status: 400, body_text: '{"error":"bad_event"}' };
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const row = await load(ctx, sessionId);
      try {
        await ctx.sdk.data.batch({
          preconditions: [{ kind: 'row_absent', table: 'events', key: { event_id: id } }],
          operations: [
            { op: 'insert', table: 'events', row: { event_id: id } },
            {
              op: 'update',
              table: 'sessions',
              id: row.id,
              patch: status === 'captured' ? { status, captured: str(row.amount as string) } : { status },
              expected_version: row.version,
            },
          ],
        });
      } catch (error) {
        if (codeOf(error) === 'precondition_failed') return { status: 200, body_text: '{"duplicate":true}' };
        if (codeOf(error) === 'version_conflict') continue;
        throw error;
      }
      await ctx.sdk.events.emit('payment.status_changed', { session_id: sessionId, status });
      return { status: 200, body_text: '{"duplicate":false}' };
    }
    throw fail('conflict', 'the session kept changing');
  },

  async postControl(request, ctx) {
    const body = request.body;
    const set = body !== null && typeof body === 'object' && !Array.isArray(body) ? body.set : null;
    if (set === null || typeof set !== 'object' || Array.isArray(set)) throw fail('bad_input', 'body.set is required');
    for (const [name, value] of Object.entries(set)) {
      if (typeof value !== 'string') throw fail('bad_input', `knob ${name} must be a string`);
      await setKnob(ctx, name, value);
    }
    return { status: 200, body: { ok: true } };
  },

  async getControl(_request, ctx) {
    const knobs: Record<string, Plain> = {};
    for (const row of (await ctx.sdk.data.list({ table: 'knobs', limit: 100 })).items) {
      knobs[str(row.name as string)] = str(row.value as string);
    }
    const calls: Record<string, number> = {};
    for (const row of (await ctx.sdk.data.list({ table: 'calls', limit: 100 })).items) {
      const name = str(row.handler as string);
      calls[name] = (calls[name] ?? 0) + 1;
    }
    const sessions = (await ctx.sdk.data.list({ table: 'sessions', limit: 20 })).items.map((row) => ({
      session_id: str(row.session_id as string),
      status: str(row.status as string),
    }));
    return { status: 200, body: { knobs, calls, sessions } };
  },
};
```

Notes for the executor: the `as string` casts read a column value known to be text; replace them with a small `text(row, key)` helper like the one in `plugins/orders/src/types.ts` if the lint rule objects. The route request shape is `{ method, path, params, query, headers, body }` and the answer is `{ status, body }` (`packages/plugin-sdk/src/host-contract.mjs:70-100`). `calls` reads at most 100 rows; the tests make fewer.

### packages/runtime/test/fixtures/race-probe/plugin.json

```json
{
  "manifest_version": 0,
  "name": "race-probe",
  "version": "0.1.0",
  "license": "Apache-2.0",
  "type": "example",
  "sdk": "^0.4.0",
  "entry": "src/index.ts",
  "capabilities": ["plugins:call"],
  "dependencies": ["inventory", "orders"],
  "policies": [{ "resource": "probe", "operations": ["run"] }],
  "routes": [{ "method": "POST", "path": "/call", "handler": "callService", "policy": "probe:run" }]
}
```

(`plugins:call` and `dependencies` follow the composition work in the plan for the plugin seam. `dependencies` entries and `services` allow lists are enforced by the host.)

### packages/runtime/test/fixtures/race-probe/src/index.ts

```ts
// Test-only. Calls a short list of services on behalf of a race test, so the test can move time (`now` input)
// and take stock for another cart without a wall-clock wait.
import type { Handlers, Plain, PluginModule } from '@stallforge/plugin-sdk';

// ASSUMED service names: inventory `expire` and `reserve` come from the inventory plugin; `reconcile_checkouts` is
// the orders service added in this plan.
const ALLOWED = new Set(['inventory:expire', 'inventory:reserve', 'orders:reconcile_checkouts']);

export default {
  async activate() {},
  async dispose() {},
} satisfies PluginModule;

export const handlers: Handlers = {
  async callService(request, ctx) {
    const body = request.body;
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      return { status: 400, body: { error: 'bad_input' } };
    }
    const { plugin, service, input } = body;
    if (typeof plugin !== 'string' || typeof service !== 'string' || !ALLOWED.has(`${plugin}:${service}`)) {
      return { status: 403, body: { error: 'forbidden' } };
    }
    const safeInput: Record<string, Plain> =
      input !== null && typeof input === 'object' && !Array.isArray(input) ? input : {};
    try {
      const result = await ctx.sdk.plugins.call({ plugin, service, input: safeInput });
      return { status: 200, body: { result } };
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : 'internal_error';
      return { status: 200, body: { error: code } };
    }
  },
};
```

The probe answers 200 with `{ error: code }` on a service error so a test can assert a `conflict` from `reserve` without the HTTP layer deciding the status.

## Part 3: race helpers and the tests

### packages/runtime/test/races/helpers.mjs

Everything that touches the checkout, the stock or the table reads goes through the `commerce` object. The names marked ASSUMED are what the commerce boot helper has to offer.

```js
import { createHmac } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitFor } from '../support/wait.mjs';
// ASSUMED: bootCommerce(t, { extraPlugins, dataDir, databaseName }) returns
//   { call, storeCall, setSecret, readTable, address, dataDir, databaseName }
// call      = admin bearer call, as the commerce boot helper already returns
// storeCall = a call with the publishable key and an allowed origin (the store routes need it)
// setSecret = sets a plugin secret setting through the plugin admin route
// readTable = rows of a table owned by a plugin: readTable(plugin, table) -> array of row objects
// dataDir and databaseName let a second boot reuse the same system store and PostgreSQL database
import { bootCommerce, seedCheckoutCart } from '../setup/commerce.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const FIXTURES = path.resolve(here, '../fixtures');
export const PAYMENT = 'controllable-payment';
// Obviously fake. Never a real secret.
export const FAKE_WEBHOOK_SECRET = 'fixture-webhook-secret-not-a-real-secret';

export const raceFixtures = () => [path.join(FIXTURES, PAYMENT), path.join(FIXTURES, 'race-probe')];

export async function bootRaces(t, options = {}) {
  const commerce = await bootCommerce(t, { extraPlugins: raceFixtures(), ...options });
  await commerce.setSecret(PAYMENT, 'webhook_secret', FAKE_WEBHOOK_SECRET);
  return commerce;
}

// The webhook headers the fixture checks: a timestamp and an HMAC-SHA256 over `<timestamp>.<raw body>`.
export function sign(body, { secret = FAKE_WEBHOOK_SECRET, timestamp = Math.floor(Date.now() / 1000) } = {}) {
  const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return { 'x-fixture-timestamp': String(timestamp), 'x-fixture-signature': signature };
}

export async function deliverEvent(commerce, event, headers = sign(JSON.stringify(event))) {
  const body = JSON.stringify(event);
  const response = await fetch(`http://127.0.0.1:${commerce.address.port}/webhooks/${PAYMENT}/events`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  });
  return { status: response.status, body: await response.text() };
}

export async function control(commerce, set) {
  const answer = await commerce.call('POST', `/plugins/${PAYMENT}/control`, { body: { set } });
  if (answer.status !== 200) throw new Error(`control call answered ${answer.status}`);
}
export async function controlState(commerce) {
  const answer = await commerce.call('GET', `/plugins/${PAYMENT}/control`);
  return answer.json();
}

// The probe: one service call on behalf of the test.
export async function probe(commerce, plugin, service, input) {
  const answer = await commerce.call('POST', '/plugins/race-probe/call', { body: { plugin, service, input } });
  return answer.json();
}
export const sweepHolds = (commerce, nowIso) => probe(commerce, 'inventory', 'expire', { now: nowIso });
export const reconcileNow = (commerce, nowIso) => probe(commerce, 'orders', 'reconcile_checkouts', { now: nowIso });
export const takeStock = (commerce, { attemptId, variantId, quantity = 1 }) =>
  probe(commerce, 'inventory', 'reserve', {
    attempt_id: attemptId,
    lines: [{ variant_id: variantId, quantity }],
    kind: 'checkout',
  });

// ASSUMED paths and bodies for the start and complete routes.
export async function startCheckout(commerce, { attemptId, cartId }) {
  const answer = await commerce.storeCall('POST', '/plugins/orders/store/checkout/start', {
    headers: { 'idempotency-key': attemptId },
    body: { cart_id: cartId, payment: { provider: PAYMENT } },
  });
  return { status: answer.status, body: await answer.json() };
}
export async function completeCheckout(commerce, { attemptId }) {
  const answer = await commerce.storeCall('POST', '/plugins/orders/store/checkout/complete', {
    headers: { 'idempotency-key': `${attemptId}-complete` },
    body: { attempt_id: attemptId, payment: { provider_payload: { note: 'fake-browser-payload' } } },
  });
  return { status: answer.status, body: await answer.json() };
}

export const seedCheckout = (commerce, { stock }) => seedCheckoutCart(commerce, { stock });

export const rows = (commerce, plugin, table) => commerce.readTable(plugin, table);
export const attemptRow = async (commerce, attemptId) =>
  (await rows(commerce, 'orders', 'checkout_attempts')).find((row) => row.attempt_id === attemptId);

export async function waitForAuthorizeWaiting(commerce) {
  await waitFor(async () => (await controlState(commerce)).knobs.authorize_waiting === '1', {
    timeout: 20_000,
    interval: 50,
    description: 'the fixture to reach authorize',
  });
}

// The kill test boots the kernel in a child process. The helpers below talk to it over IPC and expose the same
// call, storeCall, setSecret and readTable the in-process commerce object has, so the seeding helpers work on both.
export const KILL_CHILD = path.join(here, 'kill-child.mjs');

export function remoteCommerce(child) {
  let counter = 0;
  const pending = new Map();
  child.on('message', (msg) => {
    if (msg?.type !== 'answer') return;
    pending.get(msg.id)?.(msg);
    pending.delete(msg.id);
  });
  const ask = (op, payload) =>
    new Promise((resolve, reject) => {
      counter += 1;
      const id = counter;
      pending.set(id, (msg) => (msg.error ? reject(new Error(msg.error)) : resolve(msg.value)));
      child.send({ id, op, ...payload });
    });
  const wrap = async (method, route, options) => {
    const value = await ask('call', { method, route, options, store: false });
    return { status: value.status, json: async () => value.body };
  };
  const wrapStore = async (method, route, options) => {
    const value = await ask('call', { method, route, options, store: true });
    return { status: value.status, json: async () => value.body };
  };
  return {
    call: wrap,
    storeCall: wrapStore,
    setSecret: (plugin, key, value) => ask('secret', { plugin, key, value }),
    readTable: (plugin, table) => ask('table', { plugin, table }),
    address: null, // the webhook is not delivered in the kill test
  };
}
```

### packages/runtime/test/races/kill-child.mjs

The child process of the kill test. It follows the argv-JSON and `process.send` pattern of `packages/runtime/test/cutover/crash-child.mjs`.

```js
#!/usr/bin/env node
// Boots the commerce kernel and answers IPC requests until it is killed. Settings arrive as JSON on argv[2].
// ASSUMED: bootCommerce accepts { dataDir, databaseName, reuse } so a second child can open the same data.
import { raceFixtures } from './helpers.mjs';
import { bootCommerce } from '../setup/commerce.mjs';

const { dataDir, databaseName, reuse } = JSON.parse(process.argv[2] ?? '{}');
const cleanups = [];
const fakeTest = { after: (fn) => cleanups.push(fn) };

const commerce = await bootCommerce(fakeTest, { extraPlugins: raceFixtures(), dataDir, databaseName, reuse });
process.send?.({ type: 'ready', dataDir: commerce.dataDir, databaseName: commerce.databaseName });

process.on('message', async (msg) => {
  if (msg?.type === 'stop') {
    for (const fn of cleanups.reverse()) await fn();
    process.exit(0);
  }
  if (typeof msg?.id !== 'number') return;
  try {
    let value;
    if (msg.op === 'call') {
      const send = msg.store ? commerce.storeCall : commerce.call;
      const answer = await send(msg.method, msg.route, msg.options);
      value = { status: answer.status, body: await answer.json() };
    } else if (msg.op === 'secret') {
      value = await commerce.setSecret(msg.plugin, msg.key, msg.value);
    } else if (msg.op === 'table') {
      value = await commerce.readTable(msg.plugin, msg.table);
    }
    process.send?.({ type: 'answer', id: msg.id, value: value ?? null });
  } catch (error) {
    process.send?.({ type: 'answer', id: msg.id, error: String(error?.message ?? error) });
  }
});
```

### packages/runtime/test/races/webhook-before-return.test.mjs

Two groups: the signature cases run on the fake host with only the fixture loaded (no PostgreSQL), the race runs on PostgreSQL.

```js
import assert from 'node:assert/strict';
import path from 'node:path';
import test, { describe } from 'node:test';
import { loadPlugin } from '@stallforge/plugin-sdk';
import { createFixture } from '@stallforge/plugin-sdk/testkit';
import { skipPg } from '../cutover/helpers.mjs';
import { waitFor } from '../support/wait.mjs';
import {
  FAKE_WEBHOOK_SECRET,
  FIXTURES,
  PAYMENT,
  attemptRow,
  bootRaces,
  completeCheckout,
  control,
  controlState,
  deliverEvent,
  rows,
  seedCheckout,
  sign,
  startCheckout,
  waitForAuthorizeWaiting,
} from './helpers.mjs';

// ---- webhook signature rules, on the fake host ---------------------------------------------------------------------

async function fixtureHost() {
  const fixture = createFixture();
  const loaded = await loadPlugin({ dir: path.join(FIXTURES, PAYMENT), ...fixture });
  assert.equal(loaded.state, 'active', loaded.errors?.join('; '));
  fixture.host.setSecret(PAYMENT, 'webhook_secret', FAKE_WEBHOOK_SECRET);
  const made = await fixture.host.callHandler(PAYMENT, 'createSession', {
    order_id: 'attempt-1',
    amount: '1000',
    currency: 'USD',
    capture_method: 'automatic',
  });
  return { host: fixture.host, sessionId: made.session_id };
}

const send = (host, event, headers) => {
  const body = JSON.stringify(event);
  return host.deliverWebhook(PAYMENT, 'events', { headers: headers ?? sign(body), body });
};
const changes = (host) => host.emitted.filter((item) => item.name === 'payment.status_changed');

describe('the fixture webhook', () => {
  test('a missing signature is refused and changes nothing', async () => {
    const { host, sessionId } = await fixtureHost();
    const before = changes(host).length;
    const answer = await send(host, { id: 'e1', session_id: sessionId, status: 'authorized' }, {});
    assert.equal(answer.status, 401);
    assert.equal(changes(host).length, before);
  });

  test('a wrong signature is refused and changes nothing', async () => {
    const { host, sessionId } = await fixtureHost();
    const before = changes(host).length;
    const body = JSON.stringify({ id: 'e1', session_id: sessionId, status: 'authorized' });
    const bad = sign(body, { secret: 'another-fake-secret-for-the-test' });
    assert.equal((await send(host, JSON.parse(body), bad)).status, 401);
    assert.equal(changes(host).length, before);
  });

  test('a correctly signed event is applied once and a signed duplicate changes nothing', async () => {
    const { host, sessionId } = await fixtureHost();
    const event = { id: 'e1', session_id: sessionId, status: 'authorized' };
    const before = changes(host).length;
    assert.equal((await send(host, event)).status, 200);
    assert.equal(changes(host).length, before + 1);
    const again = await send(host, event);
    assert.equal(again.status, 200);
    assert.match(again.body_text, /"duplicate":true/);
    assert.equal(changes(host).length, before + 1);
    assert.equal((await host.callHandler(PAYMENT, 'getStatus', { session_id: sessionId })).status, 'authorized');
  });

  test('a signed event older than the tolerance is refused and changes nothing', async () => {
    const { host, sessionId } = await fixtureHost();
    const event = { id: 'e2', session_id: sessionId, status: 'authorized' };
    const body = JSON.stringify(event);
    const old = Math.floor(Date.now() / 1000) - 6 * 60;
    const before = changes(host).length;
    const answer = await send(host, event, sign(body, { timestamp: old }));
    assert.equal(answer.status, 401);
    assert.equal(changes(host).length, before);
  });

  test('the signature covers the raw body: a re-serialized body does not verify', async () => {
    const { host, sessionId } = await fixtureHost();
    const raw = `{"id":"e3", "session_id":"${sessionId}", "status":"authorized"}`;
    const headers = sign(raw);
    const respaced = JSON.stringify(JSON.parse(raw));
    const answer = await host.deliverWebhook(PAYMENT, 'events', { headers, body: respaced });
    assert.equal(answer.status, 401);
  });
});

// ---- the race, on PostgreSQL ---------------------------------------------------------------------------------------

test('a webhook that arrives before the browser returns ends in exactly one order', { skip: skipPg }, async (t) => {
  const commerce = await bootRaces(t);
  const { cartId } = await seedCheckout(commerce, { stock: 5 });
  const attemptId = 'attempt-webhook-first';

  await control(commerce, { gate: 'closed', outcome: 'authorized' });
  const started = await startCheckout(commerce, { attemptId, cartId });
  assert.equal(started.body.state, 'session_open');
  const sessionId = started.body.client.session_id;

  // The browser's complete call reaches authorize and waits there.
  const browser = completeCheckout(commerce, { attemptId });
  await waitForAuthorizeWaiting(commerce);

  // The provider's signed event arrives first and completes the order.
  const delivered = await deliverEvent(commerce, { id: 'evt-1', session_id: sessionId, status: 'authorized' });
  assert.equal(delivered.status, 200);
  await waitFor(async () => (await rows(commerce, 'orders', 'orders')).length === 1, {
    timeout: 20_000,
    description: 'the webhook path to place the order',
  });

  // Now the browser call is allowed to finish.
  await control(commerce, { gate: 'open' });
  const answer = await browser;
  const orders = await rows(commerce, 'orders', 'orders');
  assert.equal(orders.length, 1);
  assert.equal(answer.body.state, 'placed');
  assert.equal(answer.body.order_id, orders[0].id);

  const ledger = (await rows(commerce, 'orders', 'payments')).filter((row) => row.kind === 'authorization');
  assert.equal(ledger.length, 1, 'one authorization row');
  // ASSUMED: the outbox rows are readable as the `outbox` table of the runtime, filtered by event name.
  const placed = (await commerce.readTable('runtime', 'outbox')).filter((row) => row.name === 'order.placed');
  assert.equal(placed.length, 1, 'one order.placed event');
  assert.equal((await attemptRow(commerce, attemptId)).state, 'placed');
  assert.equal((await controlState(commerce)).calls.authorize, 1);
});
```

### packages/runtime/test/races/hold-expires-during-authorization.test.mjs

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { skipPg } from '../cutover/helpers.mjs';
import {
  attemptRow,
  bootRaces,
  completeCheckout,
  control,
  controlState,
  rows,
  seedCheckout,
  startCheckout,
  sweepHolds,
  takeStock,
  waitForAuthorizeWaiting,
} from './helpers.mjs';

const FUTURE = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();

for (const voidSupported of [true, false]) {
  const how = voidSupported ? 'voided' : 'captured then refunded';
  test(`a hold that expires during authorization ends with no order and the payment ${how}`, { skip: skipPg }, async (t) => {
    const commerce = await bootRaces(t);
    const { cartId, variantId } = await seedCheckout(commerce, { stock: 1 });
    const attemptId = `attempt-hold-${voidSupported ? 'void' : 'refund'}`;

    await control(commerce, { gate: 'closed', outcome: 'authorized', void_supported: voidSupported ? '1' : '0' });
    assert.equal((await startCheckout(commerce, { attemptId, cartId })).body.state, 'session_open');

    // Authorization is in flight when the hold expires and another cart takes the only unit.
    const browser = completeCheckout(commerce, { attemptId });
    await waitForAuthorizeWaiting(commerce);
    await sweepHolds(commerce, FUTURE());
    const other = await takeStock(commerce, { attemptId: 'attempt-other-cart', variantId });
    assert.equal(other.error, undefined, 'the other cart must get the stock');

    await control(commerce, { gate: 'open' });
    const answer = await browser;

    assert.equal(answer.body.state, 'failed');
    assert.equal(answer.body.code, 'hold_expired');
    assert.equal((await rows(commerce, 'orders', 'orders')).length, 0, 'no order');
    const attempt = await attemptRow(commerce, attemptId);
    assert.equal(attempt.state, 'failed');
    assert.equal(attempt.error_code, 'hold_expired');

    const state = await controlState(commerce);
    if (voidSupported) {
      assert.equal(state.sessions[0].status, 'canceled');
      assert.equal(state.calls.voidPayment, 1);
      assert.equal(state.calls.refund ?? 0, 0);
    } else {
      assert.equal(state.sessions[0].status, 'refunded');
      assert.equal(state.calls.capture, 1);
      assert.equal(state.calls.refund, 1);
    }

    // ASSUMED columns of the inventory reservations table: attempt_id and state.
    const reservations = await rows(commerce, 'inventory', 'reservations');
    const theirs = reservations.filter((row) => row.attempt_id === 'attempt-other-cart');
    assert.equal(theirs.length, 1);
    assert.equal(theirs[0].state, 'held', 'the other cart keeps its stock');
    assert.equal(reservations.filter((row) => row.attempt_id === attemptId && row.state === 'committed').length, 0);
  });
}
```

### packages/runtime/test/races/killed-after-authorization.test.mjs

```js
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { skipPg } from '../cutover/helpers.mjs';
import { waitFor } from '../support/wait.mjs';
import {
  KILL_CHILD,
  attemptRow,
  control,
  controlState,
  completeCheckout,
  reconcileNow,
  remoteCommerce,
  rows,
  seedCheckout,
  startCheckout,
  sweepHolds,
  takeStock,
} from './helpers.mjs';

function spawnChild(t, settings) {
  const child = spawn(process.execPath, [KILL_CHILD, JSON.stringify(settings)], {
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    env: process.env,
  });
  t.after(() => {
    try {
      child.kill('SIGKILL');
    } catch {
      // already gone
    }
  });
  const ready = new Promise((resolve, reject) => {
    child.on('message', (msg) => msg?.type === 'ready' && resolve(msg));
    child.on('error', reject);
    child.on('exit', (code, signal) => reject(new Error(`child ended before ready (${code ?? signal})`)));
  });
  return { child, ready };
}

const exited = (child) =>
  new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve(child.signalCode);
    else child.on('exit', (_code, signal) => resolve(signal));
  });

for (const stockStays of [true, false]) {
  const outcome = stockStays ? 'one order' : 'an undone payment';
  test(`a process killed after authorization recovers to ${outcome}`, { skip: skipPg }, async (t) => {
    // First process: seed, start, begin complete, wait until the provider reports authorized and blocks.
    const first = spawnChild(t, {});
    const boot = await first.ready;
    const one = remoteCommerce(first.child);
    await one.setSecret('controllable-payment', 'webhook_secret', 'fixture-webhook-secret-not-a-real-secret');
    const { cartId, variantId } = await seedCheckout(one, { stock: 1 });
    const attemptId = stockStays ? 'attempt-kill-order' : 'attempt-kill-undo';

    await control(one, { gate: 'open', outcome: 'authorized', block_get_status_once: '1', void_supported: '1' });
    assert.equal((await startCheckout(one, { attemptId, cartId })).body.state, 'session_open');
    completeCheckout(one, { attemptId }).catch(() => {
      // the child is killed while this call is open; the rejection is expected
    });
    await waitFor(async () => (await controlState(one)).knobs.blocked === '1', {
      timeout: 30_000,
      interval: 50,
      description: 'the provider to report authorized and block',
    });

    // Kill the process with SIGKILL. No handler runs, no cleanup, nothing is flushed.
    first.child.kill('SIGKILL');
    assert.equal(await exited(first.child), 'SIGKILL');

    // Second process on the same data.
    const second = spawnChild(t, { dataDir: boot.dataDir, databaseName: boot.databaseName, reuse: true });
    await second.ready;
    const two = remoteCommerce(second.child);

    // The authorization is on the attempt row and no order exists.
    const stuck = await attemptRow(two, attemptId);
    assert.equal(stuck.state, 'authorized');
    assert.ok(stuck.provider_ref, 'the provider reference was written before the kill');
    assert.equal((await rows(two, 'orders', 'orders')).length, 0);

    if (!stockStays) {
      // The hold expires and another cart takes the only unit before reconciliation runs.
      await sweepHolds(two, new Date(Date.now() + 60 * 60 * 1000).toISOString());
      assert.equal((await takeStock(two, { attemptId: 'attempt-other-cart', variantId })).error, undefined);
    }

    // Move time past the quiet time and run the job. A real timer is not waited for.
    const later = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const summary = (await reconcileNow(two, later)).result;
    assert.equal(summary.errors, 0);

    const orders = await rows(two, 'orders', 'orders');
    const state = await controlState(two);
    const attempt = await attemptRow(two, attemptId);
    if (stockStays) {
      assert.equal(orders.length, 1, 'exactly one order');
      assert.equal(attempt.state, 'placed');
      assert.equal(state.sessions[0].status, 'authorized');
      assert.equal(state.calls.voidPayment ?? 0, 0, 'no undo when the order exists');
    } else {
      assert.equal(orders.length, 0, 'no order');
      assert.equal(attempt.state, 'failed');
      assert.equal(attempt.error_code, 'hold_expired');
      assert.equal(state.sessions[0].status, 'canceled', 'the payment was undone');
    }

    // Running the job again changes nothing.
    await reconcileNow(two, later);
    assert.equal((await rows(two, 'orders', 'orders')).length, stockStays ? 1 : 0);
    second.child.send({ type: 'stop' });
  });
}
```

(In the first process the complete call is still waiting on `getStatus` when the kill lands. The `controlState` read after the kill goes to the second process, which sees the same PostgreSQL rows.)

## Part 4: scripts and docs

`packages/runtime/package.json`, in `scripts`:

```json
"test:races": "node --test --test-concurrency=1 \"test/races/*.test.mjs\""
```

root `package.json`, in `scripts`:

```json
"test:races": "npm run test:races -w @stallforge/runtime"
```

The `test/races/helpers.mjs` and `kill-child.mjs` files do not match `*.test.mjs`, so they are not run as tests. `scripts/stage.mjs` is fixed (do not edit it). Check how its e2e stage globs test files; if it globs `test/e2e/*.e2e.test.mjs` only, the races need either a symlink-free second glob there (not allowed to edit) or the e2e stage must already include `test/races`. Report this as a finding rather than editing the script.

`docs/checkout-races.md` additions (prose, no plan numbers): the three races and their outcomes in a table; what reconciliation does and when it runs (every 60 seconds, after `reconcile_after_seconds`, at most 100 attempts per run, the 30 minute session lifetime); the rule that webhooks are signed, deduped by event id and by the once-only claim, and refused when the timestamp is stale (the fixture's five minutes is the fixture's choice, a real provider plugin sets its own); how to run `npm run test:races` (needs Docker or `PG_TEST_ADMIN_URL`, otherwise reported NOT RUN, never a pass).

## Not verified / assumed

Checked against real code: job ids and the manifest schema (`plugin-manifest.schema.json:490-516`), scanner rules (`scan.mjs:23-59`, `255`), the fake host's `callHandler`, `deliverWebhook`, `setSecret`, `emitted` (`host-fake.mjs:430-470`), the host job tick (`host/jobs.mjs:100-116`), the child process and SIGKILL pattern (`test/cutover/crash.test.mjs`, `crash-child.mjs`), `waitFor` and `skipPg` helpers (`test/support/wait.mjs`, `test/database/pg-slot.mjs`). Syntax of the previous plan's draft files was checked with `node --check` on a scratch copy; nothing in this file was.

Not at HEAD (`plugins/orders`, `packages/runtime/test/setup/commerce.mjs`, `packages/runtime/test/fixtures/`, and `test/races/` do not exist):

- `bootCommerce(t, { extraPlugins })`, its returned `call`, and the extra pieces this draft needs: `storeCall`, `setSecret`, `readTable(plugin, table)`, `dataDir`, `databaseName`, `address.port`, and the options `dataDir`, `databaseName`, `reuse` for a restart on the same data. `seedCheckoutCart(commerce, { stock })` returning `{ cartId, variantId }`.
- The start and complete route paths (`/plugins/orders/store/checkout/start` and `/complete`), the response shape `{ state, order_id | code, client }`, and the publishable call convention.
- Inventory services `expire({ now })` and `reserve(...)` being listed in the inventory manifest `services` (the probe can only call listed services), and the `reservations` table columns `attempt_id` and `state`.
- The runtime `outbox` table being readable through `readTable`, with a `name` column.
- The `payments` ledger kind value `authorization`.
- All items assumed in the previous plan's draft (SDK `slots.call`, `plugins.call`, `inbound.once`; contract version with `client`, `provider_payload`, `not_supported`).
- Whether a plugin may call `setTimeout` and `Date.now` (the scanner does not list them; the fixture and the reconciliation job rely on both).
- Whether the host loads the same plugin module once per process; the fixture avoids relying on it.
- The `e2e` stage's file glob in `scripts/stage.mjs` (not read).

Decisions for the owner, because they change the plan's file list: (1) the second fixture `race-probe` and the child script `kill-child.mjs` are new files; (2) the orders service `reconcile_checkouts` is a second registration of the job handler so tests can run it without a timer; (3) the job id is `reconcile-checkouts`, not the underscore name in the plan.

Not run: no test of any kind. The race tests need Docker or `PG_TEST_ADMIN_URL`, which this draft did not use.
