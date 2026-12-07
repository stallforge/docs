# Phase 6 plan check, pass 4

**Verdict:** ISSUES FOUND. 5 blockers, 11 warnings. Documentation review only; no plan, code or git state was changed.
**Scope:** 13 plans, 06-00 to 06-12, checked against 06-CONTEXT.md (D-01..D-19), 06-REVISION-4-BRIEF.md (P4-1..P4-7), ROADMAP Phase 6, REQUIREMENTS.md, `packages/contracts/schemas/plugin-manifest.schema.json`, `packages/plugin-sdk/src/surface.mjs`, `packages/contracts/event-catalog.json`, and the repo's existing `plugins/*/plugin.json`.

## Method and limits

- Manifest drafts: the nine complete `plugin.json` drafts (promotions, customer-accounts, fulfillment-records, notification-templates, email-smtp, exchange-rate-manual, translations, privacy-retention, media) and two unfenced drafts (outbound-webhooks, shipping/cart fragments) were validated with jsonschema (Draft 2020-12) against the plugin manifest schema. Results are in the per-plan sections.
- SDK calls: every `sdk.<area>.<method>` in the plans was tallied and compared with `surface.mjs` plus the four methods 06-10 adds (`crypto.password_hash`, `crypto.password_verify`, `sessions.issue_customer`, `sessions.revoke_customer`).
- Cross-plan calls: every `plugins.call` target was compared with the callee's `services` array, the caller's `dependencies` and `plugins:call`.
- Requirement ids were compared with ROADMAP and REQUIREMENTS.md. File overlap and waves were computed from frontmatter.
- Not done: `trail` was not run because the revision brief says it does not index the monorepo; bash grep and python were used instead. `gsd_run query estimate-check` was not run. The Nyquist reference files (`nyquist-compliance.md`, `failing-direction.md`, `planner-verify-command-validation.md`) were not read, so the 8f and 8g findings rest on the brief's summary. 06-09 and 06-08 were checked structurally, not line by line.

## Blockers

**B1. Duplicate RFC number 0013 (06-08 and 06-11).**
- 06-08-PLAN.md lines 8, 68, 138, 154: `packages/contracts/rfc/0013-batch-route-cache-headers-housekeeping.md`.
- 06-11-PLAN.md lines 9, 62, 129, 166: `packages/contracts/rfc/0013-privacy-erasure-events.md`.
- Required property: RFC numbers are unique in `packages/contracts/rfc/`; the repo has 0000 to 0009 today.
- Fix (example): renumber one of the two; both plans must agree.

**B2. Same-wave plans share a file without an ordering edge (event-catalog.json).**
- 06-01 (wave 2, frontmatter line 5) lists `packages/contracts/event-catalog.json` at 06-01-PLAN.md line 22.
- 06-11 (wave 2, line 5) lists the same file at 06-11-PLAN.md lines 10 and 63.
- Neither depends on the other. Both also list `package-lock.json`.
- Required property: no two same-wave plans modify the same file unless one depends on the other.
- Fix (example): move 06-01 to wave 3 with `depends_on` on 06-11, or split the catalog edit.

**B3. Same-wave plans share files (package-lock.json and docs/index.md).**
- 06-03 and 06-04 (both wave 3) share `package-lock.json`.
- 06-02 and 06-05 (both wave 4) share `docs/index.md` (06-02-PLAN.md line 28) and `package-lock.json`.
- 06-06 and 06-12 (both wave 5) share `package-lock.json`.
- Required property: as B2.
- Fix (example): serialize the lockfile edits in one plan, or add the missing `depends_on` edges.

**B4. Plan 06-02 has 5 tasks.**
- `<task` at lines 157, 336, 407, 477, 537.
- Required property: no plan has 5 or more tasks (scope dimension).
- Fix (example): split into a sign-in plan and an account-lifecycle plan.

**B5. Plan 06-10 has 8 tasks and 68 files_modified.**
- Seven `auto` tasks plus one checkpoint (`<task` at lines 203, 307, 319, 453, 557, 684, 751, 809).
- `files_modified` lists 68 files (frontmatter, lines 5 to about 90).
- Required property: no plan has 5 or more tasks, and no plan has 15 or more files.
- This is also the plan that gates 06-01, 06-02 and 06-04 (see W6). Splitting it into the SDK method, the customer-session and route-policy, and the dynamic egress pieces would make each piece checkable.

## Warnings

**W1. 06-10 RFC file names disagree with itself.**
- Frontmatter lines 56 and 57 and files list lines 209 and 210 name `0014-mail-transport-plugin-type.md` and `0015-profile-secret-read.md`.
- Task bodies (line 721) and the files list at line 687 name `0014-mail-transport-profile.md`. Task body line 783 and the files list at line 754 name `0015-profile-plugin-secret-read.md`. Verify lines 741 and 801 check the second set.

**W2. 06-11 is wave 2, not wave 1 as P4-7 requires.** Frontmatter line 5 and `depends_on: 06-00`. The dependency on 06-00 is because both edit `plugins/cart/plugin.json` and `plugins/orders/plugin.json`, which is a valid reason, but the brief says wave 1.

**W3. ROADMAP and REQUIREMENTS disagree on Phase 6.** REQUIREMENTS.md maps PRD-04 (line 884), PRD-07 (line 885) and HKP-04 (line 873) to Phase 6. ROADMAP's Phase 6 Requirements line omits them. 06-12 claims PRD-04 and PRD-07; 06-08 claims HKP-04. Update ROADMAP.

