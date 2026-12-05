# Draft code for plan 33 (undo, checkout start and complete halves, provider events consumer)

**Status: UNTESTED DRAFT.** Nothing here was run, type-checked or linted. It was written against the real SDK and host code at `active-dev` HEAD where those exist, and against the plans where they do not. Every symbol that does not exist at HEAD is marked `ASSUMED` in a code comment and listed at the end. The executor adapts names to what the earlier plans really built, keeps the behavior, and watches each test fail before it passes.

Plan IDs, phase numbers and decision numbers appear only in this prose. None of them belong in the monorepo.

## Design in one page

- `orders` already owns a `checkout_attempts` table (the single-call saga). This draft widens it and makes the attempt row the only place state lives. No module-level state anywhere.
- One function, `completeAttempt`, is the single convergence path. The browser complete route, the provider events consumer and the reconciliation job (next plan) all call it with a different `source`. It loops: re-read the row, act on its state, retry on a lost compare-and-swap, stop on `placed` or `failed`. Only one caller can win the `authorized` to `placed` step because the place batch carries a `version_is` precondition on the attempt row, and the orders table has a unique `attempt_id`.
- The authorization is written to the row (`state: authorized`, `provider_ref`) in the round right after `authorize` answers, before the amount check, the hold check or anything else. A crash after that line leaves a row the reconciliation job can find.
- Undo claims the attempt first by writing `undo_reason` with `expected_version`. That bumps the version, so a racing placer loses its `version_is` precondition and a racing undo loses its own update. Without the claim, one caller could place the order while another refunds the money.
- `undoPayment` is idempotent per `key` through one ledger row per step (`undo-void:<key>`, `undo-capture:<key>`, `undo-refund:<key>`) created with `insert_if_absent`. A finished step is never run again. A step that crashed between the provider call and the ledger update is run again, which is safe because the payment contract makes capture and refund repeat-safe (refund through `refund_key`).
- Webhook and reconcile sources never call `authorize` (they have no browser payload). They read `getStatus`, which a provider plugin keeps current from its signed webhook.

## Findings that change the plan text

1. The job id in the manifest must match `^[a-z][a-z0-9-]{0,40}$` (`packages/contracts/schemas/plugin-manifest.schema.json:498-500`). The next plan names the job `reconcile_checkouts`; with an underscore the manifest is refused. Use `reconcile-checkouts`.
2. `payment.status_changed` carries only `session_id` and `status` (`additionalProperties: false`, `packages/contracts/event-catalog.json:6-14`). The consumer cannot read the provider from the event, so it finds the attempt by `session_id` first and builds the once-only id `<provider>:<session_id>:<status>` from the attempt row.
3. The payment contract's `authorize` output has no amount (`packages/contracts/slot-shapes/payment.json`, `authorize.output`). The amount check therefore reads `getStatus` (`amount`, `currency`). It runs after the authorization is persisted, so a mismatch is undone rather than lost.
4. A forged or stale browser callback must not kill a valid attempt. Only a `declined` result with code `card_declined` (or no code) ends the attempt. Any other declined code, such as a signature mismatch from the provider plugin, is returned to the caller and leaves the attempt `session_open`.
5. The plugin scanner refuses relative imports in an entry that is not bundled (`packages/plugin-sdk/src/scan.mjs:255`, called from `packages/plugin-sdk/src/loader.mjs:53`). Unit tests below import `../src/index.ts` and call handlers directly, the style `plugins/database-postgres/test/lifecycle.test.ts` uses. Tests that go through `loadPlugin` need the build step that plugin has in `tools/build.mjs`.
6. Delivery of `payment.status_changed` is synchronous inside `events.emit` in the fake host (`packages/plugin-sdk/src/host-fake.mjs`, `dispatch`) and relayed through the outbox in the real host. Do not rely on either timing.
7. The once-only claim is taken before the event is applied, as the plan says. If applying throws, the claim is spent and the event is lost. This is accepted: the reconciliation job resolves any `session_open` or `authorized` attempt older than the setting. A comment in the code says so.

## Files

### plugins/orders/src/types.ts

```ts
// Shared types and tiny helpers for the checkout code. The context type lists only the areas this plugin uses,
// so a test can hand in a small stand-in and the real host context still fits.
import type { Plain, Sdk } from '@stallforge/plugin-sdk';

export type Row = Awaited<ReturnType<Sdk['data']['get']>>;

export type Ctx = {
  sdk: {
    data: Pick<Sdk['data'], 'get' | 'list' | 'insert' | 'insert_if_absent' | 'update' | 'batch'>;
    events: Pick<Sdk['events'], 'emit'>;
    settings: Pick<Sdk['settings'], 'get'>;
    audit: Pick<Sdk['audit'], 'record'>;
    // ASSUMED: `slots.call` and `plugins.call` are added to the SDK by the composition seam work.
    slots: {
      call(input: { slot: string; handler: string; input: Record<string, Plain>; provider?: string }): Promise<Plain>;
    };
    plugins: { call(input: { plugin: string; service: string; input: Record<string, Plain> }): Promise<Plain> };
    // ASSUMED: `inbound.once` is added to the SDK by the inbound events work.
    inbound: { once(input: { event_id: string }): Promise<{ first: boolean }> };
  };
};

// The pieces of the single-call checkout that attempt.ts reuses. index.ts wires the real ones from checkout.ts and
// payments.ts; tests pass small fakes. ASSUMED names: the executor adapts them to the existing functions.
export type Ports = {
  // Writes order, lines, ledger rows and the attempt update (state placed, order_id) in ONE data.batch that holds a
  // `version_is` precondition on the attempt row at `attempt.version`. Throws version_conflict, precondition_failed
  // or conflict when another caller won.
  placeOrder(ctx: Ctx, attempt: Row): Promise<{ order_id: string }>;
  // Re-runs only the steps whose flag is false (stock commit, order.placed event). Idempotent.
  finishPlaced(ctx: Ctx, attemptId: string): Promise<void>;
  // The pending-order service. Throws not_found for an unknown provider_ref.
  paymentEvent(ctx: Ctx, input: { provider: string; provider_ref: string; status: string }): Promise<void>;
};

export const fail = (code: string, message: string, cause?: unknown): Error & { code: string } =>
  Object.assign(new Error(message, { cause }), { code });

export function codeOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return 'internal_error';
}

export function text(row: Row, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? value : '';
}

export function record(value: Plain, label: string): Record<string, Plain> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw fail('internal_error', `${label} did not answer an object`);
  }
  return value;
}

export function str(value: Plain | undefined): string {
  return typeof value === 'string' ? value : '';
}

// A json column comes back as a column value; the slot calls want plain data. The round trip is on data this
// plugin wrote itself.
export function plain(value: unknown): Plain {
  return JSON.parse(JSON.stringify(value ?? null));
}

export async function loadAttempt(ctx: Ctx, attemptId: string): Promise<Row> {
  const page = await ctx.sdk.data.list({ table: 'checkout_attempts', where: { attempt_id: attemptId }, limit: 1 });
  const row = page.items[0];
  if (row === undefined) throw fail('not_found', `attempt ${attemptId} was not found`);
  return row;
}
```

### plugins/orders/src/undo.ts

