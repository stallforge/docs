# Roadmap: Stallforge (placeholder name)

## Overview

Stallforge goes from an evidence-free design to a 1.0 release in eight phases. Phase 1 proves or revises the riskiest assumptions with numeric spikes and freezes the scope tiers and the project name. Phase 2 fixes the platform contracts and SDK v0. Phases 3 and 4 build the kernel in two halves: first the SQLite kernel with a walking skeleton and the contributor tooling, then PostgreSQL, the scoped data layer, the outbox and no-restart activation. Phases 5 and 6 build the required core plugins on the same SDK: the checkout skeleton first, which is the invite-only alpha boundary, then the remaining core plugins. Phase 7 delivers the contributor experience, admin, generated client, starter storefront and the signed registry. Phase 8 hardens and launches.

**Execution note.** This GSD project is planning-only. Phases are executed in Cursor, not with `/gsd-execute-phase`. Use `/gsd-plan-phase N` only if a phase needs a detailed plan. No time or effort estimates are given.

**Repository structure note (2026-12-05).** The repository structure is governed by D-104: Stallforge core is one monorepo, npm is kept (scope `@stallforge`, published from the monorepo release workflow) and there is no domain. Polyrepo wording below describes the completed Phase 1 to 3 history and is superseded where marked; testing and Biome rules are governed by D-105.

Monorepo: read .planning/MONOREPO-OVERRIDE.md first; it overrides repository, path, publishing and testing mechanics for Phases 2 to 4.1 (D-104, D-105, D-106).

**Numbering note.** GSD tooling needs plain integer phase numbers, and the first GSD phase is 1 because GSD reserves 0 as a backlog sentinel. The user-approved structure (0, 1, 2a, 2b, 3a, 3b, 4, 5) is therefore numbered 1 to 8. Other documents (research files, `REQUIREMENTS.md` tier text) may use the research labels.

| GSD phase | Research label | Name |
|-----------|----------------|------|
| 1 | 0 | Spike lab and spec hardening |
| 2 | 1 | Platform contracts and SDK v0 |
| 3 | 2a | SQLite kernel, loader, walking skeleton, testkit/template/CLI v0 |
| 4 | 2b | Postgres, data layer, outbox, hot activation |
| 5 | 3a | Checkout skeleton (invite-only alpha boundary) |
| 6 | 3b | Remaining core plugins |
| 7 | 4 | Contributor experience, admin, SDK client, registry |
| 8 | 5 | Hardening and launch |

**Tier rule.** Every `[alpha]` requirement is mapped to Phase 5 or earlier. `[1.0]` requirements may land anywhere, but none is mapped before the phase that can deliver it. Post-1.0 requirements (v2) are not mapped.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3...): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Spike lab and spec hardening** - Numeric go/no-go spikes with verdict files, frozen requirement tiers, the name decision, and the polyrepo and runtime decisions (DX-09: GitHub org and npm scope done; no domain, D-98; polyrepo superseded by D-104)
- [x] **Phase 2: Platform contracts and SDK v0** - Manifest schema, slot registry, money/tax and idempotency specs, transaction-context and data API model, SDK v0 with a loopback transport, polyrepo day-one tooling (polyrepo superseded by D-104)
- [x] **Phase 3: SQLite kernel, loader, walking skeleton, testkit/template/CLI v0 (2a)** - Setup mode on SQLite, deny-by-default RBAC, topological loader, hello plugin through `cli create/test/validate`
- [x] **Phase 4: Postgres, data layer, outbox, hot activation (2b)** - Official Postgres plugin and the migrate-and-swap flow, scoped data layer, idempotency, number series, outbox, no-restart enable
- [x] **Phase 5: Checkout skeleton and invite-only alpha (3a)** - First end-to-end checkout on core plugins plus one real payment plugin, ending at the alpha boundary
- [x] **Phase 6: Remaining core plugins (3b)** - Promotions, notifications, webhooks, customers, fulfillment and refunds, files, translations, privacy, bulk APIs (completed 2026-12-08)
- [x] **Phase 7: Contributor experience, admin, SDK client, registry (research Phase 4)** - Signed registry and one-click install, manifest-driven admin, generated client, starter storefront, child-process tier (complete 2026-12-09)
- [ ] **Phase 7.1: Storefront and admin design (INSERTED)** - Bold design discussion rounds and live examples in a self-hosted Penpot, ending in an approved storefront and admin direction that feeds the design tokens and the starter storefront
- [ ] **Phase 8: Hardening and launch (research Phase 5)** - Load test, backup/restore, staging, demo data, penetration test, legal check, key ceremony, documentation

## Phase Details

### Phase 1: Spike lab and spec hardening
**Goal**: The load-bearing assumptions (app swap, SQLite-to-Postgres cutover, tenant scoping, atomic stock, money arithmetic, checkout races, outbox ordering) each have a measured verdict, and scope, name and process decisions are frozen before any product code exists.
**Depends on**: Nothing (first phase)
**Requirements**: DX-09, DEPB-04
**Success Criteria** (what must be TRUE):
  1. Each Phase 1 spike (1, 2, 3, 4, 5, 9, 10, 12, 13, 14, 15, 16, 17, 18) has a verdict file with hypothesis, numeric pass/fail threshold, method, measured result, verdict (pass, fail, or revised) and the decisions it changed; no spike result is prose without a number. Thresholds that need the user's calibration are marked in the Spike Schedule below and the user has supplied them before the spike runs.
  2. Every decision still marked "Recommended" (D-2, D-3, D-4, D-9, D-14, D-16, D-17, D-25) is flipped to confirmed or revised in `09-decision-log.md` with a link to the verdict file. Where a spike fails, its documented fallback is chosen (for example restart-to-activate through the same `buildApp(state)` if spikes 3 or 4 fail).
  3. The final project name is decided and recorded (DX-09; Stallforge is the name, trademark check skipped, GitHub organization and npm scope registered) before Phase 2 freezes the manifest schema and SDK specifier, the npm scope and GitHub organization are confirmed free, and all brand strings are planned to route through one module.
  4. Every requirement carries a user-reviewed, frozen tier tag (alpha, 1.0, post-1.0), a written freeze rule exists (a new core requirement names the requirement it displaces and cites a retrofit-cost argument), the dependency-budget exception process is in the decision log (DEPB-04), and a consistency script across the documents passes.
  5. The polyrepo decision (D-11 and D-52 stood then; superseded by D-104, 2026-12-05) is recorded with a trigger for revisiting it, the Node 26 / Node 24.15 floor / Bun best-effort policy is recorded, and the open stack items (Linux app-swap timing, TypeScript 6 alias with openapi-typescript, Rolldown reproducibility, `crypto.argon2` behavior, Standard Webhooks spec text, trusted-publisher bootstrap under the name gate) each have a recorded result.
