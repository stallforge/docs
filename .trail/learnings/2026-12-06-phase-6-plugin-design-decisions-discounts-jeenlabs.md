---
title: "Phase 6 plugin design decisions: discounts, webhooks, customer auth, notifications"
author: Jeenlabs
date: 2026-12-06
branch: active-dev
cost: { minutes: 49, tokens: 528105 }
id: l-220f7b92
scope: repo
status: active
src: agent
touches:
  - ".planning/phases/06-remaining-core-plugins-3b/06-CONTEXT.md"
  - ".planning/phases/06-remaining-core-plugins-3b/06-DISCUSSION-LOG.md"
---

## Decided

Discount concurrent redemption uses an atomic conditional SQL UPDATE (`UPDATE codes SET used = used + 1 WHERE used < max_uses`), not an application-level lock or SELECT-then-UPDATE. This avoids race conditions under concurrent checkout.

Webhook SSRF defense: resolve DNS before connecting and block private/loopback ranges at resolution time, not just at the IP level. Handles DNS rebinding (a resolved public IP that re-resolves to 127.x) and IPv4-mapped IPv6 (::ffff:10.x). Pure IP-block is insufficient.

Notification templates are stored as DB rows scoped per store/locale/event, not as files. The renderer is always-escaping (no raw HTML variable injection). Template fallback chain: requested locale → store default locale → English. Four built-in defaults ship with the plugin.

Nodemailer lives in `plugins/` as a core plugin (not in `packages/runtime/`), following the same SDK-only import rule as all other plugins.

Customer sessions use httpOnly cookies (not JWTs in localStorage). Reset links expire after 15 minutes and are redacted (deleted) from the notification outbox after 24 hours — not just expired, actively removed. Email verification is off by default and is a per-store toggle.

Webhooks are scoped per store. Delivery runs via a job tick (not a persistent worker process). Dead-letter after ~24h of backoff retries.

## Tried and ruled out

Application-level lock for discount redemption (SELECT … FOR UPDATE) — rejected in favor of the conditional UPDATE because it holds a row lock for the duration of the transaction, which serializes checkout under load.

A file-based template system for notifications — rejected because it would require a deploy to change templates; DB rows let the admin edit them live.

## Watch out

DNS rebinding bypass: a webhook target that resolves to a public IP at registration time can re-resolve to a private IP at delivery time. The SSRF block must re-resolve at delivery, not cache the registration-time result.

The always-escaping renderer means template variables can never contain HTML. If a store name contains `&` it will render as `&amp;` in the email. Document this clearly.

## In the code:
- Decisions captured in `.planning/phases/06-remaining-core-plugins-3b/06-CONTEXT.md` (D-01 through D-19)
- Cart adjustments array for discounts: `plugins/cart/src/totals.ts`
- Order state machine fulfillment_state: `plugins/orders/src/transitions.ts`
- Outbox interface (phase 6 webhooks will read from it): `packages/runtime/src/host/events.mjs`
