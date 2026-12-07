# Phase 6: Remaining core plugins (3b) - Context

**Gathered:** 2026-12-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Ship the remaining required core plugins so a store is complete on install: discounts and promotions, outbound webhooks, full customer accounts and sign-in, fulfillment and returns, notification templates with an email sender, translations, privacy and retention, bulk APIs, and cache headers. Every plugin ships on the same SDK as community plugins. Admin UI, the signed registry, and the storefront starter remain in Phase 7.

</domain>

<decisions>
## Implementation Decisions

### Discounts and promotions
- **D-01:** The promotion plugin supports three code types at launch: percentage, fixed amount, and free shipping. Free shipping zeroes the shipping adjustment line rather than touching item prices. — **Reversibility:** costly — the code-type enum is stored in the database and published in the API contract.
- **D-02:** Codes have an optional target list (specific products, categories, or customer groups). An empty target list means the code applies to the whole cart. — **Reversibility:** costly — target associations are stored in a join table; removing them later would require a migration and an API version bump.
- **D-03:** Concurrent redemption of a usage-capped code uses an atomic conditional update (`UPDATE codes SET uses_remaining = uses_remaining - 1 WHERE id = ? AND uses_remaining > 0`) and checks affected rows. The same pattern as the Phase 4 stock reservation. No separate lock table. — **Reversibility:** reversible.
- **D-04:** Validity is evaluated in the store's configured time zone, with the boundary instant inclusive on start and exclusive on end, so DST transitions do not silently extend or shorten a code's window. — **Reversibility:** reversible.
- **D-05:** The discount reduces the taxable base before tax is applied, consistent with the existing cart totals pipeline (`plugins/cart/src/totals.ts` adjustments array with `kind: 'discount'`). — **Reversibility:** costly — changing when tax is applied after a contract is published requires a versioned totals change.

### Customer sign-in and account lifecycle
- **D-06:** Customer sessions are carried in an `httpOnly` cookie with `SameSite=Lax`, consistent with the admin session approach already in the runtime and the payment cookie policy (Phase 5). — **Reversibility:** costly — changing the session carrier after launch requires coordinating with every storefront integration.
- **D-07:** Email verification is off by default per store (CUS-04). A store turns it on through settings. — **Reversibility:** reversible.
- **D-08:** Guest orders are claimable after email verification only (CUS-05). After the customer verifies their email, a claim endpoint associates guest orders that share that email. No automatic background merge runs before verification. — **Reversibility:** reversible.
- **D-09:** Password reset links expire after 15 minutes. The outbox record for the reset message is redacted (the link replaced with a placeholder) after 24 hours. — **Reversibility:** reversible.
- **D-10:** When a customer logs in with an active guest cart, the guest cart lines are merged into the customer's cart (or a new cart is created for them if none exists). The merge uses the same adjustment and totals pipeline already in the cart plugin. — **Reversibility:** reversible.

### Outbound webhooks
- **D-11:** Webhook subscribers are per-store. Each store registers its own endpoints. No cross-store delivery. Consistent with the store-scoped data model (project rule). — **Reversibility:** costly — adding platform-wide subscribers later would require a schema change and new authorization model.
- **D-12:** Delivery runs as a job tick job, reusing the Phase 4 job tick lock. No new process or thread. The delivery loop runs alongside reservation expiry and reconciliation. — **Reversibility:** reversible.
- **D-13:** SSRF / DNS rebinding is blocked by resolving the hostname before connecting and checking the resolved IP against RFC-1918, loopback (127.0.0.0/8, ::1), link-local (169.254.0.0/16, fe80::/10), and IPv4-mapped IPv6 (::ffff:0:0/96) ranges. The connection is refused if the IP falls in any blocked range. DNS rebinding (a hostname that resolves to a private IP after the check) is handled by using the resolved IP directly for the connection. The roadmap success criteria name DNS rebinding and IPv4-mapped IPv6 as required negative tests. — **Reversibility:** reversible.
- **D-14:** An endpoint that fails repeatedly is disabled after the backoff window (~24 h, WHK-05) with a flag in the subscriber row. The admin API exposes a re-enable action alongside the delivery log. — **Reversibility:** reversible.
- **D-15:** Webhook event envelopes follow WHK-01: `{ id, type, time, data, tenant_id, store_id, api_version }`. Each event carries a snapshot of the primary entity with an allow-listed set of fields (WHK-03). Event schemas are defined per event type in the contracts package. — **Reversibility:** costly — the envelope shape is a published contract.

### Notification templates and email sender
- **D-16:** Notification templates are stored as database rows, keyed by `(store_id, locale, event_name)`. Default templates for the four required events (order confirmation, shipping confirmation, password reset, email verification) are seeded at first boot per store (NTF-03). — **Reversibility:** costly — the storage model is published in the notification API contract.
- **D-17:** The built-in renderer is logic-less (no conditionals, no loops, no scripts). All variable substitutions are always HTML-escaped. No opt-out / raw HTML marker. — **Reversibility:** costly — adding raw output later would change the template syntax contract.
- **D-18:** The locale fallback chain for rendering is: requested locale → store default locale → English. If no template exists at any level, the message is queued in the outbox without a body and a warning is logged. — **Reversibility:** reversible.
- **D-19 (superseded 2026-12-07: core ships no mail library; email providers are plugins, with `email-resend` as the reference; see plan 06-17):** The nodemailer email sender is a core plugin in `plugins/` (alongside `notification-local`), not an optional reference plugin. It is enabled by installing it and providing SMTP credentials through plugin settings (same pattern as the Razorpay plugin — no env vars). It fills the `notification` slot alongside `notification-local`. — **Reversibility:** costly — moving it out of core later would break stores that depend on it being present.