**Plans**: 11 plans (waves: 01-01 and 01-03 wave 1; 01-10 wave 2; 01-02 wave 3; 01-04 to 01-08 wave 4; 01-09 wave 5; 01-11 wave 6). 01-01 scaffold and ledger; 01-10 library modules; 01-02 verdict tooling and consistency script; 01-03 name decision; 01-04 plugin contract and tooling probes (spikes 1, 17, 18); 01-05 activation (spikes 2, 3, 4); 01-06 cutover and outbox (spikes 5, 15, 14); 01-07 tenant scoping and managed Postgres (spikes 9, 16); 01-08 commerce correctness (spikes 10, 12, 13); 01-09 judging, owner decisions, records; 01-11 consistency close. Code is drafted inside the plans (untested; Cursor creates the files, runs and fixes them).

### Phase 2: Platform contracts and SDK v0
**Goal**: The most volatile interfaces are specified minimally and proven against a fake host: manifest, slot registry, money and tax spec, idempotency protocol, transaction context, plugin lifecycle and data API shape, with the polyrepo day-one tooling in place before a second repository depends on the SDK (polyrepo tooling superseded by D-104: one monorepo, no cross-repository tooling needed for core).
**Depends on**: Phase 1
**Requirements**: PLG-03, EXT-02, EXT-09, EXT-10, TRU-04, CDM-01, CDM-15, DX-03, DX-04, DX-06, DX-10, DX-11, DX-12, DX-13, DX-14
**Success Criteria** (what must be TRUE):
  1. A manifest JSON Schema in `contracts` validates both the hello plugin and the Postgres plugin manifests, rejects malformed ones with readable errors, and a slot registry lists every slot name with its mode (exclusive, multi, fan-out), all marked experimental until two implementations exist.
  2. The money and tax calculation spec (allocation, rounding point, tax-inclusive policy, rates as basis points or decimal strings, string-encoded bigint on the wire) is published in `contracts` and its golden vectors pass against a reference function; the idempotency protocol (scope tuple, request hash, in-flight state, TTL), the transaction-context model (including what the RPC transport does instead), the plugin lifecycle (`activate`/`routes`/`dispose`) and the plugin data API shape are written, with the data API decision tied to the verdicts of spikes 9, 10 and 17.
  3. The SDK v0 compiles a hello plugin against the fake host through an always-serialize loopback transport that rejects functions and non-plain objects, and the public-surface list plus CI diff tooling fail a build that makes a breaking change to a listed surface.
  4. (Superseded by D-104, 2026-12-05; completed history.) Polyrepo mitigations work: one command checks out all repositories side by side in a workspace meta-checkout, cross-repo integration CI runs on every `contracts` change (not nightly), and one release command publishes lockstep pre-1.0 versions; no brand literal exists outside the single brand module; the common rules, the project rules and the commit-message hook are installed in the first repository, and the plans tell Cursor to keep plan, requirement and decision numbers out of git.
  5. Lint, format and typecheck run through Biome and TypeScript 7 with the TypeScript 6 alias for API-dependent tools, and the RFC process and changelog template (semver, migration notes) exist in the contracts repository.
**Plans**: 9 plans (waves: 02-00 wave 1, build first; 02-01 wave 1; 02-02 and 02-03 wave 2; 02-04 wave 3; 02-05 wave 4; 02-06 wave 5; 02-07 wave 6; 02-08 wave 7). 02-00 monorepo bootstrap (wave 1, build first: root workspace, one Biome config, hooks, CI, release workflow, rules, shared test-resources helper, sweeper, local CI wrapper, package skeletons; replaces the repository, layout and workspace work of 02-01 and 02-07); 02-01 contracts repository, layout note, rules, hook, Biome and TypeScript 7, brand module; 02-02 manifest schema, validator, slot registry; 02-03 money and tax spec (provisional), reference function, vectors; 02-04 idempotency, transaction context, lifecycle, data API, error codes, events, API conventions; 02-05 plugin-sdk repository and SDK v0 with the loopback transport; 02-06 public-surface list, diff tool, slot suites, fake payment plugin; 02-07 workspace repository (checkout, cross-repo CI, lockstep release, rename); 02-08 freeze gate and owner actions. Repositories: contracts, plugin-sdk, workspace, siblings of the planning repository.

### Phase 3: SQLite kernel, loader, walking skeleton, testkit/template/CLI v0 (2a)
**Goal**: A fresh install starts in setup mode on SQLite, enforces deny-by-default access, and loads a plugin created from the template through the loader, with the testkit, template and CLI proving the contributor loop before any core plugin is written.
**Depends on**: Phase 2
**Requirements**: KRN-01, KRN-02, KRN-03, KRN-04, KRN-05, KRN-06, KRN-08, KRN-09, KRN-11, RBC-01, RBC-02, RBC-03, RBC-04, RBC-05, RBC-07, RBC-08, RBC-09, RBC-10, RBC-11, PLG-01, PLG-02, PLG-04, PLG-07, PLG-08, PLG-11, SEC-01, SEC-06, SEC-07, SEC-11, DEP-01, DEP-02, DEP-03, DEP-05, DEP-06, DEP-08, DEP-10, SYS-01, SYS-02, SYS-03, SYS-04, SYS-08, SYS-10, SYS-11, SYS-12, EXT-01, EXT-03, EXT-04, AUT-01, AUT-02, AUT-03, AUT-04, DEPB-01, DEPB-03, TRU-01, TRU-03, LAY-01, LAY-02, LAY-03, MTS-07, HDR-01, HDR-03, HKP-05, OPS-02, RT-01, RT-02
**Success Criteria** (what must be TRUE):
  1. One compose command starts setup mode on the SQLite system store, prints the one-time setup token and URL, creates the first superadmin only with that token in one atomic transaction, and setup endpoints then return 404 permanently; the container runs as non-root, logs structured JSON to stdout, and shuts down gracefully on SIGTERM.
  2. A route with no declared policy returns 403 for everyone except the superuser, CI fails when any route lacks a policy, roles with `resource:operation` policies and API-key actors work, and the last superuser cannot be deleted or demoted; sign-in uses Argon2id (scrypt for fallback verification) verified with external test vectors, sessions are stored hashed, and lockout works.
  3. A plugin made with `cli create` goes through `cli test` and `cli validate`, is bundled by `cli publish`, and loads at boot from the configured list with one declared capability enforced: an undeclared call is rejected and audited, a plugin that imports runtime internals or forbidden modules is rejected, an incompatible SDK range is refused with a clear error, and slot or dependency conflicts fail at activation in topological order.
  4. The host-conformance suite passes against both the real kernel and the testkit host, and a plugin that throws synchronously, hangs, or blocks the event loop is deactivated by a timeout and circuit breaker while kernel health stays green.
  5. Secrets are AES-256-GCM encrypted with a versioned master key (never a default), security-relevant audit entries are written in the same transaction as the change, `doctor` exits non-zero on a failed check and reports the Node version and disabled features, and CI fails on a runtime dependency (including transitive packages) outside the recorded allow-list or on a `node:sqlite` API change.
