# Phase 6 Targeted Research: Plugin SDK Gaps

**Researched:** 2026-12-07
**Method:** Read the source files named below this session. Paths are relative to `stallforge-monorepo/`. No code was run, so behavior claims come from reading source and are not test-confirmed.
**Overall finding:** Four of the five assumptions in the Phase 6 plans do not hold. Password hashing, customer sessions, dynamic webhook egress and an authenticated-customer route policy do not exist for plugins today. Each needs a runtime or contract change, listed at the end.

---

## Q1: Password hashing and verification for plugins

**Finding.** No `argon2` slot and no password method exist for plugins. Argon2id lives only in the runtime, and only the staff and partner sign-in code calls it. A customer-accounts plugin cannot hash or verify a password with the SDK as it stands. The SDK needs a new surface method, or the runtime must own customer credentials.

**Evidence.**
- `packages/contracts/slots.json:4-255` lists 20 slots: database, payment, fulfillment, tax, notification, file-storage, search, login-provider, cache, queue, lock, audit-sink, telemetry-exporter, cdn, exchange-rate, template-engine, media-transform, allocation-strategy, backup-destination, event-subscriber. None is a password or argon2 slot.
- `packages/plugin-sdk/src/facade.mjs:3-32` is the full method map. The crypto methods are `crypto.hmac`, `crypto.random_bytes`, `crypto.sha256` and `crypto.compare` (lines 21-24). Nothing hashes or verifies a password.
- `packages/plugin-sdk/src/surface.mjs:39-45` lists the same four crypto methods.
- `packages/runtime/src/host/areas.mjs:109-136` is the crypto area. It handles `hmac`, `sha256`, `random_bytes` and a final `compare` branch that is timing-safe over SHA-256 digests. There is no KDF branch.
- `packages/runtime/src/crypto/password.mjs` calls `crypto.argon2` at line 20 (`typeof crypto.argon2 === 'function' ? promisify(crypto.argon2) : null`) and at line 60 (`argon2('argon2id', parameters)`). It falls back to `crypto.scrypt` (line 21).
- `password.mjs` exports `PASSWORD_POLICY` (7), `counters` (19), `argon2Available` (23), `PasswordPolicyError` (25), `normalizePassword` (34), `deriveArgon2id` (45), `deriveScrypt` (63), `hashPassword` (81), `parseHash` (95), `needsRehash` (135) and `verifyPassword` (145).
- Callers: `packages/runtime/src/auth/identities.mjs:2` imports `hashPassword, parseHash`. `packages/runtime/src/auth/signin.mjs:3` imports `hashPassword, parseHash, verifyPassword`. Nothing under `plugins/` or `packages/plugin-sdk` imports or reaches it.
- `packages/runtime/src/auth/identities.mjs:7` is `const ACTOR_TYPES = ['staff', 'partner'];`. The runtime credential store has no customer actor type.
- `packages/plugin-sdk/src/scan.mjs:275` bars plugins from `node:crypto`: "only the SDK and node:buffer, node:util, node:events, node:path, node:url, node:assert and node:string_decoder may be imported". So a plugin cannot call `crypto.argon2` or `crypto.scrypt` itself, and a bundled JS Argon2 would add a dependency.
- Existing plugins that touch credentials only use `crypto.sha256`, `crypto.compare`, `crypto.hmac` and `crypto.random_bytes`: `plugins/cart/src/index.ts:412,422,989`, `plugins/customers/src/index.ts:285`, `plugins/payment-razorpay/src/webhook.ts:22-23`. None stores a password. `plugins/customers/plugin.json:10` declares `crypto:use` but the plugin has no password column.
- Correction to plan 06-02: `crypto.random_bytes` returns base64, not hex (`packages/runtime/src/host/areas.mjs:128`, `.toString('base64')`). Plan 06-02 says it returns hex.

