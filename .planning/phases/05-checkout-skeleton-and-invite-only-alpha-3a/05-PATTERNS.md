# Phase 5: Checkout skeleton and invite-only alpha (3a) - Pattern Map

**Mapped:** 2026-12-06
**Code root:** `stallforge-monorepo/` (all paths below are relative to it unless absolute)
**Files analyzed:** about 60 new or changed files, grouped by the 20 plans in RESEARCH.md section 13
**Analogs found:** 14 with a concrete analog / 20 plans (plans 02, 03, 04, 05, 06, 07, 08, 09 and 11 have no existing commerce analog; they copy the slot, data and route patterns below)

## How to use this file

Each plan section names the analog to copy and the excerpt to copy from. Excerpts are short and were read from the tracked files listed. Where a fact was only located by grep, it is marked **(grep only)** and must be re-read before a task quotes it. Excerpts contain no plan, phase or requirement ids.

## File Classification

| New or modified file (planned) | Plan | Role | Data flow | Closest analog | Match |
|---|---|---|---|---|---|
| `packages/contracts/slot-shapes/payment.json` (versioned change) | 13 | contract | request-response | same file, current v | exact |
| `packages/contracts/slot-shapes/file-storage.json` (streaming handlers) | 12 | contract | file-I/O | same file, current v0.2.0 | exact |
| `packages/runtime/src/http/body.mjs` (new streaming reader beside `readBody`) | 12 | middleware | file-I/O | `packages/runtime/src/http/body.mjs` `readBody` | role-match |
| `plugins/file-local/src/*` | 12 | service | file-I/O | `plugins/database-postgres/src/index.ts` (plugin entry) | role-match |
| `plugins/catalog/*` | 02 | service / model | CRUD | `templates/plugin-template/templates/payment/src/index.ts.tpl` (own table, `ctx.sdk.data`) | role-match |
| `plugins/pricing/*` | 03 | service | transform | `packages/contracts/src/money/reference.mjs` (`calculate`) | role-match |
| `plugins/inventory/*` | 04 | service | CRUD (guarded) | `plugins/database-postgres/src/adjust.ts` `doAdjust` | exact |
| `plugins/cart/*` | 05 | service | CRUD | `templates/plugin-template/templates/payment/src/index.ts.tpl` | role-match |
| `plugins/tax-manual/*` | 06 | service (tax slot) | transform | `packages/contracts/slot-shapes/tax.json` + payment template | role-match |
| `plugins/shipping-manual/*` | 07 | service (fulfillment slot) | transform | `packages/contracts/slot-shapes/fulfillment.json` | role-match |
| `plugins/customers/*` | 08 | model | CRUD | `packages/runtime/src/auth/identities.mjs` (grep only) | partial |
| `plugins/orders/*` | 09 | service | CRUD + event | `packages/runtime/src/numbers/series.mjs`, `packages/runtime/src/outbox/outbox.mjs` | role-match |
| `packages/runtime/src/http/route.mjs` additions (publishable policy) | 10 | config / middleware | request-response | `packages/runtime/src/http/route.mjs` | exact |
| `packages/runtime/src/http/core.routes.mjs` (public catalog and guest routes) | 10 | route | request-response | same file, `/health/live` route | exact |
| `plugins/read-model/*` (cache wrapper) | 11 | service | event-driven | `packages/runtime/src/cache/memory-cache.mjs` | exact |
| `plugins/payment-manual/*` | 13 | service (payment slot) | request-response | `templates/plugin-template/templates/payment/src/index.ts.tpl` | exact |
| `plugins/payment-manual/` ledger rows (PAY-03) | 13 | model | CRUD | `plugins/database-postgres/src/data.ts` (scoped rows) | role-match |
| `packages/runtime/src/race/*` or `plugins/orders/reconcile.ts` (finalize, reconciliation tick) | 14 | service / job | event-driven | `packages/runtime/src/providers/job-ticks.mjs` (grep only), `packages/runtime/src/idempotency/inbound.mjs` | role-match |
| webhook route under host (`handleWebhook` path) | 14 | route | request-response | `packages/runtime/src/host/webhook.routes.mjs` | exact |
| `plugins/payment-razorpay/*` (from `@stallforge/cli create`) | 15 | service (payment slot) | request-response | `templates/plugin-template/templates/payment/src/index.ts.tpl` | exact |
| `packages/plugin-sdk/slot-suites/{database,payment,fulfillment,tax,notification,file-storage}.suite.mjs` | 16 | test | batch | `packages/plugin-sdk/slot-suites/payment.suite.mjs` | exact |
| `scripts/stage.mjs` additions (`test:two-tenant`, `test:races`, `test:load`) | 01, 14, 16 | config / script | batch | `scripts/stage.mjs` | exact |
| `SECURITY.md`, `ALPHA.md`, `.github/ISSUE_TEMPLATE/*` | 17 | docs | none | `packages/contracts/CONTRIBUTING.md`, `.github/pull_request_template.md` | role-match |
| `.github/workflows/release.yml` (environment key) | 18 | config (CI) | batch | `.github/workflows/release.yml` | exact |
| `docs/` VitePress workspace and `scripts/docs-orphan-check.mjs` | 19 | config / docs | batch | `docs/README.md`, `scripts/no-plan-ids.mjs` | role-match |