**Plans**: 16 plans, built in numeric order. 03-01 runtime scaffold and CI guards; 03-02 system store and migrations; 03-03 SDK 0.2.0 host contract and conformance; 03-04 contracts 0.2.0 and the 19 slot shapes; 03-05 crypto, vault, audit; 03-06 HTTP route layer; 03-07 shape-driven slot suites and 19 reference plugins; 03-08 identity and sessions; 03-09 RBAC and API keys; 03-10 plugin template and CLI; 03-11 loader pipeline; 03-12 setup and kernel assembly; 03-13 host areas and data backend; 03-14 guard, breaker, approval; 03-15 image, compose, doctor, conformance on both hosts; 03-16 release, freeze check, closing records. New repositories: runtime, cli, plugin-template.

### Phase 4: Postgres, data layer, outbox, hot activation (2b)
**Goal**: An operator moves from SQLite to PostgreSQL through the setup page with no restart and a safe rollback, commerce data access is scoped by tenant and store, and enabling a plugin needs no restart.
**Depends on**: Phase 3
**Requirements**: KRN-07, KRN-10, KRN-12, PRF-05, SEC-04, DEP-11, SYS-05, SYS-06, SYS-07, SYS-09, HOT-01, HOT-02, HOT-03, DEPB-02, LAY-04, MTS-01, MTS-02, MTS-03, MTS-10, MTS-11, CDM-08, CDM-09, CDM-10, CDM-11, UPG-04, UPG-06, NUM-01, NUM-02, NUM-03, NUM-04, OPS-01, OPS-03
**Success Criteria** (what must be TRUE):
  1. In a dependency-free setup-mode HTML page the operator enters the token, creates the superadmin, attaches the official Postgres plugin, runs test-connection (reachability, permissions, TLS, empty target) and migrates; the provider swaps without a restart, the boot record generation increments, and SQLite is read-only except the boot record afterwards.
  2. A forced verification failure and every step of the cutover crash matrix leave exactly one active database and no lost data (SQLite stays active, Postgres data dropped, write gate lifted); a wiped-volume redeploy against a live Postgres refuses setup mode, an unreachable database at boot starts degraded setup mode without writing commerce data to SQLite, and the migration lock holds under a pooled Postgres URL with an owner role and a least-privilege runtime role.
  3. Enabling a plugin under sustained load swaps the app behind the stable handler with writes gated and in-flight work drained: no lost writes, and a disposal test shows zero live handles for the old plugin instance; if Phase 1 spikes 3 or 4 failed, the same flow works as restart-to-activate through `buildApp(state)`.
  4. Plugin data access goes only through the scoped data layer: a two-tenant CI run shows no unscoped query and no cross-tenant read from a plugin, the data API can express an atomic conditional stock update without a private database back door, idempotency tests cover four cases (replay, different body, concurrent duplicate, crash before record), and gap-tolerant number series allocate last in the transaction.
  5. The outbox soak test with concurrent writers delivers every committed event with per-entity order and no skipped rows, maintenance mode returns 503 with Retry-After while reads continue, scheduled jobs run once per tick behind a transaction-level lock, per-process rate limiting is on public routes, and the N+1 schema CI job fails a migration the previous release cannot read.
**Plans**: 12/12 plans executed, built in numeric order, each at most 4 tasks. 04-01 contracts and SDK 0.3.0; 04-02 Postgres plugin (new repo database-postgres); 04-03 provider seam, store proxy, migration runner; 04-04 write gate and hot swap; 04-05 scope foundation, Postgres data layer, row-level security backup; 04-06 outbox, queue, lock, cache, job tick; 04-07 idempotency, numbers, rate limit; 04-08 cutover engine and crash matrix; 04-09 setup page, TLS, boot decisions, second-vendor probe tool; 04-10 worker role; 04-11 conformance on Postgres, compose, CI, N+1 job; 04-12 gate and closing records.
- [x] 04-01-PLAN.md
- [x] 04-02-PLAN.md
- [x] 04-03-PLAN.md
- [x] 04-04-PLAN.md
- [x] 04-05-PLAN.md
- [x] 04-06-PLAN.md
- [x] 04-07-PLAN.md
- [x] 04-08-PLAN.md
- [x] 04-09-PLAN.md
- [x] 04-10-PLAN.md
- [x] 04-11-PLAN.md
- [x] 04-12-PLAN.md