```ts
// Automatic payment undo. Void when the provider supports it, otherwise capture the authorized payment and refund
// it. One ledger row per step, keyed, so a repeated undo makes no second provider effect for a finished step.
// Never logs or returns tokens, provider payloads or signatures.
import type { Plain } from '@stallforge/plugin-sdk';
import { type Ctx, codeOf, record, str, text } from './types.ts';

export type UndoInput = {
  attempt_id: string;
  provider: string;
  session_id: string;
  // Amount and currency the shopper was meant to pay. Used for the ledger rows only; the capture and the refund use
  // the amount the provider itself reports, so an amount mismatch is refunded in full.
  amount: string;
  currency: string;
  // Idempotency key for the whole undo. The attempt id is the natural choice.
  key: string;
  // The payment status already known to the caller. 'captured' skips the void: a captured payment cannot be voided.
  status?: string;
};

export type UndoOutcome = { outcome: 'voided' | 'refunded' | 'failed'; step: 'void' | 'status' | 'capture' | 'refund' | null };

type Step = 'void' | 'capture' | 'refund';
type StepResult = { status: 'done' | 'not_supported' | 'failed' };

const callPayment = (ctx: Ctx, provider: string, handler: string, input: Record<string, Plain>) =>
  ctx.sdk.slots.call({ slot: 'payment', provider, handler, input });

async function ledgerStep(ctx: Ctx, input: UndoInput, step: Step, run: () => Promise<unknown>): Promise<StepResult> {
  const ledgerKey = `undo-${step}:${input.key}`;
  // ASSUMED columns on the `payments` ledger: ledger_key (unique), attempt_id, error_code, and a nullable order_id.
  const made = await ctx.sdk.data.insert_if_absent({
    table: 'payments',
    key: ['ledger_key'],
    row: {
      ledger_key: ledgerKey,
      attempt_id: input.attempt_id,
      order_id: null,
      provider: input.provider,
      kind: `undo_${step}`,
      amount: input.amount,
      status: 'pending',
      provider_ref: input.session_id,
      error_code: null,
    },
  });
  const known = text(made.row, 'status');
  if (known === 'done' || known === 'not_supported') return { status: known };
  try {
    await run();
    await ctx.sdk.data.update({
      table: 'payments',
      id: made.row.id,
      patch: { status: 'done', error_code: null },
      expected_version: made.row.version,
    });
    return { status: 'done' };
  } catch (error) {
    const code = codeOf(error);
    const unsupported = step === 'void' && code === 'not_supported';
    await ctx.sdk.data.update({
      table: 'payments',
      id: made.row.id,
      patch: { status: unsupported ? 'not_supported' : 'failed', error_code: code },
      expected_version: made.row.version,
    });
    if (unsupported) return { status: 'not_supported' };
    await announceFailure(ctx, input, step);
    return { status: 'failed' };
  }
}

async function announceFailure(ctx: Ctx, input: UndoInput, step: string): Promise<void> {
  // ASSUMED: `payment.undo_failed` is declared in the orders manifest `events.emits` and in the event catalog.
  // The payload holds ids only, never an amount, a token or a provider payload.
  await ctx.sdk.events.emit('payment.undo_failed', {
    attempt_id: input.attempt_id,
    provider: input.provider,
    session_id: input.session_id,
    step,
  });
}

export async function undoPayment(ctx: Ctx, input: UndoInput): Promise<UndoOutcome> {
  if (input.status !== 'captured') {
    const voided = await ledgerStep(ctx, input, 'void', () =>
      callPayment(ctx, input.provider, 'voidPayment', { session_id: input.session_id }),
    );
    if (voided.status === 'done') return { outcome: 'voided', step: null };
    if (voided.status === 'failed') return { outcome: 'failed', step: 'void' };
  }

  // The void was not supported, or the payment is already captured: read what the provider holds.
  let held: Record<string, Plain>;
  try {
    held = record(await callPayment(ctx, input.provider, 'getStatus', { session_id: input.session_id }), 'getStatus');
  } catch {
    // Not swallowed: the failure is announced and the caller leaves the attempt for the reconciliation job.
    await announceFailure(ctx, input, 'status');
    return { outcome: 'failed', step: 'status' };
  }

  const amount = str(held.amount);
  if (str(held.status) !== 'captured') {
    const captured = await ledgerStep(ctx, input, 'capture', () =>
      callPayment(ctx, input.provider, 'capture', { session_id: input.session_id, amount }),
    );
    if (captured.status !== 'done') return { outcome: 'failed', step: 'capture' };
  }
  const toRefund = str(held.status) === 'captured' && str(held.captured) !== '' ? str(held.captured) : amount;
  const refunded = await ledgerStep(ctx, input, 'refund', () =>
    callPayment(ctx, input.provider, 'refund', {
      session_id: input.session_id,
      amount: toRefund,
      refund_key: `undo-refund:${input.key}`,
    }),
  );
  return refunded.status === 'done' ? { outcome: 'refunded', step: null } : { outcome: 'failed', step: 'refund' };
}
```

### plugins/orders/src/attempt.ts

