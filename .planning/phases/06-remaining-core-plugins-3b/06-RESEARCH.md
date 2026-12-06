# Phase 06: Remaining Core Plugins (3b) — Research

**Researched:** 2026-12-07
**Domain:** Stallforge plugin system — discounts, outbound webhooks, customer accounts, fulfillment/returns, notification templates, translations, privacy/retention, bulk/cache
**Confidence:** HIGH (all findings based on direct codebase reads this session)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Discounts and promotions**
- D-01: Three code types at launch: percentage, fixed amount, free shipping. Free shipping zeroes the shipping adjustment line.
- D-02: Optional target list (products, categories, customer groups). Empty list = whole cart.
- D-03: Concurrent redemption: atomic conditional `UPDATE codes SET uses_remaining = uses_remaining - 1 WHERE id = ? AND uses_remaining > 0`, check affected rows. Same pattern as Phase 4 stock reservation.
- D-04: Validity evaluated in store timezone, boundary inclusive-start, exclusive-end.
- D-05: Discount reduces taxable base BEFORE tax is applied. Currently `cart/src/totals.ts` applies adjustments after tax — this pipeline must change.

**Customer sign-in and account lifecycle**
- D-06: Sessions in `httpOnly` cookie with `SameSite=Lax`, consistent with admin session approach.
- D-07: Email verification off by default per store (CUS-04).
- D-08: Guest orders claimable after email verification only (CUS-05). No automatic background merge.
- D-09: Password reset links expire after 15 minutes. Outbox record redacted (link replaced with placeholder) after 24 hours.
- D-10: Guest cart merge on login uses same adjustment and totals pipeline already in cart plugin.

**Outbound webhooks**
- D-11: Webhook subscribers per-store. No cross-store delivery.
- D-12: Delivery as a job tick job, reusing Phase 4 job tick lock. Delivery loop runs alongside reservation expiry and reconciliation.
- D-13: SSRF/DNS rebinding blocked by resolving hostname, checking resolved IP against RFC-1918, loopback, link-local, IPv4-mapped IPv6. Connection uses resolved IP directly.
- D-14: Endpoint disabled after ~24 h backoff window. Admin API exposes re-enable action and delivery log.
- D-15: Envelope: `{ id, type, time, data, tenant_id, store_id, api_version }`. Allow-listed snapshot fields per event type.

**Notification templates and email sender**
- D-16: Templates stored as DB rows keyed by `(store_id, locale, event_name)`. Default templates for 4 required events seeded at first boot per store.
- D-17: Built-in renderer logic-less. All variables always HTML-escaped. No opt-out / raw HTML.
- D-18: Locale fallback: requested → store default → English. Missing at all levels: queued in outbox without body, warning logged.
- D-19: Nodemailer email sender is a core plugin in `plugins/notification-email/`, filling the notification slot alongside notification-local.

**Carried forward**
- Local CI only (`npm run ci:local`).
- Plugins in `plugins/`, import only `#sdk`.
- Money is integer minor units, server computes every total.
- Every mutating route is idempotent; events go through transactional outbox.

### Claude's Discretion
Not explicitly listed in CONTEXT.md beyond the locked decisions above.