### Phase 5: Checkout skeleton and invite-only alpha (3a)
**Goal**: A shopper completes a real checkout end to end on the core plugins and one real payment plugin, and the invited developers (1 to 10, the maintainer first) can try the alpha.
**Depends on**: Phase 4
**Requirements**: COR-01, COR-02, COR-03, COR-04, COR-05, COR-06, COR-07, COR-08, COR-09, COR-10, COR-11, COR-12, COR-14, COR-17, PLG-06, PRF-03, PRF-04, SEC-02, SEC-03, TRU-05, MTS-05, MTS-08, CDM-02, CDM-03, CDM-04, CDM-05, CDM-06, CDM-07, CDM-13, CDM-14, NUM-05, API-01, API-02, API-03, API-04, API-05, DX-05, DX-07, DX-08, MED-04, TAX-01, TAX-02, TAX-03, SHP-01, SHP-02, CUS-08, CUS-09, CAT-01, CAT-02, CAT-04, ORD-01, ORD-02, ORD-03, ORD-04, ORD-05, ORD-06, ORD-10, INV-01, INV-02, INV-04, TST-01, TST-02, TST-03, PRD-01, PRD-02, PRD-03, PRD-08, PAY-01, PAY-02, PAY-03
**Success Criteria** (what must be TRUE):
  1. A scripted checkout through the API only on PostgreSQL works end to end: browse the catalog with category, collection, tag, price and availability filters and price, newest and title sorting; add to a cart whose totals the server computes (a client-supplied price is ignored); pick a manual shipping option and tax class; pay with the manual provider; get an order with an immutable price, tax and address snapshot and a per-store customer-facing number; and a guest retrieves that order through a rate-limited lookup.
  2. The first-party reference payment plugin, built from the template and with no card data touching the platform, completes a 3-D Secure test-mode checkout in test mode; the webhook-before-browser, hold-expiry-mid-authorization and process-kill-after-authorization races each end in exactly one order or an automatic void, and the reconciliation job finds and resolves a paid-but-no-order case.
  3. Retrying checkout with the same idempotency key creates one order and one charge, concurrent checkouts never oversell stock, reservations expire (15 minutes at checkout, longer for pending payment), and the golden money and tax vectors pass in pricing, tax and orders.
  4. Contract suites for the six alpha slots (database, payment, shipping, tax, notification, file) pass and include scenarios taken from the real payment plugin; the two-tenant core test run passes; product image uploads stream to local disk and are served; a publishable key with a default-deny origin list resolves the store; the storefront read model serves catalog, price and stock reads from cache and is invalidated by the mutations that change them.
  5. The invite-only alpha is ready: `ALPHA.md`, issue templates and a `SECURITY` file exist, a list of 1 to 10 named developers is set (the maintainer first), and SDK and contract packages publish from the monorepo release workflow with npm OIDC trusted publishing from GitHub-hosted runners (DX-07 as reworded for the monorepo by D-104).
**Plans**: 35/35 plans executed. PR #2 merged to `main` (407c252, 2026-12-07). Marked complete by the owner on 2026-12-07. Success criterion 5 is not yet satisfied: it needs the first npm release. Owner-run steps still open: live Razorpay run (05-18), npm trusted publishers and first release (05-21), Pages publish (05-22 and 05-23); see STATE.md

Plans:
- [x] 05-00-PLAN.md — Composition contract: slot dispatch, plugin services, route idempotency, money helpers
- [x] 05-01-PLAN.md — Versioned slot contracts: payment client payload, file streaming, tax line detail
- [x] 05-02-PLAN.md — Runtime composition seam, scoped settings, gate stages, core plugin test helper
- [x] 05-03-PLAN.md — Tracer A: PostgreSQL commerce boot helper and the catalog plugin, one real route end to end
- [x] 05-04-PLAN.md — Tracer B: cart plugin and the orders checkout saga with attempts
- [x] 05-05-PLAN.md — Catalog fields, entities, filters and sorts
- [x] 05-06-PLAN.md — Price table, resolver and quantity rules
- [x] 05-07-PLAN.md — Inventory locations, movements, allocation, holds and race test
- [x] 05-08-PLAN.md — Tax rate table, classes and tax lines
- [x] 05-09-PLAN.md — Shipping zones and option types
- [x] 05-10-PLAN.md — Customers, address validation and customer session
- [x] 05-11-PLAN.md — Cart addresses, email, adjustments and pure totals
- [x] 05-12-PLAN.md — Host states area and SDK method for declared order state transitions
- [x] 05-13-PLAN.md — Publishable route policy contract, key and host tables, store resolution, response field filter
- [x] 05-14-PLAN.md — Route response cache and public catalog routes
- [x] 05-15-PLAN.md — File storage plugin, upload and serve routes
- [x] 05-16-PLAN.md — Multi-tender checkout and the payment ledger
- [x] 05-17-PLAN.md — Once-only inbound events host area and SDK method
- [x] 05-18-PLAN.md — Razorpay reference payment plugin and live tools
- [x] 05-19-PLAN.md — Notification plugin, payment suite scenarios, slot coverage, two-tenant commerce run
- [x] 05-20-PLAN.md — Security policy, alpha files and developer list check
- [x] 05-21-PLAN.md — Publish check, staged release workflow and release docs
- [x] 05-22-PLAN.md — Documentation site scaffold and checks
- [x] 05-23-PLAN.md — Docs read-through and phase gate
- [x] 05-24-PLAN.md — Pricing and inventory plugins with guarded stock holds
- [x] 05-25-PLAN.md — Manual payment and manual tax providers
- [x] 05-26-PLAN.md — Manual shipping provider and the slot dispatch seam probe on PostgreSQL
- [x] 05-27-PLAN.md — Order state dimensions, transition log, change ledger, payment ledger and capture modes
- [x] 05-28-PLAN.md — Pending orders for asynchronous payments and the payment event service
- [x] 05-29-PLAN.md — Number series, test mode and purge, staff-created orders, orders PostgreSQL proof and docs
- [x] 05-30-PLAN.md — Publishable gate wired around plugin routes and listed in the route-policy check
- [x] 05-31-PLAN.md — Key management, per-store rate limits, session cookie rule and two-store proof
- [x] 05-32-PLAN.md — Public catalog, cart, checkout and guest lookup routes with allow-lists and PostgreSQL proof
- [x] 05-33-PLAN.md — Automatic payment undo, start and complete checkout halves, provider events consumer
- [x] 05-34-PLAN.md — Reconciliation job, controllable provider fixture and the three checkout race tests