```ts
// The start and complete halves of the checkout attempt, and the one convergence function every caller uses.
// State lives only in the `checkout_attempts` row. The authorization is written to the row before any later step.
import type { Plain } from '@stallforge/plugin-sdk';
import {
  type Ctx,
  codeOf,
  fail,
  loadAttempt,
  type Ports,
  plain,
  record,
  type Row,
  str,
  text,
} from './types.ts';
import { undoPayment } from './undo.ts';

export type AttemptState = 'started' | 'session_open' | 'authorized' | 'placed' | 'failed' | 'abandoned';
export type CompleteSource = 'browser' | 'webhook' | 'reconcile';

export type StartInput = { attempt_id: string; cart_id: string; payment: { provider: string } };
export type StartResult = { attempt_id: string; state: AttemptState; client: Plain; order_id: string | null };

export type CompleteInput = {
  attempt_id: string;
  source: CompleteSource;
  token?: string;
  // At most 4 KiB of string values. Handed to `authorize` unchanged, never stored, never logged.
  provider_payload?: Record<string, string>;
};
export type CompleteResult =
  | { state: 'placed'; order_id: string }
  | { state: 'failed'; code: string; undone: boolean }
  | { state: 'pending'; status: string; code: string | null; redirect_url: string | null };

const MAX_ROUNDS = 4;
const MAX_PAYLOAD_BYTES = 4096;
const LOST_RACE = new Set(['version_conflict', 'precondition_failed', 'conflict']);

const payment = (ctx: Ctx, provider: string, handler: string, input: Record<string, Plain>) =>
  ctx.sdk.slots.call({ slot: 'payment', provider, handler, input });
const inventory = (ctx: Ctx, service: string, input: Record<string, Plain>) =>
  ctx.sdk.plugins.call({ plugin: 'inventory', service, input });

function checkPayload(payload: Record<string, string> | undefined): void {
  if (payload === undefined) return;
  let bytes = 0;
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value !== 'string') throw fail('bad_input', 'provider_payload values must be strings');
    bytes += Buffer.byteLength(key) + Buffer.byteLength(value);
  }
  if (bytes > MAX_PAYLOAD_BYTES) throw fail('payload_too_large', 'provider_payload is over 4 KiB');
}

// ---------------------------------------------------------------------------------------------------------------
// start
// ---------------------------------------------------------------------------------------------------------------

export async function startAttempt(ctx: Ctx, input: StartInput): Promise<StartResult> {
  const provider = input.payment.provider;
  // ASSUMED columns added to `checkout_attempts`: cart_id, provider, session_id, provider_ref, amount (money),
  // currency, lines (json), client (json), payment_status, undo_reason (nullable).
  const made = await ctx.sdk.data.insert_if_absent({
    table: 'checkout_attempts',
    key: ['attempt_id'],
    row: {
      attempt_id: input.attempt_id,
      state: 'started',
      cart_id: input.cart_id,
      provider,
      committed: false,
      emitted: false,
    },
  });
  let row = made.row;
  if (!made.inserted) {
    if (text(row, 'cart_id') !== input.cart_id || text(row, 'provider') !== provider) {
      throw fail('conflict', 'this attempt id was used for another cart or provider');
    }
    if (text(row, 'state') !== 'started') return startResult(row);
  }

  // The snapshot, the hold and the expected amount are stored before the provider is called.
  // ASSUMED: cart service `snapshot` answers { total: string, currency: string, lines: [{ variant_id, quantity }] }.
  const snapshot = record(
    await ctx.sdk.plugins.call({ plugin: 'cart', service: 'snapshot', input: { cart_id: input.cart_id } }),
    'cart.snapshot',
  );
  const total = str(snapshot.total);
  const currency = str(snapshot.currency);
  const lines = snapshot.lines ?? [];
  if (total === '' || currency === '') throw fail('internal_error', 'the cart snapshot has no total');

  try {
    // ASSUMED shape, from the inventory allocation work: reserve({ attempt_id, lines, kind }).
    await inventory(ctx, 'reserve', { attempt_id: input.attempt_id, lines, kind: 'checkout' });
  } catch (error) {
    await markFailed(ctx, input.attempt_id, 'stock_unavailable');
    throw error;
  }
  row = await ctx.sdk.data.update({
    table: 'checkout_attempts',
    id: row.id,
    patch: { amount: total, currency, lines },
    expected_version: row.version,
  });

  let session: Record<string, Plain>;
  try {
    session = record(
      await payment(ctx, provider, 'createSession', {
        order_id: input.attempt_id, // the contract's order_id carries the attempt id
        amount: total,
        currency,
        capture_method: 'automatic',
      }),
      'createSession',
    );
  } catch (error) {
    await releaseHold(ctx, input.attempt_id);
    await markFailed(ctx, input.attempt_id, codeOf(error));
    throw error;
  }
  // ASSUMED: createSession answers `client` (public values only) after the payment contract gains it.
  row = await ctx.sdk.data.update({
    table: 'checkout_attempts',
    id: row.id,
    patch: { session_id: str(session.session_id), state: 'session_open', client: plain(session.client) },
    expected_version: row.version,
  });
  return startResult(row);
}

function startResult(row: Row): StartResult {
  return {
    attempt_id: text(row, 'attempt_id'),
    state: text(row, 'state') as AttemptState,
    client: plain(row.client),
    order_id: text(row, 'order_id') || null,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// complete: the single convergence function
// ---------------------------------------------------------------------------------------------------------------

export async function completeAttempt(ctx: Ctx, ports: Ports, input: CompleteInput): Promise<CompleteResult> {
  checkPayload(input.provider_payload);
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const row = await loadAttempt(ctx, input.attempt_id);
    const state = text(row, 'state');

    if (state === 'placed') {
      await ports.finishPlaced(ctx, input.attempt_id);
      return { state: 'placed', order_id: text(row, 'order_id') };
    }
    if (state === 'failed') return { state: 'failed', code: text(row, 'error_code') || 'failed', undone: true };
    if (state === 'started') throw fail('bad_input', 'the attempt has no payment session yet');

    if (state === 'session_open' || state === 'abandoned') {
      const got = await obtainAuthorization(ctx, row, input);
      if (got.kind === 'pending') return got.result;
      if (got.kind === 'declined') {
        await releaseHold(ctx, input.attempt_id);
        await markFailed(ctx, input.attempt_id, got.code);
        return { state: 'failed', code: got.code, undone: true };
      }
      // The authorization goes on the row before anything else. A crash after this update leaves a row that the
      // reconciliation job can finish.
      try {
        await ctx.sdk.data.update({
          table: 'checkout_attempts',
          id: row.id,
          patch: { state: 'authorized', provider_ref: text(row, 'session_id'), payment_status: got.status },
          expected_version: row.version,
        });
      } catch (error) {
        if (codeOf(error) === 'version_conflict') continue; // another caller moved the row; read it again
        throw error;
      }
      continue;
    }

    const outcome = await finishAuthorized(ctx, ports, row);
    if (outcome !== 'retry') return outcome;
  }
  throw fail('conflict', 'the attempt kept changing under concurrent callers');
}

type Authorization =
  | { kind: 'authorized'; status: string }
  | { kind: 'declined'; code: string }
  | { kind: 'pending'; result: CompleteResult };

// The browser pays through `authorize` with the payload it holds. Webhook and reconcile callers have no payload:
// they read the status the provider plugin keeps from its signed webhook. A decline ends the attempt only when it is
// a real card decline; a provider plugin that refuses a bad signature answers a different code and the attempt
// stays open for the shopper to retry.
async function obtainAuthorization(ctx: Ctx, row: Row, input: CompleteInput): Promise<Authorization> {
  const provider = text(row, 'provider');
  const sessionId = text(row, 'session_id');
  let answer: Record<string, Plain>;
  if (input.source === 'browser') {
    const call: Record<string, Plain> = { session_id: sessionId };
    if (input.token !== undefined) call.token = input.token;
    // ASSUMED: `authorize` accepts `provider_payload` after the payment contract change.
    if (input.provider_payload !== undefined) call.provider_payload = input.provider_payload;
    answer = record(await payment(ctx, provider, 'authorize', call), 'authorize');
  } else {
    answer = record(await payment(ctx, provider, 'getStatus', { session_id: sessionId }), 'getStatus');
  }
  const status = str(answer.status);
  if (status === 'authorized' || status === 'captured') return { kind: 'authorized', status };
  const code = typeof answer.code === 'string' ? answer.code : null;
  const terminal = status === 'declined' || status === 'canceled';
  const real = code === null || code === 'card_declined';
  // The reconciliation job treats a declined or canceled provider status as final. A webhook does not: the shopper
  // may still retry on the same session.
  if (terminal && real && (input.source === 'browser' || input.source === 'reconcile')) {
    return { kind: 'declined', code: code ?? 'card_declined' };
  }
  return {
    kind: 'pending',
    result: {
      state: 'pending',
      status,
      code,
      redirect_url: typeof answer.redirect_url === 'string' ? answer.redirect_url : null,
    },
  };
}

async function finishAuthorized(ctx: Ctx, ports: Ports, row: Row): Promise<CompleteResult | 'retry'> {
  const pending = text(row, 'undo_reason');
  if (pending !== '') return undoAndFail(ctx, row, pending); // an earlier undo did not finish: retry it

  const provider = text(row, 'provider');
  const sessionId = text(row, 'session_id');
  const held = record(await payment(ctx, provider, 'getStatus', { session_id: sessionId }), 'getStatus');
  if (str(held.amount) !== text(row, 'amount') || str(held.currency) !== text(row, 'currency')) {
    return undoAndFail(ctx, row, 'amount_mismatch');
  }
  if (!(await ensureHold(ctx, row))) return undoAndFail(ctx, row, 'hold_expired');

  try {
    const placed = await ports.placeOrder(ctx, row);
    await ports.finishPlaced(ctx, text(row, 'attempt_id'));
    return { state: 'placed', order_id: placed.order_id };
  } catch (error) {
    if (LOST_RACE.has(codeOf(error))) return 'retry';
    throw error;
  }
}

// True when the stock is held for the attempt: extended if it was, taken again if it expired. False when another
// cart took the stock.
async function ensureHold(ctx: Ctx, row: Row): Promise<boolean> {
  const attemptId = text(row, 'attempt_id');
  try {
    await inventory(ctx, 'extend_hold', { attempt_id: attemptId, kind: 'checkout' });
  } catch (error) {
    // not_found means the hold rows are gone; the status check below decides what to do. Anything else is real.
    if (codeOf(error) !== 'not_found') throw error;
  }
  // ASSUMED: inventory service `hold_status({ attempt_id })` answers { held: boolean } and is true only while the
  // attempt's reservations are in state `held`. If the real extend_hold answers this, drop the extra call.
  const status = record(await inventory(ctx, 'hold_status', { attempt_id: attemptId }), 'hold_status');
  if (status.held === true) return true;
  try {
    await inventory(ctx, 'reserve', { attempt_id: attemptId, lines: plain(row.lines), kind: 'checkout' });
    return true;
  } catch (error) {
    if (codeOf(error) === 'conflict') return false;
    throw error;
  }
}

async function undoAndFail(ctx: Ctx, row: Row, reason: string): Promise<CompleteResult | 'retry'> {
  // Claim the attempt: writing the reason bumps the row version, so a caller that is about to place the order loses
  // its version_is precondition, and a second undo loses this update.
  let claimed = row;
  if (text(row, 'undo_reason') !== reason) {
    try {
      claimed = await ctx.sdk.data.update({
        table: 'checkout_attempts',
        id: row.id,
        patch: { undo_reason: reason },
        expected_version: row.version,
      });
    } catch (error) {
      if (codeOf(error) === 'version_conflict') return 'retry';
      throw error;
    }
  }
  const undone = await undoPayment(ctx, {
    attempt_id: text(claimed, 'attempt_id'),
    provider: text(claimed, 'provider'),
    session_id: text(claimed, 'session_id'),
    amount: text(claimed, 'amount'),
    currency: text(claimed, 'currency'),
    key: text(claimed, 'attempt_id'),
    status: text(claimed, 'payment_status'),
  });
  if (undone.outcome === 'failed') {
    // The attempt stays `authorized` with its undo_reason; the reconciliation job tries again.
    return { state: 'failed', code: reason, undone: false };
  }
  await releaseHold(ctx, text(claimed, 'attempt_id'));
  await markFailed(ctx, text(claimed, 'attempt_id'), reason);
  return { state: 'failed', code: reason, undone: true };
}

// ---------------------------------------------------------------------------------------------------------------
// small steps shared with the reconciliation job
// ---------------------------------------------------------------------------------------------------------------

export async function releaseHold(ctx: Ctx, attemptId: string): Promise<void> {
  try {
    // ASSUMED: inventory service `release({ attempt_id })` is idempotent.
    await inventory(ctx, 'release', { attempt_id: attemptId });
  } catch (error) {
    if (codeOf(error) !== 'not_found') throw error; // nothing was held: already released
  }
}

// Ends the attempt `failed` unless it is already terminal. Reads again on a lost update, at most three times.
export async function markFailed(ctx: Ctx, attemptId: string, code: string): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const row = await loadAttempt(ctx, attemptId);
    const state = text(row, 'state');
    if (state === 'placed' || state === 'failed') return;
    try {
      await ctx.sdk.data.update({
        table: 'checkout_attempts',
        id: row.id,
        patch: { state: 'failed', error_code: code },
        expected_version: row.version,
      });
      return;
    } catch (error) {
      if (codeOf(error) !== 'version_conflict') throw error;
    }
  }
  throw fail('conflict', 'could not end the attempt: it kept changing');
}
```

