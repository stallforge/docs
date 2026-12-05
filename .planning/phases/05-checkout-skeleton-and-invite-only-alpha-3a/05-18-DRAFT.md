# Draft code for plan 18 (Razorpay reference payment plugin)

**Status: UNTESTED DRAFT.** Nothing here was run, type-checked or linted. The only check done is `node --check` on a scratch copy of the code blocks (syntax only). No network service was called. Razorpay API details come only from the researched facts in `05-RESEARCH.md` section 2 (each with its source URL in the table there). Anything the research did not state is marked `ASSUMED` in a code comment and listed at the end; the first task of the plan (verify the documentation) must settle those before the plugin is relied on.

Plan IDs, phase numbers and decision numbers appear only in this prose.

## Two findings that decide how the plugin is written

1. **The host refuses a JSON request body with a numeric `amount`.** `packages/runtime/src/host/network.mjs:113-122` parses every JSON-looking fetch body and runs `checkShape`, which refuses a number in a field named `amount` (`packages/plugin-sdk/src/shape.mjs:6-7`, `MONEY_NAME`; error `bad_input`, reason `money_not_string`). Razorpay documents `amount` as an integer in minor units (`https://razorpay.com/docs/api/orders/create.md`, `amount` integer, required). A JSON body `{"amount": 29900}` therefore cannot be sent through `sdk.network.fetch`. This draft sends form-encoded bodies (`amount=29900&currency=INR&receipt=...`), which are not JSON and skip the check. **That Razorpay accepts form-encoded request bodies is ASSUMED**: no fetched page states it. The first task must confirm it in the docs or the plan must stop at a checkpoint with these options: ask the owner to allow a host change (an explicit, narrow `body_encoding` option on `network.fetch` that skips the money rule for a declared field), or change the plugin to another transport. The encoding lives in one function (`formBody` in `src/razorpay.ts`) so the change is one place.
2. **Responses are read as text.** With `response: 'json'` the host applies the same rule to the answer and refuses a provider that sends `amount` as a number (`host/network.mjs:149-160`, and the message in `host-fake.mjs:305-307`: "read this answer with response \"text\" and convert it yourself"). Razorpay answers integers. The draft reads text, parses it once in `src/razorpay.ts`, validates the fields it needs and converts amounts to digit strings.

Other facts that shape the draft:

- A plugin scans as one file with no relative imports (`packages/plugin-sdk/src/scan.mjs:255`). The plan's multi-file `src/` needs the bundle build that `plugins/database-postgres/tools/build.mjs` does. Unit tests below import `../src/index.ts` and call handlers with a stand-in context, the style of `plugins/database-postgres/test/lifecycle.test.ts`. The single place that a real bundle load matters is the payment slot suite, see the end.
- `sdk.settings.get` cannot read secret settings (`host-fake.mjs:499-504`, `secret_not_readable`). `key_id` is a plain string setting and is readable; `key_secret`, `api_basic` and `webhook_secret` are secrets used only through placeholders and `crypto.hmac`.
- The only auth header is `Authorization: Basic {{secret.api_basic}}`. The host fills the placeholder (`host-fake.mjs:29`, `221`) and redacts secret values from the answer (`host-fake.mjs:287-297`). The plugin has no base64 helper in its allowed built-ins other than `node:buffer`; the owner stores the pre-encoded value (tool below).
- `crypto.hmac` accepts `data_base64`, so the webhook check signs the exact bytes the host received instead of a decoded string (`sdk.d.ts:71-73`).
- Webhook headers arrive lowercased (`host-contract.mjs` rule in `payment.json`): read `x-razorpay-signature` and `x-razorpay-event-id`.
- The shared payment slot suite at HEAD uses currency `USD` and a plain token (`packages/contracts/slot-shapes/payment.json`, cases). The plugin refuses anything but `INR`, so the unmodified suite cannot pass it. The slot-suite plan has to give the Razorpay run its own inputs (see the end).

## Design in one page

- Sessions table row per payment session. `order_ref` is the checkout attempt id (unique). A row is inserted with an empty provider order id before Razorpay is called, so two concurrent `createSession` calls for one attempt cannot both reach Razorpay; the loser answers `conflict`. After Razorpay answers, the row gets the provider order id.
- `receipt` equals the attempt id, no idempotency header (the research found none). Razorpay's duplicate-receipt rejection is the backstop.
- `authorize` never trusts the browser: it recomputes `HMAC-SHA256(stored_order_id + "|" + payment_id, key_secret)` as hex, compares in constant time through `crypto.compare`, then fetches the payment and checks order id, status, and records the amount and currency Razorpay reports. An amount that differs from the session is not hidden: `getStatus` reports the amount actually paid, so the orders convergence check sees the difference and undoes the payment.
- A bad signature or an order id mismatch answers `declined` with a code other than `card_declined` (`signature_mismatch`, `verification_failed`). The orders code treats only `card_declined` as final, so a forged callback cannot end a valid attempt.
- `voidPayment` answers `not_supported` and calls nothing; the orders undo then captures and refunds.
- Refund safety: a `refunds` row (unique `refund_key`) is written as `pending` before the call. A repeat of a `pending` key fetches the payment and compares `amount_refunded` with what it should be after this refund; it never sends a second refund when the first may have gone through.
- The webhook verifies, dedupes, updates the session and emits, with no provider call, so it answers well inside the five seconds Razorpay allows (research, "Webhook response timing").
- Ordering is not guaranteed (research, "Webhook ordering"): a rank table ignores a status that would move a session backwards. `declined` ranks with `pending`, below `authorized`, so a later successful retry still applies.

## Files

### plugins/payment-razorpay/plugin.json

```json
{
  "manifest_version": 0,
  "name": "payment-razorpay",
  "version": "0.1.0",
  "license": "Apache-2.0",
  "type": "payment",
  "sdk": "^0.4.0",
  "entry": "src/index.ts",
  "capabilities": ["data:own", "events:emit", "crypto:use", "network:fetch", "settings:read"],
  "network": { "domains": ["api.razorpay.com"] },
  "slots": [{ "slot": "payment", "mode": "multi" }],
  "settings": [
    { "key": "key_id", "type": "string", "label": "Razorpay key id", "required": true },
    { "key": "key_secret", "type": "secret", "label": "Razorpay key secret", "required": true },
    { "key": "api_basic", "type": "secret", "label": "Base64 of key id and key secret", "required": true },
    { "key": "webhook_secret", "type": "secret", "label": "Webhook secret", "required": true }
  ],
  "webhooks": [{ "name": "razorpay", "handler": "handleWebhook" }],
  "events": { "emits": ["payment.status_changed"] },
  "tables": [
    {
      "name": "sessions",
      "columns": [
        { "name": "session_id", "type": "text" },
        { "name": "order_ref", "type": "text" },
        { "name": "rzp_order_id", "type": "text" },
        { "name": "rzp_payment_id", "type": "text" },
        { "name": "status", "type": "text" },
        { "name": "amount", "type": "money" },
        { "name": "currency", "type": "text" },
        { "name": "paid_amount", "type": "money" },
        { "name": "paid_currency", "type": "text" },
        { "name": "captured", "type": "money" },
        { "name": "refunded", "type": "money" }
      ],
      "unique": [["session_id"], ["order_ref"]],
      "indexes": [{ "columns": ["rzp_order_id"] }]
    },
    {
      "name": "refunds",
      "columns": [
        { "name": "refund_key", "type": "text" },
        { "name": "session_id", "type": "text" },
        { "name": "amount", "type": "money" },
        { "name": "refunded_before", "type": "money" },
        { "name": "status", "type": "text" },
        { "name": "rzp_refund_id", "type": "text" }
      ],
      "unique": [["refund_key"]]
    },
    { "name": "webhook_events", "columns": [{ "name": "event_id", "type": "text" }], "unique": [["event_id"]] }
  ]
}
```

There is no timeout key in the manifest schema (`plugin-manifest.schema.json` top-level keys); the plan's "request timeout from the manifest" becomes the constant `TIMEOUT_MS` in `razorpay.ts`, within the host's 1 to 30000 ms limit.

### plugins/payment-razorpay/src/status.ts

```ts
// Maps Razorpay payment and event names to the payment contract statuses. Pure, no I/O.
// ASSUMED: the Razorpay payment status values (created, authorized, captured, refunded, failed). The researched
// facts name the order statuses and the webhook events, not the payment statuses; the docs check confirms them.
export type Status =
  | 'created'
  | 'requires_action'
  | 'pending'
  | 'authorized'
  | 'captured'
  | 'declined'
  | 'canceled'
  | 'refunded';

export function fromPayment(status: string): Status | null {
  switch (status) {
    case 'created':
      return 'pending';
    case 'authorized':
      return 'authorized';
    case 'captured':
      return 'captured';
    case 'refunded':
      return 'refunded';
    case 'failed':
      return 'declined';
    default:
      return null;
  }
}

// The five events named in the researched payload page.
export function fromEvent(event: string): Status | null {
  switch (event) {
    case 'payment.authorized':
      return 'authorized';
    case 'payment.captured':
    case 'order.paid':
      return 'captured';
    case 'payment.failed':
      return 'declined';
    case 'payment.pending':
      return 'pending';
    default:
      return null;
  }
}

// Webhooks are not ordered. A status that ranks lower than the stored one is ignored. `declined` ranks with
// `pending` so a later successful retry on the same order still applies.
const RANK: Record<string, number> = {
  created: 0,
  requires_action: 0,
  pending: 1,
  declined: 1,
  canceled: 1,
  authorized: 2,
  captured: 3,
  refunded: 4,
};
export const rank = (status: string): number => RANK[status] ?? -1;
export const isPaid = (status: string): boolean => status === 'authorized' || status === 'captured';
```