### Phase 6: Remaining core plugins (3b)
**Goal**: The rest of the required core plugins ship on the same SDK so a store is complete on install: discounts, notifications, outbound webhooks, customer accounts, fulfillment and refunds, translations, privacy, bulk APIs.
**Depends on**: Phase 5
**Requirements**: RBC-06, COR-13, COR-15, COR-16, COR-18, COR-19, COR-21, COR-22, COR-23, COR-24, PRF-08, SEC-10, MTS-12, MTS-13, CDM-12, RET-01, RET-02, RET-03, RET-04, RET-05, RET-06, LEG-01, NUM-06, CUR-01, CUR-02, NTF-01, NTF-02, NTF-03, NTF-04, NTF-05, NTF-06, MED-01, MED-02, MED-03, MED-05, TAX-04, SHP-03, SHP-04, CUS-01, CUS-02, CUS-03, CUS-04, CUS-05, CUS-06, CUS-07, CAT-03, CAT-05, ORD-07, ORD-08, ORD-09, ORD-11, FUL-01, FUL-02, FUL-03, PRM-01, PRM-02, PRM-03, PRM-04, PRM-05, INV-03, INV-05, WHK-01, WHK-02, WHK-03, WHK-04, WHK-05, WHK-06, WHK-07, WHK-08, WHK-09, HKP-01, HKP-02, HKP-03, HKP-04, PRD-04, PRD-07
**Success Criteria** (what must be TRUE):
  1. An operator creates percentage, fixed-amount and free-shipping codes with minimum subtotal, validity window and usage limits and targets; one code applies per cart, the discount reduces the taxable amount before tax, validity is evaluated in the store's time zone around DST and at the boundary instant, and usage caps hold under concurrent redemption.
  2. A subscribed endpoint receives signed webhooks (HMAC-SHA256 over timestamp and body, rotation with overlap) delivered from the outbox with an envelope, allow-listed snapshot, event id and sequence number; failed deliveries retry with backoff for about 24 hours then dead-letter, private and redirected addresses are blocked at connection time (negative tests for DNS rebinding and IPv4-mapped IPv6), and the admin API shows a delivery log with replay.
  3. A customer can manage a profile and addresses, view orders, reset a password, claim guest orders after email verification, merge a guest cart on login, and export or request deletion; deletion runs as an event flow in which each data-owning plugin anonymizes its own rows and the request completes only when every listed plugin has reported (the erasure event-flow test passes), retention policies are settable per data class with the keep-forever warning, and consent records store timestamp and policy version.
  4. An operator can fulfill an order in part, refund and cancel through the payment actions (releasing reservations), edit the shipping address of an unfulfilled order through the order-change ledger with an audit entry, add internal notes, and see an order timeline built from the transition log; detach refuses or maps orders in plugin-owned states.
  5. Notification templates per store, locale and event render with the logic-less escaping renderer, with the four defaults and a sample-data preview, and messages (including reset links, redacted after 24 hours) land in a viewable outbox; translations fall back by locale chain; private files are served only by signed expiring URLs; bulk APIs accept idempotency keys; housekeeping prunes only operational tables; cache headers and purge events are set per route with `no-store` verified on every private route.
**Plans**: 23/23 plans complete
Plans:
- [x] 06-00-PLAN.md — Cart totals fix (discount reduces the taxable base), promotions plugin, anonymous-cart pruning
- [x] 06-01-PLAN.md — Outbound webhooks plugin: outbox fan-out, signed delivery, retry, secret rotation
- [x] 06-02-PLAN.md — Customer accounts: sign-in, password reset, email verification, cart merge
- [x] 06-03-PLAN.md — Fulfillment records plugin: partial fulfillment, refund and cancel use, timeline, shipping address edit, notes
- [x] 06-04-PLAN.md — Notification core: per-store templates, logic-less renderer, outbox, provider handoff
- [x] 06-05-PLAN.md — Translations plugin and manual exchange-rate plugin
- [x] 06-06-PLAN.md — Privacy and retention plugin: erasure event flow, consent, legal holds, retention policies, ledger
- [x] 06-07-PLAN.md — Managed media assets plugin: validation, private files, signed links
- [x] 06-08-PLAN.md — Bulk batch route, cache headers, housekeeping
- [x] 06-09-PLAN.md — Settings API, tenant and store provisioning, number series routes, role narrowing
- [x] 06-10-PLAN.md — SDK password methods and customer sessions
- [x] 06-11-PLAN.md — Customers 0.2.0, privacy, cart and shipping event catalog entries
- [x] 06-12-PLAN.md — Catalog search, handle redirects and shipping weight tiers
- [x] 06-13-PLAN.md — Cart email and cart.updated, tax customer fields, low-stock event
- [x] 06-14-PLAN.md — Allocation-strategy slot
- [x] 06-15-PLAN.md — Invoicing plugin: numbered invoice and credit-note records
- [x] 06-16-PLAN.md — Returns plugin: customer return workflow
- [x] 06-17-PLAN.md — HTTP-API email provider plugin (reference)
- [x] 06-18-PLAN.md — Dynamic network egress for plugins
- [x] 06-19-PLAN.md — Provider host changes: channel-scoped slot routing, header-only secret substitution
- [x] 06-20-PLAN.md — Inventory restock service for returns and cancellations
- [x] 06-21-PLAN.md — Orders 0.2.0: order services, discount fields, cancel with restock, erasure subscriber
- [x] 06-22-PLAN.md — Customer groups, data export and deletion request

