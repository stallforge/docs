---
gsd_state_version: "1.0"
current_phase: 05
current_phase_name: Checkout skeleton and invite-only alpha (3a)
current_plan: none (all 35 plans in phase 05 executed; phase verification and owner-run steps remain)
status: merged-awaiting-npm-and-owner-steps
stopped_at: PR #2 merged to main (407c252); npm publish and owner-run checkpoints open
last_updated: "2026-12-06T20:10:00.000Z"
last_activity: 2026-12-06
last_activity_desc: PR #2 merged to main (407c252); CLI bundles the plugin templates; changelogs folded to 0.4.0 / 0.4.0 / 0.2.0; local gate and hosted CI green on 2903a71; npm deprecations applied
state_head: 03ae3fdfe030ac40301e98c76a2369f41501292e
progress:
  total_phases: 8
  completed_phases: 4
  total_plans: 83
  completed_plans: 82
  percent: 50
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-11-30)

Monorepo: read .planning/MONOREPO-OVERRIDE.md first; it overrides repository, path, publishing and testing mechanics for Phases 2 to 4.1 (D-104, D-105, D-106).

**Core value:** A store works on install and everything else is a plugin: contributors extend the platform from their own repository through one versioned SDK, never by editing, patching, or testing base code.
**Current focus:** Phase 05 — Checkout skeleton and invite-only alpha (3a)

## Current Position

Phase: 05 (Checkout skeleton and invite-only alpha (3a)) — EXECUTING
Current Plan: none (35 of 35 plans executed)
Total Plans in Phase: 35
Status: PR #2 merged to main; npm trusted publishing and the first release are owner steps
Last activity: 2026-12-06 — Completed 05-23 docs read-through and phase gate
Stopped at: PR #2 merged to main (407c252)

Progress: [█████░░░░░] 50%


## Performance Metrics

**Velocity:**
- Total plans completed: 82 of 83 (plan 02 has one plan without a summary, from before this phase)
- Average duration: n/a
- Total execution time: n/a (no time estimates by design)

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1 | 7/11 (01-07 spike 16 blocked) | n/a | n/a |

**Recent Trend:**
- Last 5 plans: 01-04, 01-05, 01-06, 01-07 (partial), next 01-08
- Trend: n/a