---

## Pattern Assignments

### Plans 01 to 04 (tracer, catalog, pricing, inventory)

#### Stage scripts that must not print NOT RUN silently (plan 01)
**Analog:** `scripts/stage.mjs`
**Pattern:** every `test:<stage>` script is run in each workspace that defines it. A stage nobody defines prints NOT RUN. Plan 01 defines `test:contract`, `test:route-policy` and `test:import-boundary` in the owning packages, so the stage is run and not skipped.
```javascript
// scripts/stage.mjs (header and the NOT RUN branch)
// Runs `test:<stage>` in every workspace that defines it. A stage nobody defines yet prints NOT RUN (never passed silently).
const stage = process.argv[2];
const script = `test:${stage}`;
...
process.stdout.write(`NOT RUN ${stage}: no package defines ${script} yet\n`);
```
Root `package.json` already maps `test:contract`, `test:route-policy`, `test:import-boundary`, `test:soak`, `test:load`, `test:e2e` to `node scripts/stage.mjs <stage>`. `test:two-tenant` and `test:races` are NOT in the root scripts and must be added by plans 14 and 16 (grep confirmed).

#### Guarded stock adjust (plans 04, 01 tracer order decrement)
**Analog:** `plugins/database-postgres/src/adjust.ts`
**Pattern:** one conditional update with a row lock probe; failed guard returns `precondition_failed`. Checkout never reads then writes.
```typescript
// plugins/database-postgres/src/adjust.ts (lines 1-3, 28, 95, 102)
import { type Ctx, checkRow, checkValue, decode, metaFor, notFound, type Row } from './data.ts';
import { bad, PluginError } from './errors.ts';
export async function doAdjust(ctx: Ctx, input: Input): Promise<Row> {
// ... probe: SELECT ... WHERE id = $1 AND tenant_id = $2 AND store_id = $3 FOR UPDATE
// ... guard failure:
throw new PluginError('precondition_failed', `guard ${index} on "${guard.field}" did not hold`, { ... });
```
Guard SQL uses `IS NOT DISTINCT FROM` for `eq`, so null columns compare consistently (lines 28-33 of the same file). Plan 04 must add `require: [{ field: "available", op: "gte", value: 1 }]` for reserve, and test both `allow_backorder` states (Pitfall 14).

#### Money reference (plans 01, 03)
**Analog:** `packages/contracts/src/money/reference.mjs`
**Pattern:** integer minor-unit arithmetic exported as `EXPONENTS`, `roundDiv`, `allocate`, `calculate`, `refund`. Plugins call these; they do not write their own arithmetic. Golden vectors belong under `packages/contracts/vectors` (plan 03 wires pricing to them). Shape is grep-confirmed only; re-read before quoting.