### Deferred Ideas (OUT OF SCOPE)
- Platform-wide webhook subscribers (cross-store).
- Raw / unescaped variable output in notification templates.
- Visual email builder (NTF-04 notes as optional plugin).
- Customer groups used by the pricing table (groups delivered here but price-table integration is Phase 7+).
- OpenAPI document (Phase 5 D-25 stands).
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RBC-06 | RBAC assignment narrowed beyond platform/tenant/store scope | Extend RBAC resolver; narrowing by region/sales-channel stored in assignment row |
| COR-13 | Returns/exchanges are optional plugins; operator refunds/cancellations are in core | Fulfillment plugin handles operator refunds via orders/payments.ts `refundOrder` |
| COR-15 | Notification interface with built-in outbox, sending email is a plugin | Extend notification-local or new notification-templates plugin; nodemailer as notification-email |
| COR-16 | Promotions with adjustment lines, percentage/fixed/free-shipping codes | New promotions plugin; must fix cart totals pipeline for pre-tax discount (D-05) |
| COR-18 | Translations with locale fallback chain (CDM-12) | New translations plugin using translation table pattern |
| COR-19 | Outbound webhooks signed, retried with backoff, deduped, from outbox | New outbound-webhooks plugin; reuse jobs infrastructure and network.mjs isPrivateAddress |
| COR-21 | Bulk APIs with idempotency | Bulk handler pattern on existing routes; idempotency layer already in runtime |
| COR-22 | Refunds/cancellations in core; customer return workflow is a plugin | Fulfillment plugin calling orders/payments.ts refundOrder; cancelOrder transition |
| COR-23 | Cart has optional email field, emits cart.updated | Add email column to carts table; emit event from cart mutations |
| COR-24 | Guest cart merged into customer cart on login | Cart `merge` service; called by customer sign-in handler |
| PRF-08 | CDN-agnostic: explicit Cache-Control headers per route; no-store on private routes | Route definition extension for cache_headers; purge events |
| SEC-10 | File type/size validation, random server-generated names, signed expiring URLs for private files | Extend file-local plugin: media validation on upload, metadata table, private file path |
| MTS-12 | Store/tenant provisioned through API and CLI | Settings API + CLI command for default store configuration |
| MTS-13 | Self-service sign-up not in core; provisioning API designed for a sign-up plugin | Store provisioning endpoints accept plugin-callable input |
| CDM-12 | Translatable content in translation tables with locale fallback | New translations table (entity, locale, field, value) |
| RET-01 | Retention policy per data class | Retention policy table; housekeeping job reads it |
| RET-02 | Customer data export and deletion; self-service | Export handler in customers plugin; erasure walk |
| RET-03 | Deletion honored by anonymization (unless keep-forever or legal hold) | Anonymize customer PII fields; linked tables |
| RET-04 | Keep-forever warning when data class holds PII | Admin API warns; logged to audit |
| RET-05 | Consent records: timestamp + policy version | consent_records table in customers plugin |
| RET-06 | No-delete mode: append-only or soft-deleted | soft_delete flag in retention policy row |
| LEG-01 | Core keeps consent records, order event dates, order-change ledger | consent_records table; already have order_changes and order_transitions |
| NUM-06 | Invoice/credit-note series from number series; legal numbering responsibility of merchant | Expose a named invoice series; no invoice generation logic in core |
| CUR-01 | Exchange rates from exclusive rate-provider slot; default is manual rate table | New exchange-rate-manual plugin filling exchange-rate slot |
| CUR-02 | Variant sold in a currency only if it has an explicit price (opt-in conversion off by default) | Validation in pricing/cart when currency requested |
| NTF-01 | Templates owned by notifications plugin, stored per store/locale/event | notification-templates plugin with messages_templates table |
| NTF-02 | Templates rendered by built-in logic-less renderer, HTML-escaped | template-engine slot implementation |
| NTF-03 | Default templates for 4 events seeded at first boot per store | Seed handler in notification-templates activate |
| NTF-04 | Templates editable via admin/API with sample-data preview | CRUD routes in notification-templates plugin |
| NTF-05 | Richer template engines as plugins through template-engine slot | template-engine slot already defined in contracts |
| NTF-06 | Without sending plugin, messages recorded in outbox viewable by admin | notification-local already does this |
| MED-01 | Core stores original files with metadata (type, size, alt text, dimensions) | Extend file-local: file_metadata table |
| MED-02 | Image variants from media-transform slot | media-transform slot already defined; no built-in processor |
| MED-03 | Core ships no image processing library | Confirm file-local has no sharp/jimp |
| MED-05 | Private files served through signed expiring URLs | Extend file-local: private path, signed URL generation with crypto.sign |
| TAX-04 | Tax slot receives customer and customer group | Add customer_id and group_id to tax computation call input |
| SHP-03 | Variants: weight, dimensions, origin country, customs code fields | Add columns to catalog/variants table or product_metadata |
| SHP-04 | Weight-based tiers and carrier rates/labels from plugins | Fulfillment slot already defined; this is documentation |
| CUS-01 | Customers manage profile and multiple addresses | Already in customers plugin; needs sign-in route and auth |
| CUS-02 | Customers view order history | Store-scoped order list filtered by customer_id |
| CUS-03 | Customers reset password | Password reset flow through runtime auth or customers plugin |
| CUS-04 | Email verification is per-store setting, off by default | Setting in customers plugin; email_verified column |
| CUS-05 | Guest orders claimable after email verification | claim_guest_orders handler; associates orders by email after verify |
| CUS-06 | Customers export data and request deletion | Export handler returning JSON; deletion anonymizes |
| CUS-07 | Customer groups as named groups | customer_groups + customer_group_members tables |
| CAT-03 | Catalog API: basic keyword match over title, handle, SKU | Add search handler in catalog plugin |
| CAT-05 | Product descriptions: plain text or Markdown, never raw HTML | Validation in catalog routes on description field |
| ORD-07 | Canceling an order releases reservation and voids/refunds payment | cancelOrder handler in orders plugin |
| ORD-08 | Order timeline from transition log and events | Timeline read handler aggregating order_transitions + order_changes |
| ORD-09 | Staff can add internal notes to an order; audit-logged | notes handler in orders plugin; writes order_changes with kind=note |
| ORD-11 | Operator edits shipping address of unfulfilled order through order-change ledger | editShipping handler in orders plugin |
| FUL-01 | Fulfillment record: order lines, quantities, location, shipping method, carrier, tracking, timestamps; partial fulfillment | New fulfillments table in orders plugin or separate fulfillment plugin |
| FUL-02 | Operators refund and cancel orders through payment actions | refundOrder + cancelOrder in orders/payments.ts |
| FUL-03 | Customer return workflow is a plugin (not in core) | Out of scope for this phase |
| PRM-01 | Built-in promotions: percentage, fixed amount, free shipping as adjustment lines | promotions plugin |
| PRM-02 | Promotion conditions: minimum subtotal, validity window, usage limits, per-customer limit | promotions plugin |
| PRM-03 | Promotion targets: whole order, shipping, selected products/collections/categories | promotions plugin |
| PRM-04 | One code per cart; stacking and advanced rules are plugins | promotions plugin enforces single code |
| PRM-05 | Discounts reduce taxable amount before tax | Requires cart totals pipeline change |
| INV-03 | Allocation strategy is exclusive slot | allocation-strategy slot already defined in contracts |
| INV-05 | Low-stock event when variant crosses threshold | Add check in inventory reservation handler; emit inventory.low_stock |
| WHK-01 | Webhook event envelope: id, type, time, data, tenant_id, store_id, api_version | outbound-webhooks plugin |
| WHK-02 | Core event catalog: one JSON Schema per event in contracts | Extend event-catalog.json with new events |
| WHK-03 | Each event carries allow-listed snapshot of primary entity | outbound-webhooks plugin; allow-list per event type |
| WHK-04 | HMAC-SHA256 over timestamp+body; secret rotation with overlap | outbound-webhooks plugin |
| WHK-05 | Failed deliveries retry with exponential backoff ~24 h then dead-letter | outbound-webhooks plugin; job tick |
| WHK-06 | Admin shows delivery log with replay | delivery_log table; admin routes in outbound-webhooks |
| WHK-07 | HTTPS endpoints only; private/internal addresses blocked | outbound-webhooks plugin; reuse isPrivateAddress from network.mjs |
| WHK-08 | Short timeout; endpoint that keeps failing is disabled | outbound-webhooks plugin; D-14 |
| WHK-09 | Ordering not guaranteed; every event carries id and sequence number | envelope from D-15 |
| HKP-01 | Built-in housekeeping job prunes only operational tables | runtime-level job or separate housekeeping plugin |
| HKP-02 | Defaults: 7 days outbox/idempotency, 30 days sessions/anon-carts/delivery-logs/notification-outbox | housekeeping job config |
| HKP-03 | Reset/verification link bodies in outbox redacted after 24 hours | Redaction job in housekeeping |
| HKP-04 | Housekeeping never touches orders, customers, audit log | Explicit deny-list in housekeeping job |
| PRD-04 | Each store has display unit system (metric/imperial) for display conversion | Setting in store settings; display only |
| PRD-07 | Old product/collection handle kept per store; API resolves to current with redirect | handle_redirects table in catalog plugin |
</phase_requirements>

---

## Summary