*Updated after each plan completion*
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 04-postgres-data-layer-outbox-hot-activation P03 | 90min | 4 tasks | 32 files |
| Phase 04 P04 | 19min | 4 tasks | 36 files |
| Phase 04-postgres-data-layer-outbox-hot-activation P05 | 95min | 4 tasks | 38 files |
| Phase 04-postgres-data-layer-outbox-hot-activation P06 | 40min | 4 tasks | 32 files |
| Phase 04-postgres-data-layer-outbox-hot-activation P07 | 35min | 4 tasks | 30 files |
| Phase 04 P08 | 11min | 4 tasks | 45 files |
| Phase 4 P09 | 180min | 4 tasks | 30 files |
| Phase 04-postgres-data-layer-outbox-hot-activation P10 | 180min | 3 tasks | 40 files |
| Phase 04 P11 | 180min | 4 tasks | 30 files |
| Phase 04 P12 | 120min | 4 tasks | 10 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P00 | 5min | 4 tasks | 20 files |
| Phase 05 P05-00 | 5min | 4 tasks | 12 files |
| Phase 05 P01 | 5min | 4 tasks | 28 files |
| Phase 05 P05-01 | 6min | 4 tasks | 24 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P02 | 15min | 4 tasks | 17 files |
| Phase 05 P05-02 | 15min | 4 tasks | 15 files |
| Phase 05 P03 | 27min | 1 tasks | 13 files |
| Phase 05 P05-03 | 27min | 1 tasks | 10 files |
| Phase 05 P24 | 4min | 1 tasks | 15 files |
| Phase 05 P05-24 | 4min | 1 tasks | 13 files |
| Phase 05 P25 | 3min | 2 tasks | 14 files |
| Phase 05 P05-25 | 3min | 2 tasks | 13 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P26 | 35min | 2 tasks | 11 files |
| Phase 05 P05-26 | 15min | 2 tasks | 12 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P04 | 55min | 4 tasks | 21 files |
| Phase 05 P05-04 | 13min | 4 tasks | 16 files |
| Phase 05 P05 | 5min | 3 tasks | 14 files |
| Phase 05 P05-05 | 5min | 3 tasks | 8 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P08 | 90min | 3 tasks | 24 files |
| Phase 05 P05-08 | 28min | 3 tasks | 12 files |
| Phase 05 P22 | 10min | 4 tasks | 21 files |
| Phase 05 P05-22 | 10min | 4 tasks | 18 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P06 | 5min | 3 tasks | 10 files |
| Phase 05 P05-06 | 5min | 3 tasks | 10 files |
| Phase 05 P07 | 9min | 3 tasks | 13 files |
| Phase 05 P05-07 | 9min | 3 tasks | 12 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P09 | 7min | 3 tasks | 18 files |
| Phase 05 P05-09 | 8min | 3 tasks | 12 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P10 | 25min | 3 tasks | 18 files |
| Phase 05 P05-10 | 6min | 3 tasks | 16 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P11 | 70min | 3 tasks | 19 files |
| Phase 05 P05-11 | 35min | 3 tasks | 12 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P12 | 7min | 1 tasks | 16 files |
| Phase 05 P05-12 | 8min | 1 tasks | 11 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P13 | 8min | 3 tasks | 17 files |
| Phase 05 P05-13 | 9min | 3 tasks | 16 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P27 | 45min | 2 tasks | 14 files |
| Phase 05 P05-27 | 45min | 2 tasks | 10 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P28 | 7min | 2 tasks | 12 files |
| Phase 05 P05-28 | 7min | 2 tasks | 11 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P30 | 6min | 2 tasks | 10 files |
| Phase 05 P05-30 | 9min | 2 tasks | 6 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P29 | 9min | 3 tasks | 14 files |
| Phase 05 P05-29 | 9min | 3 tasks | 13 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P31 | 37min | 2 tasks | 17 files |
| Phase 05 P05-31 | 37min | 2 tasks | 12 files |
| Phase 05 P32 | 30min | 3 tasks | 32 files |
| Phase 05 P05-32 | 30min | 3 tasks | 14 files |
| Phase 05 P14 | 7min | 3 tasks | 33 files |
| Phase 05 P05-14 | 7min | 3 tasks | 23 files |
| Phase 05-checkout-skeleton-and-invite-only-alpha-3a P15 | 130min | 4 tasks | 39 files |
| Phase 05 P05-15 | 100min | 4 tasks | 23 files |
| Phase 05 P05-16 | 75min | 3 tasks | 19 files |
| Phase 05 P05-16 | 40min | 5 tasks | 13 files |
| Phase 05 P05-17 | 50min | 1 tasks | 16 files |
| Phase 05 P05-33 | unknown | 3 tasks | 20 files |
| Phase 05 P05-34 | unknown | 3 tasks | 12 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table and `09-decision-log.md`.
Recent decisions affecting current work:

