# Phase 6: Remaining core plugins (3b) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-07
**Phase:** 6-Remaining core plugins (3b)
**Areas discussed:** Discount and promotion model, Customer sign-in and account lifecycle, Outbound webhooks and delivery, Notification templates and email sender

---

## Discount and promotion model

| Option | Description | Selected |
|--------|-------------|----------|
| Percentage, fixed amount, free shipping | Covers all three roadmap success criteria | ✓ |
| Percentage and fixed amount only | Simpler; free-shipping as follow-on | |

**User's choice:** Percentage, fixed amount, free shipping

| Option | Description | Selected |
|--------|-------------|----------|
| Atomic conditional update | Same pattern as stock reservation | ✓ |
| Pessimistic row lock (SELECT FOR UPDATE) | Serializes redemptions; higher contention | |

**User's choice:** Atomic conditional update

| Option | Description | Selected |
|--------|-------------|----------|
| Optional target list (products, categories, customer groups) | Explicit in roadmap success criteria | ✓ |
| Cart-wide only | Simpler; targets as follow-on | |

**User's choice:** Optional target list

---

## Customer sign-in and account lifecycle

| Option | Description | Selected |
|--------|-------------|----------|
| httpOnly cookie, SameSite=Lax | Consistent with admin session and Phase 5 payment cookies | ✓ |
| Bearer token | Better for API-first / mobile | |
| Both | Most flexible; more surface to secure | |

**User's choice:** httpOnly cookie

| Option | Description | Selected |
|--------|-------------|----------|
| Claimable after email verification | Matches CUS-05; no pre-verification merge | ✓ |
| Automatic merge on account creation | Simpler UX; runs before verification | |

**User's choice:** Claimable after email verification

| Option | Description | Selected |
|--------|-------------|----------|
| 15-minute expiry, redacted after 24 h | Short window; roadmap success criteria cite 24 h explicitly | ✓ |
| 1-hour expiry, redacted after 24 h | More forgiving for slow email delivery | |

**User's choice:** 15-minute expiry, redacted from outbox after 24 h

| Option | Description | Selected |
|--------|-------------|----------|
| Off by default | Matches CUS-04; reduces new-store friction | ✓ |
| On by default | More secure out of the box | |

**User's choice:** Email verification off by default

---

## Outbound webhooks and delivery

| Option | Description | Selected |
|--------|-------------|----------|
| Per store | Consistent with store-scoped data model | ✓ |
| Platform-wide with store filtering | Needed for multi-store ERPs; more complex auth | |

**User's choice:** Per store

| Option | Description | Selected |
|--------|-------------|----------|
| Job tick | Reuses Phase 4 lock; no new process | ✓ |
| Separate delivery worker process | Isolates retries; out of scope pre-1.0 | |
| Inline after outbox append | Blocks request; breaks retry semantics | |

**User's choice:** Job tick

| Option | Description | Selected |
|--------|-------------|----------|
| Resolve DNS, block private/loopback/IPv6-mapped ranges | Covers DNS rebinding; roadmap names it as a required negative test | ✓ |
| Block by hostname pattern only | Simpler; bypassable with DNS rebinding | |

**User's choice:** Resolve DNS before connecting, block all private/loopback/link-local/IPv4-mapped-IPv6 ranges

---

## Notification templates and email sender

| Option | Description | Selected |
|--------|-------------|----------|
| Database rows per store / locale / event | Editable at runtime; matches NTF-01 and NTF-04 | ✓ |
| Files on disk | Easier to version-control; not API-editable without deploy | |

**User's choice:** Database rows

| Option | Description | Selected |
|--------|-------------|----------|
| Core plugin in plugins/ | Email fundamental; same SDK pattern | ✓ |
| Reference plugin (optional) | Minimal core footprint | |

**User's choice:** Core plugin

| Option | Description | Selected |
|--------|-------------|----------|
| No raw HTML — always escaped | No XSS surface | ✓ |
| Triple-brace opt-out | More flexible for rich layouts | |

**User's choice:** No raw HTML — all variables always escaped

| Option | Description | Selected |
|--------|-------------|----------|
| Requested locale → store default → English | Three-step; matches CDM-12 | ✓ |
| Requested locale → English only | Simpler two-step | |

**User's choice:** Requested locale → store default locale → English

---

## Claude's Discretion

None — user made explicit choices on every question.

## Deferred Ideas

- Platform-wide webhook subscribers (cross-store) — future phase
- Raw/unescaped template variables — deferred; always-escape rule locked
- Visual email builder — post-1.0 optional plugin (NTF-04)
- Customer groups driving price-table lookups — Phase 7 or later (needs admin)
- OpenAPI document — still deferred from Phase 5