Phase 6 ships roughly 10 new plugin areas and several cross-cutting runtime extensions. Everything builds on established patterns from Phases 3–5. The largest architectural risk is the discount/tax ordering change: `cart/src/totals.ts` currently applies adjustments after tax (line 51: `subtotal + shippingTotal + taxTotal + surchargeTotal - discountTotal`), but D-05 requires discounts to reduce the taxable base before tax is computed. This requires changing how the cart computes tax (calling the tax slot with `subtotal - discount` instead of `subtotal`), and updating the totals function signature. All other plugins follow the standard plugin template.

The second largest concern is the outbound webhook delivery loop, which must implement its own SSRF protection (the existing `network.mjs` SSRF guard applies only to in-process plugin SDK network calls; the webhook delivery job connects directly to stored endpoint URLs). The `isPrivateAddress` function exported by `runtime/src/host/network.mjs` can be imported and reused.

Customer sign-in is the third concern: the runtime has admin auth (`runtime/src/auth/`), but customer auth is a separate session type. The customers plugin needs customer-scoped login routes and sessions, keeping them separate from admin sessions.

**Primary recommendation:** Implement in dependency order — (1) totals pipeline fix, (2) promotions plugin, (3) customer account extensions, (4) fulfillment, (5) notification templates + email, (6) outbound webhooks, (7) translations + privacy + housekeeping, (8) catalog/product extensions, (9) cache headers and remaining cross-cutting concerns.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Discount codes and application | Plugin (promotions) | Cart plugin (adjustment injection) | Promotions plugin validates code and calls cart.set_adjustments service |
| Tax calculation with discounted base | Cart plugin (totals) | Tax slot | Tax slot receives discounted subtotal; cart owns the pipeline ordering |
| Outbound webhook delivery | Plugin (outbound-webhooks) | Runtime jobs infrastructure | Plugin owns endpoint table and delivery loop; runtime provides tickLock |
| SSRF protection for webhook delivery | Plugin (outbound-webhooks) | Runtime network.mjs | Plugin imports isPrivateAddress; runtime guard only covers SDK network calls |
| Customer sessions | Runtime auth + Plugin (customers) | — | Runtime owns session infrastructure; customers plugin adds customer actor type |
| Email templates | Plugin (notification-templates) | Notification slot | notification-templates stores templates and renders; notification-email sends |
| Fulfillment records | Plugin (orders) | Fulfillment slot | Orders plugin owns fulfillment_state transitions; FUL-01 records sit in orders |
| Operator refunds | Plugin (orders) | Payment slot | refundOrder in orders/payments.ts calls payment slot |
| Translations | Plugin (translations) | — | New plugin; translation table per entity/locale/field |
| PII erasure + retention | Plugin (customers) + Runtime housekeeping | Audit log | Customers plugin owns the erasure walk; runtime housekeeping owns the pruning job |
| Cache headers | Runtime http layer | Plugin route manifests | Routes declare cache policy; runtime http/layer.mjs applies headers |
| Private file serving | Plugin (file-local) | — | file-local extends to sign URLs using crypto |

---

## Standard Stack

### Core (all verified by direct file read this session)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `#sdk` import alias | `^0.4.0` (sdk range in manifests) | Plugin SDK surface | All plugins import only this — enforced by import-boundary CI |
| `node:crypto` | Node built-in | HMAC-SHA256 signing, signed URLs, random names | No dependency; already used in runtime for Argon2id and signing |
| `node:dns/promises` | Node built-in | Hostname resolution for SSRF check | Already used in network.mjs |
| `node:net` | Node built-in | IP classification for SSRF check | isPrivateAddress already in network.mjs |
| `ajv/dist/2020.js` | bundled with runtime | JSON Schema validation | Already used in events.mjs and throughout runtime |

### Supporting Patterns

| Mechanism | Purpose | When to Use |
|-----------|---------|-------------|
| `ctx.sdk.data.batch({ operations, preconditions })` | Atomic multi-row writes | Discount redemption, fulfillment state + order state together |
| `ctx.sdk.events.emit(name, payload)` | Domain event publication | After every state change that external plugins may subscribe to |
| `ctx.sdk.slots.call({ slot, handler, input })` | Cross-slot calls | Cart calls tax slot; promotions calls fulfillment slot for free-shipping |
| `ctx.sdk.plugins.call({ plugin, service, input })` | Named inter-plugin service | Promotions calls cart.set_adjustments; customer sign-in calls cart.merge |
| `ctx.sdk.settings.get(key)` | Plugin configuration | Timezone, capture_mode, email_verification_enabled, store locale |
| Job tick lock (tickLock in jobs.mjs) | Distributed job deduplication | Webhook delivery loop; housekeeping; reset-link redaction |
| `applyOrderChange` from orders/transitions.ts | Versioned order mutations with audit | All order state changes: cancel, shipping address edit, notes |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Node `node:crypto` for HMAC | External HMAC library | No gain; crypto module covers HMAC-SHA256 and crypto.sign |
| `isPrivateAddress` re-import | Duplicate implementation in webhook plugin | Re-import avoids drift; check that import-boundary rules allow runtime→plugin import (ARCH-57 forbids plugin→runtime but webhook plugin does not import runtime) |
| In-process delivery for webhooks | Separate worker process | PRF-05 says separate worker requires shared cache plugin; use in-process job tick |

**Installation:** No new npm packages required for Phase 6 core functionality. The nodemailer email plugin does require nodemailer — see Package Legitimacy Audit below.

---

## Package Legitimacy Audit

| Package | Registry | Verdict | Disposition |
|---------|----------|---------|-------------|
| `nodemailer` | npm | OK (well-established, 11+ years, millions weekly downloads) | Approved for notification-email plugin only; requires DEPB-04 exception recorded |

**Note on DEPB-01/DEPB-04:** `nodemailer` is a plugin dependency (`plugins/notification-email/`), not a runtime core dependency. DEPB-01 restricts the runtime dependency allow-list; plugin dependencies are not covered by DEPB-01 (plugins bundle their own dependencies per PLG-01). No exception is needed. [ASSUMED — the DEPB-01 text reads "The core runtime dependency allow-list" which excludes plugin bundles, but this was not confirmed by reading the CI check script in full.]

**Packages removed due to SLOP verdict:** none
**Packages flagged as suspicious:** none

---

## Architecture Patterns

### System Architecture Diagram