#### Data-API cursor and allow-list (plan 02, catalog filters and sorts)
**Analog:** `packages/contracts/src/data-api/reference-store.mjs` (`encodeCursor` around line 440, guards around lines 328-346)
**Pattern:** a `list` call with an allow-listed field set. Use the existing error codes `filter_not_allowed`, `sort_not_allowed`, `bad_cursor` from `packages/contracts/error-codes.json`. Do not invent new codes for these cases.

#### Plugin table isolation (plan 02)
**Analog:** `templates/plugin-template/templates/payment/plugin.json.tpl`
**Pattern:** a plugin declares its own `tables` array in `plugin.json` and reads and writes them only through `ctx.sdk.data`. Core tables gain no columns from a plugin (COR-08; test in plan 02).
```json
"capabilities": ["data:own", "events:emit", "crypto:use"],
"slots": [{ "slot": "payment", "mode": "multi" }],
"tables": [ { "name": "sessions", ... } ]
```

#### Store-scoped rows (plans 01, 02, 04)
**Analog:** `packages/runtime/src/idempotency/inbound.mjs` (`once`)
**Pattern:** every query carries `tenant_id` and `store_id` taken from `normalizeScope(scope())` and runs through `runScoped`. Plugins do the same through the SDK data API; they never write raw SQL with a missing scope column.
```javascript
const where = normalizeScope(scope());
return await runScoped(store, where, async (tx) => {
  const known = await tx.get(
    'SELECT 1 AS one FROM inbound_events WHERE tenant_id = ? AND store_id = ? AND source = ? AND event_id = ?',
    [where.tenant, where.store, source, eventId],
  );
```

### Plan 01 order transaction, snapshot, outbox and idempotency (tracer)

**Analog for route wiring:** `packages/runtime/src/http/route.mjs` and `packages/runtime/src/http/core.routes.mjs`
```javascript
// packages/runtime/src/http/route.mjs (lines 6-7, 94-96 per research; grep verified)
const PERMISSION = /^[a-z][a-z0-9_-]{0,63}:[a-z][a-z0-9_-]{0,63}$/;
const PUBLIC_REASON = /^(?:setup|sign-in|health|webhook): .{8,200}$/;
const mode = idempotency ?? (method === 'GET' ? 'none' : 'optional');
```
```javascript
// packages/runtime/src/http/core.routes.mjs (health route, lines 14-20)
defineRoute({
  method: 'GET',
  path: '/health/live',
  stages: STAGES,
  policy: { public: true, reason: 'health: liveness probe for the container runtime' },
  handler: async () => ({ body: { status: 'ok' } }),
}),
```
Checkout routes copy this shape with `policy: { permission: 'checkout:write' }` and `idempotency: 'required'`. Do not add a route without a policy: the default is deny (project rule).

**Analog for outbox event:** `packages/runtime/src/outbox/outbox.mjs` (`createOutbox`, line 35; `DEFAULTS` line 6). Order creation writes the `order.placed` event row in the same transaction as the order (D-10). Read the module before quoting; only the export names were grep-verified.

**Analog for order number:** `packages/runtime/src/numbers/series.mjs` (`createNumbers`, line 22; `yearIn` for the store time zone, line 19). Use the per-store series; test mode uses a separate series name (plan 09).

### Plan 05 cart and plan 06 and 07 (tax and shipping)

**Tax analog:** `packages/contracts/slot-shapes/tax.json`
Quoted rules that the manual tax plugin must satisfy (Read in research):
- "A destination the plugin has no rule for returns zero tax with rate_bps 0 for every line; the plugin never fails because it has no rule."
- "Rates are integer basis points; rounding happens per line and never produces a negative tax."
Plugin entry shape: copy `templates/plugin-template/templates/payment/src/index.ts.tpl` (default-exported handler object with `calculate` handler).

