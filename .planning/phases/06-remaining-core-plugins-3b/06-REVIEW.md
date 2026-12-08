---
phase: 06-remaining-core-plugins-3b
reviewed: 2026-12-08T05:58:35Z
depth: standard
files_reviewed: 172
files_reviewed_list:
  - packages/contracts/event-catalog.json
  - packages/contracts/public-surface.json
  - packages/contracts/schemas/plugin-manifest.schema.json
  - packages/contracts/slot-shapes/tax.json
  - packages/contracts/slots.json
  - packages/contracts/src/manifest/validate.mjs
  - packages/contracts/src/net/blocked-address.mjs
  - packages/contracts/types/manifest.d.ts
  - packages/contracts/types/numbers.d.ts
  - packages/plugin-sdk/src/facade.mjs
  - packages/plugin-sdk/src/host-contract.mjs
  - packages/plugin-sdk/src/host-fake.mjs
  - packages/plugin-sdk/src/surface.mjs
  - packages/plugin-sdk/types/host-contract.d.ts
  - packages/plugin-sdk/types/sdk.d.ts
  - packages/runtime/migrations/core/0140_customer_sessions.sql
  - packages/runtime/migrations/core/0150_assignment_narrowing.sql
  - packages/runtime/migrations/postgres/0140_customer_sessions_scope.sql
  - packages/runtime/src/auth/customer-sessions.mjs
  - packages/runtime/src/auth/service.mjs
  - packages/runtime/src/auth/sessions.mjs
  - packages/runtime/src/commands/admin.mjs
  - packages/runtime/src/commands/index.mjs
  - packages/runtime/src/config/schema.mjs
  - packages/runtime/src/host/areas.mjs
  - packages/runtime/src/host/network.mjs
  - packages/runtime/src/host/pinned-request.mjs
  - packages/runtime/src/host/sessions.mjs
  - packages/runtime/src/http/admin-support.mjs
  - packages/runtime/src/http/bulk.routes.mjs
  - packages/runtime/src/http/core.routes.mjs
  - packages/runtime/src/http/layer.mjs
  - packages/runtime/src/http/numbers.routes.mjs
  - packages/runtime/src/http/publishable.mjs
  - packages/runtime/src/http/response-cache.mjs
  - packages/runtime/src/http/route.mjs
  - packages/runtime/src/http/settings.routes.mjs
  - packages/runtime/src/http/tenancy.routes.mjs
  - packages/runtime/src/http/vary.mjs
  - packages/runtime/src/idempotency/store.mjs
  - packages/runtime/src/kernel/assemble.mjs
  - packages/runtime/src/kernel/services.mjs
  - packages/runtime/src/loader/boot.mjs
  - packages/runtime/src/loader/routes.mjs
  - packages/runtime/src/outbox/relay.mjs
  - packages/runtime/src/rbac/actors.mjs
  - packages/runtime/src/rbac/authorize.mjs
  - packages/runtime/src/rbac/customer-session.mjs
  - packages/runtime/src/rbac/policies.mjs
  - packages/runtime/src/rbac/resolver.mjs
  - packages/runtime/src/settings/declared.mjs
  - packages/runtime/tools/check-boundaries.mjs
  - packages/runtime/tools/check-routes.mjs
  - plugins/cart/plugin.json
  - plugins/cart/src/discounts.ts
  - plugins/cart/src/events.ts
  - plugins/cart/src/index.ts
  - plugins/cart/src/tax-context.ts
  - plugins/cart/src/totals.ts
  - plugins/catalog/plugin.json
  - plugins/catalog/src/handles.ts
  - plugins/catalog/src/index.ts
  - plugins/catalog/src/membership.ts
  - plugins/catalog/src/search.ts
  - plugins/catalog/src/shared.ts
  - plugins/catalog/src/store.ts
  - plugins/catalog/src/units.ts
  - plugins/catalog/src/variants.ts
  - plugins/customer-accounts/plugin.json
  - plugins/customer-accounts/src/auth.ts
  - plugins/customer-accounts/src/groups.ts
  - plugins/customer-accounts/src/group-sync.ts
  - plugins/customer-accounts/src/index.ts
  - plugins/customer-accounts/src/privacy.ts
  - plugins/customer-accounts/src/profile.ts
  - plugins/customer-accounts/src/support.ts
  - plugins/customer-accounts/src/tokens.ts
  - plugins/customers/plugin.json
  - plugins/customers/src/common.ts
  - plugins/customers/src/erasure.ts
  - plugins/customers/src/index.ts
  - plugins/customers/src/services.ts
  - plugins/email-resend/plugin.json
  - plugins/email-resend/src/errors.ts
  - plugins/email-resend/src/index.ts
  - plugins/email-resend/src/send.ts
  - plugins/exchange-rate-manual/plugin.json
  - plugins/exchange-rate-manual/src/index.ts
  - plugins/fulfillment-records/plugin.json
  - plugins/fulfillment-records/src/actions.ts
  - plugins/fulfillment-records/src/common.ts
  - plugins/fulfillment-records/src/erasure.ts
  - plugins/fulfillment-records/src/fulfillments.ts
  - plugins/fulfillment-records/src/index.ts
  - plugins/fulfillment-records/src/lifecycle.ts
  - plugins/fulfillment-records/src/timeline.ts
  - plugins/inventory/plugin.json
  - plugins/inventory/src/allocate.ts
  - plugins/inventory/src/index.ts
  - plugins/inventory/src/lowstock.ts
  - plugins/inventory/src/restock.ts
  - plugins/inventory/src/strategy.ts
  - plugins/invoicing/plugin.json
  - plugins/invoicing/src/common.ts
  - plugins/invoicing/src/credit-notes.ts
  - plugins/invoicing/src/documents.ts
  - plugins/invoicing/src/erasure.ts
  - plugins/invoicing/src/index.ts
  - plugins/invoicing/src/snapshot.ts
  - plugins/media/plugin.json
  - plugins/media/src/assets.ts
  - plugins/media/src/common.ts
  - plugins/media/src/content.ts
  - plugins/media/src/index.ts
  - plugins/media/src/signing.ts
  - plugins/media/src/sniff.ts
  - plugins/media/src/uploads.ts
  - plugins/notification-templates/plugin.json
  - plugins/notification-templates/src/common.ts
  - plugins/notification-templates/src/defaults.ts
  - plugins/notification-templates/src/delivery.ts
  - plugins/notification-templates/src/erasure.ts
  - plugins/notification-templates/src/index.ts
  - plugins/notification-templates/src/outbox-view.ts
  - plugins/notification-templates/src/queue.ts
  - plugins/notification-templates/src/redact.ts
  - plugins/notification-templates/src/render.ts
  - plugins/notification-templates/src/template-routes.ts
  - plugins/orders/plugin.json
  - plugins/orders/src/attempt.ts
  - plugins/orders/src/draft.ts
  - plugins/orders/src/email.ts
  - plugins/orders/src/index.ts
  - plugins/orders/src/payments.ts
  - plugins/orders/src/privacy.ts
  - plugins/orders/src/services.ts
  - plugins/orders/src/transitions.ts
  - plugins/outbound-webhooks/plugin.json
  - plugins/outbound-webhooks/src/index.ts
  - plugins/outbound-webhooks/src/pipeline.ts
  - plugins/outbound-webhooks/src/routes.ts
  - plugins/outbound-webhooks/src/urls.ts
  - plugins/privacy-retention/plugin.json
  - plugins/privacy-retention/src/common.ts
  - plugins/privacy-retention/src/consent.ts
  - plugins/privacy-retention/src/erasure.ts
  - plugins/privacy-retention/src/export.ts
  - plugins/privacy-retention/src/gate.ts
  - plugins/privacy-retention/src/holds.ts
  - plugins/privacy-retention/src/index.ts
  - plugins/privacy-retention/src/ledger.ts
  - plugins/privacy-retention/src/policies.ts
  - plugins/promotions/plugin.json
  - plugins/promotions/src/admin.ts
  - plugins/promotions/src/apply.ts
  - plugins/promotions/src/index.ts
  - plugins/promotions/src/window.ts
  - plugins/returns/plugin.json
  - plugins/returns/src/common.ts
  - plugins/returns/src/erasure.ts
  - plugins/returns/src/index.ts
  - plugins/returns/src/links.ts
  - plugins/returns/src/receipt.ts
  - plugins/returns/src/refunds.ts
  - plugins/returns/src/requests.ts
  - plugins/shipping-manual/plugin.json
  - plugins/shipping-manual/src/index.ts
  - plugins/shipping-manual/src/tiers.ts
  - plugins/shipping-manual/src/zones.ts
  - plugins/translations/plugin.json
  - plugins/translations/src/chain.ts
  - plugins/translations/src/index.ts