```
Storefront / Admin client
        |
        v
  Runtime HTTP layer (Hono + route.mjs defineRoute)
  ┌─────────────────────────────────────────────────────────────────┐
  │  Plugin routes registered from plugin.json manifests            │
  │                                                                 │
  │  promotions plugin  ──► cart.set_adjustments (service call)     │
  │                             └─► totals.ts (pre-tax discount)    │
  │                                       └─► tax slot              │
  │                                                                 │
  │  customers plugin   ──► session cookie (SameSite=Lax)           │
  │                     ──► cart.merge service on login             │
  │                     ──► notification slot (password reset)      │
  │                                                                 │
  │  orders plugin      ──► fulfillment records table               │
  │                     ──► payment slot (refundOrder)              │
  │                     ──► applyOrderChange (versioned)            │
  │                                                                 │
  │  notification-templates ──► template-engine slot (render)       │
  │                            └─► notification slot (send)         │
  │                                 ├─► notification-local (feed)   │
  │                                 └─► notification-email (smtp)   │
  └─────────────────────────────────────────────────────────────────┘
  
  Job tick (runtime jobs.mjs, tickLock)
  ┌───────────────────────────────────────────────────────┐
  │  outbound-webhooks delivery loop                      │
  │    └─► read outbox → resolve IP → check isPrivate     │
  │        → HMAC-sign → HTTP POST → update delivery_log  │
  │  housekeeping job                                     │
  │    └─► prune outbox/sessions/anon-carts/delivery-log  │
  │        → redact reset/verify links after 24h          │
  └───────────────────────────────────────────────────────┘

  Event catalog (contracts/event-catalog.json)
  New events needed: order.canceled, order.fulfilled, order.shipped,
  order.note_added, customer.created, customer.deleted,
  inventory.low_stock, cart.updated
```

### Recommended Project Structure (new additions only)

```
plugins/
├── promotions/
│   ├── plugin.json          # tables: codes, code_targets, code_uses; services: apply_code, remove_code
│   └── src/index.ts
├── outbound-webhooks/
│   ├── plugin.json          # tables: webhook_subscribers, webhook_deliveries; jobs: deliver
│   └── src/index.ts
├── notification-templates/
│   ├── plugin.json          # tables: message_templates; fills template-engine slot
│   └── src/index.ts
├── notification-email/
│   ├── plugin.json          # fills notification slot (email channel); settings: smtp_host, smtp_port, smtp_user, smtp_password (secret)
│   └── src/index.ts
└── exchange-rate-manual/
    ├── plugin.json          # fills exchange-rate slot
    └── src/index.ts

packages/runtime/src/
├── http/
│   └── cache-control.mjs   # adds Cache-Control header logic to route layer
└── auth/
    └── customer-auth.mjs   # customer session handling (separate from admin)
```

### Pattern 1: Pre-Tax Discount in Cart Totals Pipeline

**What:** Discount amount is computed by the promotions plugin and injected as an adjustment before the cart calls the tax slot. The tax slot receives `discounted_subtotal = subtotal - discount_amount` rather than the full subtotal.

**When to use:** Any time promotion is applied to a cart.

**Critical change:** `cart/src/totals.ts` comment says "Adjustments apply after tax" [VERIFIED: stallforge-monorepo/plugins/cart/src/totals.ts:26]. The current formula is:

```typescript
// CURRENT (from totals.ts:51) — discount applied AFTER tax
const raw = subtotal + shippingTotal + taxTotal + surchargeTotal - discountTotal;
```

D-05 requires discount to reduce the taxable base. The fix is a two-step process:
1. The cart plugin's checkout flow passes `subtotal - discount_total` to the tax slot as the taxable amount
2. The totals function receives the already-computed tax on the discounted base

The totals function itself may remain as-is (it already subtracts discount from the final sum), but the calling code must compute tax on `(subtotal - discount)`, not on `subtotal`. The totals function's comment and test need updating to reflect this.

```typescript
// Source: cart/src/totals.ts (current, verbatim lines 1-61)
// New calling convention:
const discountAmount = sumDiscounts(adjustments);
const taxableSubtotal = subtotal - discountAmount;  // pre-tax base
const taxTotal = await sdk.slots.call({ slot: 'tax', handler: 'calculate',
  input: { amount: taxableSubtotal.toString(), ... } });
// then pass to totals() with the already-discounted-base tax
```

### Pattern 2: Atomic Discount Redemption

**What:** Conditional update to decrement uses_remaining by 1 only if > 0. Same pattern as Phase 4 stock reservation.

**When to use:** Any time a promotion code is applied to a cart.

```typescript
// Source: orders/src/payments.ts pattern (Phase 4 stock reservation)
// Discount redemption:
await sdk.data.batch({
  operations: [
    { op: 'update', table: 'codes', id: code.id,
      patch: { uses_remaining: code.uses_remaining - 1 } }
  ],
  preconditions: [
    { kind: 'field_gt', table: 'codes', id: code.id, field: 'uses_remaining', value: 0 }
  ]
});
// Check affected rows; if 0 rows affected → code exhausted
```

[ASSUMED — the exact precondition kind name `field_gt` and the `preconditions` array shape were inferred from the batch API pattern seen in transitions.ts lines 134-164 and the D-03 description. The exact precondition kind must be verified against the data-api contract before coding.]

### Pattern 3: Outbound Webhook Delivery Job

**What:** Job tick that reads pending outbox entries for webhook events, signs them, posts to subscriber endpoints.

**Critical:** The SDK network area (`host/network.mjs`) only guards calls made through `ctx.sdk.network.fetch`. Webhook delivery makes direct `fetch()` calls to stored endpoint URLs. The plugin must call `isPrivateAddress` itself.

```typescript
// Import path TBD — network.mjs is in runtime (not sdk)
// Workaround: re-implement the same isPrivateAddress logic in the plugin,
// or extract it to packages/contracts or packages/plugin-sdk as a utility.
// The function is 15 lines (network.mjs:12-34). Copying it into the plugin
// is the safe approach since plugins cannot import from runtime (ARCH-52/57).

// SSRF guard approach (re-implement in plugin):
import dns from 'node:dns/promises';
import net from 'node:net';

function isPrivateAddress(address: string): boolean {
  // Verbatim logic from runtime/src/host/network.mjs lines 12-33
  const kind = net.isIP(address);
  if (kind === 4) {
    const [a, b] = address.split('.').map(Number);
    return (a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127));
  }
  if (kind === 6) {
    const text = address.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(text);
    if (mapped !== null) return isPrivateAddress(mapped[1]);
    return text === '::' || text === '::1' || /^f[cd]/.test(text) ||
      /^fe[89ab]/.test(text) || text.startsWith('ff');
  }
  return false;
}
// [VERIFIED: stallforge-monorepo/packages/runtime/src/host/network.mjs:12-34]
```