**Implication for plans.**
- **Plan 06-02, Task 1 (password hashing section, around plan lines 230-262):** Remove every `slots.call({ slot: 'argon2', ... })`, the activation probe, and the must-have truths at plan lines 34-35 and 47. The slot does not exist. `crypto.compare` is not a password check either, so the line-47 "via: ctx.sdk.crypto.compare" path is also invalid.
- Do not fall back to `sha256` or `hmac` for passwords. That would break the project rule: Argon2id via `crypto.argon2`, scrypt only for fallback and imports.
- Two real options. The owner decides (see the last section):
  1. **Add `crypto.password_hash` and `crypto.password_verify` to the SDK.** They wrap `hashPassword` and `verifyPassword` in `password.mjs`. Files that change: `packages/contracts/public-surface.json`, `packages/plugin-sdk/src/surface.mjs`, `facade.mjs` (`METHODS`, capability `crypto:use`), `packages/runtime/src/host/areas.mjs` (crypto area), `packages/plugin-sdk/src/host-fake.mjs` and `packages/plugin-sdk/types`. The contracts RFC process applies (`event-catalog.json` note, ARCH-01 contract first).
  2. **Move credential storage into the runtime.** A runtime customer-credential service reuses `password.mjs` directly. The customer-accounts plugin then only calls the runtime, but that still needs a new SDK surface, so it is larger than option 1.
- Recommend option 1. It is the smallest change and keeps the plugin free of crypto code.
- If the owner defers the SDK change, plan 06-02 must stop and block on it. It should not ship a weaker scheme.

---

## Q2: Session creation

**Finding.** There is no `auth` plugin and no `create_session` service. The runtime owns sessions, but only for staff and partner identities. A customer session token model exists in `rbac/customer-session.mjs`, but nothing persists it, authenticates it or issues it over HTTP. Plugin route handlers also never receive the caller's actor or cookie.

**Evidence.**
- `ls plugins/` returns: cart, catalog, customers, database-postgres, file-local, inventory, notification-local, orders, payment-manual, payment-razorpay, pricing, shipping-manual, tax-manual. There is no `auth` plugin.
- `plugins/orders/plugin.json:246` and `plugins/customers/plugin.json:113` show that service names are declared per plugin. No manifest declares `create_session`. The `plugins.call` check is at `packages/runtime/src/host/dispatch.mjs:145-177` (see Q5).
- Runtime sessions: `packages/runtime/src/auth/sessions.mjs` `createSessions` inserts into a `sessions` table keyed by `identity_id`. Its `RESOLVE` query joins `identities` (the `RESOLVE` constant near line 21). `packages/runtime/src/auth/identities.mjs:7` limits actor types to staff and partner. Sign-in routes are `packages/runtime/src/auth/auth.routes.mjs` (`POST /api/auth/sign-in`, policy `public` with reason "sign-in: ...") and serve staff only.
- Customer model: `packages/runtime/src/rbac/customer-session.mjs:1-2` says "Persistence and sign-in routes are out of scope: callers pass the stored record into verify." It defines `CUSTOMER_ACTOR_TYPE = 'customer'` and cookie name `sf_sid` (lines 6-7). `createCustomerSessions().issue({ customer_id, ttl_seconds })` returns a `sfc_<id>.<secret>` token and a record (lines 16-36). `buildSessionCookie` is at line 72.
- `grep` for `customer-session`, `createCustomerSessions` and `sf_sid` finds hits only in `packages/runtime/src/rbac/index.mjs`, `customer-session.mjs` and two test files. No route, authenticator or plugin uses them.
- The request authenticator chain is `chainAuthenticators(auth.authenticate, rbac.authenticateApiKey)` at `packages/runtime/src/http/layer.mjs:351`. There is no customer authenticator. `packages/runtime/src/auth/authenticate.mjs:6-26` reads a session token and resolves it through `sessions.resolve`, so a customer token would not resolve.
- `packages/runtime/test/rbac/authorize.test.mjs:168-176` shows a customer actor is denied every permission policy and is never written to the `actors` table.
- Route policy values allowed in a plugin manifest: `packages/contracts/schemas/plugin-manifest.schema.json:666-669` is `"pattern": "^(public|publishable|[a-z][a-z0-9-]{0,40}:[a-z][a-z0-9_-]{0,40})$"`. The value `"authenticated"` used throughout plan 06-02 (lines 172-185) fails this pattern. Also `packages/runtime/src/loader/routes.mjs:25-28` (`policyOf`) maps any non-`publishable` string to `{ permission: value }`, so `public` would become a permission named `public`. The runtime route layer has `{ authenticated: true }` (`packages/runtime/src/http/route.mjs:14`) and `{ public: true, reason }` (line 16), but plugin manifests cannot reach them.
- What a plugin handler sees: `packages/runtime/src/loader/routes.mjs:12` is `const WITHHELD = new Set(['authorization', 'cookie']);`. The request object built at lines 32-41 carries `method, path, params, query, headers (minus those two), body` and `tenant`/`store`. It carries no `actor`. (`plugins/orders/src/transitions.ts:54-57` reads `input.actor`, which the loader never sets, so orders always falls back to `'staff'`.)
- Route answers can carry headers: `packages/plugin-sdk/src/host-contract.mjs:96-103` (`normalizeRouteAnswer` returns `headers`). Whether the HTTP layer forwards `set-cookie` from a plugin answer was not verified.
- The `login-provider` slot (`packages/contracts/slots.json:112-122`, `slot-shapes/login-provider.json`) says "authenticate verifies credentials only; the host creates the session." No runtime code in `packages/runtime/src` references the slot name, so the host side of that rule does not exist.