**Shipping analog:** `packages/contracts/slot-shapes/fulfillment.json`
Handlers `listRates`, `createShipment`, `cancelShipment`, `getTracking`. Plan 07 implements `listRates` only for the alpha; the other three are contract-valid stubs only if the suite requires them (research gap F4). Pickup location and shipping tax class stay inside the plugin (D-30).
`cancelShipment` rule: a shipment that already left fails with `conflict`; an unknown one fails with `not_found`.

### Plan 08 customers and guest lookup
**Analog:** `packages/runtime/src/auth/identities.mjs` **(grep only, not read)**, `packages/runtime/src/rbac/actors.mjs` **(located, not read)**.
Actor types stay separate (customer vs admin). Sign-in routes are not built here (D-21). Guest lookup uses `createPublicLimiter` (`packages/runtime/src/http/public-limit.mjs`, line 7) and returns one generic failure for a wrong second factor (D-12).

### Plan 09 orders core (state dimensions, ledger, pending and test mode)
**Analog:** `packages/runtime/src/numbers/series.mjs` for the series; `packages/contracts/slot-shapes/payment.json` for the capture method enum:
```json
{ "name": "createSession", ... "capture_method": "enum:automatic,manual" }
```
Order states are extensible strings with a transition log (D-07). Tests for purge (D-28) must keep issued numbers and mark them voided.
Migration pattern: copy the shape of `packages/runtime/migrations/core/0090_idempotency_numbers.sql` (numbering `00NN_name.sql`, one concern per file) and `packages/runtime/migrations/postgres/0090_number_immutability.sql` for the immutability rule. These two files were located by `git ls-files`; their contents are not read here.

### Plan 10 public API and keys
**Analog:** `packages/runtime/src/http/route.mjs` (policy kinds) and `packages/runtime/src/http/public-limit.mjs`.
The `publishable` policy kind (D-26) is added next to `permission`, `authenticated` and `public` in `normalizePolicy`. The current code throws on any other shape, so the new kind needs an explicit branch and a matching check in the route-policy stage.
```javascript
export const DEFAULT_LIMIT = Object.freeze({ capacity: 60, perSecond: 10 });
export function createPublicLimiter({ capacity = DEFAULT_LIMIT.capacity, perSecond = DEFAULT_LIMIT.perSecond, maxKeys = 50_000, clock = () => Date.now() } = {}) {
```
Rate-limit keys include tenant, store and client address (`createClientIpResolver`, same file).

### Plan 11 storefront read model
**Analog:** `packages/runtime/src/cache/memory-cache.mjs` (`createMemoryCache`, line 13)
```javascript
export function createMemoryCache({ maxBytes = 8 * 1024 * 1024, maxValueBytes = 256 * 1024, clock = Date.now } = {}) {
```
Research Pitfall 12: `ttl_seconds` is optional here, and `expiresAt` is `null` when no TTL is given. The read-model wrapper must always pass a TTL, and a test must assert that every stored entry has one (D-14). Invalidation comes from the outbox `catalog.changed` events (plan 11, task 2).

### Plan 12 files (streaming upload and local disk)
**Analog (what must change):** `packages/runtime/src/http/body.mjs` `readBody`
```javascript
export async function readBody(request, limit) {
  ...
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    ...
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}
```
This buffers the whole body. The upload route needs a new reader beside it that counts bytes, streams to a temp file through `stream.pipeline`, computes SHA-256 in the stream, enforces the limit inside the reader, and renames atomically (D-22, Pitfall 2). Keep the same `tooLarge` error shape (`HttpError('payload_too_large', ...)`, lines 5-9).

**Analog (slot shape to version):** `packages/contracts/slot-shapes/file-storage.json` (contract_version 0.2.0)
```json
{ "name": "put", "input": { "path": "key", "content_base64": "b64", "content_type?": "string" }, "errors": ["bad_input", "payload_too_large"] }
```
The versioned change (plan 12, task 1) adds streaming handlers and bumps the version. Its suite is `packages/plugin-sdk/slot-suites/file-storage.suite.mjs`.

