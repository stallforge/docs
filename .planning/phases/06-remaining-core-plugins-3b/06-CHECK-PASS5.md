# Phase 6 plan check, pass 5

**Verdict:** ISSUES FOUND. 5 blockers, 11 warnings, 4 info (advisory only).
**Scope:** 20 plans, 06-00 to 06-19. Documentation review only. No plan, code or git state was changed.
**Checked against:** 06-CONTEXT.md (D-01..D-19), 06-REVISION-4-BRIEF.md (P4-1..P4-7 and the "Owner decisions" section, which is authoritative), 06-CHECK-PASS4.md, REQUIREMENTS.md, ROADMAP.md Phase 6, `packages/contracts/schemas/plugin-manifest.schema.json`, `packages/plugin-sdk/src/facade.mjs` and `surface.mjs`, `packages/contracts/event-catalog.json`, `packages/contracts/slots.json`, `packages/contracts/slot-shapes/notification.json`, `packages/runtime/src/host/network.mjs`, and the repo's existing `plugins/*/plugin.json`.

## Method and limits

- Manifests: every fenced JSON block with `manifest_version` (11 drafts) was validated with jsonschema (Draft 2020-12). The 06-01 outbound-webhooks draft was extracted from a plain fence and validated separately.
- SDK calls: every `sdk.<area>.<method>` in the plans was tallied against `facade.mjs` METHODS and the four methods 06-10 adds.
- Cross-plan calls: every `plugins.call` target was matched to the callee's declared services. Input keys were compared for restock, issue_credit_note, refund_order, update_order_contact, queue_notification, merge_cart, set_return_state, get_order_document_view and the privacy events.
- Frontmatter: parsed with PyYAML. Waves, depends_on, requirements and files_modified were checked for cycles, forward references and same-wave overlaps.
- Task blocks: each `<task>` was parsed for files, action, verify, done and acceptance_criteria.
- Not done: the Nyquist reference files (`nyquist-compliance.md`, `failing-direction.md`, `planner-verify-command-validation.md`) were not read, so 8f and 8g rest on the brief. `gsd-tools` (`verify.plan-structure`, `estimate-check`) was not run. No code was loaded. The trail was not run.

## Pass-4 items

| Pass-4 item | Status now |
|---|---|
| B1 duplicate RFC 0013 | Fixed. Each RFC number now maps to one name (0013 privacy in 06-11; 0017 batch in 06-08; 0018 webhook in 06-01; 0020, 0021 in 06-13; 0022 in 06-15). |
| B2, B3 same-wave shared files | Accepted under the owner rule "execution order inside a wave is plan-number order". See INFO-2. |
| B4 06-02 has 5 tasks | NOT fixed. See BLOCKER-1. |
| B5 06-10 has 8 tasks, 68 files | Fixed. 06-10 now has 4 tasks and 42 files. File count is an accepted limit. |
| W1 06-10 RFC names disagree | Fixed. |
| W2 06-11 wave 2 | Explained at 06-11-PLAN.md line 497 (must edit cart plugin.json after 06-00). Accepted. |
| W3 ROADMAP missing PRD-04, PRD-07, HKP-04 | Fixed. |
| W4 path prefix `stallforge-monorepo/.planning/` | Partly fixed. Two references remain. See WARNING-7. |
| W5 uncatalogued events | Open. See WARNING-2. |
| W6 email delivery gated | Fixed by owner decisions (providers are plugins; no nodemailer). |
| W7 erasure walk wording in ROADMAP | Open. See WARNING-8. |
| W8 8f and 8g gaps | Open. See WARNING-3. |
| W10 06-06 undeclared edge to 06-08 | Open. See WARNING-6. |
| W11 D-16 deviation | Accepted by owner decision 5. See INFO-1. |

## Blockers

**BLOCKER-1. Plan 06-02 has five task blocks.**
- 06-02-PLAN.md lines 157, 336, 407, 477, 537 each open a `<task>`.
- Required property: no plan has 5 or more tasks (scope dimension). The owner accepted plan size in terms of files, not tasks.
- Fix (example): split the sign-in and session work from the account lifecycle and erasure work.