Executor notes for `index.ts` (wiring, not drafted in full): `handlers.checkoutStart` and `handlers.checkoutComplete` are route handlers. The route request is `{ method, path, params, query, headers, body }` and the answer is `{ status, body }` (`packages/plugin-sdk/src/host-contract.mjs:70-100`). The attempt id is `request.headers['idempotency-key']`. The complete body is `{ attempt_id, payment: { token?, provider_payload? } }`; map it to `completeAttempt(ctx, ports, { attempt_id, source: 'browser', token, provider_payload })`. Both routes get policy `orders:write`-style publishable policy as the plan states and `idempotency: 'required'`. The single-call route calls `startAttempt` then `completeAttempt` with source `browser` and the manual provider's token.

### plugins/orders/src/provider-events.ts

```ts
// Consumer of payment.status_changed. Every event is claimed once before it is applied.
import { completeAttempt } from './attempt.ts';
import { type Ctx, codeOf, fail, type Ports, text } from './types.ts';

export type EventResult =
  | 'unknown_session'
  | 'ambiguous_session'
  | 'duplicate'
  | 'order_updated'
  | 'attempt_completed'
  | 'ignored';

export async function onPaymentStatusChanged(
  ctx: Ctx,
  ports: Ports,
  payload: { session_id?: unknown; status?: unknown },
): Promise<EventResult> {
  const sessionId = payload.session_id;
  const status = payload.status;
  if (typeof sessionId !== 'string' || typeof status !== 'string' || sessionId === '' || status === '') {
    throw fail('bad_input', 'payment.status_changed needs a session_id and a status');
  }

  // The event has no provider, so the attempt row says which provider owns the session.
  const found = await ctx.sdk.data.list({ table: 'checkout_attempts', where: { session_id: sessionId }, limit: 2 });
  if (found.items.length === 0) {
    // The provider announces `created` while the session is being opened, before the attempt row holds the session id.
    if (status !== 'created') {
      await ctx.sdk.audit.record({ action: 'provider_event_unknown_session', target: sessionId, details: { status } });
    }
    return 'unknown_session';
  }
  if (found.items.length > 1) {
    await ctx.sdk.audit.record({ action: 'provider_event_ambiguous_session', target: sessionId, details: { status } });
    return 'ambiguous_session';
  }
  const row = found.items[0];
  if (row === undefined) return 'unknown_session';
  const provider = text(row, 'provider');

  // The claim is taken before the event is applied. If applying then throws, the claim is spent and the event is
  // lost; the reconciliation job resolves any attempt left open, so nothing waits on a second delivery.
  const claim = await ctx.sdk.inbound.once({ event_id: `${provider}:${sessionId}:${status}` });
  if (!claim.first) return 'duplicate';

  const state = text(row, 'state');
  if (state === 'placed') {
    try {
      await ports.paymentEvent(ctx, { provider, provider_ref: text(row, 'provider_ref') || sessionId, status });
      return 'order_updated';
    } catch (error) {
      // An order that is not pending, or a reference the ledger does not know, is not an error for the consumer.
      if (codeOf(error) === 'not_found') return 'ignored';
      throw error;
    }
  }
  if ((state === 'session_open' || state === 'abandoned') && (status === 'authorized' || status === 'captured')) {
    await completeAttempt(ctx, ports, { attempt_id: text(row, 'attempt_id'), source: 'webhook' });
    return 'attempt_completed';
  }
  return 'ignored';
}
```