### Carried forward from prior phases (not re-decided)
- Local CI only, no hosted runner (Phase 5 D-01/D-02). Every plan verifies with `npm run ci:local`.
- Plugins live in `plugins/` and import only the SDK; core names no plugin (Phase 5 D-03).
- Money is integer minor units, server computes every total (Phase 5 D-06).
- Every mutating route is idempotent; events go through the transactional outbox (Phase 5 D-10).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements and roadmap
- `.planning/REQUIREMENTS.md` — Full requirement text for PRM-01–05, WHK-01–09, CUS-01–07, FUL-01–03, NTF-01–06, RET-01–06, CDM-12, and all Phase 6 requirements.
- `.planning/phases/06-remaining-core-plugins-3b/06-CONTEXT.md` — This file.

### Prior phase decisions (locked)
- `.planning/phases/05-checkout-skeleton-and-invite-only-alpha-3a/05-CONTEXT.md` — Decisions D-01 through D-37 that carry forward.

### Existing plugin foundations
- `stallforge-monorepo/plugins/cart/src/totals.ts` — Adjustments array with `kind: 'discount'`; discount plugin appends rows here.
- `stallforge-monorepo/plugins/orders/src/transitions.ts` — `fulfillment_state` dimension and state sets; fulfillment plugin builds on these.
- `stallforge-monorepo/plugins/orders/src/payments.ts` — `refundOrder` and `captureOnFulfillment`; fulfillment plugin calls these.
- `stallforge-monorepo/plugins/notification-local/src/index.ts` — Existing notification-slot provider; template engine and email sender sit alongside it.
- `stallforge-monorepo/packages/runtime/src/host/events.mjs` — Outbox interface; outbound webhook delivery reads from here.
- `stallforge-monorepo/packages/runtime/src/audit/audit.mjs` — Audit retention pattern; PII retention follows the same model.

### Contracts
- `stallforge-monorepo/packages/contracts/` — Slot shapes, manifest types, and data-API types that Phase 6 must not break without a version bump.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `plugins/cart/src/totals.ts` adjustments pipeline: discount plugin appends a `{ kind: 'discount', amount }` row; no change to the pipeline itself.
- `packages/runtime/src/audit/audit.mjs` retention pattern: PII retention per data class mirrors the existing `retentionDays` parameter.
- Phase 4 job tick lock: webhook delivery loop, reset-link redaction, and retention housekeeping all register as job tick jobs without new infrastructure.
- Phase 4 idempotency layer (`inbound_events`): outbound webhook deduplication on the subscriber side can reuse the same table with a `webhook_delivery` source prefix.
- Phase 4 number series: order numbers are already issued and tracked; fulfillment records use a separate series.

### Established Patterns
- Plugins live in `plugins/<name>/src/index.ts`, export a default `PluginModule` and optional `handlers`, and import only from `#sdk`.
- Settings are declared in `plugin.json` and read via `ctx.sdk.settings.get(key)` — no `process.env` in plugins (enforced by the scanner).
- Atomic conditional updates for concurrency (stock reservation pattern) — discount redemption uses the same approach.
- Slot contract suites in `packages/contracts/` must pass for every slot filled. The notification slot already has a suite; the fulfillment/shipping slot suite exists and must be extended for the full fulfillment record.

### Integration Points
- Discount plugin → cart totals pipeline (`adjustments` array).
- Fulfillment plugin → orders `fulfillment_state` and `payments.refundOrder`.
- Notification template engine → `notification-local` and new `notification-email` plugins.
- Outbound webhook delivery → runtime outbox and job tick.
- Customer sign-in → existing customer actor type and session token shape (Phase 5).
- PII erasure → audit log and all plugin tables that store customer data (erasure walk).

</code_context>

<specifics>
## Specific Ideas

- Discount concurrent redemption must have a named negative test proving no oversell, mirroring the stock reservation test.
- Outbound webhook SSRF tests must cover DNS rebinding and IPv4-mapped IPv6 explicitly (named in the roadmap success criteria).
- Password reset links must be redacted from the outbox after 24 h — the redaction runs as a job tick job, not inline.
- The nodemailer plugin credentials (SMTP host, port, user, password) are declared as `type: "secret"` in its `plugin.json` settings array, so the admin will render masked inputs when phase 7 ships.

</specifics>

<deferred>
## Deferred Ideas

- Platform-wide webhook subscribers (cross-store) — belongs in a later phase when multi-store operations are needed.
- Raw / unescaped variable output in notification templates — deferred; the always-escape rule is locked for now.
- Visual email builder — deferred post-1.0 (NTF-04 notes it as an optional plugin).
- Customer groups used by the pricing table — the group model is delivered here (CUS-07) but price-table integration with groups is a Phase 7 or later concern once the admin is available.
- OpenAPI document — still deferred (Phase 5 D-25 stands).

</deferred>

---

*Phase: 6-Remaining core plugins (3b)*
*Context gathered: 2026-12-07*
