---
phase: 06-remaining-core-plugins-3b
plan: 17
subsystem: notification email provider
tags: [email, resend, notification, network.fetch, secrets, idempotency]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: notification-templates handoff and outbox delivery (06-04)
  - phase: 06-remaining-core-plugins-3b
    provides: channel-scoped slots.call routing and header-only secret substitution (06-19)
provides:
  - reference email provider plugin claiming notification/email via HTTPS to one declared domain
  - secret API key used only through Authorization header placeholder
  - status-to-error mapping, content-hash Idempotency-Key, getStatus and prune job
  - docs for the reference provider and notification slot link
affects: [notification channel providers, COR-15]

actuals:
  tokens: 12971
  tasks: 3
  commits: 4
plan_head_before: 816570e566cd9b4f568cdc1802678775f0043d68
plan_head_after: 84e0cfa0bb9586cbc15d84361e33f3f960329bb5

tech-stack:
  added: []
  patterns:
    - "Provider credentials only via {{secret.*}} in request headers; plugin never settings.get the secret"
    - "HTTP status maps to notification codes without reading provider error bodies"
    - "Content-derived Idempotency-Key (sf- + sha256 hex) repeated on retry"

key-files:
  created:
    - stallforge-monorepo/plugins/email-resend/plugin.json
    - stallforge-monorepo/plugins/email-resend/src/index.ts
    - stallforge-monorepo/plugins/email-resend/src/send.ts
    - stallforge-monorepo/plugins/email-resend/src/errors.ts
    - stallforge-monorepo/plugins/email-resend/test/support/fake-resend.ts
    - stallforge-monorepo/plugins/email-resend/test/send.test.ts
    - stallforge-monorepo/plugins/email-resend/test/errors.test.ts
    - stallforge-monorepo/plugins/email-resend/test/manifest.test.ts
    - stallforge-monorepo/plugins/email-resend/test/slot-suite.test.ts
    - stallforge-monorepo/plugins/email-resend/test/handoff.test.ts
    - stallforge-monorepo/docs/plugins/email-resend.md
  modified:
    - stallforge-monorepo/docs/slots/notification.md
    - stallforge-monorepo/docs/index.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "Built exactly as owner-accepted option J: HTTP Resend provider, header-only secrets, no mail library"
  - "H4 precondition met via scopeValue routing in dispatch (plan grep for scope_value string is stale naming)"
  - "crypto:use declared when Idempotency-Key hashing landed (Task 2)"

patterns-established:
  - "Reference outbound provider: fake fetchImpl, header secret placeholder, fixed status table, content idempotency key"

requirements-completed: [COR-15]

coverage:
  - id: D1
    description: "Handoff message becomes one authenticated POST to api.resend.com with header-filled API key and a stored delivery row"
    requirement: COR-15
    verification:
      - kind: unit
        ref: "plugins/email-resend/test/send.test.ts#send posts one authenticated message"
        status: pass
      - kind: unit
        ref: "plugins/email-resend/test/send.test.ts#placeholder text in message fields"
        status: pass
    human_judgment: false
  - id: D2
    description: "HTTP and host failures map to notification codes without echoing provider text; retries repeat Idempotency-Key; getStatus and prune work"
    requirement: COR-15
    verification:
      - kind: unit
        ref: "plugins/email-resend/test/errors.test.ts"
        status: pass
    human_judgment: false
  - id: D3
    description: "Slot suite, manifest checks and end-to-end handoff behind notification-templates with failure classification"
    requirement: COR-15
    verification:
      - kind: integration
        ref: "plugins/email-resend/test/slot-suite.test.ts"
        status: pass
      - kind: integration
        ref: "plugins/email-resend/test/handoff.test.ts"
        status: pass
      - kind: unit
        ref: "plugins/email-resend/test/manifest.test.ts"
        status: pass
    human_judgment: false

duration: 21min
completed: 2026-12-08
status: complete
---

# Phase 06 Plan 17: Email Resend provider Summary

**Reference HTTP email provider on the notification slot: handoff in, one HTTPS POST with header-only secret fill, status mapping, idempotency key, and prune — no mail library in core.**

## Performance

- **Duration:** 21 min
- **Started:** 2026-12-07T22:42:01Z
- **Completed:** 2026-12-07T23:02:44Z
- **Tasks:** 3
- **Files modified:** 18