`index.ts` additions: in `activate`, `await ctx.sdk.events.on('payment.status_changed', 'onPaymentStatusChanged')` (the pattern in `packages/plugin-sdk/fixtures/hello/index.ts`), and a handler `onPaymentStatusChanged(input, ctx)` that calls the function above with the real ports and returns `null`.

### plugins/orders/plugin.json (additions only)

```json
{
  "capabilities": ["events:subscribe", "audit:write", "settings:read"],
  "events": { "subscribes": ["payment.status_changed"], "emits": ["payment.undo_failed"] },
  "routes": [
    { "method": "POST", "path": "/store/checkout/start", "handler": "checkoutStart", "policy": "ASSUMED: the publishable policy string from the public API work" },
    { "method": "POST", "path": "/store/checkout/complete", "handler": "checkoutComplete", "policy": "ASSUMED: the publishable policy string from the public API work" }
  ]
}
```

Table additions (ASSUMED names, `checkout_attempts`): `cart_id` text, `provider` text, `session_id` text with an index (the events consumer filters on it), `provider_ref` text, `amount` money, `currency` text, `lines` json, `client` json, `payment_status` text, `undo_reason` text nullable, `error_code` text nullable. `payments`: `ledger_key` text unique, `attempt_id` text, `error_code` text nullable, and `order_id` nullable. A filter needs a declared index or it fails `filter_not_allowed` (`error-codes.json`): index `checkout_attempts.session_id`, `checkout_attempts.state` (the next plan filters on it).

## Failing tests first

### plugins/orders/test/support/stub-ctx.ts

A small in-memory stand-in for the host areas the orders code uses. It enforces versions, unique columns and batch rollback, which is what the state machine depends on. The real host and PostgreSQL are exercised by the race tests in the next plan, not here.

```ts
import type { Plain } from '@stallforge/plugin-sdk';
import type { Ctx, Row } from '../../src/types.ts';

type Stored = Row;
type Where = Record<string, unknown>;
const UNIQUE: Record<string, string[]> = {
  checkout_attempts: ['attempt_id'],
  orders: ['attempt_id'],
  payments: ['ledger_key'],
};

const err = (code: string, message: string) => Object.assign(new Error(message), { code });

export function createStub() {
  const tables = new Map<string, Stored[]>();
  const clock = { now: Date.parse('2030-01-01T00:00:00.000Z') };
  const events: Array<{ name: string; payload: unknown }> = [];
  const audits: unknown[] = [];
  const claimed = new Set<string>();
  const calls: Array<{ kind: 'slot' | 'plugin'; target: string; handler: string; input: Record<string, Plain> }> = [];
  let counter = 0;

  const table = (name: string): Stored[] => {
    let list = tables.get(name);
    if (list === undefined) {
      list = [];
      tables.set(name, list);
    }
    return list;
  };
  const stamp = () => new Date(clock.now).toISOString();
  const matches = (row: Stored, where: Where) =>
    Object.entries(where).every(([key, wanted]) => {
      if (wanted !== null && typeof wanted === 'object' && 'in' in wanted && Array.isArray(wanted.in)) {
        return wanted.in.includes(row[key]);
      }
      return row[key] === wanted;
    });

  function insertRow(name: string, values: Record<string, unknown>): Stored {
    for (const column of UNIQUE[name] ?? []) {
      if (table(name).some((row) => row[column] === values[column])) throw err('conflict', `${name}.${column} exists`);
    }
    counter += 1;
    const row = { id: `row-${counter}`, version: 1, created_at: stamp(), updated_at: stamp(), ...values } as Stored;
    table(name).push(row);
    return row;
  }
  function updateRow(name: string, id: string, patch: Record<string, unknown>, expected: number): Stored {
    const row = table(name).find((item) => item.id === id);
    if (row === undefined) throw err('not_found', 'row');
    if (row.version !== expected) throw err('version_conflict', 'stale');
    Object.assign(row, patch, { version: row.version + 1, updated_at: stamp() });
    return row;
  }

  const data: Ctx['sdk']['data'] = {
    async get({ table: name, id }) {
      const row = table(name).find((item) => item.id === id);
      if (row === undefined) throw err('not_found', 'row');
      return structuredClone(row);
    },
    async list({ table: name, where = {}, limit = 100 }) {
      const items = table(name).filter((row) => matches(row, where)).slice(0, limit);
      return { items: structuredClone(items), next_cursor: null };
    },
    async insert({ table: name, row }) {
      return structuredClone(insertRow(name, row));
    },
    async insert_if_absent({ table: name, key, row }) {
      const found = table(name).find((item) => key.every((column) => item[column] === row[column]));
      if (found !== undefined) return { inserted: false, row: structuredClone(found) };
      return { inserted: true, row: structuredClone(insertRow(name, row)) };
    },
    async update({ table: name, id, patch, expected_version }) {
      return structuredClone(updateRow(name, id, patch, expected_version));
    },
    async batch({ operations, preconditions = [] }) {
      const snapshot = structuredClone([...tables.entries()]);
      try {
        for (const check of preconditions) {
          if (check.kind === 'version_is') {
            const row = table(check.table).find((item) => item.id === check.id);
            if (row === undefined || row.version !== check.version) throw err('precondition_failed', 'version_is');
          } else if (check.kind === 'row_exists') {
            if (!table(check.table).some((item) => item.id === check.id)) throw err('precondition_failed', 'row_exists');
          } else if (table(check.table).some((item) => matches(item, check.key))) {
            throw err('precondition_failed', 'row_absent');
          }
        }
        const results: Row[] = [];
        for (const op of operations) {
          if (op.op === 'insert') results.push(structuredClone(insertRow(op.table, op.row)));
          else if (op.op === 'update') results.push(structuredClone(updateRow(op.table, op.id, op.patch, op.expected_version)));
          else throw err('bad_input', `the stub does not run ${op.op}`);
        }
        return { results };
      } catch (error) {
        tables.clear();
        for (const [name, rows] of snapshot) tables.set(name, rows);
        throw error;
      }
    },
  };

  // A scripted payment provider. Every handler is recorded in `calls`.
  const provider = {
    voidSupported: true,
    status: 'created',
    amount: '1000',
    currency: 'USD',
    captured: '0',
    authorizeAnswer: { status: 'authorized', code: null, redirect_url: null } as Record<string, Plain>,
    failNext: new Map<string, string>(), // handler -> error code, thrown once
    refunds: new Map<string, string>(), // refund_key -> amount
    beforeAuthorize: null as null | (() => Promise<void>),
  };
  async function runProvider(handler: string, input: Record<string, Plain>): Promise<Plain> {
    const planned = provider.failNext.get(handler);
    if (planned !== undefined) {
      provider.failNext.delete(handler);
      throw err(planned, `scripted ${handler} failure`);
    }
    if (handler === 'createSession') {
      provider.amount = String(input.amount);
      provider.currency = String(input.currency);
      return { session_id: 'ps_1', status: 'created', client: { key: 'public-test-key', order_ref: 'order_ref_1' } };
    }
    if (handler === 'authorize') {
      await provider.beforeAuthorize?.();
      if (provider.authorizeAnswer.status === 'authorized' || provider.authorizeAnswer.status === 'captured') {
        provider.status = String(provider.authorizeAnswer.status);
      }
      return provider.authorizeAnswer;
    }
    if (handler === 'getStatus') {
      return {
        session_id: 'ps_1',
        order_id: 'attempt',
        status: provider.status,
        amount: provider.amount,
        currency: provider.currency,
        captured: provider.captured,
      };
    }
    if (handler === 'voidPayment') {
      if (!provider.voidSupported) throw err('not_supported', 'void is not supported');
      provider.status = 'canceled';
      return { status: 'canceled' };
    }
    if (handler === 'capture') {
      provider.status = 'captured';
      provider.captured = String(input.amount);
      return { status: 'captured', captured: provider.captured };
    }
    if (handler === 'refund') {
      const key = String(input.refund_key);
      if (!provider.refunds.has(key)) provider.refunds.set(key, String(input.amount));
      provider.status = 'refunded';
      return { status: 'refunded', refunded: provider.refunds.get(key) ?? '0' };
    }
    throw err('bad_input', `unscripted ${handler}`);
  }

  // A scripted inventory plugin.
  const stock = { held: false, reserveConflict: false, extended: 0, released: 0, reserves: 0 };
  async function runInventory(service: string): Promise<Plain> {
    if (service === 'reserve') {
      stock.reserves += 1;
      if (stock.reserveConflict) throw err('conflict', 'not enough stock');
      stock.held = true;
      return { reserved: true };
    }
    if (service === 'extend_hold') {
      stock.extended += 1;
      return { extended: stock.held ? 1 : 0 };
    }
    if (service === 'hold_status') return { held: stock.held };
    if (service === 'release') {
      stock.released += 1;
      stock.held = false;
      return { released: true };
    }
    throw err('not_found', `unscripted ${service}`);
  }

  const ctx: Ctx = {
    sdk: {
      data,
      events: {
        async emit(name, payload) {
          events.push({ name, payload });
          return { delivered: 0 };
        },
      },
      settings: { async get() { return null; } },
      audit: {
        async record(entry) {
          audits.push(entry);
          return { recorded: true };
        },
      },
      slots: {
        async call({ provider: target = 'p', handler, input }) {
          calls.push({ kind: 'slot', target, handler, input });
          return runProvider(handler, input);
        },
      },
      plugins: {
        async call({ plugin, service, input }) {
          calls.push({ kind: 'plugin', target: plugin, handler: service, input });
          if (plugin === 'cart' && service === 'snapshot') {
            return { total: '1000', currency: 'USD', lines: [{ variant_id: 'v1', quantity: 1 }] };
          }
          return runInventory(service);
        },
      },
      inbound: {
        async once({ event_id }) {
          const first = !claimed.has(event_id);
          claimed.add(event_id);
          return { first };
        },
      },
    },
  };
  const slotCalls = (handler: string) => calls.filter((call) => call.kind === 'slot' && call.handler === handler);
  return { ctx, tables, table, clock, events, audits, calls, slotCalls, provider, stock };
}
```