**Implication for plans.**
- **Plan 06-02:** Replace `plugins.call({ plugin: 'auth', service: 'create_session' })` (plan lines 36, 47, 267-312). There is no real call that satisfies it.
- Two honest paths:
  - **Path A, runtime work (recommended for a real customer-session model).** The runtime adds a customer authenticator and a persisted `customer_sessions` store, using the existing `createCustomerSessions` and `buildSessionCookie`. It adds a way for plugin routes to require an authenticated customer and to receive the actor id in `request.actor`. This is a runtime phase item and cannot be done inside plugins.
  - **Path B, plugin-held session (works today, weaker).** The customer-accounts plugin keeps its own `customer_sessions` table. It issues a token with `crypto.random_bytes` and stores only `crypto.sha256` of it. The client sends the token in a custom header such as `x-customer-session`, because only `authorization` and `cookie` are withheld. Routes use `publishable` (the only policy a storefront can call without staff permission) and list their response fields in a `public_fields` file, which must include the token field on sign-in. Verification uses `crypto.compare`. This does not use the `sf_sid` cookie, and the runtime never treats the caller as a customer actor. It also needs plan changes to idempotency: the sign-in route must not be replayable, as the runtime's own sign-in comment says (`packages/runtime/src/auth/auth.routes.mjs:2`). Orders and cart still get no `customer_id` from the request.
- Either way, change every manifest `"policy": "authenticated"` and `"public"` in plan 06-02 (and other Phase 6 plans) to `publishable` or a `resource:operation` permission. Plan checkers should run the manifest schema against each `plugin.json` before execution.

---

## Q3: Customer identity overlap

**Finding.** `plugins/customers` is a required core plugin that already owns `customers` and `addresses` and has no credential, verification or deletion-flag columns. Phase 6 should layer a new plugin on top for credentials, sessions and tokens, and extend `customers` additively for the profile data. It should not create a second `customers` table.