### plugins/payment-razorpay/src/razorpay.ts

```ts
// The only file that builds Razorpay requests and reads Razorpay answers.
// Auth header: the host fills the placeholder from the secret setting `api_basic`; the plugin never sees it.
// Never logs or returns a secret, a header or a signature. No SDK, no dependency: sdk.network.fetch only.
import type { Plain, Sdk } from '@stallforge/plugin-sdk';

export type Ctx = {
  sdk: {
    data: Pick<Sdk['data'], 'get' | 'list' | 'insert' | 'insert_if_absent' | 'update' | 'batch'>;
    events: Pick<Sdk['events'], 'emit'>;
    settings: Pick<Sdk['settings'], 'get'>;
    network: Pick<Sdk['network'], 'fetch'>;
    crypto: Pick<Sdk['crypto'], 'hmac' | 'compare' | 'random_bytes'>;
  };
};
export type Row = Awaited<ReturnType<Sdk['data']['get']>>;

const BASE = 'https://api.razorpay.com';
const TIMEOUT_MS = 10_000;
// ASSUMED: the receipt maximum is 40 characters. The docs check in the first task confirms or corrects it.
export const RECEIPT_MAX = 40;
export const MINOR = /^[1-9][0-9]{0,15}$/;

export const fail = (code: string, message: string): Error & { code: string } =>
  Object.assign(new Error(message), { code });

export function codeOf(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return 'internal_error';
}

type Rec = Record<string, unknown>;
export const text = (value: unknown): string => (typeof value === 'string' ? value : '');
export const str = (value: Plain | undefined): string => (typeof value === 'string' ? value : '');
export const col = (row: Row, key: string): string => text(row[key]);

// An amount read from a Razorpay answer: an integer number or a digit string, returned as a digit string.
export function minorOf(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  if (typeof value === 'string' && /^(0|[1-9][0-9]{0,15})$/.test(value)) return value;
  return '';
}

// Form encoding. `amount` is an integer in a JSON body, and the host refuses a number in a field named amount, so
// the request is sent as a form. ASSUMED: Razorpay accepts application/x-www-form-urlencoded. See the draft's
// first finding; this function is the single place to change.
export function formBody(fields: Record<string, string>): string {
  return new URLSearchParams(fields).toString();
}

export type Answer = { status: number; json: Rec | null };

function parse(textBody: string): Rec | null {
  if (textBody === '') return null;
  let value: unknown;
  try {
    value = JSON.parse(textBody);
  } catch {
    // A body that is not JSON is reported by the caller as an unusable answer; nothing is lost.
    return null;
  }
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null;
}

async function request(ctx: Ctx, method: 'GET' | 'POST', path: string, form?: Record<string, string>): Promise<Answer> {
  const headers: Record<string, string> = { Authorization: 'Basic {{secret.api_basic}}', Accept: 'application/json' };
  if (form !== undefined) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  const result = await ctx.sdk.network.fetch(`${BASE}${path}`, {
    method,
    headers,
    body: form === undefined ? undefined : formBody(form),
    timeout_ms: TIMEOUT_MS,
    response: 'text',
  });
  return { status: result.status, json: parse(result.body_text) };
}

// Maps an HTTP failure to a plain error. The Razorpay description is not copied into the message.
export function failure(answer: Answer): Error & { code: string } {
  if (answer.status === 401 || answer.status === 403) return fail('not_configured', 'razorpay refused the credentials');
  if (answer.status === 404) return fail('not_found', 'razorpay does not know this object');
  if (answer.status === 429 || answer.status >= 500) return fail('unavailable', 'razorpay is not available');
  return fail('bad_input', 'razorpay refused the request');
}

// ASSUMED: the error body is { error: { code, description } } and a repeated receipt is a 400 whose description
// names the receipt. The researched page only says a second create call with the same receipt "is rejected".
export function isDuplicateReceipt(answer: Answer): boolean {
  if (answer.status !== 400 || answer.json === null) return false;
  const error = answer.json.error;
  if (typeof error !== 'object' || error === null || !('description' in error)) return false;
  return /receipt/i.test(text(error.description));
}

export type RzpOrder = { id: string; amount: string; currency: string };
export type RzpPayment = {
  id: string;
  order_id: string;
  amount: string;
  currency: string;
  status: string;
  amount_refunded: string;
};

function readPayment(json: Rec | null): RzpPayment {
  const id = text(json?.id);
  const status = text(json?.status);
  const amount = minorOf(json?.amount);
  const currency = text(json?.currency);
  if (json === null || id === '' || status === '' || amount === '' || currency === '') {
    throw fail('unavailable', 'razorpay answered an unexpected payment');
  }
  return {
    id,
    order_id: text(json.order_id),
    amount,
    currency,
    status,
    // ASSUMED field name `amount_refunded` on the payment entity.
    amount_refunded: minorOf(json.amount_refunded) || '0',
  };
}

export async function createOrder(ctx: Ctx, input: { amount: string; currency: string; receipt: string }): Promise<RzpOrder> {
  // CITED: POST /v1/orders with amount, currency, receipt (https://razorpay.com/docs/api/orders/create.md).
  const answer = await request(ctx, 'POST', '/v1/orders', {
    amount: input.amount,
    currency: input.currency,
    receipt: input.receipt,
  });
  if (answer.status !== 200 || answer.json === null) {
    if (isDuplicateReceipt(answer)) throw fail('conflict', 'a payment order for this receipt already exists');
    throw failure(answer);
  }
  const id = text(answer.json.id);
  const amount = minorOf(answer.json.amount);
  if (id === '' || amount === '') throw fail('unavailable', 'razorpay answered an unexpected order');
  return { id, amount, currency: text(answer.json.currency) };
}

export async function fetchPayment(ctx: Ctx, paymentId: string): Promise<RzpPayment> {
  // ASSUMED: GET /v1/payments/{id} answers the payment entity. The plan's docs check confirms the shape.
  const answer = await request(ctx, 'GET', `/v1/payments/${encodeURIComponent(paymentId)}`);
  if (answer.status !== 200) throw failure(answer);
  return readPayment(answer.json);
}

export async function capturePayment(ctx: Ctx, paymentId: string, amount: string, currency: string): Promise<RzpPayment> {
  // CITED: POST /v1/payments/{id}/capture with amount (required) and currency (required); a payment not in the
  // authorized state answers 400 (https://razorpay.com/docs/api/payments/capture.md).
  const answer = await request(ctx, 'POST', `/v1/payments/${encodeURIComponent(paymentId)}/capture`, { amount, currency });
  if (answer.status !== 200) throw failure(answer);
  return readPayment(answer.json);
}

// ASSUMED, UNVERIFIED: the refund endpoint. Both candidate pages returned 404 in the research. This is the one
// function the refund checkpoint verifies: path, body fields, answer shape. Nothing else calls the refund API.
export async function refundRequest(ctx: Ctx, paymentId: string, amount: string): Promise<{ id: string }> {
  const answer = await request(ctx, 'POST', `/v1/payments/${encodeURIComponent(paymentId)}/refund`, { amount });
  if (answer.status !== 200 || answer.json === null) throw failure(answer);
  const id = text(answer.json.id);
  if (id === '') throw fail('unavailable', 'razorpay answered an unexpected refund');
  return { id };
}
```

### plugins/payment-razorpay/src/index.ts