### plugins/orders/test/undo.test.ts

```ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { undoPayment } from '../src/undo.ts';
import { createStub } from './support/stub-ctx.ts';

const input = {
  attempt_id: 'att-1',
  provider: 'p',
  session_id: 'ps_1',
  amount: '1000',
  currency: 'USD',
  key: 'att-1',
};

describe('undoPayment', () => {
  test('voids when the provider supports it and touches nothing else', async () => {
    const s = createStub();
    s.provider.status = 'authorized';
    const result = await undoPayment(s.ctx, input);
    assert.deepEqual(result, { outcome: 'voided', step: null });
    assert.equal(s.slotCalls('voidPayment').length, 1);
    assert.equal(s.slotCalls('capture').length, 0);
    assert.equal(s.slotCalls('refund').length, 0);
  });

  test('captures then refunds when the provider answers not_supported, with keyed refund', async () => {
    const s = createStub();
    s.provider.status = 'authorized';
    s.provider.voidSupported = false;
    const result = await undoPayment(s.ctx, input);
    assert.deepEqual(result, { outcome: 'refunded', step: null });
    const refund = s.slotCalls('refund')[0];
    assert.equal(refund?.input.refund_key, 'undo-refund:att-1');
    assert.equal(refund?.input.amount, '1000');
    const kinds = s.table('payments').map((row) => `${row.kind}:${row.status}`);
    assert.deepEqual(kinds.sort(), ['undo_capture:done', 'undo_refund:done', 'undo_void:not_supported']);
  });

  test('a captured payment skips the void and is refunded in the amount the provider holds', async () => {
    const s = createStub();
    s.provider.status = 'captured';
    s.provider.amount = '1500'; // the provider holds more than the shopper was meant to pay
    s.provider.captured = '1500';
    const result = await undoPayment(s.ctx, { ...input, status: 'captured' });
    assert.equal(result.outcome, 'refunded');
    assert.equal(s.slotCalls('voidPayment').length, 0);
    assert.equal(s.slotCalls('capture').length, 0);
    assert.equal(s.slotCalls('refund')[0]?.input.amount, '1500');
  });

  test('a failed step is recorded, announced, and a later run finishes without repeating done steps', async () => {
    const s = createStub();
    s.provider.status = 'authorized';
    s.provider.voidSupported = false;
    s.provider.failNext.set('capture', 'unavailable');
    const first = await undoPayment(s.ctx, input);
    assert.deepEqual(first, { outcome: 'failed', step: 'capture' });
    assert.equal(s.slotCalls('refund').length, 0);
    assert.deepEqual(s.events.map((event) => event.name), ['payment.undo_failed']);
    const failedRow = s.table('payments').find((row) => row.kind === 'undo_capture');
    assert.equal(failedRow?.status, 'failed');
    assert.equal(failedRow?.error_code, 'unavailable');

    const second = await undoPayment(s.ctx, input);
    assert.equal(second.outcome, 'refunded');
    assert.equal(s.slotCalls('voidPayment').length, 1, 'the unsupported void is not asked again');
    assert.equal(s.slotCalls('capture').length, 2);
    assert.equal(s.slotCalls('refund').length, 1);
  });

  test('repeating a finished undo with the same key makes no second provider effect', async () => {
    const s = createStub();
    s.provider.status = 'authorized';
    s.provider.voidSupported = false;
    await undoPayment(s.ctx, input);
    const before = s.calls.length;
    const again = await undoPayment(s.ctx, input);
    assert.equal(again.outcome, 'refunded');
    const added = s.calls.slice(before).filter((call) => ['capture', 'refund', 'voidPayment'].includes(call.handler));
    assert.deepEqual(added, [], 'only the read of the provider status may repeat');
    assert.equal(s.provider.refunds.size, 1);
  });

  test('a void that fails for another reason stops the undo and is announced', async () => {
    const s = createStub();
    s.provider.failNext.set('voidPayment', 'unavailable');
    const result = await undoPayment(s.ctx, input);
    assert.deepEqual(result, { outcome: 'failed', step: 'void' });
    assert.equal(s.slotCalls('capture').length, 0);
    assert.equal(s.events.length, 1);
  });
});
```