**Evidence.** `plugins/customers/plugin.json`:
- Lines 3 and 9-10: name `customers`, `"required": true`, `"capabilities": ["data:own", "crypto:use"]`.
- Table `customers` (line 14 onward): columns `email` (text), `first_name`, `last_name`, `phone` (nullable text), `status` (text). Unique `[["email"]]`, index `[["status"]]`. There is no `password_hash`, `email_verified`, `deleted_at` or `store_id` column. `store_id` and `tenant_id` are added by the host and are reserved names (`packages/runtime/src/data/sqlite-backend.mjs:18`: `RESERVED = ['id', 'tenant_id', 'store_id', 'version', 'created_at', 'updated_at']`; `packages/runtime/src/loader/tables.mjs:45-47`).
- Table `addresses` (line 26 onward): `customer_id, first_name, last_name, company, line1, line2, city, region, postal_code, country, phone, formatted`.
- Routes: ten, all with staff permission policies `customers:read` or `customers:write`. No customer-facing routes.
- `services` (line 113): `validate_address` (`validateAddressService`) and `match_email` (`matchEmail`). No create, get, find-by-email, update or anonymize service.
- `plugins/customers/src/index.ts:174` shows `deleteCustomer` hard-deletes the customer and its addresses in one batch. It does not touch orders.
- Consumers: `plugins/cart/plugin.json:14` and `plugins/orders/plugin.json:21-37` both depend on `customers ^0.1.0`. `orders.customer_id` and `cart.customer_id` store a customer id. `plugins/cart/src/index.ts:533` and `:1004` write `customer_id: null`, so nothing links an order to a customer yet.
- The plan 06-02 manifest (lines 106-182) declares its own `customers` and `customer_addresses` tables with `store_id` and `deleted_at` columns and `unique [["store_id","email"]]`. `store_id` is a reserved column and would be rejected by the data layer. `unique` is already scoped by `scope_key` (`packages/runtime/src/loader/tables.mjs:52`, `UNIQUE (scope_key, ...)`), so per-store email uniqueness comes for free.
- Existing-table migration rules (`packages/runtime/src/loader/tables.mjs:63-110`): a new column on an existing table must be nullable (line 85, "is added as not nullable; add it as nullable"); existing columns cannot change type or nullability; a unique key cannot be added to an existing table (line 100).

**Implication for plans.**
- **Plan 06-02, manifest and Task 1:** Do not create `customers` or `customer_addresses` in the new plugin. Decide this as follows:
  - **Keep `customers` as the identity and address owner.** Bump it to 0.2.0 with additive changes only: nullable columns such as `email_normalized`, `email_verified_at`, `deleted_at`, `marketing_opt_in`, and new services `create_customer`, `get_customer`, `find_by_email`, `update_customer`, `list_addresses`, `save_address`, `delete_address`, `anonymize_customer`. Keep the existing routes (staff).
  - **Create `customer-accounts` for credentials only.** Tables: `customer_credentials` (customer_id, password_hash, failed_count, locked_until), `customer_tokens` (verification and reset, hashed), `customer_sessions` (Path B in Q2). Manifest `dependencies`: `customers ^0.2.0`, plus `orders` only if it calls orders services (Q5).
- No dependency cycle results: orders → customers is already declared, customer-accounts → customers and customer-accounts → orders are one-way. The loader refuses cycles (`packages/runtime/src/loader/order.mjs:3-45` returns `cyclic`). So `customers` must never depend on `orders` or `customer-accounts`. Erasure fan-out goes by events (Q5).
- Customer groups (plan 06-02, CUS-07) belong in `customers` or `customer-accounts` as new tables. Either is allowed. New tables are not subject to the nullable-column rule.
- Orders and cart need a way to learn the customer id. With Path B in Q2 the customer id is not visible to cart routes. This must be resolved with the runtime change in Q2 or by an explicit `customer_id` body field the storefront sends (not trustworthy). Flag it for the owner.

---

## Q4: Webhook egress to dynamic URLs

**Finding.** `network.fetch` accepts only hosts listed verbatim in the plugin manifest, so a webhook plugin cannot reach per-store URLs registered at runtime. There is no wildcard or dynamic mode, and the manifest schema does not allow one. The runtime must change. The host does re-resolve DNS on every call and blocks private addresses, but it connects by hostname afterwards, so a rebinding window remains that no plugin code can close.