**Analog (plugin entry):** `plugins/database-postgres/src/index.ts`. The default export must carry `activate` and `dispose` (comment at line 22: "the loader requires a default module with activate").

**Serving:** do not use Hono `serveStatic` (SEC-53). Stream with `fs.createReadStream` in an own route.

### Plan 13 payment contract and manual provider
**Analog:** `packages/contracts/slot-shapes/payment.json` (handlers listed at lines 8, 23, 38, 46, 57, 65, 79, 104 by name) and `packages/plugin-sdk/slot-suites/payment.suite.mjs`.
```javascript
// Generated by tools/gen-slot-suites.mjs from the slot registry. Do not edit by hand.
import { defineSuite } from '../src/slot-suite.mjs';
export default defineSuite('payment');
```
Do not hand-edit the suite. Change the shape, then regenerate (ARCH-01: contract diff first). Note: `tools/gen-slot-suites.mjs` is tracked (grep count 2); re-check that it writes this file before plan 13 runs it.
Gaps to fix as a versioned change (research section 2): no client payload for PAY-02, one `token` for authorize, no `pending` status, no `not supported` error code, and the `row_absent` precondition kind that the template uses but the data API does not declare.

**Manual provider analog:** `templates/plugin-template/templates/payment/src/index.ts.tpl` lines 1-40 (token handling, `settle`, capture method behavior). The manual provider approves without calling anyone (D-PAY default).

### Plan 14 races, finalize and reconciliation
**Analog (webhook verify, dedupe, respond):** `templates/plugin-template/templates/payment/src/index.ts.tpl` `handleWebhook`
```typescript
const expected = await ctx.sdk.crypto.hmac({ secret: 'webhook_secret', data_text: input.body_text });
if (!(await ctx.sdk.crypto.compare({ a: expected, b: input.headers['x-signature'] ?? '' }))) {
  return { status: 401, body_text: '{"error":"bad_signature"}' };
}
...
preconditions: [{ kind: 'row_absent', table: 'events', key: { event_id: event.id } }],
...
if (error.code === 'precondition_failed') return { status: 200, body_text: '{"duplicate":true}' };
```
Two defects to fix here: (1) `row_absent` is not a declared precondition kind (the data API has `row_exists` and `version_is`; reference-store lines 449-452, grep verified), so the fallback branch silently accepts it. Plan 14 resolves P6 by declaring the kind or using `createInboundEvents.once`. (2) Razorpay requires the response within 5 seconds, so finalize and provider fetches run outside the webhook response (Pitfall 5).

**Analog (dedupe):** `packages/runtime/src/idempotency/inbound.mjs` `createInboundEvents.once(source, eventId)`, which returns `{ first: true|false }`. Use it for the Razorpay event id (`x-razorpay-event-id`).

**Analog (webhook route):** `packages/runtime/src/host/webhook.routes.mjs` **(located, grep only)**; `packages/runtime/src/host/webhooks.mjs` **(located, grep only)**. The host passes `body_text` and lowercased headers unchanged (Pitfall 4).

**Reconciliation tick:** `packages/runtime/src/providers/job-ticks.mjs` (`createJobTicks`) and `packages/runtime/src/providers/lock.mjs` (`createLeaseLocks`) **(grep only)**. Scheduled work registers through `jobs.register` (facade capability `jobs:register`, `packages/plugin-sdk/src/facade.mjs`).

**Kill-point harness:** new (plan 14 task 3). No existing analog was found; build it on the test kit used by `packages/runtime/test/` (not read).