### plugins/orders/test/attempt.test.ts

```ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { completeAttempt, startAttempt } from '../src/attempt.ts';
import { type Ctx, type Ports, type Row, text } from '../src/types.ts';
import { createStub } from './support/stub-ctx.ts';

// A stand-in for the real place step: one batch, guarded by the attempt version, unique per attempt id.
function fakePorts(extra: Partial<Ports> = {}) {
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

const start = { attempt_id: 'att-1', cart_id: 'cart-1', payment: { provider: 'p' } };
const attemptRow = (s: ReturnType<typeof createStub>) => s.table('checkout_attempts')[0];

async function opened() {
  const s = createStub();
  await startAttempt(s.ctx, start);
  return s;
}

describe('startAttempt', () => {
  test('stores the expected amount, holds stock, opens the session with the attempt id and keeps the client', async () => {
    const s = createStub();
    const result = await startAttempt(s.ctx, start);
    assert.equal(result.state, 'session_open');
    assert.deepEqual(result.client, { key: 'public-test-key', order_ref: 'order_ref_1' });
    const row = attemptRow(s);
    assert.equal(row?.amount, '1000');
    assert.equal(row?.currency, 'USD');
    assert.equal(row?.session_id, 'ps_1');
    assert.equal(s.slotCalls('createSession')[0]?.input.order_id, 'att-1');
    assert.equal(s.stock.reserves, 1);
  });

  test('a repeated start returns the stored client and opens no second session', async () => {
    const s = await opened();
    const again = await startAttempt(s.ctx, start);
    assert.equal(again.state, 'session_open');
    assert.equal(s.slotCalls('createSession').length, 1);
  });

  test('the same attempt id for another cart is refused', async () => {
    const s = await opened();
    await assert.rejects(startAttempt(s.ctx, { ...start, cart_id: 'cart-2' }), { code: 'conflict' });
  });

  test('a provider that cannot open a session releases the hold and ends the attempt failed', async () => {
    const s = createStub();
    s.provider.failNext.set('createSession', 'unavailable');
    await assert.rejects(startAttempt(s.ctx, start), { code: 'unavailable' });
    assert.equal(s.stock.held, false);
    assert.equal(attemptRow(s)?.state, 'failed');
  });
});

describe('completeAttempt', () => {
  test('browser complete authorizes once, persists the authorization, places one order, and a repeat returns it', async () => {
    const s = await opened();
    const { ports, log } = fakePorts();
    const first = await completeAttempt(s.ctx, ports, {
      attempt_id: 'att-1',
      source: 'browser',
      provider_payload: { razorpay_payment_id: 'pay_fake' },
    });
    assert.deepEqual(first, { state: 'placed', order_id: 'ord_att-1' });
    assert.equal(s.slotCalls('authorize')[0]?.input.session_id, 'ps_1');
    assert.deepEqual(s.slotCalls('authorize')[0]?.input.provider_payload, { razorpay_payment_id: 'pay_fake' });
    const second = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.deepEqual(second, first);
    assert.equal(s.slotCalls('authorize').length, 1);
    assert.equal(log.placed, 1);
    assert.equal(s.table('orders').length, 1);
  });

  test('a process that stops right after authorization leaves the provider reference on the attempt row', async () => {
    const s = await opened();
    const { ports } = fakePorts({
      async placeOrder() {
        throw new Error('process stopped');
      },
    });
    await assert.rejects(completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' }), /process stopped/);
    const row = attemptRow(s);
    assert.equal(row?.state, 'authorized');
    assert.equal(row?.provider_ref, 'ps_1');
    assert.equal(s.table('orders').length, 0);
  });

  test('an oversized provider payload is refused before any provider call', async () => {
    const s = await opened();
    const { ports } = fakePorts();
    await assert.rejects(
      completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser', provider_payload: { a: 'x'.repeat(5000) } }),
      { code: 'payload_too_large' },
    );
    assert.equal(s.slotCalls('authorize').length, 0);
  });

  test('a lost hold that can be taken again still places the order', async () => {
    const s = await opened();
    s.stock.held = false; // the sweep released it
    const { ports } = fakePorts();
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.equal(result.state, 'placed');
    assert.equal(s.stock.reserves, 2);
  });

  test('a lost hold that cannot be taken again undoes the payment and ends the attempt hold_expired', async () => {
    const s = await opened();
    s.stock.held = false;
    s.stock.reserveConflict = true;
    const { ports, log } = fakePorts();
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.deepEqual(result, { state: 'failed', code: 'hold_expired', undone: true });
    assert.equal(attemptRow(s)?.state, 'failed');
    assert.equal(attemptRow(s)?.error_code, 'hold_expired');
    assert.equal(s.slotCalls('voidPayment').length, 1);
    assert.equal(s.table('orders').length, 0);
    assert.equal(log.placed, 0);
  });

  test('the same lost hold with a provider that cannot void is captured then refunded', async () => {
    const s = await opened();
    s.stock.held = false;
    s.stock.reserveConflict = true;
    s.provider.voidSupported = false;
    const { ports } = fakePorts();
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.equal(result.state, 'failed');
    assert.equal(s.slotCalls('capture').length, 1);
    assert.equal(s.slotCalls('refund').length, 1);
  });

  test('an authorized amount that differs from the stored amount is undone and ends amount_mismatch', async () => {
    const s = await opened();
    s.provider.beforeAuthorize = async () => {
      s.provider.amount = '999';
    };
    const { ports } = fakePorts();
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.deepEqual(result, { state: 'failed', code: 'amount_mismatch', undone: true });
    assert.equal(s.table('orders').length, 0);
  });

  test('an undo that cannot finish leaves the attempt authorized, and the reconcile source finishes it later', async () => {
    const s = await opened();
    s.stock.held = false;
    s.stock.reserveConflict = true;
    s.provider.voidSupported = false;
    s.provider.failNext.set('capture', 'unavailable');
    const { ports } = fakePorts();
    const first = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.deepEqual(first, { state: 'failed', code: 'hold_expired', undone: false });
    assert.equal(attemptRow(s)?.state, 'authorized');
    assert.equal(attemptRow(s)?.undo_reason, 'hold_expired');
    assert.equal(s.events.at(-1)?.name, 'payment.undo_failed');

    const later = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'reconcile' });
    assert.deepEqual(later, { state: 'failed', code: 'hold_expired', undone: true });
    assert.equal(attemptRow(s)?.state, 'failed');
    assert.equal(s.slotCalls('refund').length, 1);
  });

  test('a webhook source reads the provider status and never calls authorize', async () => {
    const s = await opened();
    s.provider.status = 'authorized';
    const { ports } = fakePorts();
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'webhook' });
    assert.equal(result.state, 'placed');
    assert.equal(s.slotCalls('authorize').length, 0);
  });

  test('a webhook source on a session that is not paid yet answers pending and changes nothing', async () => {
    const s = await opened();
    const { ports } = fakePorts();
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'webhook' });
    assert.equal(result.state, 'pending');
    assert.equal(attemptRow(s)?.state, 'session_open');
  });

  test('a browser call that returns after a webhook already placed the order gets that same order', async () => {
    const s = await opened();
    const { ports, log } = fakePorts();
    s.provider.beforeAuthorize = async () => {
      s.provider.status = 'authorized';
      s.provider.beforeAuthorize = null;
      await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'webhook' });
    };
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.deepEqual(result, { state: 'placed', order_id: 'ord_att-1' });
    assert.equal(s.table('orders').length, 1);
    assert.equal(log.placed, 1);
  });

  test('a provider answer that is not a card decline leaves the attempt open', async () => {
    const s = await opened();
    s.provider.authorizeAnswer = { status: 'declined', code: 'verification_failed', redirect_url: null };
    const { ports } = fakePorts();
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.equal(result.state, 'pending');
    assert.equal(attemptRow(s)?.state, 'session_open');
    assert.equal(s.stock.held, true);
  });

  test('a card decline ends the attempt and releases the hold', async () => {
    const s = await opened();
    s.provider.authorizeAnswer = { status: 'declined', code: 'card_declined', redirect_url: null };
    const { ports } = fakePorts();
    const result = await completeAttempt(s.ctx, ports, { attempt_id: 'att-1', source: 'browser' });
    assert.deepEqual(result, { state: 'failed', code: 'card_declined', undone: true });
    assert.equal(s.stock.held, false);
  });
});
```