### Phase 7: Contributor experience, admin, SDK client, registry (research Phase 4)
**Goal**: Contributors publish plugins from their own repository to a signed registry and operators install them with one click, with a manifest-driven admin, a generated typed client, a documented starter storefront, and a child-process path for unreviewed plugins.
**Depends on**: Phase 6
**Commitment (D-101)**: build the child-process path for unreviewed plugins (Node permission flags, Node 25 or later) before any community plugin is accepted; an endless synchronous loop in an in-process plugin cannot be stopped today.
**Requirements**: RBC-12, COR-20, PLG-05, PLG-09, PLG-10, ADM-01, ADM-02, ADM-03, ADM-04, ADM-05, ADM-06, ADM-07, ADM-08, ADM-09, ADM-10, ADM-11, ADM-12, ADM-13, ADM-14, SEC-09, HOT-04, HOT-05, EXT-05, EXT-06, EXT-07, EXT-08, AUT-05, AUT-06, TRU-02, TRU-06, MTS-06, UPG-02, PLD-01, PLD-02, PLD-03, PLD-04, PLD-05, PLD-06, PLD-07, PLD-08, PLD-09, PLD-10, PLD-11, PLD-12, PLD-13, PLD-14, PLD-16, LEG-02, LEG-04, DX-02, HDR-02, HDR-06, HDR-07, MFA-01, MFA-02, MFA-03, MFA-04, MFA-05, OPS-04
**Success Criteria** (what must be TRUE):
  1. A contributor goes from `cli create` to `test`, `validate` and `publish`, opens one registry pull request, passes the automated gate (manifest, declared capabilities versus actual use, forbidden imports and globals, license, dependency audit, contract suite), and the plugin appears in the signed index (two-level Ed25519, version, expiry, revocation list); an operator installs it from the admin with one click after seeing capabilities and dependencies, with hash verification, enable by app swap and a configuration page, and detach keeps its data; the alpha then opens publicly.
  2. The admin renders navigation, settings pages, widgets, row and bulk actions and the Home, Sell, Configure and Platform screens from manifests and the public API only, with no rebuild when a plugin is added; plugin settings forms are generated from schema validated on the server, work under the strict admin CSP without `unsafe-eval` in CI, and the role editor, branding, per-user language and bundle-size budgets work.
  3. Admin users enroll in time-based MFA with recovery codes, MFA can be mandatory per role, each user can list and revoke their own sessions, and an optional admin IP allow-list works.
  4. A typed storefront client generated from the OpenAPI contract and a generated API reference exist, and the documented Next.js starter storefront runs browse, cart, checkout and account against the API, captures consent at checkout, and passes WCAG 2.2 AA automated checks in CI.
  5. An unreviewed plugin can be installed only when the instance setting is on, runs as a child process (Node 25 or later) with a scrubbed environment and a brokered network limited to approved domains, and `doctor` explains the refusal on older Node; upgrade and removal show "restart recommended" past the loaded-version threshold, incompatible plugins are disabled with a visible warning, and a revoked critical version is disabled automatically with an audit entry; spikes 6, 7, 8 and 11 have verdict files.
**Plans**: 51/51 plans executed (2026-12-09). Numbering gaps 07-06..09 and 07-46..49 are intentional.
- [x] 07-01-PLAN.md
- [x] 07-02-PLAN.md
- [x] 07-03-PLAN.md
- [x] 07-04-PLAN.md
- [x] 07-05-PLAN.md
- [x] 07-10-PLAN.md
- [x] 07-11-PLAN.md
- [x] 07-12-PLAN.md
- [x] 07-13-PLAN.md
- [x] 07-14-PLAN.md
- [x] 07-15-PLAN.md
- [x] 07-16-PLAN.md
- [x] 07-17-PLAN.md
- [x] 07-18-PLAN.md
- [x] 07-19-PLAN.md
- [x] 07-20-PLAN.md
- [x] 07-21-PLAN.md
- [x] 07-22-PLAN.md
- [x] 07-23-PLAN.md
- [x] 07-24-PLAN.md
- [x] 07-25-PLAN.md
- [x] 07-26-PLAN.md
- [x] 07-27-PLAN.md
- [x] 07-28-PLAN.md
- [x] 07-29-PLAN.md
- [x] 07-30-PLAN.md
- [x] 07-31-PLAN.md
- [x] 07-32-PLAN.md
- [x] 07-33-PLAN.md
- [x] 07-34-PLAN.md
- [x] 07-35-PLAN.md
- [x] 07-36-PLAN.md
- [x] 07-37-PLAN.md
- [x] 07-38-PLAN.md
- [x] 07-39-PLAN.md
- [x] 07-40-PLAN.md
- [x] 07-41-PLAN.md
- [x] 07-42-PLAN.md
- [x] 07-43-PLAN.md
- [x] 07-44-PLAN.md
- [x] 07-45-PLAN.md
- [x] 07-50-PLAN.md
- [x] 07-51-PLAN.md
- [x] 07-52-PLAN.md
- [x] 07-53-PLAN.md
- [x] 07-54-PLAN.md
- [x] 07-55-PLAN.md
- [x] 07-56-PLAN.md
- [x] 07-57-PLAN.md
- [x] 07-58-PLAN.md
- [x] 07-59-PLAN.md
**UI hint**: yes
**Phase 7 closed.** Spike 06/07/08/11 judged pass. TMPDIR and staged-copy check timing kept as current workarounds (see deferred-items). Ready for Phase 8 planning when the owner starts it.

### Phase 7.1: Storefront and admin design (INSERTED)
**Goal**: The owner and the agent settle the look and feel of the starter storefront and the admin through deliberate, opinionated discussion rounds, each backed by live examples in Penpot, and the approved result is written down as boards, tokens and a short direction record that the implementation follows.
**Depends on**: Phase 7
**Requirements**: none new (design work; product and design truth stay in `PRODUCT.md`, `DESIGN.md` and `.impeccable/`)
**Success Criteria** (what must be TRUE):
  1. A local Penpot (pinned version, secrets outside git, loopback only) is running from `design/penpot/`, with one project holding a storefront file and an admin file, both using the StallForge tokens (Harbor Steel accent, two climates, light and dark).
  2. Each surface goes through at least two discussion rounds. A round starts with deliberately different directions shown as live boards (not described in words), the owner picks, rejects or mixes, and the reasoning is recorded. Storefront covers home, listing, product, cart and checkout; admin covers shell, home, a list, a form and a settings page.
  3. The approved boards cover desktop and mobile in light and dark, and every color, type and spacing value used traces to a design token; any new token is added to `@stallforge/design-tokens` and `DESIGN.md` in the same change.
  4. A direction record per surface (what was chosen, what was rejected and why, the open questions) is committed, and `DESIGN.md` and the surface briefs under `.impeccable/surfaces/` are updated to match.
  5. At least one approved board per surface is built as a running page in the monorepo and compared side by side with its board; differences are listed and either fixed or accepted.
**UI hint**: yes
**Plans**: TBD (to be planned; first step is the storefront discussion round 1)