- [Roadmap]: GSD phases 1 to 8 map to research labels 0, 1, 2a, 2b, 3a, 3b, 4, 5 (GSD reserves phase 0 as a backlog sentinel); the alpha boundary is the end of Phase 5 (3a)
- [Roadmap]: Execution happens in Cursor, not GSD; this project holds the plan only
- [Roadmap]: Polyrepo (D-11, D-52) stands; mitigations are workspace meta-checkout, day-one cross-repo CI, lockstep pre-1.0 releases (Roadmap Appendix B). Superseded by D-104 (2026-12-05).
- [2026-12-05]: D-104 (Stallforge core is one monorepo; npm kept, scope `@stallforge`, published from the monorepo release workflow; no domain) and D-105 (testing model and root Biome config) recorded; D-102 and D-103 unused. Phase plans get an override preamble in Task B (later).
- [Roadmap]: Name decided in Phase 1 (DX-09) before Phase 2 freezes the manifest schema
- [Roadmap]: Spikes 6, 7, 8, 11 deferred to Phase 7; spikes 12 to 18 added to Phase 1 (spike 15 may share a verdict file with spike 5)
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Provider store adapts slot handlers; active store retargets by newer generation only
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Migration lock strategy is chosen by store kind; postgres namespace skipped on SQLite
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Image pin check refuses mismatched official image database plugins before import
- [Phase 04]: Drain timeout is an environment setting (gateDrainMs) because the gate exists before the store opens
- [Phase 04]: gateExempt passes only a maintenance hold; swap and cutover refuse every write including sign-in
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Relinked contracts and plugin-sdk with file: siblings at 0.3.0 for adjust and eight operations
- [Phase 04-postgres-data-layer-outbox-hot-activation]: SQLite adjust uses one guarded UPDATE; failed guards re-read to report index and field
- [Phase 04-postgres-data-layer-outbox-hot-activation]: applyTables records declarations on postgres but leaves physical table creation to backend.declare
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Attack suite counted 30 cases with zero foreign rows returned or changed
- [Phase 04-postgres-data-layer-outbox-hot-activation]: SDK areas without a handler fail unavailable instead of falling through to i18n
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Soak drains with explicit relay ticks until pending is zero before counting skips
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Numbers match contracts: number is formatted, value is the sequence
- [Phase 04]: Cutover hold refuses at gated store; swap/maintenance stay route-level
- [Phase 04]: Host outbox armed after commerce cutover; SQLite keeps sync event fan-out
- [Phase 4]: Postgres boot uses provider store as initial active store; no same-generation retarget
- [Phase 4]: Second-vendor probe waived under Phase 4 YOLO; local scratch PASS
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Worker allowRun and tickLock claim wiring so jobs=worker keeps the API idle and once-per-tick works
- [Phase 04]: Commerce boot retargets the data backend to postgres after late-bind
- [Phase 04]: Host-conformance adapter clears outbox for sync fan-out parity with SQLite
- [Phase 04]: RLS backup left on by default after re-measure (~8% p95)
- [Phase 04]: Second vendor waived for autonomous close; owner must record waiver in gates
- [Phase 04]: Publish and private-flag clear left Blocked for the owner
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Owner chose host-mediated slot and plugin service calls (option-a); keep slots:call, plugins:call and services
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Money tests import the SDK money subpath through brand.packageScope to satisfy brand:check
- [Phase 05]: not_supported uses HTTP 501
- [Phase 05]: Streaming chunk limit documents MAX_MESSAGE_BYTES 1048576 from transport-loopback
- [Phase 05]: voidPayment not_supported fixture mode keys on order_id no-void
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: buildCorePlugin uses public checkPlugin because buildBundle is not exported from the CLI package
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: installCorePlugins takes name and bundleDir entries for verified build folders
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Plugin import check allows only SDK and relative imports; database-postgres is skipped
- [Phase 05]: Product insert then variant batch because host-assigned ids cannot be referenced inside one batch payload
- [Phase 05]: Unauthenticated permission-gated routes return 401; 403 remains for no-policy and permission-denied
- [Phase 05]: bootCommerce passes imagePins null so PG_PLUGIN_BUNDLE need not match the shipping image pin
- [Phase 05]: PUT /levels without available returns the current row so tests can read stock without a GET route
- [Phase 05]: Empty managed-line sets skip data.batch because the schema requires at least one operation
- [Phase 05]: Authorize always returns authorized; capture is a separate step even when capture_method is automatic
- [Phase 05]: Payment shape cases that assumed fake-payment-only behaviour were loosened so the built-in manual provider can pass the suite
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Fulfillment suite requires createShipment, getTracking and cancelShipment, not listRates alone
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Seam-probe is test-only under packages/runtime/test/fixtures with no required flag
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Owner chose option-a for order snapshot storage (typed columns + JSON + snapshot_version)
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Order number uniqueness is on (series, number), not number alone
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Payment token tok_fail is the manual-provider decline convention for tests
- [Phase 05]: Product status values are draft, published and archived
- [Phase 05]: newest sort orders by product id descending because created_at is not indexable via the data API
- [Phase 05]: Money ordering uses the money column type; no extra integer sort column was required
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Seed standard tax class on first data use because Postgres activates before declaring plugin tables
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Inclusive tax keep_gross: round tax with roundDiv, net is gross minus tax
- [Phase 05]: Owner approved vitepress@1.6.4 and gh-pages extra-branch wording for docs site
- [Phase 05]: vitepress is a docs-only devDependency; docs-repo rule wording is owner-applied
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: PUT /prices upserts on the full unique key so checkout can change a listed price
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Open starts_at stored as epoch marker; market and customer_group store empty string for any
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: price_lines takes market, customer_group and now only from service callers
- [Phase 05]: Seed inventory main location on first data use, not activate (Postgres declare timing)
- [Phase 05]: Checkout passes kind checkout so inventory hold settings apply
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Free-over reads cart.subtotal with order_id as cart id; missing cart skips the threshold
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: SDK has no plugin logger yet; missing-cart path continues without an info log
- [Phase 05]: Address validation stays built into the customers plugin; no validation slot without an owner decision
- [Phase 05]: Customer session module takes the stored record as an argument; no table, migration or login route yet
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Snapshot tax destination comes from shipping address when any line needs shipping, else billing
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Adjustment lines are written only through set_adjustments; totals apply them after tax
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: states.list and states.check map to null capability; no states:read in the manifest enum
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Union is over active plugins only via bridge.list + isActive + manifestOf
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Exact Origin match on non-embed publishable routes; embed is GET-only host resolution
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Publishable defineRoute rateLimit may be an integer 1..10000 mapped to capacity and per_second
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Change seq equals the order row version after each applyOrderChange write
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: precondition_failed and version_conflict both map to conflict with stale_version
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Capture replay checks op_key before the payment_state guard
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: hold_kind on reservations makes extend_hold idempotent per kind without shortening
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Pending placement skips commit, order.placed, and capture until payment_event
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: payment_event has no route; only the host may call it
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Origin compare lower-cases scheme and host then exact-matches; null and empty lists deny
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Empty allowed_routes admits every publishable route key for that store
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: buildRoutes without a gate refuses with the same uniform 403
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Series names are order and order_test (underscore only)
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Purge voids by attempt id and never deletes issued number rows
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Draft order.placed emit carries only order_id to match the event catalog
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Staff key permissions are keys:read and keys:write
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Publishable limiter defaults to 10/s; rate_limit or idempotency required sets the declared per_second
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: createCoreRoutes binds health plus key routes; keys.routes keeps its own routes export for route-policy
- [Phase 05]: Publishable handlers bind the key store via AsyncLocalStorage for the request
- [Phase 05]: Shared publishable paths emit one OPTIONS with method and route-key pairs
- [Phase 05]: Region means distinct countries from active shipping zones; no separate region entity
- [Phase 05]: Response cache and field filter sit inside the publishable gate; events.watch invalidates on emit
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Boot seeds file-local root to the instance uploads folder when unset
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: CLI validate uses storage and database-driver scan profiles by plugin type
- [Phase 05-checkout-skeleton-and-invite-only-alpha-3a]: Media file rows use runScoped so Postgres RLS sees the active store
- [Phase 05]: Razorpay reference plugin: amounts are integers, host exception limited to api.razorpay.com, refunds carry X-Refund-Idempotency (owner chose 1A and yes)
- [Phase 05]: Alpha minimum is one named developer (D-16 amended 2026-12-06); the maintainer is listed first by GitHub handle, no emails
- [Phase 05]: Repository is public and GitHub private vulnerability reporting is the SECURITY.md channel (2026-12-06)
- [Phase 05]: RELEASE_ENABLED stays false until the owner dispatches the release; the release environment requires the owner as reviewer and only main may deploy to it (2026-12-07, applied in GitHub settings)
- [Phase 05]: The CLI ships its own copy of the plugin templates (packages/cli/template, kept equal by templates:check and templates:write); the CLI no longer depends on the private plugin-template package (2026-12-07)
- [Phase 05]: Publish set is contracts, plugin-sdk and cli at 0.4.0, 0.4.0 and 0.2.0, the versions already one minor above npm; the pending changesets were removed after their notes were folded into the changelogs (2026-12-07)
- [Phase 05]: Unit and e2e suites run one file at a time because they share one PostgreSQL database; the hosted unit job limits were raised to match
- [Phase 05]: UPI Collect no longer exists at Razorpay (NPCI, 2026-02-28); UPI ID entry is not testable and is dropped from the live checks

