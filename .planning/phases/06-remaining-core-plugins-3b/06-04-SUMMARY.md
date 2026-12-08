---
phase: 06-remaining-core-plugins-3b
plan: 04
subsystem: notifications
tags: [notification-templates, outbox, templates, erasure, redaction, slots]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: channel-scoped slots.call routing (06-19) and get_order_notification_view (06-21)
provides:
  - notification-templates plugin with queue_notification, outbox, delivery handoff, redaction, prune, erasure
  - staff template and outbox routes
affects:
  - customer-accounts queue_notification callers
  - email provider plugin (06-17)

estimate:
  tokens: 120000
  tasks: 2
actuals:
  tokens: 31830
  tasks: 2
  commits: 2

tech-stack:
  added: []
  patterns:
    - lazy per-store seed via template_seed marker and atomic insert_if_absent batch
    - provider handoff only through slots.call with channel email and no provider field
    - redact_values store escaped forms for post-send and deadline redaction

key-files:
  created:
    - stallforge-monorepo/plugins/notification-templates/plugin.json
    - stallforge-monorepo/plugins/notification-templates/src/index.ts
    - stallforge-monorepo/plugins/notification-templates/src/queue.ts
    - stallforge-monorepo/plugins/notification-templates/src/delivery.ts
    - stallforge-monorepo/plugins/notification-templates/src/redact.ts
    - stallforge-monorepo/plugins/notification-templates/src/erasure.ts
    - stallforge-monorepo/plugins/notification-templates/src/template-routes.ts
    - stallforge-monorepo/docs/plugins/notification-templates.md
  modified:
    - stallforge-monorepo/docs/slots/notification.md
    - stallforge-monorepo/docs/index.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "Core ships no mail library; delivery is slots.call on notification with channel email only"
  - "Default templates seed on first use per store, never in activate"
  - "Guest erasure matches recipient_hash written at queue time"

patterns-established:
  - "Outbox filters only on own indexed columns (redact_after, prune_after, status/next_attempt_at, customer_id, recipient_hash)"
  - "not_found/not_configured return pending without consuming an attempt"

requirements-completed: [NTF-01, NTF-02, NTF-03, NTF-04, NTF-05, NTF-06, HKP-03]

coverage:
  - id: D1
    description: Always-escape renderer and template validation
    requirement: NTF-02
    verification:
      - kind: unit
        ref: plugins/notification-templates/test/render.test.ts
        status: pass
    human_judgment: false
  - id: D2
    description: Order.placed queues rendered outbox row with seed, locale chain, and validation
    requirement: NTF-01
    verification:
      - kind: integration
        ref: plugins/notification-templates/test/queue.test.ts
        status: pass
    human_judgment: false
  - id: D3
    description: Delivery handoff, retry, redaction, prune, erasure, channel routing
    requirement: NTF-06
    verification:
      - kind: integration
        ref: plugins/notification-templates/test/outbox.test.ts
        status: pass
    human_judgment: false
  - id: D4
    description: Staff template edit and preview routes
    requirement: NTF-04
    verification:
      - kind: integration
        ref: plugins/notification-templates/test/routes.test.ts
        status: pass
    human_judgment: false

duration: 19min
completed: 2026-12-07
status: complete
plan_head_before: 5deaebcad101c11fa8480f6e7eaf9bafbaba00a8
plan_head_after: b70a788ca13a467a44415ef09df9e2b7135c6efa
commits: 2
---

# Phase 06 Plan 04: Notification templates Summary

**Required `notification-templates` plugin stores per-store templates, always-escapes variables, queues an outbox, hands email to a channel-routed provider plugin, redacts tokens, prunes old rows, and joins erasure — with no mail library in core.**

## Performance

- **Duration:** 19 min
- **Started:** 2026-12-07T19:18:22Z
- **Completed:** 2026-12-07T19:40:35Z
- **Tasks:** 2/2
- **Files modified:** 24

## Accomplishments

- Shipped `plugins/notification-templates` with lazy five-template seed, locale chain, `queue_notification`, and order event handlers.
- Delivery job calls `slots.call({ slot: 'notification', handler: 'send', input: { channel: 'email', ... } })` with retry/backoff; no provider name.
- Redaction after send and at `redact_after`, retention prune, customer and guest erasure, staff template/outbox routes and docs.

## Task Commits

1. **Task 1: Tracer, order.placed through renderer into outbox** — `9e3060d` (feat)
2. **Task 2: Delivery, redaction, prune, erasure, template routes** — `b70a788` (feat)

## Files Created/Modified

- `plugins/notification-templates/src/render.ts` — escapeHtml, validateTemplate, formatMinor, builtin/slot render
- `plugins/notification-templates/src/queue.ts` — seed, locale chain, queue_notification, order handlers
- `plugins/notification-templates/src/delivery.ts` — deliver/prune jobs and provider handoff
- `plugins/notification-templates/src/redact.ts` — redactPatch and redact-outbox job
- `plugins/notification-templates/src/erasure.ts` — privacy.erasure_requested/completed
- `plugins/notification-templates/src/template-routes.ts` — list/get/upsert/delete/preview
- `docs/plugins/notification-templates.md` — operator and provider-handoff docs

## Decisions Made

- Followed owner answers: providers are plugins (no nodemailer/SMTP in core); H4 channel routing assumed present; defaults seed at first use; erasure covers customer_id and recipient_hash.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Null-body delivery test counted the seed queue send**
- **Found during:** Task 2
- **Issue:** The seed queue created a sendable row that delivery claimed before the null-body assertion.
- **Fix:** Delete the seed outbox row before queuing the null-body case.
- **Files modified:** `plugins/notification-templates/test/outbox.test.ts`
- **Commit:** `b70a788`

**2. [Rule 3 - Blocking] Manifest subscribe assertion after Task 2**
- **Found during:** Task 2
- **Issue:** Task 1 asserted `events.subscribes` equaled only order events; Task 2 added `privacy.erasure_requested`.
- **Fix:** Assert the full subscribe list and that customer mail events remain absent.
- **Files modified:** `plugins/notification-templates/test/queue.test.ts`
- **Commit:** `b70a788`

### Other deviations

**1. H4 precondition grep literal**
- Plan checked `grep -c "scope_value" .../dispatch.mjs` (expects ≥1). Runtime uses camelCase `scopeValue` (count 0 for the snake_case literal) while channel routing is present in `dispatch.mjs` and `host-fake.mjs`. Treated H4 as met; did not edit host files.

## Test results

| Check | Result |
| --- | --- |
| `npm test -w @stallforge/notification-templates` | pass (29 tests: render, queue, outbox, routes) |
| `npm run typecheck -w @stallforge/notification-templates` | pass |
| `npm run lint -w @stallforge/notification-templates` | pass |
| `npm run test:route-policy` | pass |
| `npm run test:import-boundary` | pass |
| `npm run docs:check` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| `npm run ci:local` | pass (13 passed, 0 failed, 0 not-run) |

## Self-Check: PASSED

- `plugins/notification-templates/plugin.json` present
- Commits `9e3060d` and `b70a788` are ancestors of HEAD
- Real orders service `get_order_notification_view` exists; tests still use stubs for isolation
- No nodemailer/SMTP in the plugin; no `provider:` in handoff source
- database-postgres image-plugins hash: not changed (no rebuild/pin)

## Threat Flags

None beyond the plan register. Mitigations for T-06-140..145 and T-06-147..149 landed as specified; T-06-145 remains accept (provider must not log bodies).