### Plan 15 Razorpay reference plugin
**Analog:** `templates/plugin-template/templates/payment/src/index.ts.tpl` (the worked example the payment guide will cite) and `templates/plugin-template/templates/payment/plugin.json.tpl`.
Created with `@stallforge/cli create` (`packages/cli/src/commands/create.mjs`, usage line 70):
```text
usage: stallforge create NAME [--type TEMPLATE] [--slot SLOT] [--scope-value VALUE] [--license SPDX] [--dir FOLDER]
```
Use `--type payment`. Then edit the manifest:
```json
"capabilities": ["data:own", "events:emit", "crypto:use"],
"settings": [{ "key": "webhook_secret", "type": "secret", "label": "Webhook secret", "required": true }]
```
Add `network` capability with domain `api.razorpay.com` (D-32: `fetch` and `crypto` only, no SDK). Outbound HTTP goes through `ctx.sdk.network.fetch` with the declared domain; direct `fetch` is rejected by the scanner (`packages/contracts/tools/lib/scan.mjs`, grep only).
Settings for the key id and key secret are `type: "secret"`; the values come from a file outside the repositories and are never defaulted (D-05a).
Tests: a recorded fake behind the payment slot, checked by the same suite as the real plugin.

### Plan 16 slot suites and two-tenant run
**Analog:** `packages/plugin-sdk/slot-suites/*.suite.mjs` (all generated). `packages/plugin-sdk/src/slot-suite.mjs` holds `defineSuite` (tracked, not read).
Suites exist for database, file-storage, fulfillment, notification, payment, tax and others (`git ls-files` listing). The notification suite needs a reference provider (plan 16 task 3, D-29 feed or log).
`test:two-tenant` is new. Model it on the tenancy tests in `packages/runtime/test/tenancy/rls.test.mjs` (grep verified in research; not read).

### Plan 17 alpha pieces and developer docs
**Analog:** `packages/contracts/CONTRIBUTING.md`, `.github/pull_request_template.md`, `packages/contracts/rfc/0000-template.md` (tracked, not read in full).
`scripts/no-plan-ids.mjs` (used by `plan-ids:check`) and `scripts/brand-check.mjs` (used by `brand:check`) are the checks plan 20 runs.
The named-developer list check runs in the phase gate script only (D-31), not in `ci:local`.

### Plan 18 release workflow
**Analog:** `.github/workflows/release.yml` (tracked). Pitfall 16: the publish job has no `environment:` key. Add a protected GitHub Environment with required reviewers (D-27). Build and lint locally; the hosted result is reported as NOT RUN (D-01, D-02).

### Plan 19 docs site scaffold
**Analog:** `docs/README.md` (tracked, the current docs root). `docs/` already exists as a plain folder; the VitePress workspace is added beside it. Keep VitePress out of the runtime image (Pitfall 15): the image installs only the runtime workspace.
Orphan check (DOC-07) is a new script `scripts/docs-orphan-check.mjs`; use `scripts/no-plan-ids.mjs` as the model for a root-scanning check with `--root`.

### Plan 20 closing docs and gate
Runs `npm run ci:local`, `npm run plan-ids:check` (`scripts/no-plan-ids.mjs --root .`), `npm run brand:check` (`scripts/brand-check.mjs --root .`), `npm run docs:check`. Every exit 2 is listed as NOT RUN in the summary (`ci:local` returns exit 2 for steps it could not run; `scripts/stage.mjs` prints NOT RUN and exits 0 for an undefined stage, so plan 01 must define every stage it uses).

---

## Shared Patterns

### Route policy and idempotency (every route, plans 09, 10, 13, 14, 15)
**Source:** `packages/runtime/src/http/route.mjs`
**Apply to:** every new route. Policy is required; `public` needs a reason from `setup|sign-in|health|webhook`; mutating checkout routes set `idempotency: 'required'`. The publishable kind (plan 10) is added here, not in URL middleware (SEC-52).

### Scoped data access (every plugin table)
**Source:** `packages/runtime/src/idempotency/inbound.mjs` and `plugins/database-postgres/src/adjust.ts`
**Apply to:** every table. Tenant and store columns on every row; all reads and writes through the scoped layer or `ctx.sdk.data`.

### Error codes (every handler)
**Source:** `plugins/database-postgres/src/errors.ts` (`PluginError`, `bad`) and `packages/contracts/error-codes.json`
**Apply to:** every plugin handler. Throw a typed error with a code from the contract list. Plan-local error names are not allowed.
```typescript
throw new PluginError('precondition_failed', `guard ${index} on "${guard.field}" did not hold`, { ... });
```