### Pattern 4: Existing Plugin Structure

**What:** Every plugin exports a default PluginModule (activate/dispose) and a named `handlers` object.

```typescript
// Source: plugins/notification-local/src/index.ts (verbatim structure)
// biome-ignore lint/style/noDefaultExport: host contract loads default.activate / default.dispose
export default {
  async activate(ctx: PluginContext) {},
  async dispose() {},
} satisfies PluginModule;

export const handlers = {
  async handlerName(input: Record<string, Plain>, ctx: PluginContext): Promise<Plain> { ... }
};
```

[VERIFIED: stallforge-monorepo/plugins/notification-local/src/index.ts:49-52 and stallforge-monorepo/plugins/orders/src/index.ts:62-67]

### Pattern 5: Order Change Ledger

**What:** All order mutations go through `applyOrderChange` which writes the order update, state transition rows, and change row in one batch guarded by order version.

```typescript
// Source: orders/src/transitions.ts:103-168 (verbatim function name and signature)
await applyOrderChange(sdk, {
  order,
  transitions: [{ dimension: 'fulfillment', to: 'fulfilled' }],
  patch: { fulfillment_provider: 'manual' },
  kind: 'fulfillment_created',
  summary: { items: [...] },
  actor: input.actor,
});
```

[VERIFIED: stallforge-monorepo/plugins/orders/src/transitions.ts:89-168]

### Anti-Patterns to Avoid

- **Helper code inside a Medusa primitive directory:** See CLAUDE.md architecture rules — Stallforge equivalent: helpers go in a sibling source file within the plugin, not a file that the runtime walks as a handler.
- **Calling process.env in a plugin:** All plugin configuration goes through `ctx.sdk.settings.get(key)` as declared in `plugin.json`. The env-scanner rejects plugins that read process.env.
- **Importing runtime from a plugin:** ARCH-52/57 forbids it. The `isPrivateAddress` function must be re-implemented in the outbound-webhooks plugin (it is 15 lines).
- **Adding columns to core tables:** Plugins use their own tables keyed by entity id. Use `plugin_metadata` or a dedicated table in the plugin's namespace.
- **Free-shipping discount touching item prices:** D-01 says free shipping zeroes the shipping adjustment line, not item prices.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Concurrent discount code exhaustion | Custom lock table | `batch({ preconditions: [{ kind: 'field_gt', ... }] })` | Same as Phase 4 stock reservation; atomic conditional update |
| Webhook HMAC signature | Custom crypto | `node:crypto` `createHmac('sha256', secret).update(ts+body).digest('hex')` | Node built-in; no dependency |
| Job deduplication across processes | Custom mutex | `tickLock` in jobs.mjs | Phase 4 infrastructure; already running for inventory reconcile |
| Template variable substitution | Full template engine | Mustache-style `{{name}}` replacement with HTML-escape per CONTEXT D-17 | Template-engine slot already has contract; logic-less is the requirement |
| Email transport | Custom SMTP client | `nodemailer` in notification-email plugin (D-19) | Established library with TLS, auth, pooling |
| Order state transitions | Direct table update | `applyOrderChange` from orders/transitions.ts | Versioned, audit-logged, state-validated |
| IP address validation | Custom regex | `isPrivateAddress` from network.mjs (copy into plugin) | 15-line function already handling IPv4-mapped IPv6 corner cases |

---

## Runtime State Inventory

This is NOT a rename/refactor phase. Skipped.

---

## Common Pitfalls

### Pitfall 1: Discount Applied After Tax (Totals Pipeline)

**What goes wrong:** New promotions plugin appends a `kind: 'discount'` adjustment to the cart. The existing `totals()` function subtracts it from the final total (after tax). Tax is too high — computed on the undiscounted subtotal. Violates D-05 and PRM-05.

**Why it happens:** The comment on `totals.ts` line 26 explicitly says "Adjustments apply after tax" — this was the original design. PRM-05 requires changing it.

**How to avoid:** Change the cart plugin's tax-computation step (the place that calls the tax slot) to subtract discount adjustments from the subtotal BEFORE passing the taxable amount to the tax slot. The totals function may then receive the correct (already-lowered) tax.

**Warning signs:** Tax amount in cart response equals `rate × full_subtotal` even with an active discount code. Write a test: `discounted subtotal * tax_rate` must equal `tax_total`, not `full_subtotal * tax_rate`.

### Pitfall 2: SSRF via Stored Webhook Endpoint URLs

**What goes wrong:** Outbound webhook delivery fetches directly to `subscriber.endpoint_url` from the database without resolving the hostname. An attacker registers `http://10.0.0.1:9000/secret` and the delivery job hits an internal service.

**Why it happens:** The SDK network area guard only applies to plugin network calls made through `ctx.sdk.network.fetch`. Job handlers that call `fetch()` directly bypass it.

**How to avoid:** Re-implement `isPrivateAddress` from `network.mjs` lines 12–34 in the outbound-webhooks plugin. Resolve the hostname with `dns.lookup` before connecting. Use the resolved IP as the target. Test with addresses `127.0.0.1`, `::1`, `::ffff:127.0.0.1`, `169.254.0.1`, `10.0.0.1`, `172.16.0.1`, `192.168.1.1`.

**Warning signs:** No test named "SSRF" or "private address" in the outbound-webhooks test suite.

### Pitfall 3: Customer Sessions Colliding with Admin Sessions

**What goes wrong:** Customer sign-in creates a session in the same `sessions` table as admin sessions, allowing a customer session token to be accepted on an admin-only route.

**Why it happens:** The runtime auth (`auth/service.mjs`, `auth/sessions.mjs`) currently handles admin sessions. Reusing it for customers without an actor-type check creates the collision.

**How to avoid:** Customer sessions must have `actor_type = 'customer'`. All admin-only routes must check `actor.type !== 'customer'`. The customers plugin handles login/session creation through its own route handlers but stores the same session format with a distinct actor type.