**W4. Wrong path prefix in three references.** 06-08-PLAN.md line 504, 06-04-PLAN.md lines 384 and 478 use `stallforge-monorepo/.planning/...`. The planning directory is outside the monorepo. Remove the prefix.

**W5. Uncatalogued events.**
- 06-03 emits `order.fulfillment_created`, `order.delivered`, `order.fulfillment_canceled`, `order.canceled`, `order.refunded`, `order.contact_updated` (06-03-PLAN.md lines 193 to 198). Line 602 discloses this.
- 06-02 emits `customer.registered`, `customer.email_verified`, `customer.password_changed`, `customer.email_verification_requested`, `customer.password_reset_requested` (line 226 and elsewhere). None is in the catalog.
- 06-11 catalogs only `privacy.erasure_requested`, `privacy.erasure_completed`, `customer.deletion_requested` and `order.shipped`.
- The runtime validates payloads only for catalogued events (`packages/runtime/src/host/events.mjs` line 104), so these run unvalidated.

**W6. D-19 email delivery is gated and needs owner decisions.**
- 06-04 Owner decision 1 (line 122) and 06-10 lines 194 to 195 mark the SMTP sender as blocked on the host changes H1 to H4 and on owner approval.
- 06-04 line 591 makes the written nodemailer exception conditional. The project context requires an owner's written exception before a new dependency, so the exception should be requested now, not "if" needed.

**W7. Erasure walk and PII registry.** Roadmap criterion 3 names "the PII registry (the erasure walk test passes)". 06-06 line 138 replaces the walk with the event flow. Owner decision 2 records `expected_erasure_plugins` only. There is no per-plugin field declaration and no walk test. Accepted as an owner decision, but the roadmap text still says otherwise. Amend the roadmap or add the test.

**W8. Verify gates missing `fails_when` (8f) and validation notes (8g).**
- 06-05 has 3 `<automated>` blocks and 0 `<fails_when>`. 06-07 and 06-12 have the same gap.
- No plan contains a `[VALIDATED:` or `[UNVALIDATABLE:` line (8g). This rests on the brief, not on the reference file.

**W9. Size and estimates.**
- `files_modified` is 15 or more in 12 of 13 plans. 06-00 has 35, 06-11 has 32, 06-04 has 31, 06-08 has 29.
- Frontmatter estimates: 06-08 220k tokens, 06-04 170k, 06-03 150k, 06-11 130k, 06-06 125k. The estimate-check verb was not run.

**W10. 06-06 requirement and dependency gaps.** 06-06 subscribes to `housekeeping.run`, which 06-08 emits, but does not list 06-08 in `depends_on`. It is wave 5 so ordering holds, but the edge is undeclared.

**W11. Accepted deviation from D-16.** 06-04 Owner decision 5 seeds default templates at first use per store, not at first boot as D-16 says. This is recorded, so it is not a blocker, but it is a deviation from a locked decision and should be confirmed by the owner.

## Checks that passed

- **Manifests (criterion 1).** promotions, fulfillment-records, notification-templates, email-smtp, exchange-rate-manual, translations, privacy-retention and media validate with 0 errors. customer-accounts fails only on `sessions:customer`, route `credentials` and `idempotency: none`, which 06-10 adds (and 06-02 depends on 06-10). outbound-webhooks fails only on `network:fetch_dynamic`, which 06-10 adds. No `sensitive`, `integer` or `description` settings, no `event_allow_lists`, no `authenticated` policy, no reserved table columns, and every added column on an existing table is nullable.
- **SDK calls (criterion 2).** Every `sdk.*` call is in `surface.mjs` or is one of the four methods 06-10 adds. `settings.set` and `numbers.transaction` appear only in 06-09 host routes, not in plugin code.
- **Cross-plan calls (criterion 3).** Every `plugins.call` target is declared by its callee: cart `merge_cart`, `authorize_cart`, `subtotal`, `set_adjustments`; catalog `match_products`, `get_variants`; customers `get_customer`, `find_by_email`, `update_customer`, `list_addresses`, `save_address`, `delete_address`; orders `list_by_customer`, `get_order_for_customer`, `claim_guest_orders`, `update_order_contact`, `refund_order`, `cancel_order`, `get_order_for_staff`, `list_order_changes`, `get_order_notification_view`, `set_fulfillment_state`; notification-templates `queue_notification`. Each caller lists the callee in `dependencies` and has `plugins:call`.
- **Dependencies (criterion 4).** No cycles. Every `depends_on` points to an earlier wave. Every requirement id in a plan is mapped to Phase 6 in REQUIREMENTS.md. No id is claimed by two plans.
- **Locked decisions (criterion 5).** D-01 to D-19 each have a task. D-16 is the accepted deviation in W11.
- **Concrete drafts (criterion 6).** Every plan has `<task>`, `<action>`, `<verify>`, `<acceptance_criteria>` and `<done>` for each auto task. Commands use `-w` workspace forms that exist in the root or package scripts.

## Known open items (not blockers, per the brief)

Unclaimed Phase 6 requirements: NUM-06, INV-03, INV-05, TAX-04, FUL-03, COR-22, COR-23.