### Phase 8: Hardening and launch (research Phase 5)
**Goal**: The platform meets its load target, can be backed up, upgraded and staged safely, has passed an external security review, and the launch checklist is complete.
**Depends on**: Phase 7
**Requirements**: PRF-01, PRF-02, PRF-06, PRF-07, PRF-09, PRF-10, SEC-05, SEC-08, DEP-04, DEP-07, DEP-09, UPG-01, UPG-03, UPG-05, LEG-03, LEG-05, DX-01, BKP-01, BKP-02, BKP-03, BKP-04, BKP-05, DMO-01, HDR-04, HDR-05, STG-01, STG-02, STG-03, STG-04, STG-05, STG-06
**Success Criteria** (what must be TRUE):
  1. The k6 load test runs against the reference compose deployment (app container plus Postgres container, optional separate Postgres host) at the 2000-concurrent-user target, compares p95 latency with a stored baseline file, includes a single-SKU scenario with number series enabled, fails the build on a regression beyond the threshold, and states whether the default setup needs a pooler.
  2. An operator exports a whole instance with verification (secrets excluded unless a passphrase is given), imports it as a staging copy with the optional sanitize step, sees the staging banner with payments forced to test mode and emails and webhooks going to the outbox only, loads and removes idempotent demo data, and upgrades by pulling a new image only after a verified export or an explicit backup acknowledgement, with rollback meaning running the previous image.
  3. The external penetration test is complete with high-severity findings closed, a focused review of the human-only-review modules (auth, MFA, secret storage, index and bundle verification, webhook signing, the cutover, money arithmetic) is done, the strict content security policy, secure cookies and CSRF defenses are verified, header relaxation needs a warned setting, and the runtime works behind a configured trusted reverse proxy.
  4. The launch checklist is done: the four required documents (quickstart and operator guide, generated API reference, plugin authoring guide, starter storefront tutorial) ship, the documentation states the merchant's legal and accessibility responsibilities, the lawyer's one-time check is complete, the registry key ceremony and a key-loss drill have run with index-freshness monitoring in place, SDK 1.0 ships with the compatibility test kit and the two-major support policy, and the nightly integration job runs the core suite with two tenants on PostgreSQL 18 with 19 added.
**Plans**: TBD (planning in progress)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 7.1 → 8

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Spike lab and spec hardening | 11/11 | Complete | 2026-12-02 |
| 2. Platform contracts and SDK v0 | 8/9 | Complete (02-00 pending; reference build complete) | 2026-12-02 |
| 3. SQLite kernel, loader, walking skeleton, testkit/template/CLI v0 (2a) | 16/16 | Complete | 2026-12-02 |
| 4. Postgres, data layer, outbox, hot activation (2b) | 12/12 | Complete | - |
| 5. Checkout skeleton and invite-only alpha (3a) | 35/35 | Complete (owner-marked; first npm release open) | 2026-12-07 |
| 6. Remaining core plugins (3b) | 23/23 | Complete    | 2026-12-08 |
| 7. Contributor experience, admin, SDK client, registry | 51/51 | Complete | 2026-12-09 |
| 7.1. Storefront and admin design (INSERTED) | 0/TBD | Not started (Penpot installed) | - |
| 8. Hardening and launch | 0/TBD | Not started | - |

## Appendix A: Spike Schedule

Every spike produces a verdict file. Thresholds below are proposed starting points. Items marked **[USER]** need a number or an input only the user can supply (hardware, memory limit, accounts, hand-checked data); the spike does not run until that is recorded. Spikes 6, 7, 8 and 11 are deferred to Phase 7 because they gate only the child-process tier, plugin UI layer 3, and the registry install flow. Spike 15 carries the crash matrix and may share a verdict file with spike 5.

| # | Spike | Pass threshold (proposed) | Supplied by user |
|---|-------|---------------------------|------------------|
| 1 | Load a plugin from a manifest, one capability check, harness test | Hello plugin loads; a call outside its capability is rejected and audited; harness test is green | none |
| 2 | Memory and live handles per loaded bundle hash (Node only) | RSS growth after 50 distinct versions of a typical bundle under 5% of the container memory limit; a disposed plugin leaves zero live handles (`process.getActiveResourcesInfo()`); result sets the restart-recommended threshold | **[USER]** container memory limit and typical plugin bundle size |
| 3 | Hono rebuild time and Ajv validator compile cost at 500, 2,000, 5,000 routes | p95 rebuild at most 250 ms at 2,000 routes and at most 1 s at 5,000; validators cached by schema hash across swaps; Ajv under a no-`unsafe-eval` CSP uses server-side validation only. Fail means restart-to-activate | **[USER]** acceptable swap pause |
| 4 | Drain-and-swap under load, including jobs and timers | During a swap at sustained mixed load: 0 failed reads, 0 lost writes (a write rejected with Retry-After is not lost), drain finishes in 10 s or less; a loop-blocking plugin and a synchronously throwing plugin are disabled while health stays green | **[USER]** target request rate for the load (proposed 200 req/s) |
| 5 | SQLite-to-Postgres cutover with forced verification failure and rollback | In 20 of 20 runs a forced failure rolls back with SQLite intact, Postgres empty, gate lifted; per-table checksums match on success | none |
| 9 | Tenant scoping with per-transaction context, cross-tenant attacks from a plugin | 0 cross-tenant rows across at least 25 attack cases (missing predicate, raw SQL, joins, subqueries, `RETURNING`, CTE, unscoped plugin table); context overhead at most 10% p95 versus an unscoped baseline | **[USER]** accept or change the 10% overhead limit |
| 10 | Atomic stock reservation, deadlock order, hot row, promo caps | 1,000 concurrent checkouts on a SKU with stock 100 reserve exactly 100 and oversell 0; 10,000 random multi-line carts produce 0 unresolved deadlocks; hot SKU sustains the rate derived from the 2000-user target (proposed 50 reservations per second); promo redemption cap is exact | **[USER]** hot-SKU rate target |
| 12 | Money and tax golden vectors | 40 to 100 hand-checked carts (including zero-decimal and three-decimal currencies, tax-inclusive and exclusive, partial refunds) match exactly in minor units; allocations always sum to the total | **[USER]** hand-check the vectors, or supply an accountant's check for the tax cases |
| 13 | Checkout completion races (hold expiry mid-authorization, webhook first, kill after authorization) with a fake async payment provider | 1,000 randomized runs per scenario: 0 duplicate orders, 0 double charges, every paid-without-order case resolved by reconciliation or void within the window | **[USER]** reconciliation window (proposed 15 minutes) |
| 14 | Outbox concurrency on PostgreSQL | 50 writers with random 1 to 500 ms transactions and at least 1M events: 0 skipped events, 0 per-entity order violations, dispatcher lag p95 at most 2 s | none |
| 15 | Cutover crash matrix with background writers, STRICT tables, foreign keys on, copy of a seeded large audit table | Every kill point of the eight-step matrix ends with one writable database and no data loss (100%); event-loop lag p99 at most 250 ms during the copy | **[USER]** seeded audit table size (proposed 1M rows) |
| 16 | Managed-PostgreSQL probe | Pooler detected correctly on at least two managed providers; migration lock holds under a pooled URL; owner and runtime roles created; extension availability recorded | **[USER]** two provider accounts (free tiers are enough) |
| 17 | Slot reality check: throwaway Stripe-style plugin from the SDK docs only | A written list of every SDK change it forced is folded into the SDK v0 plan; zero private database back doors | none |
| 18 | Loopback transport: a core plugin contract suite through a structured-clone transport | 100% of suite cases pass; functions and non-plain objects are rejected | none |
| 6, 7, 8, 11 | IPC latency and spawn, permission-flag blocking, shared React under CSP, install flow end to end | Deferred to Phase 7; thresholds are written at that phase's start | **[USER]** calibration at Phase 7 |