### plugins/orders/test/provider-events.test.ts

```ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { startAttempt } from '../src/attempt.ts';
import { onPaymentStatusChanged } from '../src/provider-events.ts';
import type { Ctx, Ports, Row } from '../src/types.ts';
import { createStub } from './support/stub-ctx.ts';

function ports(log: string[]): Ports {
  return {
    async placeOrder(ctx: Ctx, attempt: Row) {
      await ctx.sdk.data.update({
        table: 'checkout_attempts',
        id: attempt.id,
        patch: { state: 'placed', order_id: 'ord_1' },
        expected_version: attempt.version,
      });
      log.push('placed');
      return { order_id: 'ord_1' };
    },
    async finishPlaced() {},
    async paymentEvent(_ctx, input) {
      log.push(`event:${input.provider}:${input.provider_ref}:${input.status}`);
    },
  };
}

async function opened() {
  const s = createStub();
  await startAttempt(s.ctx, { attempt_id: 'att-1', cart_id: 'cart-1', payment: { provider: 'p' } });
  return s;
}

describe('onPaymentStatusChanged', () => {
  test('the first authorized event for an open session completes it', async () => {
    const s = await opened();
    s.provider.status = 'authorized';
    const log: string[] = [];
    const result = await onPaymentStatusChanged(s.ctx, ports(log), { session_id: 'ps_1', status: 'authorized' });
    assert.equal(result, 'attempt_completed');
    assert.deepEqual(log, ['placed']);
  });

  test('a repeated event changes nothing', async () => {
    const s = await opened();
    s.provider.status = 'authorized';
    const log: string[] = [];
    await onPaymentStatusChanged(s.ctx, ports(log), { session_id: 'ps_1', status: 'authorized' });
    const rowsBefore = JSON.stringify(s.table('checkout_attempts'));
    const callsBefore = s.calls.length;
    const again = await onPaymentStatusChanged(s.ctx, ports(log), { session_id: 'ps_1', status: 'authorized' });
    assert.equal(again, 'duplicate');
    assert.equal(JSON.stringify(s.table('checkout_attempts')), rowsBefore);
    assert.equal(s.calls.length, callsBefore);
    assert.deepEqual(log, ['placed']);
  });

  test('a first event for a placed order goes to the pending-order service with the provider from the attempt', async () => {
    const s = await opened();
    s.provider.status = 'authorized';
    const log: string[] = [];
    await onPaymentStatusChanged(s.ctx, ports(log), { session_id: 'ps_1', status: 'authorized' });
    const result = await onPaymentStatusChanged(s.ctx, ports(log), { session_id: 'ps_1', status: 'captured' });
    assert.equal(result, 'order_updated');
    assert.equal(log.at(-1), 'event:p:ps_1:captured');
  });

  test('an event for an unknown session is ignored and audited, except the created announcement', async () => {
    const s = createStub();
    const log: string[] = [];
    assert.equal(await onPaymentStatusChanged(s.ctx, ports(log), { session_id: 'nope', status: 'authorized' }), 'unknown_session');
    assert.equal(s.audits.length, 1);
    await onPaymentStatusChanged(s.ctx, ports(log), { session_id: 'nope', status: 'created' });
    assert.equal(s.audits.length, 1);
    assert.deepEqual(log, []);
  });

  test('a status that does not complete anything is claimed and ignored', async () => {
    const s = await opened();
    const log: string[] = [];
    assert.equal(await onPaymentStatusChanged(s.ctx, ports(log), { session_id: 'ps_1', status: 'declined' }), 'ignored');
    assert.deepEqual(log, []);
  });

  test('a malformed payload is refused', async () => {
    const s = createStub();
    await assert.rejects(onPaymentStatusChanged(s.ctx, ports([]), { session_id: 1, status: 'x' }), { code: 'bad_input' });
  });
});
```

## Docs section (prose for the executor, `docs/checkout-races.md`)

Add four short sections in plain second person: the attempt states and where each is entered; where the authorization is recorded (the row, before any later step) and why; automatic undo (void, otherwise capture then refund, one keyed ledger row per step, a failed step announces `payment.undo_failed` and the reconciliation job retries); how provider events are consumed once and what is lost on a failed apply. No plan numbers.

## Not verified / assumed

Not at HEAD (checked with `ls` and `git ls-files`: `plugins/orders` does not exist yet):

- `plugins/orders/*` entirely: `checkout.ts`, `payments.ts`, `tenders.ts`, the `checkout_attempts`, `orders` and `payments` tables, the ledger column names, and every added column listed above.
- `sdk.slots.call({ slot, handler, input, provider })`, `sdk.plugins.call({ plugin, service, input })` and `sdk.inbound.once({ event_id })`. The plans define them; the SDK surface at HEAD (`packages/plugin-sdk/src/surface.mjs`) lists none.
- Payment contract 0.2.0: createSession `client`, authorize `provider_payload`, status `pending`, error code `not_supported`. `payment.json` at HEAD is 0.1.0 and `error-codes.json` has no `not_supported`.
- Inventory services `reserve({ attempt_id, lines, kind })` (shape from the allocation plan), `extend_hold({ attempt_id, kind })` (from its plan), `release({ attempt_id })`, `commit`, and `hold_status({ attempt_id })` (invented here; the plan says "check that the reservations are still held" without naming a service). Whether `reserve` can run again for an attempt whose reservations were released by the sweep is not known.
- Cart service `snapshot` answer shape (`total`, `currency`, `lines`).
- The event `payment.undo_failed` in the manifest and the event catalog.
- The publishable policy kind and its manifest string. A route `policy` is a plain string matching `^(public|resource:operation)$` (`plugin-manifest.schema.json:602-605`), not an object, and every `resource:operation` needs a `policies` entry. `publishable` is not a valid value at HEAD.

Behavior choices the plan does not state, for the owner to confirm: a card decline from the browser ends the attempt and releases the hold, so a retry needs a new attempt; any other declined code leaves it open. The orders ledger gets rows with a null `order_id` for undo steps.

Not run: no test, typecheck, lint or `node --check` of any of this code.