### Pending Todos

- Hosted CI on main for the merge commit 407c252 is green (20 of 20 jobs, 2026-12-07).
- The scheduled run on the previous main head (b9e9ea8) failed in many jobs; its logs have expired, so the cause is not known. Check the next scheduled run on main.
- Confirm that active-dev is fast-forwarded to main (active-dev was an ancestor of main at merge time).
- npm trusted publishers for contracts, plugin-sdk and cli: owner runs npm trust github with repo stallforge/stallforge-monorepo, file release.yml, environment release.
- npm deprecations for the old pre-release versions: applied (verified 2026-12-07); plugin-template deprecated as no longer used.
- Decide PUBLISH_PROVENANCE: the repository is public now, so provenance can be turned on before the first release.
- First npm release is live (2026-12-07): contracts 0.4.0, plugin-sdk 0.4.0 and cli 0.2.0, built from main commit 407c252 by release run 47697558257. Signed annotated tags @stallforge/contracts@0.4.0, @stallforge/plugin-sdk@0.4.0 and @stallforge/cli@0.2.0 are pushed.
- Provenance did not happen: the publishConfig.provenance false in each package overrides PUBLISH_PROVENANCE, and the published versions have no attestations. Published versions cannot be republished. Decide whether to set publishConfig.provenance to true before the next release.
- Owner steps from 05-18, 05-21 and 05-23: live Razorpay run, npm trusted publisher login, release workflow run and Pages publish.
- Razorpay LazyPay and Amazon Pay Later need a documented test OTP.
- Phase 05 verification and requirement status updates run after hosted CI is green.
- Promotion pull request to main only when the owner asks.