**BLOCKER-2. Plan 06-08 frontmatter is not valid YAML.**
- 06-08-PLAN.md line 64 (frontmatter ends at line 90): `- HKP-02: the defaults are one set everywhere: ...`. The `: ` inside an unquoted scalar is a YAML error at line 64, column 50.
- Required property: every plan's frontmatter parses, because the orchestrator reads wave and depends_on from it.
- Fix (example): quote the bullet.
- Caveat: if `gsd-tools frontmatter.get` is more lenient than strict YAML, this drops to a warning. Confirm with the tool before the next run.

**BLOCKER-3. Plan 06-09 frontmatter is not valid YAML.**
- 06-09-PLAN.md line 46 (the bullet starting with `POST /api/tenants`, a backtick) and line 48 (`{ region: ['eu-west'], sales_channel: ['web'] }` inside an unquoted scalar). Frontmatter ends at line 71.
- Required property: frontmatter parses.
- Fix (example): quote both bullets.

**BLOCKER-4. Plan 06-13 frontmatter is not valid YAML.**
- 06-13-PLAN.md line 63: the bullet starts with a backtick (`- \`cart.updated\` ...`). YAML reserves the backtick as the first character of a plain scalar. Frontmatter ends at line 86.
- Required property: frontmatter parses.
- Fix (example): quote the bullet.

**BLOCKER-5. Plan 06-14 frontmatter is not valid YAML.**
- 06-14-PLAN.md line 39: `... once per \`ref\`: a repeat of the same \`ref\` ...`. The `: ` is inside an unquoted scalar, at column 196. Frontmatter ends at line 57.
- Required property: frontmatter parses.
- Fix (example): quote the bullet.

## Warnings

**WARNING-1. Plan 06-01 `files_modified` entries carry parenthetical notes.**
- 06-01-PLAN.md lines 23 (`rfc/0018-webhook-endpoint-disabled-event.md (0010 to 0017 are taken ...)`), 25 (`commerce.mjs (only if its plugin list is fixed ...)`) and 27 (`docs/index.md (one appended link)`).
- Required property: each `files_modified` entry is a plain path, so tooling can compare paths and detect same-wave overlaps.
- Fix (example): move the notes into the task text. Keep the RFC and docs paths in the list.
- Note: an earlier automated comparison suggested these three files were missing from `files_modified`. That was wrong. They are present, with notes attached.

**WARNING-2. Events emitted by plans have no catalog entry and no RFC.**
- 06-02 emits `customer.registered`, `customer.email_verified`, `customer.password_changed`, `customer.email_verification_requested`, `customer.password_reset_requested` (06-02-PLAN.md lines 226, 306).
- 06-03 emits `order.fulfillment_created`, `order.delivered`, `order.fulfillment_canceled`, `order.canceled`, `order.refunded`, `order.contact_updated` (06-03-PLAN.md lines 193 to 198).
- 06-16 emits `return.requested`, `return.approved`, `return.rejected`, `return.canceled`, `return.received`, `return.refunded`, `return.closed` (06-16-PLAN.md lines 256 to 257).
- Required property: ARCH-01. The canonical schema for a boundary changes first, through an RFC and the catalog. The runtime validates payloads only for catalogued events.
- Fix (example): add RFCs and catalog entries for these events in the plan that emits them, or in 06-11 with the other catalog entries.

**WARNING-3. Nyquist 8f and 8g gaps.**
- 8f: `<automated>` blocks have no `<fails_when>` in 06-05 (lines 334, 611, 733), 06-07 (lines 543, 672, 811) and 06-12 (lines 338, 647, 941).
- 8g: no plan contains a `[VALIDATED: ...]` or `[UNVALIDATABLE: ...]` line in any `<verify>`. This is based on the brief, not on the reference file, which was not read.
- Required property: every runnable `<automated>` command states its failing direction and carries a validation record.