## Accomplishments

- Shipped `plugins/email-resend` claiming `notification`/`email` with Resend `POST /emails` via `network.fetch`
- API key never read by the plugin; host substitutes `Bearer {{secret.api_key}}` in headers only; placeholder text in bodies stays literal
- Mapped HTTP/host failures for the delivery job; content-hash `Idempotency-Key`; `getStatus` and daily prune job
- End-to-end handoff with notification-templates (order confirmation, token redaction, 422/429/401 classification)
- Documented the provider and linked it from the notification slot and docs index

## Task Commits

Each task was committed atomically in `stallforge-monorepo` on `active-dev`:

1. **Task 1: Tracer send path** - `bcdc0f6` (feat)
2. **Task 2 RED: errors/idempotency/prune tests** - `8e6f2c1` (test)
3. **Task 2 GREEN: mapping, hash, getStatus, prune** - `2ce5944` (feat)
4. **Task 3: slot suite, handoff, docs** - `84e0cfa` (feat)

**Plan metadata:** skipped (`commit_docs: false`; `.planning/` stays uncommitted)

## Files Created/Modified

- `plugins/email-resend/*` — plugin package, sources, fake provider, five test files, README
- `docs/plugins/email-resend.md` — provider documentation
- `docs/slots/notification.md` — link to reference email provider
- `docs/index.md` — index link
- `package-lock.json` — workspace entry only

## Decisions Made

- Followed owner-accepted plan drafting (option J): HTTP API provider, no nodemailer/SMTP in core
- Treated H4 as met: dispatch uses `scopeValue` from `input.channel`; loader ranks `scope_value` claims (plan precondition string `scope_value` in dispatch.mjs alone is outdated naming)
- Order stub uses number `1001` to match seeded templates (plan draft said `SF-000001`)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Biome forbade non-null assertions in send tests**
- **Found during:** Task 1 commit
- **Issue:** `requests[0]!` failed `--error-on-warnings`
- **Fix:** `firstRequest` helper with assert
- **Files modified:** `plugins/email-resend/test/send.test.ts`
- **Commit:** `bcdc0f6`

**2. [Rule 3 - Blocking] Commitlint subject-case rejected "API"**
- **Found during:** Task 1 commit
- **Issue:** Uppercase `API` in commit subject
- **Fix:** Reworded to lowercase `api`
- **Commit:** `bcdc0f6`

**3. [Rule 3 - Blocking] Missing `#sdk/testkit` ambient types for typecheck**
- **Found during:** Task 3
- **Issue:** Same gap as notification-templates
- **Fix:** Added `test/sdk-testkit.d.ts` and Host intersection for `emitExternal`/`runJob`
- **Files modified:** `plugins/email-resend/test/sdk-testkit.d.ts`, `test/handoff.test.ts`
- **Commit:** `84e0cfa`

---

**Total deviations:** 3 auto-fixed (1 bug, 2 blocking)
**Impact on plan:** Required for hooks/typecheck; no scope creep

## Issues Encountered

None beyond the auto-fixes above. Handoff cases all ran (H4 present). No test reached the real network.

## Verification results

| Check | Result |
|-------|--------|
| `npm test -w @stallforge/email-resend` | pass (41 tests) |
| `npm run typecheck -w @stallforge/email-resend` | pass |
| `npm run lint` (root) | pass |
| `npm run slot-coverage:check` | pass |
| `npm run test:import-boundary` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| `npm run ci:local` | pass (13 passed, 0 failed, 0 not-run) |

## User Setup Required

None for the plugin itself. Operators set the plugin's `api_key` secret and `from_address` in store settings when enabling the provider. No env vars.

## Next Phase Readiness

- COR-15 is complete: sending email is a plugin behind the notification handoff
- Ready for remaining Phase 06 plans that depend on a real email channel provider

## Self-Check: PASSED

- FOUND: plugins/email-resend/plugin.json, src/index.ts, src/send.ts, src/errors.ts, docs/plugins/email-resend.md
- FOUND commits: bcdc0f6, 8e6f2c1, 2ce5944, 84e0cfa (all ancestors of HEAD)
- ci:local: passed=13 failed=0 not-run=0

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-08*