findings:
  critical: 1
  warning: 6
  info: 3
  total: 10
  necessity: 1
status: issues_found
evaluation_scope: degraded
evaluation_scope_reason: no-reachable-task-commits; source files taken from monorepo commits referenced by phase summaries
---

# Phase 06: Code Review Report

**Reviewed:** 2026-12-08T05:58:35Z
**Depth:** standard
**Files Reviewed:** 172
**Status:** issues_found

## Summary

Adversarial standard-depth review of Phase 06 production sources in `stallforge-monorepo` (evaluation-scope was **degraded**: GSD could not reach task commits from the planning repo, so scope was rebuilt from the 83 monorepo SHAs listed as unreachable plus SUMMARY file inventories; docs/tests/lockfiles filtered out). Necessity rubric was applied.

Overall the plugins show solid patterns (scoped data, idempotent refunds, Argon2 via host policy, publishable media with HMAC private links, host-pinned egress). One **critical** open security gap remains in loader pin/profile handling for mail-transport (matches phase security T-06-325). Several correctness and robustness warnings follow.

## Narrative Findings (AI reviewer)

## Critical Issues

### CR-01: Mail-transport plugins skip image-pin refusal and scan profile

**File:** `packages/runtime/src/kernel/image-pins.mjs:56-64`
**Also:** `packages/runtime/src/loader/boot.mjs:168-174`
**Issue:** `checkImagePin` only refuses a missing pin when `type === 'database'`. For any other type (including `mail-transport`), a missing pin returns `null` (allow). Boot assigns scan profiles only for `database` and `file-storage`, never for `mail-transport`. Phase security marks this as open high threat T-06-325 (profile/pin for mail-transport deferred). An official image mail-transport plugin can therefore load without the intended pin gate or import profile.
**Fix:**
```javascript
// image-pins.mjs — refuse missing pins for mail-transport too
if (expected === undefined) {
  if (type === 'database' || type === 'mail-transport') {
    return `image pin missing for ${type} plugin ${name}`;
  }
  return null;
}

// boot.mjs — assign mail-transport profile when scanning
const profile =
  entry.source === 'image' && manifest.type === 'database'
    ? 'database-driver'
    : entry.source === 'image' && manifest.type === 'file-storage'
      ? 'storage'
      : entry.source === 'image' && manifest.type === 'mail-transport'
        ? 'mail-transport'
        : undefined;
```
Also land the empty reviewed-library list / import pin check for T-06-326, or record both as accepted risks and re-run secure-phase.