**WARNING-4. Owner decision text and plan 06-19 disagree on H2.**
- REVISION-4-BRIEF.md line 82 says the email provider "needs only host change H2 (plugins read their own secrets) and H4". Plan 06-19 replaces H2 with header-only secret substitution (06-19-PLAN.md lines 71 to 86). Plugins never read secrets under 06-19.
- You stated that header-only substitution is assumed from 06-19. The owner text still describes the earlier design. Record the change in the brief.

**WARNING-5. Locked decision D-02 is narrowed.**
- CONTEXT D-02 includes customer groups as code targets. 06-00 defers them (06-00-PLAN.md line 687 and line 696, under "Owner decisions needed" item 2).
- Required property: locked decisions are delivered at full recorded scope, or the owner has explicitly accepted the narrowing. The item is recorded, so it is not a blocker. Confirm the narrowing with the owner.

**WARNING-6. Plan 06-06 consumes an event from 06-08 with no declared edge.**
- 06-06-PLAN.md line 487 subscribes to `housekeeping.run`, which 06-08 emits. The frontmatter depends_on is `["06-02", "06-11"]` (line 6).
- Required property: cross-plan event consumers declare the emitter's plan in depends_on.
- Fix (example): add "06-08" to depends_on. Wave 5 is later than wave 3, so the wave order is unchanged.

**WARNING-7. Wrong path prefix in two references.**
- 06-01-PLAN.md line 146 and 06-08-PLAN.md line 504 use `stallforge-monorepo/.planning/phases/...`. The planning directory is outside the monorepo.
- Fix: remove the prefix.

**WARNING-8. ROADMAP still says "erasure walk".**
- ROADMAP.md line 278 (pitfall P-21) says "erasure walk test pass". Plan 06-06 dropped the walk in favour of the event flow (owner decision 2).
- Fix: update the ROADMAP row to the event-driven erasure test.

**WARNING-9. Absolute machine paths in verify commands.**
- 16 plans use `cd /home/mrjarvis698/Projects/stallforge/...` inside `<automated>` (for example 06-10-PLAN.md line 485). These commands work only on one machine.
- Fix (example): use repo-relative paths from the monorepo root.

**WARNING-10. Manifest drafts are incomplete compared with later fragments.**
- 06-06: the manifest draft (the block near line 191) has no `services`. A fragment at 06-06-PLAN.md line 559 adds `get_retention_policy`.
- 06-02: the manifest draft has no `services` or `jobs`. The service `prune_tokens` and the job `prune-tokens` are given only in prose (06-02-PLAN.md line 388).
- Required property: the manifest text an executor copies is complete.

**WARNING-11. Same-wave overlaps not in the owner's shared-file list.**
- 06-12 and 06-13 both edit `plugins/cart/src/index.ts` (wave 5). Neither plan states the ordering.
- 06-13 and 06-15 both edit `packages/contracts/public-surface.json` and `CHANGELOG.md` (wave 5). The owner rule covers `event-catalog.json`, `package-lock.json` and `docs/index.md` only.
- Fix: state the ordering in 06-13 (or 06-12), or confirm that plan-number order is enough.

## Info (advisory, not counted for revision)

**INFO-1.** D-16 first-use seeding (06-04, owner decision 5) and D-19 superseded by the owner (06-04 line 56, 06-17 line 104) are both recorded.

**INFO-2.** Same-wave overlaps on `package-lock.json`, `docs/index.md` and `event-catalog.json` (06-01/06-11, 06-02/06-05/06-17, 06-03/06-04, 06-06/06-12/06-13/06-15, 06-07/06-14) follow the owner's plan-number order. Wave-1 overlaps among 06-10, 06-18 and 06-19 on `network.mjs`, `validate.mjs`, `host-fake.mjs` and the schema are documented in each plan's Owner decisions section.