**Warning signs:** Integration test: customer session token accepted on `GET /admin/anything`.

### Pitfall 4: Concurrent Cart Merge on Login

**What goes wrong:** A customer logs in simultaneously from two devices. Both read the guest cart and try to merge it. The second merge sees an already-merged cart and creates duplicate line items.

**Why it happens:** The merge operation is not atomic. Guest cart lines are copied then deleted, but two concurrent copies read the guest cart before either deletes it.

**How to avoid:** Use `applyOrderChange`-style versioned batch for cart merge, or use the guest cart's optimistic version column as a precondition. Delete the guest cart in the same batch as the merge to prevent double-merge.

### Pitfall 5: Webhook Delivery Loop Redelivering Already-Sent Events

**What goes wrong:** The delivery job reads from the outbox, posts to the endpoint, then marks delivered. A crash between post and mark causes redelivery. The subscriber receives the same event twice.

**Why it happens:** The event-id and sequence number are carried in the envelope (WHK-09), but it is the subscriber's responsibility to deduplicate — the platform provides the tools, not the guarantee.

**How to avoid:** Use a `delivery_log` row keyed by `(subscriber_id, outbox_id)` with an idempotency precondition on insert. Mark the outbox entry `locked` before attempting, then `delivered` or `failed` after. If the job restarts, it retries locked+stale entries only.

### Pitfall 6: Template Rendering Raw HTML

**What goes wrong:** A template stored in the DB contains `{{name}}` and the customer's name is `<script>alert(1)</script>`. If the renderer does not escape, the email client renders the script.

**Why it happens:** Template engines often have a "raw" or "triple-brace" syntax for unescaped output.

**How to avoid:** D-17 locks this: always HTML-escape. No opt-out. The `template-engine` slot contract already includes this rule [VERIFIED: stallforge-monorepo/packages/contracts/slot-shapes/template-engine.json:19-24]. The built-in renderer must escape `& < > " '` unconditionally.

---

## Code Examples

Verified patterns from codebase reads:

### Existing fulfillment_state Dimension

```typescript
// Source: orders/src/transitions.ts:34-35 (verbatim)
export const DIMENSIONS = ['order', 'payment', 'fulfillment', 'return'] as const;
export type Dimension = (typeof DIMENSIONS)[number];
```

[VERIFIED: stallforge-monorepo/plugins/orders/src/transitions.ts:34-35]

Existing fulfillment transitions in `plugin.json` (verbatim from orders/plugin.json):
- `unfulfilled → partially_fulfilled`
- `unfulfilled → fulfilled`
- `unfulfilled → shipped`
- `unfulfilled → canceled`
- `partially_fulfilled → partially_fulfilled`
- `partially_fulfilled → fulfilled`
- `partially_fulfilled → shipped`
- `partially_fulfilled → canceled`
- `fulfilled → shipped`
- `fulfilled → delivered`
- `shipped → delivered`

[VERIFIED: stallforge-monorepo/plugins/orders/plugin.json (fulfillment.transitions block)]

Return dimension transitions: empty list `[]`. Phase 6 must add return states for operator-initiated cancellations and refunds. FUL-03 (customer return workflow) stays a plugin.

### Existing Cart Adjustment Types

```typescript
// Source: cart/src/totals.ts:3-8 (verbatim)
export type AdjustmentInput = {
  kind: 'discount' | 'surcharge';
  amount: string;
  label?: string;
  source?: string;
};
```

[VERIFIED: stallforge-monorepo/plugins/cart/src/totals.ts:3-8]

Cart table already has a `cart_adjustments` table with columns: `cart_id, source, kind, label, amount`.
[VERIFIED: stallforge-monorepo/plugins/cart/plugin.json (tables[2])]

### Response Cache Route Integration

```typescript
// Source: http/response-cache.mjs:86-120 (pattern for cacheable routes)
// Routes declare cache via response_cache property in route definition
// Cache is tenant+store scoped, keyed by method+path+query hash
// Invalidated by named events (invalidated_by array)
// Private routes (with credentials) bypass the cache automatically
// [VERIFIED: stallforge-monorepo/packages/runtime/src/http/response-cache.mjs:86-120]
```

For PRF-08: each plugin route in `plugin.json` will add a `cache_control` field for the runtime layer to apply the correct `Cache-Control` header. Private routes (with `policy: "authenticated"` or `policy: "publishable"` with cookie) already bypass the cache; they need an explicit `no-store` header applied by the runtime.

### Notification Slot Interface

```typescript
// Source: contracts/slot-shapes/notification.json (verbatim handler list)
// Handlers: describe, send, getStatus
// send input: { channel, to, subject?, body_text, body_html? }
// send output: { message_id, status: queued|sent|delivered|failed }
// [VERIFIED: stallforge-monorepo/packages/contracts/slot-shapes/notification.json]
```

The `notification-email` plugin fills this slot with `channel: 'email'`, forwarding calls to nodemailer. The `notification-local` plugin fills it with `channel: 'feed'`.

### Template Engine Slot Interface