## Warnings

### WR-01: Return refund amount not capped to received value

**File:** `plugins/returns/src/refunds.ts:79-122`
**Issue:** `refundReturn` accepts any positive digit-string amount. It never compares against `suggested_amount`, `suggested_net_amount`, or Σ(unit_price × received_quantity). Over-refund relative to the return is prevented only by the orders/payment captured balance. A staff mistake (or compromised staff session) can refund far more than the received goods while still marking the return refunded and issuing a credit note for that amount.
**Fix:** After parsing `amount`, require `BigInt(amount) <= BigInt(row.suggested_amount ?? computedFromReceived)` (or an explicit staff override flag with audit). Align credit-note amount with the same cap.

### WR-02: Media upload discard swallows errors

**File:** `plugins/media/src/uploads.ts:26-32`
**Issue:** `discard` uses `.catch(() => undefined)` on both `abortUpload` and the uploads row update. A failed abort leaves orphaned storage objects; a failed status update leaves the upload `open` while storage may already be aborted. Violates the project rule against silent empty catches without log/reason.
**Fix:**
```typescript
async function discard(ctx: PluginContext, row: Row): Promise<void> {
  if (typeof row.storage_upload_id === 'string') {
    try {
      await storage(ctx, 'abortUpload', { upload_id: row.storage_upload_id });
    } catch (error) {
      await ctx.sdk.audit.record({
        action: 'media.upload_abort_failed',
        target: String(row.id),
        details: { code: (error as { code?: string })?.code ?? 'error' },
      });
    }
  }
  try {
    await ctx.sdk.data.update({
      table: 'uploads',
      id: row.id,
      patch: { status: 'aborted' },
      expected_version: row.version,
    });
  } catch (error) {
    if ((error as { code?: string })?.code === 'not_found') return;
    if ((error as { code?: string })?.code === 'version_conflict') return; // raced; caller retries
    throw error;
  }
}
```