**Evidence.** `packages/runtime/src/host/network.mjs`:
- Line 82: `if (!(manifestOf(plugin)?.network?.domains ?? []).includes(host))` throws `network_domain_denied`. This is exact string match against a static list.
- Schema `packages/contracts/schemas/plugin-manifest.schema.json:81-101`: `network` has `domains` (1-50 items, pattern `^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$`, so no `*`) and `integer_amount_host`. `additionalProperties: false` blocks any new key. A conditional at lines 611-629 requires `network:fetch` when `network` is present.
- The domain list is part of the plugin approval: `packages/runtime/src/loader/registry.mjs:20-23` hashes `network_domains`, and `packages/runtime/src/plugin-admin/approval.mjs:35,107-111` makes the operator confirm it.
- Lines 79-80: only `https:` is accepted (http only when `allowLoopback`).
- Lines 84-99 (skipped when `allowLoopback` is true): `isPrivateName(host) || isPrivateAddress(host)` rejects; otherwise for a hostname, `resolve(host)` (default `dns.lookup(host, { all: true })`, line 61) runs and any private result throws `network_address_denied`. This runs inside every `call`, so a delivery re-resolves each time.
- Lines 130-136: `fetchImpl(target, { method, headers, body, redirect: 'manual', signal })` where `target` is the original `URL`. The connection resolves the hostname again, separately from the check at line 90. That is a time-of-check to time-of-use window for DNS rebinding. Redirects are not followed (line 134).
- `isPrivateAddress` (lines 12-34): IPv4 blocks 0/8, 10/8, 127/8, 224+ , 169.254/16, 172.16/12, 192.168/16, 100.64/10. IPv6 handles `::`, `::1`, `fc/fd`, `fe8x-feb`, `ff`, and IPv4-mapped only in dotted form via `/^::ffff:(\d+\.\d+\.\d+\.\d+)$/` (line 29). Not covered: the hex form `::ffff:7f00:1` (WHATWG URL serializes bracketed IPv6 literals in compressed hex, so a literal-IP host would arrive in that form; this URL behavior is [ASSUMED] from the URL spec, not run), `fec0::/10`, NAT64 `64:ff9b::/96`, 6to4 `2002::/16`, and IPv4 ranges 192.0.0.0/24, 192.0.2.0/24, 198.18.0.0/15, 198.51.100.0/24 and 203.0.113.0/24. The existing test at `packages/runtime/test/host/network.test.mjs:229,237` covers only dotted mapped addresses.
- Plugin side: `packages/plugin-sdk/src/scan.mjs:275` bars `node:dns`, `node:net` and `node:https`. The SDK has no DNS area, no IP-pinning option and no way to set a connect address or SNI (`FetchInit` allows `method`, `headers`, `body`, `timeout_ms`, `response`; `network.mjs:100-113`).

**What plugin code can and cannot do about D-13 (`06-CONTEXT.md:33`).**
- Can: validate the URL at registration (https only, reject literal IPs, `localhost` and `.local`/`.internal` names, cap length, strip userinfo); store it; call `network.fetch` once per attempt, so each delivery gets a fresh host-side resolve and private-address check; treat `network_address_denied` and `network_domain_denied` as non-retryable or low-retry failures; sign payloads with `crypto.hmac`.
- Cannot: resolve DNS itself, pin the connection to the checked IP, block IPv4-mapped hex-form or other missing ranges (those live in `isPrivateAddress`), or reach any host not in the static manifest list.
- D-13 as written ("using the resolved IP directly for the connection") is not achievable in the plugin. It is a host change.