```ts
import type { Handlers, Plain, PluginModule } from '@stallforge/plugin-sdk';
import {
  capturePayment,
  type Ctx,
  codeOf,
  col,
  createOrder,
  fail,
  fetchPayment,
  MINOR,
  RECEIPT_MAX,
  refundRequest,
  type Row,
  str,
} from './razorpay.ts';
import { fromPayment, isPaid, type Status } from './status.ts';
import { handleWebhook } from './webhook.ts';

export default {
  async activate() {},
  async dispose() {},
} satisfies PluginModule;

// ---- storage helpers ------------------------------------------------------------------------------------------------

async function loadSession(ctx: Ctx, sessionId: string): Promise<Row> {
  const page = await ctx.sdk.data.list({ table: 'sessions', where: { session_id: sessionId }, limit: 1 });
  const row = page.items[0];
  if (row === undefined) throw fail('not_found', `session ${sessionId} was not found`);
  return row;
}

// Writes a patch with the version guard and announces the status when it changed.
async function settle(ctx: Ctx, row: Row, patch: Record<string, string>): Promise<Row> {
  const next = await ctx.sdk.data.update({ table: 'sessions', id: row.id, patch, expected_version: row.version });
  if (patch.status !== undefined && patch.status !== col(row, 'status')) {
    await ctx.sdk.events.emit('payment.status_changed', { session_id: col(next, 'session_id'), status: patch.status });
  }
  return next;
}

const declined = (code: string) => ({ status: 'declined', code, redirect_url: null });

// ---- handlers -------------------------------------------------------------------------------------------------------

export const handlers: Handlers = {
  async createSession(input, ctx: Ctx) {
    const orderRef = str(input.order_id);
    const amount = str(input.amount);
    const currency = str(input.currency);
    if (orderRef === '' || orderRef.length > RECEIPT_MAX) throw fail('bad_input', 'order_id is empty or too long for a receipt');
    if (currency !== 'INR') throw fail('bad_input', 'this provider takes INR only');
    if (!MINOR.test(amount)) throw fail('bad_input', 'amount must be a positive string of paise');

    // The contract's test_mode input (ASSUMED, added by the payment contract change) decides which keys are allowed.
    const keyId = await ctx.sdk.settings.get('key_id');
    if (typeof keyId !== 'string' || keyId === '') throw fail('not_configured', 'key_id is not set');
    if (typeof input.test_mode !== 'boolean') throw fail('not_configured', 'the mode (test or live) was not stated');
    const keyIsTest = keyId.startsWith('rzp_test_');
    const keyIsLive = keyId.startsWith('rzp_live_');
    if (input.test_mode ? !keyIsTest : !keyIsLive) throw fail('not_configured', 'the key does not match the mode');

    const suffix = (await ctx.sdk.crypto.random_bytes({ length: 9 })).replace(/[^A-Za-z0-9]/g, 'x');
    // The row goes in before Razorpay is called. A concurrent call for the same attempt finds it and cannot create
    // a second provider order.
    const made = await ctx.sdk.data.insert_if_absent({
      table: 'sessions',
      key: ['order_ref'],
      row: {
        session_id: `ps_${suffix}`,
        order_ref: orderRef,
        rzp_order_id: '',
        rzp_payment_id: '',
        status: 'created',
        amount,
        currency,
        paid_amount: '0',
        paid_currency: '',
        captured: '0',
        refunded: '0',
      },
    });
    let row = made.row;
    if (col(row, 'amount') !== amount || col(row, 'currency') !== currency) {
      throw fail('conflict', 'this order was already opened with another amount');
    }
    if (col(row, 'rzp_order_id') === '') {
      const order = await createOrder(ctx, { amount, currency, receipt: orderRef });
      row = await ctx.sdk.data.update({
        table: 'sessions',
        id: row.id,
        patch: { rzp_order_id: order.id },
        expected_version: row.version,
      });
      await ctx.sdk.events.emit('payment.status_changed', { session_id: col(row, 'session_id'), status: 'created' });
    }
    // Public values only: the key id, the provider order id, the amount and the currency.
    return {
      session_id: col(row, 'session_id'),
      status: 'created',
      client: { key_id: keyId, order_id: col(row, 'rzp_order_id'), amount, currency },
    };
  },

  async authorize(input, ctx: Ctx) {
    const row = await loadSession(ctx, str(input.session_id));
    if (isPaid(col(row, 'status')) && col(row, 'rzp_payment_id') !== '') {
      return { status: col(row, 'status'), code: null, redirect_url: null }; // a repeat answers the stored result
    }
    const payload = input.provider_payload;
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
      throw fail('bad_input', 'provider_payload is required');
    }
    const paymentId = str(payload.razorpay_payment_id);
    const signature = str(payload.razorpay_signature);
    if (!/^[A-Za-z0-9_]{1,100}$/.test(paymentId) || !/^[A-Za-z0-9]{1,200}$/.test(signature)) {
      throw fail('bad_input', 'provider_payload has a missing or malformed value');
    }

    // The signature covers the order id this server stored, never the one in the browser's payload.
    const expected = await ctx.sdk.crypto.hmac({
      secret: 'key_secret',
      data_text: `${col(row, 'rzp_order_id')}|${paymentId}`,
      encoding: 'hex',
    });
    if (!(await ctx.sdk.crypto.compare({ a: expected, b: signature }))) return declined('signature_mismatch');

    const payment = await fetchPayment(ctx, paymentId); // one fetch, never retried by the plugin
    if (payment.order_id !== col(row, 'rzp_order_id')) return declined('verification_failed');
    const status: Status | null = fromPayment(payment.status);
    if (status === 'authorized' || status === 'captured') {
      // The amount Razorpay reports is stored as paid_amount even when it differs from the session. getStatus
      // reports it, so the checkout's amount check sees a difference and undoes the payment.
      await settle(ctx, row, {
        status,
        rzp_payment_id: payment.id,
        paid_amount: payment.amount,
        paid_currency: payment.currency,
        captured: status === 'captured' ? payment.amount : '0',
      });
      return { status, code: null, redirect_url: null };
    }
    if (status === 'declined') {
      await settle(ctx, row, { status: 'declined' });
      return declined('card_declined');
    }
    return { status: 'pending', code: null, redirect_url: null };
  },

  async completeAction(input, ctx: Ctx) {
    const row = await loadSession(ctx, str(input.session_id));
    const paymentId = col(row, 'rzp_payment_id');
    if (paymentId === '') return { status: col(row, 'status') };
    const payment = await fetchPayment(ctx, paymentId); // one refresh, as the plan says
    const status = fromPayment(payment.status);
    if (status === null || status === col(row, 'status')) return { status: col(row, 'status') };
    await settle(ctx, row, {
      status,
      paid_amount: payment.amount,
      paid_currency: payment.currency,
      captured: status === 'captured' ? payment.amount : col(row, 'captured'),
    });
    return { status };
  },

  async capture(input, ctx: Ctx) {
    const row = await loadSession(ctx, str(input.session_id));
    if (col(row, 'status') === 'captured') return { status: 'captured', captured: col(row, 'captured') };
    if (col(row, 'status') !== 'authorized') throw fail('bad_input', 'only an authorized payment can be captured');
    const paid = col(row, 'paid_amount');
    // Capture must equal the authorized amount (researched capture page). Partial capture is not offered.
    if (input.amount !== undefined && input.amount !== paid) throw fail('bad_input', 'capture must equal the authorized amount');
    try {
      await capturePayment(ctx, col(row, 'rzp_payment_id'), paid, col(row, 'paid_currency'));
    } catch (error) {
      if (codeOf(error) !== 'bad_input') throw error;
      // Razorpay answers 400 when the payment is no longer in the authorized state, for example when it was
      // captured automatically. Read the payment and settle to what it says; anything else is a real refusal.
      const payment = await fetchPayment(ctx, col(row, 'rzp_payment_id'));
      if (payment.status !== 'captured') throw error;
    }
    await settle(ctx, row, { status: 'captured', captured: paid });
    return { status: 'captured', captured: paid };
  },

  async voidPayment(input, ctx: Ctx) {
    await loadSession(ctx, str(input.session_id)); // an unknown session is still not_found
    // No void endpoint was found in the researched pages. The checkout's undo then captures and refunds.
    throw fail('not_supported', 'this provider cannot void a payment');
  },

  async refund(input, ctx: Ctx) {
    const row = await loadSession(ctx, str(input.session_id));
    const amount = str(input.amount);
    const key = str(input.refund_key);
    if (!MINOR.test(amount) || key === '') throw fail('bad_input', 'amount and refund_key are required');
    const captured = BigInt(col(row, 'captured') || '0');
    const refundedSoFar = BigInt(col(row, 'refunded') || '0');

    const made = await ctx.sdk.data.insert_if_absent({
      table: 'refunds',
      key: ['refund_key'],
      row: {
        refund_key: key,
        session_id: col(row, 'session_id'),
        amount,
        refunded_before: col(row, 'refunded') || '0',
        status: 'pending',
        rzp_refund_id: '',
      },
    });
    const ledger = made.row;
    if (col(ledger, 'status') === 'done') {
      return { status: col(row, 'status'), refunded: col(ledger, 'amount') }; // the first result, no second call
    }
    if (made.inserted && BigInt(amount) > captured - refundedSoFar) {
      await ctx.sdk.data.delete({ table: 'refunds', id: ledger.id });
      throw fail('refund_rejected', 'the refund is more than the captured amount still held');
    }
    if (col(row, 'status') !== 'captured' && col(row, 'status') !== 'refunded') {
      if (made.inserted) await ctx.sdk.data.delete({ table: 'refunds', id: ledger.id });
      throw fail('refund_rejected', 'only a captured payment can be refunded');
    }

    const paymentId = col(row, 'rzp_payment_id');
    let refundId = col(ledger, 'rzp_refund_id');
    if (!made.inserted) {
      // A pending row means an earlier call may or may not have reached Razorpay. Never send a second refund when the
      // first may have gone through: compare what Razorpay says was refunded with what this refund should add.
      const payment = await fetchPayment(ctx, paymentId);
      const expectedTotal = BigInt(col(ledger, 'refunded_before') || '0') + BigInt(col(ledger, 'amount'));
      if (BigInt(payment.amount_refunded) >= expectedTotal) refundId = 'confirmed-by-payment';
    }
    if (refundId === '') refundId = (await refundRequest(ctx, paymentId, amount)).id;

    await ctx.sdk.data.update({
      table: 'refunds',
      id: ledger.id,
      patch: { status: 'done', rzp_refund_id: refundId },
      expected_version: ledger.version,
    });
    const total = BigInt(col(ledger, 'refunded_before') || '0') + BigInt(amount);
    const fully = total >= captured;
    await settle(ctx, row, { status: fully ? 'refunded' : col(row, 'status'), refunded: total.toString() });
    return { status: fully ? 'refunded' : col(row, 'status'), refunded: amount };
  },

  async getStatus(input, ctx: Ctx) {
    const row = await loadSession(ctx, str(input.session_id));
    const paid = col(row, 'paid_amount');
    return {
      session_id: col(row, 'session_id'),
      order_id: col(row, 'order_ref'),
      status: col(row, 'status'),
      // The amount Razorpay says was paid, once a payment is known, so a difference from the session is visible.
      amount: paid !== '' && paid !== '0' ? paid : col(row, 'amount'),
      currency: col(row, 'paid_currency') || col(row, 'currency'),
      captured: col(row, 'captured') || '0',
    } satisfies Record<string, Plain>;
  },

  handleWebhook,
};
```