### WR-03: Duplicate private-IP checkers can drift from contracts

**File:** `plugins/outbound-webhooks/src/urls.ts:10-107`
**Also:** `packages/contracts/src/net/blocked-address.mjs:47-62`
**Issue:** Webhook registration reimplements IPv4/IPv6 private-range detection instead of using `isBlockedAddress` from contracts (which the host network path uses). A future fix to one list will not update the other, so registration feedback and delivery enforcement can disagree.
**Fix:** Import and call `isBlockedAddress` from `@stallforge/contracts` (or a shared net helper) inside `isPrivateAddress` / `validateEndpointUrl`. Keep host-pinned egress as the authoritative delivery guard.

### WR-04: Custom template-engine slot receives unescaped variables

**File:** `plugins/notification-templates/src/render.ts:69-90`
**Issue:** `renderBuiltin` HTML-escapes substitutions. `renderWithSlot` forwards raw `vars` to `slots.call('template-engine')` with `format: 'html'` for subject, HTML, and text. A slot implementation that does not escape can inject markup into outbound mail (T-06-141 class).
**Fix:** Escape string values before calling the slot, or require the slot contract to document escaping and add a host-conformance test that a malicious `{{name}}` value cannot emit raw `<script>` / tags. Prefer escaping at this boundary regardless of slot trust.

### WR-05: Mixed manage_inventory flags skip the whole variant hold

**File:** `plugins/inventory/src/allocate.ts:135-136`
**Issue:** `planHold` does `if (own.some((candidate) => !candidate.manage_inventory)) continue;`. If any location level for a variant has `manage_inventory === false`, the line is treated as fully unmanaged and no reservation is written—even when other locations track stock. Misconfigured or partially migrated levels silently disable stock enforcement for that variant.
**Fix:** Treat unmanaged as a per-level property: ignore levels with `manage_inventory === false` when ranking, and only skip the line when **no** managed level exists (or when a product-level flag says unmanaged).

### WR-06: email-resend `reply_to` skips control-character validation

**File:** `plugins/email-resend/src/send.ts:81-85`
**Issue:** `readFromAddress` rejects CR/LF via `hasControlBreak`. `readReplyTo` returns any string unchanged. A crafted setting value with newlines can reach the Resend JSON payload (and any future header-mapping path) while `from`/`to`/`subject` are guarded.
**Fix:**
```typescript
function readReplyTo(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || hasControlBreak(value) || !value.includes('@')) {
    throw fail('not_configured', 'reply_to is not a valid email address');
  }
  return value;
}
```

## Info

### IN-01: Already-defended-elsewhere — registration IP literals vs host egress

**File:** `plugins/outbound-webhooks/src/urls.ts:1-4`
**Category:** necessity
**Issue:** Comments correctly state delivery SSRF is owned by the host network guard. The local IP-literal/private checks are UX-only at registration. Keeping a **second full IP parser** (WR-03) is stronger than needed for that UX; a thin hostname/HTTPS/port check plus host denial on delivery would suffice.
**Fix:** Narrow registration validation to scheme/port/hostname shape; rely on host `isBlockedAddress` at fetch time (or share one implementation as in WR-03).

### IN-02: Widespread `as unknown as` at plugin SDK boundaries

**File:** `plugins/orders/src/index.ts:126-284`
**Also:** `plugins/inventory/src/index.ts:97-132`, `plugins/customer-accounts/src/support.ts:143`
**Issue:** Handler entrypoints cast `ctx.sdk` and results through `as unknown as` instead of a typed adapter. Hides shape drift between plugin-local SDK types and the real host.
**Fix:** Introduce a single `sdkOf(ctx): OrdersSdk` helper with runtime asserts on required methods, matching `customer-accounts` intent without double-cast.

### IN-03: Private signed URLs do not bind variant

**File:** `plugins/media/src/content.ts:63-74`
**Also:** `plugins/media/src/signing.ts:6-9`
**Issue:** HMAC payload is `assetId:expires` only. A holder of a private link can request any `variant` query for that asset. Usually acceptable (same asset), but derivatives may differ in sensitivity.
**Fix:** Include variant name (or `original`) in `payloadOf` and require it on `serveContent` when private.

---

_Reviewed: 2026-12-08T05:58:35Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
_Scope note: evaluation-scope status degraded (no-reachable-task-commits); reviewed monorepo production sources from phase commit SHAs_