### Money (every price, tax, shipping and total)
**Source:** `packages/contracts/src/money/reference.mjs`
**Apply to:** pricing, tax, shipping, cart, orders. Integer minor units only. The server computes every total; client prices are ignored (D-06). Amounts are strings of minor units in the payment template (`MINOR` regex, `minor()` helper in `templates/plugin-template/templates/payment/src/index.ts.tpl`).

### Plugin manifest and SDK import boundary
**Source:** `templates/plugin-template/templates/payment/plugin.json.tpl`, `packages/contracts/schemas/plugin-manifest.schema.json`
**Apply to:** every new plugin. Capabilities declared explicitly; plugins import only `@stallforge/plugin-sdk` (checked by `test:import-boundary`).

### Logging and events
**Source:** `ctx.sdk.events.emit('payment.status_changed', ...)` in `templates/plugin-template/templates/payment/src/index.ts.tpl`
**Apply to:** order, payment and catalog state changes. Events are emitted through the outbox (D-10), never as direct side effects.

---

## No Analog Found

| Area | Role | Data flow | Reason | Use instead |
|---|---|---|---|---|
| Catalog entities (products, variants, collections, tags) | model | CRUD | No commerce entity exists in the repo | RESEARCH.md section 1.1 and the data API in `packages/contracts/src/data-api/reference-store.mjs` |
| Order state machine and transition log | service | event-driven | Only the payment template has a status machine (`STATUSES` in the template) | RESEARCH.md sections 1.3 and 3 |
| Kill-point race harness | test | batch | No existing kill-point test | RESEARCH.md section 3; build on `packages/runtime/test/` |
| Streaming upload reader | middleware | file-I/O | `readBody` buffers | RESEARCH.md section 6; Pitfall 2 |
| Publishable policy kind | config | request-response | The policy shapes are fixed | Add beside `normalizePolicy` in `packages/runtime/src/http/route.mjs` |
| VitePress docs workspace | config | batch | No docs site yet | RESEARCH.md section 8 |

---

## Metadata

**Analog search scope:** `packages/contracts`, `packages/plugin-sdk`, `packages/runtime`, `packages/cli`, `plugins/database-postgres`, `templates/plugin-template`, `scripts/`, `.github/workflows`, `docs/`
**Files read in full or in slices:** `05-CONTEXT.md`, `05-RESEARCH.md` (sections 1 to 13 read in slices), `packages/runtime/src/http/route.mjs` (1-20), `packages/runtime/src/http/body.mjs` (1-35), `packages/runtime/src/http/core.routes.mjs` (1-40), `packages/runtime/src/idempotency/inbound.mjs` (1-30), `packages/runtime/src/http/public-limit.mjs` (1-12), `packages/runtime/src/cache/memory-cache.mjs` (grep), `plugins/database-postgres/src/index.ts` (1-40), `plugins/database-postgres/src/adjust.ts` (1-25 and grep), `templates/plugin-template/templates/payment/plugin.json.tpl` (1-30), `templates/plugin-template/templates/payment/src/index.ts.tpl` (1-40 and 125-165), `packages/contracts/slot-shapes/file-storage.json` (1-16), `packages/plugin-sdk/slot-suites/payment.suite.mjs`, `packages/plugin-sdk/slot-suites/database.suite.mjs`, `scripts/stage.mjs` (grep), root `package.json` scripts
**Not read (located or grep only, read before quoting in a task):** outbox internals, numbers series internals, job ticks, lock, webhook routes, auth identities, actors, rls test, migrations contents, tax.json and fulfillment.json bodies beyond quoted rules, `packages/contracts/src/money/reference.mjs` bodies
**Pattern extraction date:** 2026-12-06
**Analog search status:** 14 analogs with a concrete excerpt; 6 areas with no analog (listed above). Analog search stopped at the first strong match per area, per AGT-01 and the early-stop rule.