## Appendix B: Polyrepo Mitigations (history; D-11 and D-52 superseded by D-104, 2026-12-05)

| Mitigation | Lands in |
|------------|----------|
| Repositories are created in build order, starting with `contracts`, `plugin-sdk`, `runtime`; core-plugin repositories appear when their phase needs them; no second core-plugin repository before the name is decided | Phases 1 to 5 |
| Workspace meta-checkout in `dev-config` (one folder, all repositories side by side, local overrides) | Phase 2 |
| Day-one cross-repo integration CI: checks out all repositories at `main` and runs host-conformance plus every contract suite on every `contracts` change | Phase 2, extended each time a repository is added |
| Lockstep pre-1.0 releases with one release command for `contracts`, `plugin-sdk`, `runtime`, `plugin-testkit` and core plugins; independent versions start at SDK 1.0 | Phase 2 (tooling), Phase 5 (first publish), Phase 8 (SDK 1.0) |
| Trigger recorded in the decision log: revisit D-11 only if a measured pre-1.0 change routinely touches more than about five repositories | Phase 1 |

## Appendix C: Pitfall Prevention by Phase

Pitfall ids are from `.planning/research/PITFALLS.md`. Research phase labels are converted to GSD phase numbers.

| Pitfall | GSD phase(s) | Verified by |
|---------|--------------|-------------|
| P-1 Slot contracts frozen against the manual provider | 2 (slots experimental), 5 (real payment plugin) | A real payment plugin passes a 3-D Secure test checkout before the alpha; every frozen slot has two implementations |
| P-2 No validation loop for spikes | 1 | Every spike has a threshold and a verdict file; no decision cited as settled while "Recommended" |
| P-3 Checkout completion owner and races | 1 (spike 13), 5 | Three race tests green; one idempotent `completeCart` serialized by row lock |
| P-4 Money and tax arithmetic | 1 (spike 12), 2 (spec), 5 | Golden vectors pass in pricing, tax, orders |
| P-5 Outbox ordering | 1 (spike 14), 4 | Concurrent-writer test passes on PostgreSQL |
| P-6 Boot record on ephemeral disk | 4 | Wiped-volume redeploy refuses setup mode |
| P-7 Cutover crash matrix and typing | 1 (spikes 5, 15), 4 | Eight-step crash matrix passes |
| P-8 Managed PostgreSQL realities | 1 (spike 16), 4 | Pooler detected; lock holds under pooled URL; two roles created |
| P-9 Plugin reliability isolation | 1 (spike 4), 3, 7 | Loop-block and sync-throw scenarios disable the plugin, not the store |
| P-10 Rollback equals data loss | 4, 7, 8 | N+1 schema CI job; plugin migration lint; rollback is running the previous image |
| P-11 Registry takeover, abandonment, key loss, expiry | 7, 8 | Key-loss drill; expired-index test; diff-review rule in the gate |
| P-12 Semver surface | 2, 7 | Surface list committed; CI diff tools fail a breaking change |
| P-13 Premature polyrepo | 1, 2 | Appendix B mitigations in place |
| P-14 Scope creep inside the spec | 1, each phase transition | Every requirement tagged; freeze rule applied |
| P-15 Two-transport serializability | 1 (spike 18), 2, 3 | Loopback transport suite passes for every core plugin |
| P-16 Placeholder name in contracts | 1 (decide), 2 | No literal brand string outside the brand module |
| P-17 AI-written security code | 2 to 4, review before 7 | External vectors in tests; focused review of the human-only-review list (done in Phase 8 at the latest) |
| P-18 Alpha without a support model | 5 | `ALPHA.md`, issue templates, invite list in place |
| P-19 Spec drift | 1, continuous | Consistency script passes |
| P-20 Inventory and counters | 1 (spike 10), 5 | Deadlock, hot-row and promo-cap tests pass (promo caps complete in 6) |
| P-21 Snapshots versus erasure | 2, 5, 6 | Snapshot checklist test and erasure event-flow test pass |
| P-22 Idempotency protocol | 2 (spec), 4, 5 | Four-case idempotency tests pass |
| P-23 Admin CSP versus Ajv | 1 (spike 3), 7 | Admin settings forms work under the real CSP in CI |
| P-24 Number series contention | 4, 8 | Load test with the series enabled meets target |
| P-25 Suites mistaken for guarantees | 5, 6, 7 | Suite scenario list shown; real-provider scenarios included |
| P-26 Webhook SSRF at connection time | 6 | Negative tests for DNS rebinding, redirects, IPv6 ranges |
| P-27 Time zones and validity windows | 5, 6 | DST and boundary-instant tests |
| P-28 Bun doubles the matrix | 1 | Bun recorded best-effort and unsupported |
| P-29 Two lock/queue semantics | 4 | Lock and queue contract suite with concurrent workers on both engines |
| P-30 Plugin-declared states strand orders | 6, 7 | Detach refuses or maps orders in plugin-owned states |

## Appendix D: Kernel Feature Ledger Rule

Keep one line per kernel feature, with the requirement that forces it into the kernel and not into a plugin, and review the ledger at every phase boundary. If size pressure appears, export and import, doctor, MFA and housekeeping are the candidates to move to official plugins (research Risk 9).

---
*Roadmap created: 2026-11-30*
*Granularity note: config says standard (4 to 6 phases); the eight-phase structure is user-approved and each phase is a natural delivery boundary, so it was not compressed.*