**Implication for plans.**
- **Webhooks plan (06-03 or whichever holds WHK-01 to WHK-05):** Remove any manifest `network.domains` of `*` or per-store entries, and any plugin-side SSRF code presented as satisfying D-13. Do not claim "DNS rebinding blocked" for a plugin-only implementation.
- Runtime and contract change needed (owner decision):
  1. Add a manifest `network.dynamic` flag or a distinct capability (for example `network:fetch_dynamic`) in `plugin-manifest.schema.json`. Include it in the approval hash so an operator confirms it. Change `network.mjs:82` to allow any public host for such plugins, with https only.
  2. In `network.mjs`, connect to the validated address (pinned lookup or `node:https.request` with `lookup` set and `servername`/`Host` kept). The core dependency allow-list excludes `undici`, so this uses built-ins. How well Node's global `fetch` accepts a custom connect function without importing `undici` was not checked. This is [ASSUMED]; the owner's written exception is needed if `undici` is the answer.
  3. Extend `isPrivateAddress` for hex-form IPv4-mapped IPv6, `fec0::/10`, NAT64, 6to4 and the missing IPv4 ranges, with tests in `packages/runtime/test/host/network.test.mjs`.
  4. Add a negative test per roadmap criteria: rebinding (resolver returns public then private), and IPv4-mapped IPv6 literal.
- Until that lands, the webhooks plan can ship only with delivery to a fixed, manifest-declared set of hosts (for example a documented reverse proxy host). It cannot honestly meet per-store URLs.

---

## Q5: Cross-plugin services (orders, erasure)

**Finding.** A plugin can call another plugin's service only when the caller lists that plugin in its manifest `dependencies` and declares the `plugins:call` capability, and the callee lists the service name in its manifest `services`. Orders declares only two services, so `get_order`, `list_by_customer`, `list_guest_orders`, `claim_guest_orders` and `update_order_contact` do not exist, and `refundOrder` is a function behind an HTTP route, not a service. No erasure or privacy slot or event exists. Use new orders services for order history and an event-driven erasure request for PII.

**Evidence.**
- `packages/plugin-sdk/src/surface.mjs:58`: `plugins.call(input: { plugin: string; service: string; input?: Plain })`. `packages/plugin-sdk/src/facade.mjs:28` maps it to capability `plugins:call`.
- `packages/runtime/src/host/dispatch.mjs:145-177` (`createPluginsArea`): the caller must list the callee in `dependencies` (line 163, `capability_denied`, "is not listed in dependencies"); the callee must declare the service in `services` (line 172, `not_found`, "is not declared by"); the call goes to the declared handler (line 177). The manifest `services` item is `{ name, handler }`, `name` pattern `^[a-z][a-z0-9_]{0,40}$`, max 50 (`plugin-manifest.schema.json:63-80`).
- `plugins/orders/plugin.json:246` onward: `services` is `payment_event` (`paymentEvent`) and `reconcile_checkouts` (`reconcileCheckouts`). `grep` for `get_order`, `list_by_customer`, `list_guest_orders`, `claim_guest_orders`, `update_order_contact` finds nothing in `plugins/` or `packages/`. `refundOrder` is an exported function at `plugins/orders/src/payments.ts:455`, called by the `refund` route handler at `plugins/orders/src/index.ts:171` (route `POST /orders/:id/refund`, policy `orders:write`, `plugins/orders/plugin.json`). `GET /orders/:id` (`getOrder`, `index.ts:84`) needs staff `orders:read`.
- Orders columns that hold personal data: `email`, `ship_to` (json), `billing_address` (json), `customer_id`. See `plugins/orders/plugin.json` table `orders`. `order_lines`, `payments` and `order_changes` hold no direct contact data.
- Orders guest lookup (`plugins/orders/src/lookup.ts:23-52`) calls the customers service `match_email`. That is the only existing cross-plugin service call from orders.
- `data.list` filters (`packages/contracts/specs/data-api.md:14,29`): `where` is equality or `eq, ne, gt, gte, lt, lte, in`; no `like`, no case-insensitive match. Cursor pagination with `limit` 1 to 200. So claiming guest orders by email needs a normalized, lowercase email column on orders (additive nullable column) or a scan.
- Events: `packages/contracts/event-catalog.json` lists four events (`order.placed`, `payment.status_changed`, `payment.refunded`, `payment.dispute_opened`). The catalog `note` says "Additions go through the RFC process." No erasure, privacy or customer event is catalogued, and `grep -i erasure|privacy|gdpr|anonym|pii` finds nothing in `event-catalog.json`, `slots.json`, the schemas or `public-surface.json`.
- Event rules: `packages/runtime/src/host/index.mjs:140-146` requires an emitted event name in the plugin's `events.emits`; `packages/runtime/src/host/events.mjs:51-60` requires a subscribed name in `events.subscribes`. Only catalogued events are schema-validated (`events.mjs:102-110`); an uncatalogued name passes with any plain payload. Names match `^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){0,4}$` (line 11).
- Delivery: with the outbox bound, `emit` appends a row and returns `{ queued: true }` (`events.mjs:126-135`). `packages/runtime/src/outbox/relay.mjs:39-66` delivers to each subscriber, records successes per subscriber in `processed_events` (lines 30-37, so a retry skips ones already done), and on a failure calls `outbox.fail`, which retries with exponential backoff and marks the row `dead` after `maxAttempts` (`packages/runtime/src/outbox/outbox.mjs:20-21,117-133`). A dead row can be reset (`outbox.mjs:139`). Handlers still must be idempotent. Events nest at most `MAX_DEPTH = 4` (`events.mjs:13`) when delivered in-process.
- A plugin subscribed through `events.on` receives only the payload; a plugin claiming the `event-subscriber` slot receives the whole envelope through `handleEvent` (`events.mjs:62-71`).