Executor notes: `refund` deletes its pending row when it refuses before any provider call; that is the only delete. `data.delete` needs no capability beyond `data:own`. The refund path is complete only after the plan's refund checkpoint confirms `refundRequest`.

### plugins/payment-razorpay/src/webhook.ts

```ts
// The signed webhook. Verify first over the raw bytes, then dedupe and apply in one batch, then announce.
// No provider call here: the answer must come back well inside the time Razorpay allows.
import type { Plain } from '@stallforge/plugin-sdk';
import { type Ctx, codeOf, col, fail, minorOf, str, text } from './razorpay.ts';
import { fromEvent, rank } from './status.ts';

type Rec = Record<string, unknown>;
const reply = (status: number, body: Record<string, Plain>) => ({ status, body_text: JSON.stringify(body) });

function rec(value: unknown): Rec | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null;
}

type WebhookInput = { headers?: Plain; body_text?: Plain; body_base64?: Plain };

export async function handleWebhook(input: WebhookInput, ctx: Ctx) {
  const headers = rec(input.headers) ?? {};
  const signature = text(headers['x-razorpay-signature']);
  const base64 = str(input.body_base64);
  if (signature === '' || base64 === '') return reply(400, { error: 'missing_signature' });

  // Hex HMAC-SHA256 of the raw body with the webhook secret (researched validate page). The bytes are signed as
  // received; the body is not parsed or re-serialized before this check.
  const expected = await ctx.sdk.crypto.hmac({ secret: 'webhook_secret', data_base64: base64, encoding: 'hex' });
  if (!(await ctx.sdk.crypto.compare({ a: expected, b: signature }))) return reply(400, { error: 'bad_signature' });

  const eventId = text(headers['x-razorpay-event-id']);
  if (eventId === '') return reply(400, { error: 'missing_event_id' });

  let event: Rec | null;
  try {
    event = rec(JSON.parse(str(input.body_text)));
  } catch {
    // The signature was valid but the body is not JSON. Answer 400; Razorpay's retry cannot fix a malformed body.
    return reply(400, { error: 'bad_json' });
  }
  if (event === null) return reply(400, { error: 'bad_event' });

  const status = fromEvent(text(event.event));
  if (status === null) return reply(200, { ignored: true }); // an event type this plugin does not map

  // ASSUMED payload shape: payload.payment.entity and payload.order.entity (the researched payload page lists the
  // event names; the entity layout comes from the recorded shapes the first task writes).
  const payload = rec(event.payload);
  const payment = rec(rec(payload?.payment)?.entity);
  const order = rec(rec(payload?.order)?.entity);
  const orderId = text(payment?.order_id) || text(order?.id);
  if (orderId === '') return reply(200, { ignored: true });

  for (let round = 0; round < 3; round += 1) {
    const page = await ctx.sdk.data.list({ table: 'sessions', where: { rzp_order_id: orderId }, limit: 1 });
    const row = page.items[0];
    if (row === undefined) return reply(200, { ignored: true }); // an unknown order is not an error

    const current = col(row, 'status');
    const moves = rank(status) > rank(current);
    const patch: Record<string, string> = { status };
    const paymentId = text(payment?.id);
    if (paymentId !== '' && (status === 'authorized' || status === 'captured')) {
      patch.rzp_payment_id = paymentId;
      const amount = minorOf(payment?.amount);
      if (amount !== '') patch.paid_amount = amount;
      const currency = text(payment?.currency);
      if (currency !== '') patch.paid_currency = currency;
      if (status === 'captured' && amount !== '') patch.captured = amount;
    }

    const operations: Array<
      | { op: 'insert'; table: string; row: Record<string, string> }
      | { op: 'update'; table: string; id: string; patch: Record<string, string>; expected_version: number }
    > = [{ op: 'insert', table: 'webhook_events', row: { event_id: eventId } }];
    if (moves) operations.push({ op: 'update', table: 'sessions', id: row.id, patch, expected_version: row.version });

    try {
      // The duplicate check and the status change are one batch.
      await ctx.sdk.data.batch({
        preconditions: [{ kind: 'row_absent', table: 'webhook_events', key: { event_id: eventId } }],
        operations,
      });
    } catch (error) {
      const code = codeOf(error);
      if (code === 'precondition_failed') return reply(200, { duplicate: true });
      if (code === 'version_conflict') continue;
      throw error;
    }
    if (moves) {
      await ctx.sdk.events.emit('payment.status_changed', { session_id: col(row, 'session_id'), status });
    }
    return reply(200, { duplicate: false, changed: moves });
  }
  throw fail('conflict', 'the session kept changing');
}
```

(The `status` from a webhook that carries a payment id different from the stored one is applied too: a UPI retry creates a new payment on the same order, and `rzp_payment_id` follows the paid one. A `payment.failed` after `authorized` is ignored by rank.)

### plugins/payment-razorpay/test/fixtures/razorpay-shapes.json

Written by hand. These shapes come from memory of the public API, not from the researched pages, so every key here is ASSUMED until the first task rewrites this file from the fetched documentation. All identifiers are obviously fake.

```json
{
  "order": {
    "id": "order_fakeAAAA0001",
    "entity": "order",
    "amount": 29900,
    "amount_paid": 0,
    "amount_due": 29900,
    "currency": "INR",
    "receipt": "attempt-1",
    "status": "created",
    "attempts": 0
  },
  "payment_created": {
    "id": "pay_fakeBBBB0001",
    "entity": "payment",
    "amount": 29900,
    "currency": "INR",
    "status": "created",
    "order_id": "order_fakeAAAA0001",
    "captured": false,
    "amount_refunded": 0
  },
  "payment_authorized": {
    "id": "pay_fakeBBBB0001",
    "entity": "payment",
    "amount": 29900,
    "currency": "INR",
    "status": "authorized",
    "order_id": "order_fakeAAAA0001",
    "captured": false,
    "amount_refunded": 0
  },
  "payment_captured": {
    "id": "pay_fakeBBBB0001",
    "entity": "payment",
    "amount": 29900,
    "currency": "INR",
    "status": "captured",
    "order_id": "order_fakeAAAA0001",
    "captured": true,
    "amount_refunded": 0
  },
  "payment_failed": {
    "id": "pay_fakeBBBB0001",
    "entity": "payment",
    "amount": 29900,
    "currency": "INR",
    "status": "failed",
    "order_id": "order_fakeAAAA0001",
    "captured": false,
    "amount_refunded": 0
  },
  "refund": { "id": "rfnd_fakeCCCC0001", "entity": "refund", "amount": 29900, "payment_id": "pay_fakeBBBB0001", "status": "processed" },
  "error_duplicate_receipt": { "error": { "code": "BAD_REQUEST_ERROR", "description": "Order receipt should be unique." } },
  "error_not_authorized_state": { "error": { "code": "BAD_REQUEST_ERROR", "description": "Payment is not in authorized state." } },
  "webhook_payment_authorized": {
    "entity": "event",
    "event": "payment.authorized",
    "payload": { "payment": { "entity": { "id": "pay_fakeBBBB0001", "order_id": "order_fakeAAAA0001", "amount": 29900, "currency": "INR", "status": "authorized" } } }
  }
}
```

### plugins/payment-razorpay/test/support/stub-ctx.ts

A stand-in context with real HMAC and comparison, a scripted network that fails the test on any unexpected call, and the host's money rule on JSON request bodies, so a plugin that sends a numeric `amount` as JSON fails here the way it fails in the host.