### Blockers/Concerns

- [Phase 1 / DX-09]: Trademark skipped; npm scope `@stallforge` registered (2026-12-02). Trademark still skipped; no domain (D-98). Freeze check exit 0; owner actions complete (main protected on public repos; trusted publishing configured).
- [Phase 1 / spike 16]: Evidence is single-vendor (Supabase; B reused same project). Optional: add a second distinct provider later for cross-vendor confirmation.
- Outbox soak SC5 failed: skipped>0
- Owner ship/freeze open: publish 0.3.0, database-postgres, second-vendor waiver, RLS decision, runtime 0.2.0/image pin

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 261204-md6 | Adapt ECC rules into agent-rules and .cursor/rules (UPSTREAM.md manifest) | 2026-12-04 | — | [261204-md6-create-rulebook-adapted-from-ecc-main-ru](./quick/261204-md6-create-rulebook-adapted-from-ecc-main-ru/) |

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| v2 | RBC-13, MTS-04, MTS-09, MTS-14, MTS-15, RET-07, PLD-15, CUR-03, PRD-05, PRD-06 (post-1.0, not mapped) | Deferred by D-51 / D-55 / research trims | 2026-11-30 | v1 |

## Session Continuity

Last session: 2026-12-06T20:10:00.000Z
Stopped at: PR #2 merged to main (407c252)
Resume file: None