**Recommended pattern.**
- **(a) Customer order history.** Add services to `orders` (additive, version 0.2.0): `list_by_customer` (input `customer_id`, `limit`, `cursor`; output order summaries and `next_cursor`), `get_order_for_customer` (checks `customer_id` ownership), `claim_guest_orders` (input `customer_id`, `email`; sets `customer_id` where it is null and the normalized email matches; the caller must only pass a verified email) and `update_order_contact`. Return only fields safe for a customer (no `payments.provider_ref`). The customer-accounts plugin lists `orders` in `dependencies` and `plugins:call` in `capabilities`. This is a synchronous read, so a service is the lowest-coupling choice; an event cannot answer a request. Add a nullable `email_normalized` column to `orders` for the claim.
- **(b) PII erasure across plugins.** Use events, not hard-coded plugin names. The privacy-retention plugin emits `privacy.erasure_requested` with `{ request_id, customer_id }` and any contact email hash needed; it names no other plugin. Every plugin that stores customer PII (customers, customer-accounts, orders, cart, plus any later plugin) lists the event in `events.subscribes`, subscribes in `activate`, anonymizes its own tables idempotently, and emits `privacy.erasure_completed` with `{ request_id, plugin }` (each plugin declares it in `events.emits`). The privacy plugin tracks completion per request in its own table and marks the request done when all subscribers it expects have reported. At-least-once delivery with per-subscriber dedupe makes this safe. The privacy plugin needs a way to know the expected subscriber set: the cheapest is the plugin list from its settings or a manifest convention (a `features` entry such as `privacy.erasure`, `plugin-manifest.schema.json:102-110` allows free `features` strings), but no SDK method reads other plugins' manifests, so this is open (see below).
- **Do not** have privacy-retention call `anonymize_customer` on named plugins with `plugins.call`. That hard-codes plugin names and creates dependency edges from a cross-cutting plugin to every data owner.
- Add both event names and payload schemas to `packages/contracts/event-catalog.json` through an RFC before code (ARCH-01, ARCH-06). Without catalog entries the payloads are unvalidated.