```ts
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Ctx, Row } from '../../src/razorpay.ts';

export const FAKE = {
  keyId: 'rzp_test_fakekeyid0001',
  keySecret: 'fake-key-secret-for-tests-only',
  webhookSecret: 'fake-webhook-secret-for-tests-only',
  apiBasic: 'ZmFrZS1rZXk6ZmFrZS1zZWNyZXQ=',
};

type Reply = { status: number; body: unknown };
type Route = { method: string; path: RegExp; reply: (request: Request) => Reply | Promise<Reply> };
export type Request = { method: string; path: string; headers: Record<string, string>; body: string | undefined; form: Record<string, string> };

const err = (code: string, message: string) => Object.assign(new Error(message), { code });
const UNIQUE: Record<string, string[]> = { sessions: ['session_id', 'order_ref'], refunds: ['refund_key'], webhook_events: ['event_id'] };

export function createStub(settings: Record<string, string> = { key_id: FAKE.keyId }) {
  const tables = new Map<string, Row[]>();
  const emitted: Array<{ name: string; payload: unknown }> = [];
  const calls: Request[] = [];
  const routes: Route[] = [];
  const secrets: Record<string, string> = {
    key_secret: FAKE.keySecret,
    webhook_secret: FAKE.webhookSecret,
    api_basic: FAKE.apiBasic,
  };
  let counter = 0;
  const table = (name: string): Row[] => {
    let list = tables.get(name);
    if (list === undefined) {
      list = [];
      tables.set(name, list);
    }
    return list;
  };
  const now = () => new Date('2030-01-01T00:00:00.000Z').toISOString();
  const matches = (row: Row, where: Record<string, unknown>) => Object.entries(where).every(([k, v]) => row[k] === v);
  const insertRow = (name: string, values: Record<string, unknown>): Row => {
    for (const column of UNIQUE[name] ?? []) {
      if (table(name).some((row) => row[column] === values[column])) throw err('conflict', `${name}.${column} exists`);
    }
    counter += 1;
    const row = { id: `row-${counter}`, version: 1, created_at: now(), updated_at: now(), ...values } as Row;
    table(name).push(row);
    return row;
  };
  const updateRow = (name: string, id: string, patch: Record<string, unknown>, expected: number): Row => {
    const row = table(name).find((item) => item.id === id);
    if (row === undefined) throw err('not_found', 'row');
    if (row.version !== expected) throw err('version_conflict', 'stale');
    Object.assign(row, patch, { version: row.version + 1 });
    return row;
  };

  // The host refuses a number in a money-named field of a JSON request body (packages/plugin-sdk/src/shape.mjs).
  function checkMoneyRule(body: string | undefined) {
    if (body === undefined) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return; // not JSON: the host does not check it
    }
    const walk = (value: unknown): void => {
      if (typeof value !== 'object' || value === null) return;
      for (const [key, item] of Object.entries(value)) {
        if (/(^|_)(amount|price|total|tax|captured|refunded)$/.test(key) && typeof item === 'number') {
          throw err('bad_input', `${key}: money must be a string of integer minor units, not a number`);
        }
        walk(item);
      }
    };
    walk(parsed);
  }

  const ctx: Ctx = {
    sdk: {
      data: {
        async get({ table: name, id }) {
          const row = table(name).find((item) => item.id === id);
          if (row === undefined) throw err('not_found', 'row');
          return structuredClone(row);
        },
        async list({ table: name, where = {}, limit = 100 }) {
          return { items: structuredClone(table(name).filter((row) => matches(row, where)).slice(0, limit)), next_cursor: null };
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
              if (check.kind === 'row_absent' && table(check.table).some((item) => matches(item, check.key))) {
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
      },
      events: {
        async emit(name, payload) {
          emitted.push({ name, payload });
          return { delivered: 0 };
        },
      },
      settings: {
        async get(key) {
          if (key in secrets) throw err('secret_not_readable', 'a secret setting cannot be read');
          return settings[key] ?? null;
        },
      },
      network: {
        async fetch(url, init = {}) {
          const target = new URL(url);
          if (target.hostname !== 'api.razorpay.com') throw err('network_domain_denied', 'domain is not declared');
          checkMoneyRule(init.body);
          const request: Request = {
            method: init.method ?? 'GET',
            path: target.pathname,
            headers: { ...(init.headers ?? {}) },
            body: init.body,
            form: init.body === undefined ? {} : Object.fromEntries(new URLSearchParams(init.body)),
          };
          calls.push(request);
          const route = routes.find((item) => item.method === request.method && item.path.test(request.path));
          if (route === undefined) throw new Error(`unexpected network call ${request.method} ${request.path}`);
          const answer = await route.reply(request);
          return { status: answer.status, headers: {}, body_text: JSON.stringify(answer.body) };
        },
      },
      crypto: {
        async hmac(input) {
          const key = secrets[input.secret];
          if (key === undefined) throw err('secret_not_set', 'the secret setting has no value');
          const data = input.data_base64 !== undefined ? Buffer.from(input.data_base64, 'base64') : Buffer.from(input.data_text ?? '', 'utf8');
          return createHmac('sha256', key).update(data).digest(input.encoding ?? 'hex');
        },
        async compare({ a, b }) {
          const ha = createHmac('sha256', 'cmp').update(a).digest();
          const hb = createHmac('sha256', 'cmp').update(b).digest();
          return timingSafeEqual(ha, hb);
        },
        async random_bytes({ length }) {
          return randomBytes(length).toString('base64');
        },
      },
    },
  };

  // A second route for the same method and path replaces the first, so a test can change an answer midway.
  const on = (method: string, path: RegExp, answer: Route['reply']) => {
    const at = routes.findIndex((item) => item.method === method && item.path.source === path.source);
    if (at !== -1) routes.splice(at, 1);
    routes.push({ method, path, reply: answer });
  };
  const callsTo = (method: string, path: RegExp) => calls.filter((c) => c.method === method && path.test(c.path));
  // Everything the plugin stored, emitted or sent, for the secret scan.
  const everything = () => JSON.stringify({ tables: [...tables.entries()], emitted, sent: calls });
  return { ctx, table, emitted, calls, on, callsTo, everything };
}

export const sign = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');
```

### plugins/payment-razorpay/test/razorpay.test.ts

```ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { handlers } from '../src/index.ts';
import shapes from './fixtures/razorpay-shapes.json' with { type: 'json' };
import { createStub, FAKE, sign } from './support/stub-ctx.ts';

const ORDER_PATH = /^\/v1\/orders$/;
const PAYMENT_PATH = /^\/v1\/payments\/pay_fakeBBBB0001$/;
const CAPTURE_PATH = /^\/v1\/payments\/pay_fakeBBBB0001\/capture$/;
const REFUND_PATH = /^\/v1\/payments\/pay_fakeBBBB0001\/refund$/;

const session = { order_id: 'attempt-1', amount: '29900', currency: 'INR', capture_method: 'automatic', test_mode: true };
type Stub = ReturnType<typeof createStub>;
const call = (name: string, input: Record<string, unknown>, s: Stub) => (handlers[name] as any)(input, s.ctx);

async function opened(s: Stub) {
  s.on('POST', ORDER_PATH, () => ({ status: 200, body: shapes.order }));
  return call('createSession', session, s);
}
const payload = (orderId = 'order_fakeAAAA0001') => ({
  razorpay_payment_id: 'pay_fakeBBBB0001',
  razorpay_order_id: orderId,
  razorpay_signature: sign(FAKE.keySecret, `${orderId}|pay_fakeBBBB0001`),
});

describe('createSession', () => {
  test('refuses an order id longer than the receipt maximum', async () => {
    const s = createStub();
    await assert.rejects(call('createSession', { ...session, order_id: 'x'.repeat(41) }, s), { code: 'bad_input' });
    assert.equal(s.calls.length, 0);
  });

  test('refuses a currency other than INR', async () => {
    const s = createStub();
    await assert.rejects(call('createSession', { ...session, currency: 'USD' }, s), { code: 'bad_input' });
  });

  test('refuses test mode with a live key and live mode with a test key', async () => {
    const live = createStub({ key_id: 'rzp_live_fakekeyid0001' });
    await assert.rejects(call('createSession', session, live), { code: 'not_configured' });
    const test_ = createStub();
    await assert.rejects(call('createSession', { ...session, test_mode: false }, test_), { code: 'not_configured' });
    await assert.rejects(call('createSession', { ...session, test_mode: undefined }, test_), { code: 'not_configured' });
  });

  test('creates the order with the amount in paise and the receipt equal to the attempt id, sent as a form', async () => {
    const s = createStub();
    const made = await opened(s);
    const sent = s.callsTo('POST', ORDER_PATH)[0];
    assert.deepEqual(sent?.form, { amount: '29900', currency: 'INR', receipt: 'attempt-1' });
    assert.equal(sent?.headers['Content-Type'], 'application/x-www-form-urlencoded');
    assert.equal(sent?.headers.Authorization, 'Basic {{secret.api_basic}}', 'the placeholder, never the secret');
    assert.deepEqual(made.client, { key_id: FAKE.keyId, order_id: 'order_fakeAAAA0001', amount: '29900', currency: 'INR' });
    assert.equal(s.table('sessions')[0]?.rzp_order_id, 'order_fakeAAAA0001');
  });

  test('a repeated createSession returns the stored session and makes no second Razorpay call', async () => {
    const s = createStub();
    const first = await opened(s);
    const second = await call('createSession', session, s);
    assert.equal(second.session_id, first.session_id);
    assert.equal(s.callsTo('POST', ORDER_PATH).length, 1);
  });

  test('a duplicate-receipt answer for a session that has no provider order yet is a conflict, not a second order', async () => {
    const s = createStub();
    s.on('POST', ORDER_PATH, () => ({ status: 400, body: shapes.error_duplicate_receipt }));
    await assert.rejects(call('createSession', session, s), { code: 'conflict' });
  });
});

describe('authorize', () => {
  test('verifies the signature with the stored order id, fetches the payment and stores the authorization', async () => {
    const s = createStub();
    const made = await opened(s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_authorized }));
    const result = await call('authorize', { session_id: made.session_id, provider_payload: payload() }, s);
    assert.deepEqual(result, { status: 'authorized', code: null, redirect_url: null });
    const row = s.table('sessions')[0];
    assert.equal(row?.status, 'authorized');
    assert.equal(row?.rzp_payment_id, 'pay_fakeBBBB0001');
    assert.equal(row?.paid_amount, '29900');
    assert.deepEqual(s.emitted.at(-1), { name: 'payment.status_changed', payload: { session_id: made.session_id, status: 'authorized' } });
  });

  test('a repeat answers the stored result without another fetch', async () => {
    const s = createStub();
    const made = await opened(s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_authorized }));
    await call('authorize', { session_id: made.session_id, provider_payload: payload() }, s);
    await call('authorize', { session_id: made.session_id, provider_payload: payload() }, s);
    assert.equal(s.callsTo('GET', PAYMENT_PATH).length, 1);
  });

  test('a signature built with the order id from the payload instead of the stored one is declined and nothing is fetched', async () => {
    const s = createStub();
    const made = await opened(s);
    const forged = payload('order_attackerZZZZ');
    const result = await call('authorize', { session_id: made.session_id, provider_payload: forged }, s);
    assert.deepEqual(result, { status: 'declined', code: 'signature_mismatch', redirect_url: null });
    assert.equal(s.callsTo('GET', PAYMENT_PATH).length, 0);
    assert.equal(s.table('sessions')[0]?.status, 'created');
  });

  test('a payment that belongs to another order is declined', async () => {
    const s = createStub();
    const made = await opened(s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: { ...shapes.payment_authorized, order_id: 'order_otherYYYY0002' } }));
    const result = await call('authorize', { session_id: made.session_id, provider_payload: payload() }, s);
    assert.equal(result.code, 'verification_failed');
    assert.equal(s.table('sessions')[0]?.status, 'created');
  });

  test('a failed payment is a card decline and a created payment is pending', async () => {
    const s = createStub();
    const made = await opened(s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_created }));
    assert.equal((await call('authorize', { session_id: made.session_id, provider_payload: payload() }, s)).status, 'pending');
    const t = createStub();
    const madeT = await opened(t);
    t.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_failed }));
    const declined = await call('authorize', { session_id: madeT.session_id, provider_payload: payload() }, t);
    assert.deepEqual(declined, { status: 'declined', code: 'card_declined', redirect_url: null });
  });

  test('an amount that differs from the session is reported by getStatus, not hidden', async () => {
    const s = createStub();
    const made = await opened(s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: { ...shapes.payment_authorized, amount: 100 } }));
    await call('authorize', { session_id: made.session_id, provider_payload: payload() }, s);
    const status = await call('getStatus', { session_id: made.session_id }, s);
    assert.equal(status.amount, '100');
  });

  test('a missing or malformed payload is bad_input', async () => {
    const s = createStub();
    const made = await opened(s);
    await assert.rejects(call('authorize', { session_id: made.session_id }, s), { code: 'bad_input' });
    await assert.rejects(call('authorize', { session_id: made.session_id, provider_payload: { razorpay_payment_id: 'x y' } }, s), {
      code: 'bad_input',
    });
  });

  test('an unknown session is not_found', async () => {
    const s = createStub();
    await assert.rejects(call('authorize', { session_id: 'nope', provider_payload: payload() }, s), { code: 'not_found' });
  });
});

describe('capture, void, refund', () => {
  async function authorized(s: Stub) {
    const made = await opened(s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_authorized }));
    await call('authorize', { session_id: made.session_id, provider_payload: payload() }, s);
    return made.session_id as string;
  }

  test('capture sends the full authorized amount and a repeat returns the stored result', async () => {
    const s = createStub();
    const id = await authorized(s);
    s.on('POST', CAPTURE_PATH, () => ({ status: 200, body: shapes.payment_captured }));
    const first = await call('capture', { session_id: id }, s);
    assert.deepEqual(first, { status: 'captured', captured: '29900' });
    assert.deepEqual(s.callsTo('POST', CAPTURE_PATH)[0]?.form, { amount: '29900', currency: 'INR' });
    assert.deepEqual(await call('capture', { session_id: id }, s), first);
    assert.equal(s.callsTo('POST', CAPTURE_PATH).length, 1);
  });

  test('a partial capture is bad_input and calls nothing', async () => {
    const s = createStub();
    const id = await authorized(s);
    await assert.rejects(call('capture', { session_id: id, amount: '100' }, s), { code: 'bad_input' });
    assert.equal(s.callsTo('POST', CAPTURE_PATH).length, 0);
  });

  test('a capture of a payment that Razorpay already captured settles to captured', async () => {
    const s = createStub();
    const id = await authorized(s);
    s.on('POST', CAPTURE_PATH, () => ({ status: 400, body: shapes.error_not_authorized_state }));
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_captured }));
    const result = await call('capture', { session_id: id }, s);
    assert.equal(result.status, 'captured');
  });

  test('voidPayment fails not_supported and calls nothing', async () => {
    const s = createStub();
    const id = await authorized(s);
    const before = s.calls.length;
    await assert.rejects(call('voidPayment', { session_id: id }, s), { code: 'not_supported' });
    assert.equal(s.calls.length, before);
  });

  test('refund sends the amount, stores the key, and a repeat of the key makes no second call', async () => {
    const s = createStub();
    const id = await authorized(s);
    s.on('POST', CAPTURE_PATH, () => ({ status: 200, body: shapes.payment_captured }));
    await call('capture', { session_id: id }, s);
    s.on('POST', REFUND_PATH, () => ({ status: 200, body: shapes.refund }));
    const first = await call('refund', { session_id: id, amount: '29900', refund_key: 'undo-refund:attempt-1' }, s);
    assert.deepEqual(first, { status: 'refunded', refunded: '29900' });
    assert.deepEqual(s.callsTo('POST', REFUND_PATH)[0]?.form, { amount: '29900' });
    const again = await call('refund', { session_id: id, amount: '29900', refund_key: 'undo-refund:attempt-1' }, s);
    assert.equal(again.refunded, '29900');
    assert.equal(s.callsTo('POST', REFUND_PATH).length, 1);
  });

  test('a refund above what is still held is refund_rejected and leaves no row behind', async () => {
    const s = createStub();
    const id = await authorized(s);
    s.on('POST', CAPTURE_PATH, () => ({ status: 200, body: shapes.payment_captured }));
    await call('capture', { session_id: id }, s);
    await assert.rejects(call('refund', { session_id: id, amount: '29901', refund_key: 'k1' }, s), { code: 'refund_rejected' });
    assert.equal(s.table('refunds').length, 0);
    assert.equal(s.callsTo('POST', REFUND_PATH).length, 0);
  });

  test('a refund of an uncaptured payment is refund_rejected', async () => {
    const s = createStub();
    const id = await authorized(s);
    await assert.rejects(call('refund', { session_id: id, amount: '100', refund_key: 'k2' }, s), { code: 'refund_rejected' });
  });

  test('a pending refund key whose refund already went through is confirmed by the payment and not sent again', async () => {
    const s = createStub();
    const id = await authorized(s);
    s.on('POST', CAPTURE_PATH, () => ({ status: 200, body: shapes.payment_captured }));
    await call('capture', { session_id: id }, s);
    // The first refund call reached Razorpay but the process stopped before the row was finished.
    await s.ctx.sdk.data.insert({
      table: 'refunds',
      row: { refund_key: 'k3', session_id: id, amount: '29900', refunded_before: '0', status: 'pending', rzp_refund_id: '' },
    });
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: { ...shapes.payment_captured, amount_refunded: 29900 } }));
    const result = await call('refund', { session_id: id, amount: '29900', refund_key: 'k3' }, s);
    assert.equal(result.refunded, '29900');
    assert.equal(s.callsTo('POST', REFUND_PATH).length, 0);
  });
});

describe('getStatus and completeAction', () => {
  test('getStatus returns the stored record and completeAction refreshes it with one fetch', async () => {
    const s = createStub();
    const made = await opened(s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_authorized }));
    await call('authorize', { session_id: made.session_id, provider_payload: payload() }, s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_captured }));
    const refreshed = await call('completeAction', { session_id: made.session_id }, s);
    assert.equal(refreshed.status, 'captured');
    const stored = await call('getStatus', { session_id: made.session_id }, s);
    assert.equal(stored.order_id, 'attempt-1');
    assert.equal(stored.currency, 'INR');
  });
});

describe('secrets', () => {
  test('no secret value, authorization header value or signature appears in any row, event, sent request or error', async () => {
    const s = createStub();
    const made = await opened(s);
    s.on('GET', PAYMENT_PATH, () => ({ status: 200, body: shapes.payment_authorized }));
    const good = payload();
    const result = await call('authorize', { session_id: made.session_id, provider_payload: good }, s);
    let message = '';
    try {
      await call('authorize', { session_id: made.session_id, provider_payload: { razorpay_payment_id: 'bad id', razorpay_signature: good.razorpay_signature } }, s);
    } catch (error) {
      message = String((error as Error).message);
    }
    const seen = JSON.stringify([s.everything(), result, message]);
    for (const secret of [FAKE.keySecret, FAKE.webhookSecret, FAKE.apiBasic, good.razorpay_signature]) {
      assert.equal(seen.includes(secret), false, 'a secret or signature leaked');
    }
  });
});
```