**INFO-3.** Plan size: 06-10 (42 files), 06-00 (35), 06-11 (32), 06-04 (22) exceed the file threshold. The user accepted this limit.

**INFO-4.** 06-11 is wave 2 because it edits `plugins/cart/plugin.json` after 06-00 (06-11-PLAN.md line 497). This follows from the wave rules and is documented.

## Checks that passed

- **Criterion 1, manifests.** Validated with jsonschema: 00 promotions, 03 fulfillment-records, 04 notification-templates, 05 exchange-rate-manual and translations, 06 privacy-retention, 07 media, 15 invoicing, 16 returns, 17 email-resend. 01 outbound-webhooks fails only on `network:fetch_dynamic`, which 06-18 adds. 02 customer-accounts fails only on `sessions:customer`, route `credentials`, route `customer` policy and idempotency `none`, which 06-10 adds (06-02 depends on 06-10). No `sensitive`, `integer` or `description` settings, no `event_allow_lists`, no `authenticated` policy, no reserved table columns. Every table column type is schema-listed. The 06-10 `customer_sessions` table is a core migration, not a plugin table.
- **Criterion 2, SDK calls.** Every `sdk.<area>.<method>` is in `facade.mjs` METHODS (data, numbers, inbound, events, jobs, settings, network, crypto.hmac, random_bytes, sha256, compare, audit, i18n, slots, plugins, states) or is one of the four methods 06-10 adds.
- **Criterion 3, cross-plan calls.** Every `plugins.call` target is declared by its callee. Each caller lists the callee in `dependencies` and has `plugins:call`. Inputs match for merge_cart (06-02 and 06-00), refund_order (06-03, 06-16 and 06-11), update_order_contact (06-03 and 06-11), restock (06-16 and 06-14), issue_credit_note (06-16 and 06-15), queue_notification (06-02 and 06-04), set_return_state and get_order_document_view (06-16, 06-15 and 06-11), and the privacy erasure events (06-06, 06-02, 06-04 and 06-11). The channel handoff (06-04 to 06-19 to 06-17) is consistent, and `slot-shapes/notification.json` supports `send` with the fields 06-04 sends.
- **Criterion 4, dependencies and requirements.** No cycles. Every depends_on target sits in an earlier wave. Dependency ranges resolve after the bumps: orders and shipping-manual move to cart ^0.2.0 (06-00); customers ^0.2.0 (06-11); inventory ^0.1.0 is met by 0.1.2 (06-14); invoicing ^0.1.0 by 06-15; catalog ^0.1.1 by 06-00. All 76 Phase 6 ids in REQUIREMENTS.md are claimed by exactly one plan. No id is mapped to another phase. ROADMAP's Phase 6 line includes PRD-04, PRD-07 and HKP-04.
- **Criterion 5, RFCs and events.** RFC numbers are unique per name. No event is defined twice with different payloads (cache.purge_requested and housekeeping.run in 06-08; cart.updated and stock.low in 06-13; invoice.issued in 06-15; privacy events and order.shipped in 06-11).
- **Criterion 6, locked decisions.** D-01 to D-19 each have a citing plan. D-02 is partly deferred (WARNING-5). D-16 and D-19 are recorded owner decisions.
- **Criterion 7, drafts.** Every task block has files, action, verify, done and acceptance criteria. Every `npm run` script used resolves at the root or in its `-w` workspace (the bare `npm run validate` in 06-00 line 132 is explicitly said not to exist). Every `files` element appears in its plan's `files_modified`.
- **Criterion 8, secrets.** No `process.env` in plugin code (only in test gates). No `settings.get` on a secret-typed key: 06-17 declares `api_key` as secret and its own verify asserts zero reads. Raw reset and verification tokens are hashed at rest and go into a redactable notification body only. No audit or event payload carries a token, link or key. The `crypto.hmac` signing keys are named secret settings, not read.

## Recommendation

5 blockers and 11 warnings require revision before execution. Blockers 2 to 5 are one-line quoting fixes. Blocker 1 needs a plan split.