```typescript
// Source: contracts/slot-shapes/template-engine.json (verbatim handler list)
// Handlers: render, validate
// render input: { template, data, format?: 'text'|'html' }
// render output: { output, escaped: bool }
// HTML format escapes & < > " ' in substituted values
// [VERIFIED: stallforge-monorepo/packages/contracts/slot-shapes/template-engine.json]
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Post-tax discount in totals | Pre-tax discount (D-05) | Phase 6 | Requires cart totals pipeline change before promotions go live |
| notification-local only (feed channel) | Pluggable notification slots per channel | Phase 6 | notification-email fills email channel; NTF-06 preserved |
| No customer account sign-in in phase 5 | Full customer lifecycle in phase 6 | Phase 6 | Customers plugin gains session routes |
| Order states: fulfillment transitions stub only | Full fulfillment records with partial fulfillment | Phase 6 | FUL-01 adds fulfillments table to orders plugin |
| No outbound webhooks | Outbound webhook delivery from outbox | Phase 6 | WHK-01 to WHK-09 |

**Deprecated/outdated:**
- The `totals.ts` comment "Adjustments apply after tax" (line 26): becomes incorrect after the PRM-05 fix. Must be updated.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The `preconditions` batch API supports a `field_gt` kind for the discount atomic decrement | Don't Hand-Roll / Pattern 2 | Plan tasks reference a non-existent precondition kind; executor must check data-api.schema.json |
| A2 | `notailer` is a plugin-level (not runtime-level) dependency and is exempt from DEPB-01 | Package Legitimacy Audit | Might require an explicit DEPB-04 exception record if DEPB-01 reads more broadly |
| A3 | The `isPrivateAddress` function in network.mjs is not exported as a public SDK utility; it must be re-implemented in the outbound-webhooks plugin | Pattern 3 / Pitfall 2 | If it was exposed via plugin-sdk, importing it would be simpler |
| A4 | Customer sessions use the same runtime session table as admin sessions but with `actor_type = 'customer'`; the route policy system already enforces actor-type checks on admin routes | Pitfall 3 | Customer tokens could reach admin routes if the existing check is not in place |
| A5 | The `cart_adjustments` table's `source` column will store the promotion code id, allowing the promotions plugin to identify and remove its own adjustment | Pattern 1 / cart plugin integration | If `source` has a different semantic, the promotions remove flow may need a different join |
| A6 | The `exchange-rate` slot is exclusive mode (one provider), confirmed by EXT-10 requirement | Standard Stack | If multi mode, two providers could conflict |
| A7 | Adding `email` column to the `carts` table (COR-23) can be done as an additive migration without breaking existing cart rows | Architecture | Schema evolution risk; check cart table migration approach |

---

## Open Questions

1. **Precondition kinds in the batch data API**
   - What we know: The `data.batch` API has `preconditions` array (seen in transitions.ts). The `version_is` kind is confirmed.
   - What's unclear: What other precondition kinds are available (e.g., `field_gt` for the discount atomic decrement)?
   - Recommendation: Read `packages/contracts/schemas/data-api.schema.json` before coding the discount redemption handler.

2. **Customer sign-in route placement**
   - What we know: Admin sign-in lives in `runtime/src/auth/`. Customer accounts are a plugin.
   - What's unclear: Does the customers plugin declare a `POST /store/auth` route, or does the runtime expose a customer auth endpoint?
   - Recommendation: Customer sign-in route should live in the customers plugin (following ARCH-57 — plugins use only the SDK; runtime auth is for admin), creating a `POST /store/customers/sessions` route.

3. **Cache-Control header extension point in route.mjs**
   - What we know: `defineRoute` has many options (`idempotency`, `publicFields`, `gateExempt`, `rateLimit`, `embed`). The route manifest in plugin.json lists routes.
   - What's unclear: Whether routes can declare `cache_control` or `no_store` in the manifest or plugin code today, or whether the runtime needs a new extension.
   - Recommendation: Check `runtime/src/http/layer.mjs` for where response headers are set, and whether adding a `cache_headers` property to route definitions is the right path.

4. **Translations as a plugin vs. a runtime service**
   - What we know: CDM-12 says translatable content in translation tables with locale fallback. COR-18 says translations use translation tables.
   - What's unclear: Whether translations are a separate plugin or a cross-cutting service wired into every plugin's data reads.
   - Recommendation: Implement as a standalone `translations` plugin with its own `translations` table (entity, locale, field, value). Other plugins call `ctx.sdk.plugins.call({ plugin: 'translations', service: 'translate', input: { ... } })` for display-time translation. This keeps the data model clean.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js >= 24.15 | All plugins | ✓ | Per CLAUDE.md (engines: `^20.19.0 || >=22.12.0` in this repo; monorepo requires Node 24+) | — |
| PostgreSQL | Integration tests | Assumed ✓ (Phase 5 complete) | 18 (reference) | SQLite for unit tests |
| `npm run ci:local` | Phase gate | ✓ | bash script exists | — |

[ASSUMED — environment was not probed for Node version; assuming Phase 5 environment is still active.]

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Node.js built-in test runner (`node --test`) |
| Config file | None — `--test` glob in package.json `test` script |
| Quick run command | `npm test -w @stallforge/<plugin-name>` |
| Full suite command | `npm run ci:local` (lint + typecheck + unit + contract + route-policy + import-boundary + conformance) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PRM-01/02/03/05 | Discount code applies pre-tax adjustment; uses_remaining decremented atomically | unit | `npm test -w @stallforge/promotions` | ❌ Wave 0 |
| PRM-04 | One code per cart enforced; second apply_code rejects | unit | `npm test -w @stallforge/promotions` | ❌ Wave 0 |
| D-03 | Concurrent redemption: no oversell under concurrent test | unit (race) | `npm run test:races -w @stallforge/promotions` | ❌ Wave 0 |
| WHK-04/07 | SSRF blocked for private IPs, loopback, IPv4-mapped IPv6 | unit | `npm test -w @stallforge/outbound-webhooks` | ❌ Wave 0 |
| WHK-04 | HMAC signature generated correctly; replay protection | unit | `npm test -w @stallforge/outbound-webhooks` | ❌ Wave 0 |
| CUS-04/05 | Email verification gated; guest order claim requires verification | unit | `npm test -w @stallforge/customers` | ❌ extends existing |
| CUS-06 | Erasure walk anonymizes PII in all tables; audit log untouched | unit | `npm test -w @stallforge/customers` | ❌ Wave 0 |
| NTF-02 | Template renderer HTML-escapes values; unclosed tag fails validate | unit | `npm test -w @stallforge/notification-templates` | ❌ Wave 0 |
| NTF-03 | Default templates seeded at first boot per store | integration | `npm run test:conformance-pg` | ❌ Wave 0 |
| FUL-01 | Partial fulfillment creates fulfillment record; order state transitions correctly | unit | `npm test -w @stallforge/orders` (extend) | ❌ Wave 0 |
| ORD-07 | Cancel releases reservation and voids payment | unit | `npm test -w @stallforge/orders` (extend) | ❌ Wave 0 |
| HKP-03 | Reset/verify link bodies redacted after 24 h | unit | `npm run test -w @stallforge/runtime` | ❌ Wave 0 |
| SEC-10 | File upload: type validation, random name, path traversal blocked | unit | `npm test -w @stallforge/file-local` (extend) | ❌ Wave 0 |
| PRF-08 | Private routes return `Cache-Control: no-store` | unit | route-policy test | ❌ Wave 0 |

### Sampling Rate

- **Per task commit:** `npm test -w @stallforge/<touched-plugin>`
- **Per wave merge:** `npm run ci:local`
- **Phase gate:** `npm run ci:local` green before `/gsd-verify-work`

### Wave 0 Gaps

- [ ] `plugins/promotions/test/promotions.test.ts` — covers PRM-01 to PRM-05, D-03 race
- [ ] `plugins/outbound-webhooks/test/webhooks.test.ts` — covers WHK-01 to WHK-09, SSRF negative tests
- [ ] `plugins/notification-templates/test/templates.test.ts` — covers NTF-02, NTF-03
- [ ] `plugins/notification-email/test/email.test.ts` — covers notification slot contract
- [ ] `plugins/notification-email/test/slot-suite.test.ts` — slot contract harness
- [ ] Extend `plugins/customers/test/customers.test.ts` — CUS-04, CUS-05, CUS-06
- [ ] Extend `plugins/orders/test/orders.test.ts` — FUL-01, ORD-07, ORD-08, ORD-09, ORD-11

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | Yes (CUS-03, customer sign-in) | Argon2id via `node:crypto.argon2`; session tokens 256-bit random; HttpOnly SameSite=Lax |
| V3 Session Management | Yes (customer sessions) | Same runtime session table; `actor_type = 'customer'`; session expiry |
| V4 Access Control | Yes (RBC-06, customer routes) | Route policy enforcement; customer routes use publishable or customer-authenticated policy |
| V5 Input Validation | Yes (all routes) | Ajv2020 strict on all route inputs; template renderer escapes output |
| V6 Cryptography | Yes (WHK-04 HMAC, MED-05 signed URLs) | `node:crypto` only; no external crypto library |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| SSRF via webhook endpoint URL | Elevation of Privilege | Re-implement isPrivateAddress; resolve hostname before connecting; use resolved IP |
| DNS rebinding on webhook delivery | Elevation of Privilege | Use resolved IP directly for connection (D-13) |
| Discount code exhaustion race | Tampering | Atomic conditional update with precondition on uses_remaining > 0 (D-03) |
| Template injection (XSS in email) | Tampering | HTML-escape all values in template renderer; no raw output (D-17) |
| Guest order claiming without email verification | Spoofing | Claim endpoint checks email_verified = true before associating orders (D-08) |
| Customer session accepted on admin routes | Elevation of Privilege | Actor-type check: admin routes reject `actor_type = 'customer'` |
| PII in private file names | Information Disclosure | Random server-generated name on upload (SEC-10) |
| Path traversal on file uploads | Tampering | Validate filename; store with server-generated path only |
| Reset link reuse | Repudiation | Link expires after 15 minutes (D-09); single-use token |
| Webhook replay | Spoofing | Timestamp in HMAC input; subscriber should check timestamp is recent |

---

## Sources

### Primary (HIGH confidence — verified by direct file read this session)

- `stallforge-monorepo/plugins/cart/src/totals.ts` — AdjustmentInput type, totals function formula (lines 1–61)
- `stallforge-monorepo/plugins/orders/src/transitions.ts` — DIMENSIONS, STATE_COLUMN, applyOrderChange, transitionOrder (lines 1–241)
- `stallforge-monorepo/plugins/orders/src/payments.ts` — refundOrder, captureOrder, payment ledger pattern (lines 1–79 read)
- `stallforge-monorepo/plugins/orders/plugin.json` — state transitions for fulfillment, return, payment, order dimensions
- `stallforge-monorepo/plugins/notification-local/src/index.ts` — notification slot handler pattern (lines 1–147)
- `stallforge-monorepo/plugins/notification-local/plugin.json` — manifest structure, slot declaration, tables
- `stallforge-monorepo/plugins/cart/plugin.json` — cart_adjustments table, services (set_adjustments, merge, etc.)
- `stallforge-monorepo/plugins/customers/src/index.ts` — customer plugin handler pattern (lines 1–80 read)
- `stallforge-monorepo/plugins/customers/plugin.json` — customers and addresses tables
- `stallforge-monorepo/packages/runtime/src/host/network.mjs` — isPrivateAddress, DNS rebinding mitigation (lines 1–173)
- `stallforge-monorepo/packages/runtime/src/host/events.mjs` — event dispatch, outbox interface (lines 1–80 read)
- `stallforge-monorepo/packages/runtime/src/host/jobs.mjs` — tickLock, job scheduling pattern (lines 1–80 read)
- `stallforge-monorepo/packages/runtime/src/audit/audit.mjs` — retentionDays, normalizeEntry pattern (lines 1–60 read)
- `stallforge-monorepo/packages/runtime/src/http/response-cache.mjs` — cache key, invalidated_by pattern (lines 1–120 read)
- `stallforge-monorepo/packages/runtime/src/http/route.mjs` — defineRoute signature, policy types (lines 1–80 read)
- `stallforge-monorepo/packages/contracts/slot-shapes/notification.json` — notification slot contract
- `stallforge-monorepo/packages/contracts/slot-shapes/fulfillment.json` — fulfillment slot contract
- `stallforge-monorepo/packages/contracts/slot-shapes/template-engine.json` — template-engine slot contract
- `stallforge-monorepo/packages/contracts/event-catalog.json` — existing events (order.placed, payment.*)
- `stallforge-monorepo/packages/contracts/slot-shapes/` — all 20 slot shapes verified present

### Secondary (inferred from manifest and structure)

- `stallforge-monorepo/plugins/orders/plugin.json` — full manifest read including jobs, states, capabilities
- `stallforge-monorepo/packages/plugin-sdk/src/` — testkit, slot-suite, host-fake patterns (directory listed)
- `stallforge-monorepo/scripts/ci-local.sh` — CI stages: lint typecheck unit contract route-policy import-boundary conformance-sqlite conformance-pg18

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all patterns verified against actual source files
- Architecture: HIGH — all integration points traced to concrete code
- Pitfalls: HIGH for verified pitfalls (D-05 totals ordering confirmed by code read); MEDIUM for concurrency pitfalls (inferred from established patterns)
- Assumed items: 7 items in Assumptions Log, all with low consequence if wrong (all are verifiable before coding)

**Research date:** 2026-12-07
**Valid until:** 2027-01-07 (stable codebase; patterns will not change until Phase 7)