The `call` helper casts the handler to `any` because `Handlers` is a record of untyped handlers; replace it with a typed wrapper if the lint rule objects (TS-02 applies to application code, but keep the test clean).

### plugins/payment-razorpay/test/webhook.test.ts

```ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { handlers } from '../src/index.ts';
import shapes from './fixtures/razorpay-shapes.json' with { type: 'json' };
import { createStub, FAKE, sign } from './support/stub-ctx.ts';

const ORDER_PATH = /^\/v1\/orders$/;
type Stub = ReturnType<typeof createStub>;

async function opened(s: Stub) {
  s.on('POST', ORDER_PATH, () => ({ status: 200, body: shapes.order }));
  const made = await (handlers.createSession as any)(
    { order_id: 'attempt-1', amount: '29900', currency: 'INR', capture_method: 'automatic', test_mode: true },
    s.ctx,
  );
  return made.session_id as string;
}

function deliver(s: Stub, event: unknown, options: { id?: string | null; secret?: string; signature?: string | null } = {}) {
  const raw = typeof event === 'string' ? event : JSON.stringify(event);
  const bytes = Buffer.from(raw, 'utf8');
  const headers: Record<string, string> = {};
  const signature = options.signature === undefined ? sign(options.secret ?? FAKE.webhookSecret, raw) : options.signature;
  if (signature !== null) headers['x-razorpay-signature'] = signature;
  if (options.id !== null) headers['x-razorpay-event-id'] = options.id ?? 'evt_1';
  return (handlers.handleWebhook as any)({ headers, body_text: raw, body_base64: bytes.toString('base64') }, s.ctx);
}

const authorizedEvent = shapes.webhook_payment_authorized;
const captured = {
  ...authorizedEvent,
  event: 'payment.captured',
  payload: { payment: { entity: { ...authorizedEvent.payload.payment.entity, status: 'captured' } } },
};
const failed = {
  ...authorizedEvent,
  event: 'payment.failed',
  payload: { payment: { entity: { ...authorizedEvent.payload.payment.entity, status: 'failed' } } },
};
const status = (s: Stub) => s.table('sessions')[0]?.status;

describe('handleWebhook', () => {
  test('a missing signature answers 400 and changes nothing', async () => {
    const s = createStub();
    await opened(s);
    const answer = await deliver(s, authorizedEvent, { signature: null });
    assert.equal(answer.status, 400);
    assert.equal(status(s), 'created');
    assert.equal(s.table('webhook_events').length, 0);
  });

  test('a wrong signature answers 400 and changes nothing', async () => {
    const s = createStub();
    await opened(s);
    assert.equal((await deliver(s, authorizedEvent, { secret: 'another-fake-secret' })).status, 400);
    assert.equal(status(s), 'created');
  });

  test('the signature covers the raw bytes: a re-serialized body does not verify and is never parsed', async () => {
    const s = createStub();
    await opened(s);
    const raw = JSON.stringify(authorizedEvent, null, 2);
    const answer = await (handlers.handleWebhook as any)(
      {
        headers: { 'x-razorpay-signature': sign(FAKE.webhookSecret, raw), 'x-razorpay-event-id': 'evt_1' },
        body_text: JSON.stringify(authorizedEvent),
        body_base64: Buffer.from(JSON.stringify(authorizedEvent)).toString('base64'),
      },
      s.ctx,
    );
    assert.equal(answer.status, 400);
    assert.equal(status(s), 'created');
  });

  test('a missing event id answers 400', async () => {
    const s = createStub();
    await opened(s);
    assert.equal((await deliver(s, authorizedEvent, { id: null })).status, 400);
    assert.equal(status(s), 'created');
  });

  test('a signed body that is not JSON answers 400', async () => {
    const s = createStub();
    await opened(s);
    assert.equal((await deliver(s, 'not json at all')).status, 400);
  });

  test('payment.authorized moves the session, emits once, and a duplicate event id changes nothing', async () => {
    const s = createStub();
    const id = await opened(s);
    const first = await deliver(s, authorizedEvent);
    assert.equal(first.status, 200);
    assert.equal(status(s), 'authorized');
    assert.equal(s.table('sessions')[0]?.rzp_payment_id, 'pay_fakeBBBB0001');
    const changes = () => s.emitted.filter((e) => e.name === 'payment.status_changed' && (e.payload as { status: string }).status === 'authorized');
    assert.equal(changes().length, 1);
    assert.deepEqual(changes()[0]?.payload, { session_id: id, status: 'authorized' });
    const again = await deliver(s, authorizedEvent);
    assert.equal(again.status, 200);
    assert.match(again.body_text, /"duplicate":true/);
    assert.equal(changes().length, 1);
  });

  test('the five mapped events produce their statuses', async () => {
    for (const [event, expected] of [
      ['payment.authorized', 'authorized'],
      ['payment.captured', 'captured'],
      ['order.paid', 'captured'],
      ['payment.pending', 'pending'],
      ['payment.failed', 'declined'],
    ] as const) {
      const s = createStub();
      await opened(s);
      await deliver(s, { ...authorizedEvent, event }, { id: `evt_${event}` });
      assert.equal(status(s), expected, event);
    }
  });

  test('an event that would move a session backwards is ignored but its id is recorded', async () => {
    const s = createStub();
    await opened(s);
    await deliver(s, captured, { id: 'evt_a' });
    const backwards = await deliver(s, authorizedEvent, { id: 'evt_b' });
    assert.equal(backwards.status, 200);
    assert.equal(status(s), 'captured');
    assert.equal(s.table('webhook_events').length, 2);
  });

  test('a failed payment after an authorized one is ignored, and a later success after a failure applies', async () => {
    const s = createStub();
    await opened(s);
    await deliver(s, failed, { id: 'evt_f' });
    assert.equal(status(s), 'declined');
    await deliver(s, authorizedEvent, { id: 'evt_g' });
    assert.equal(status(s), 'authorized');
    await deliver(s, failed, { id: 'evt_h' });
    assert.equal(status(s), 'authorized');
  });

  test('an event for an unknown order answers 200 and is ignored', async () => {
    const s = createStub();
    await opened(s);
    const event = { ...authorizedEvent, payload: { payment: { entity: { ...authorizedEvent.payload.payment.entity, order_id: 'order_unknownXXXX' } } } };
    const answer = await deliver(s, event, { id: 'evt_u' });
    assert.equal(answer.status, 200);
    assert.equal(status(s), 'created');
  });

  test('the handler makes no provider call', async () => {
    const s = createStub();
    await opened(s);
    const before = s.calls.length;
    await deliver(s, authorizedEvent);
    assert.equal(s.calls.length, before);
  });
});
```

## Tools

### plugins/payment-razorpay/tools/encode-credentials.mjs