**Implication for plans.**
- **Plan 06-02:** `getMyOrders`, `claimGuestOrders` and the order-contact update must call the new orders services above. Replace `plugin:'privacy-retention', service:'request_erasure'` (plan line 226) with emitting `customer.deletion_requested` plus the privacy event flow. Remove the "or directly inserts into erasure_requests" branch, which writes another plugin's table.
- **Orders plan (add one):** add the services and handlers to `plugins/orders/plugin.json` and `src/index.ts`, bump to 0.2.0, update dependents' ranges.
- **Privacy plan:** subscribe/emit pattern above; remove references to an "erasure walk" over tables (`06-CONTEXT.md:98`) because a plugin cannot read another plugin's tables (`data:own`).
- **Refunds (returns plan):** `refundOrder` is not callable by another plugin. Add an orders service `refund_order` that wraps it with an operation key, or the returns plugin must use the existing staff route (not possible from a plugin).

---

## Required new work outside Phase 6 plugins

The Phase 6 plans depend on these changes. None exists now. The owner decides which to approve, defer or reject.

| # | Change | Files that change | Blocks |
|---|--------|-------------------|--------|
| R1 | SDK password methods `crypto.password_hash` and `crypto.password_verify` (Argon2id via `password.mjs`, scrypt fallback), capability `crypto:use` | `packages/contracts/public-surface.json`, `packages/plugin-sdk/src/surface.mjs`, `facade.mjs`, `host-fake.mjs`, `packages/plugin-sdk/types`, `packages/runtime/src/host/areas.mjs`, contracts RFC | Customer accounts (any sign-in) |
| R2 | Customer session path: either (A) a runtime customer authenticator, persisted `customer_sessions`, `request.actor` passed to plugin routes, and an authenticated-customer policy that manifests can name; or (B) accept plugin-held tokens over a `publishable` route and a custom header | `packages/runtime/src/http/layer.mjs`, `rbac/customer-session.mjs`, `loader/routes.mjs`, `plugin-manifest.schema.json` `route_policy` | Customer accounts, order history, cart-to-customer link |
| R3 | Dynamic network egress: new manifest flag or capability, host change in `network.mjs:82`, pinned-IP connect, extended `isPrivateAddress`, new tests | `plugin-manifest.schema.json`, `packages/runtime/src/host/network.mjs`, approval and registry hashing, `network.test.mjs` | Outbound webhooks to per-store URLs; D-13 rebinding claim |
| R4 | Orders services (`list_by_customer`, `get_order_for_customer`, `claim_guest_orders`, `update_order_contact`, `refund_order`) and nullable `email_normalized` column | `plugins/orders/plugin.json`, `src/index.ts`, orders version bump | Customer order history, guest claim, returns |
| R5 | Customers 0.2.0: additive nullable columns and new services | `plugins/customers/plugin.json`, `src/index.ts` | Customer accounts layering |
| R6 | Event catalog entries for `privacy.erasure_requested`, `privacy.erasure_completed`, `customer.deletion_requested` through an RFC | `packages/contracts/event-catalog.json`, `rfc/` | PII erasure |
| R7 | A way for the privacy plugin to learn the expected erasure subscribers (open design question; a convention on manifest `features` plus a read-only SDK method, or an operator setting) | contracts, SDK surface | Erasure completion tracking |
| R8 | Plan hygiene: replace manifest policies `authenticated` and `public` with schema-valid values, drop the reserved `store_id` and `tenant_id` columns from plan manifests, and correct `random_bytes` to base64 | `06-0*-PLAN.md` | Every plan with routes or tables |

## Not verified

- No code was run. The WHATWG hex-form serialization of IPv6 literals, Node `fetch` pinned-connect behavior without `undici`, and whether the HTTP layer forwards a plugin's `set-cookie` header are unconfirmed.
- Whether the `publishable` gate accepts a custom session header and what idempotency rules it enforces on a sign-in route was not read.
- Plans other than 06-02 were not re-read line by line; the plan line numbers cited are from `06-02-PLAN.md` only.