```js
#!/usr/bin/env node
// Prints the base64 value for the `api_basic` secret setting from an env file, and nothing else. The env file lives
// outside every repository. No value is defaulted or logged; a missing value is a refusal.
// Usage: node tools/encode-credentials.mjs --env-file <path>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function readEnvFile(file) {
  const env = {};
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[line.slice(0, eq).trim()] = value;
  }
  return env;
}

function insideGitTree(file) {
  try {
    execFileSync('git', ['-C', path.dirname(path.resolve(file)), 'rev-parse', '--is-inside-work-tree'], {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return true;
  } catch {
    return false;
  }
}

// Shared with live-run.mjs. Returns the three values or exits with a message that holds no value.
export function loadCredentials(argv, tool) {
  const at = argv.indexOf('--env-file');
  const file = at === -1 ? undefined : argv[at + 1];
  if (!file) {
    console.error(`usage: node ${tool} --env-file <path>   (the file is required and must live outside every repository)`);
    process.exit(2);
  }
  const resolved = path.resolve(file);
  if (!fs.existsSync(resolved)) {
    console.error('the env file was not found');
    process.exit(2);
  }
  if (insideGitTree(resolved)) {
    console.error('the env file is inside a git working tree; keep credentials outside every repository');
    process.exit(2);
  }
  const env = readEnvFile(resolved);
  const missing = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'].filter((key) => !env[key]);
  if (missing.length > 0) {
    console.error(`missing variables: ${missing.join(', ')}`);
    process.exit(2);
  }
  return env;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = loadCredentials(process.argv.slice(2), 'tools/encode-credentials.mjs');
  process.stdout.write(`${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64')}\n`);
}
```

### plugins/payment-razorpay/tools/live-run.mjs

Drafted: argument and credential checks, the loopback server and the callback capture. The kernel boot, seeding and completion calls are a sketch, because the commerce boot helper does not exist yet.

```js
#!/usr/bin/env node
// Owner-run test-mode checkout with 3-D Secure. Refuses to run without --env-file and refuses a key that is not
// rzp_test_. Never prints a credential value. Exits non-zero on any failure.
// Usage: node plugins/payment-razorpay/tools/live-run.mjs --env-file <path outside every repository>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCredentials } from './encode-credentials.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const env = loadCredentials(process.argv.slice(2), 'plugins/payment-razorpay/tools/live-run.mjs');
if (!env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
  console.error('refusing to run: the key id is not a test key (it must start with rzp_test_)');
  process.exit(2);
}
const WAIT_MS = 5 * 60 * 1000;

// Serves the page and receives the three values Razorpay Checkout hands back. Loopback only.
function serve(config) {
  let resolveCallback;
  const callback = new Promise((resolve) => {
    resolveCallback = resolve;
  });
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(path.join(here, 'live-page.html')));
    } else if (req.method === 'GET' && req.url === '/config') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(config)); // key id, order id, amount, currency: all public values
    } else if (req.method === 'POST' && req.url === '/callback') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 4096) req.destroy();
      });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          const ok = ['razorpay_payment_id', 'razorpay_order_id', 'razorpay_signature'].every(
            (key) => typeof parsed[key] === 'string' && parsed[key].length > 0 && parsed[key].length <= 200,
          );
          res.writeHead(ok ? 204 : 400).end();
          if (ok) resolveCallback(parsed);
        } catch {
          res.writeHead(400).end();
        }
      });
    } else {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, callback, port: server.address().port }));
  });
}

async function main() {
  // SKETCH, ASSUMED: boot a scratch kernel with the plugin installed and the key id and secrets set as plugin
  // settings; seed a product, stock and a cart; start the checkout; then
  //   const { server, callback, port } = await serve({ key_id, order_id, amount, currency });
  //   print `open http://127.0.0.1:${port}/ and pay with a Razorpay test card`
  //   const values = await Promise.race([callback, timeout(WAIT_MS)]);
  //   complete the attempt with { provider_payload: values }
  //   print the order number and the ledger (authorization and capture rows), never a secret
  // The wrong-key-secret second run in the plan's checkpoint must fail without printing any secret.
  console.error('live-run: the kernel boot is not drafted; see the plan');
  process.exit(1);
}

await main();
```

### plugins/payment-razorpay/tools/live-page.html

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Razorpay test-mode checkout</title>
  </head>
  <body>
    <p id="status">Loading the checkout.</p>
    <!-- ASSUMED: this is the Razorpay Checkout script URL. The docs check confirms it. -->
    <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
    <script>
      (async () => {
        const status = document.getElementById('status');
        const config = await (await fetch('/config')).json();
        const checkout = new Razorpay({
          key: config.key_id,
          order_id: config.order_id,
          amount: config.amount,
          currency: config.currency,
          name: 'Test shop',
          handler: async (response) => {
            const sent = await fetch('/callback', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            status.textContent = sent.ok ? 'Payment received. Return to the terminal.' : 'The callback was refused.';
          },
        });
        status.textContent = 'Opening the checkout.';
        checkout.open();
      })();
    </script>
  </body>
</html>
```

(The page writes only through `textContent`; it never uses `innerHTML`.)

## End-to-end test (outline, not drafted in full)

`packages/runtime/test/e2e/razorpay.e2e.test.mjs` needs the pieces `05-34-DRAFT.md` already lists as assumed (`bootCommerce` with `extraPlugins`, `storeCall`, `setSecret`, `readTable`, the start and complete paths) and one more: an injection point that replaces the host network area with a stub that answers from `razorpay-shapes.json` by method and path. At HEAD the host builds `fetchImpl` itself (`packages/runtime/src/host/network.mjs`, the `fetchImpl` option seen at line 126 of the file); the test-only option for `bootCommerce` should pass a `fetchImpl` through to that, never touch production code. The four runs, each ending with the assertions named in the plan:

1. browser first: start, complete with the three values (signature computed in the test with `createHmac('sha256', FAKE_KEY_SECRET)` over `<order id>|<payment id>`), then a signed webhook (`x-razorpay-signature` over the raw body, plus `x-razorpay-event-id`); one order.
2. webhook first: the signed `payment.authorized` webhook, then the browser complete; one order.
3. wrong browser signature: `declined` with `signature_mismatch`, attempt still `session_open`, stock held until the hold expires, then released by the sweep.
4. hold expiry with this provider: the stubbed capture and refund endpoints are called once each, no void call, attempt `failed` with `hold_expired`. This run exercises `refundRequest` against the stub only; it proves nothing about the real refund endpoint.

## Slot suite

The shared payment suite cases use currency `USD` and a plain `tok` token (`packages/contracts/slot-shapes/payment.json`, `cases`). The Razorpay plugin refuses both by design. When the slot-suite plan runs the payment suite against this plugin it needs per-plugin input defaults (the `inputDefaults` and `afterLoad` options that `plugins/database-postgres/test/slot-suite.test.ts` passes to `runSlotSuite`) to substitute `INR`, `test_mode: true`, a provider payload for `authorize`, and the network stub. Not drafted: that depends on the contract version the slot-suite plan produces.

## Not verified / assumed

Verified against real code: the host's money rule on JSON bodies (`packages/runtime/src/host/network.mjs:113-122`, `packages/plugin-sdk/src/shape.mjs:6-24`), `response: 'json'` refusing numeric money (`network.mjs:149-160`), the secret placeholder and redaction (`host-fake.mjs:29`, `221`, `287-297`), `settings.get` refusing secrets (`host-fake.mjs:499-504`), `crypto.hmac` with `data_base64` and `crypto.compare` (`types/sdk.d.ts:71-77`), the data area and batch preconditions including `row_absent` (`packages/contracts/types/data-api.d.ts:123-126`), the manifest keys used (`plugin-manifest.schema.json`), the scanner's single-file rule (`scan.mjs:255`), and the template webhook pattern (`templates/plugin-template/templates/payment/src/index.ts.tpl`, `handleWebhook`). `node --check` passed on a scratch copy of the code blocks; nothing was type-checked, linted or run.

CITED in the research and used as stated: order create fields (amount, currency, receipt), the signature formula over the stored order id, the webhook signature over the raw body from `X-Razorpay-Signature`, the five payment events, capture endpoint and its amount rule, duplicate delivery and ordering notes, the five-second response time, auto-refund of authorized payments only.

ASSUMED (each is a comment in the code above):

- Razorpay accepts form-encoded request bodies. If it does not, the plugin cannot send `amount` through the current host rule; owner decision needed (finding 1).
- The refund endpoint path and body (`POST /v1/payments/{id}/refund`, field `amount`), and its answer (`id`). The research marks the refund API UNVERIFIED. The refund checkpoint verifies `refundRequest`.
- The payment status values, the fetch-payment endpoint and answer fields (`order_id`, `amount`, `currency`, `status`, `amount_refunded`), the webhook entity layout (`payload.payment.entity`, `payload.order.entity`), the duplicate-receipt error text, the 40-character receipt maximum, the Checkout script URL.
- The payment contract changes the draft relies on: `createSession` input `test_mode` and output `client`, `authorize` input `provider_payload`, status `pending`, error code `not_supported`. At HEAD `payment.json` is 0.1.0 and has none of them.
- `data.delete` exists and `refunds` rows can be deleted by the plugin (it does, in `types/sdk.d.ts`), used only to remove a pending refund row refused before any call.
- A webhook delivery is "read" by the host with `body_base64` equal to the received bytes (stated in the payment slot rules).

Behavior choices the plan does not state, for the owner to confirm: a second `createSession` for an attempt whose provider order was never stored answers `conflict` instead of recreating the order (the receipt is burned at Razorpay; the shopper starts a new attempt); an `authorize` that sees an amount different from the session reports the real amount through `getStatus` and lets the checkout undo it, rather than declining; the pending-refund recovery reads `amount_refunded` from the payment.

Not run: no test, typecheck, lint, build or network call of any kind. The live checkout is the owner's step and is NOT RUN.
