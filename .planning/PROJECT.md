# Commerce OS (placeholder name)

## What This Is

Commerce OS is a headless, developer-first, open-source commerce platform rebuilt from scratch around a small kernel. Required core plugins (catalog, pricing, inventory, cart and checkout, orders, and so on) are built on the same plugin SDK as community plugins, so a store works on install. Everything else (payments, shipping, tax, search, email, cloud storage, CDN, subscriptions) is a community plugin created from a template, installed from a signed plugin directory with one click, and attached or detached without touching base code. It is built and maintained by one developer.

This GSD project is **planning and documentation only**. The design is already documented in this folder (`00-README.md` to `11-discussion-history.md`, plus `research/`). GSD is used to turn that documentation into a requirements set and a phased roadmap. **Coding happens later, in Cursor, from finished phase plans**, so detailed planning (discussion, research, PLAN.md per phase) is done here and no `/gsd-execute-phase` work is planned.

## Core Value

A store works on install and everything else is a plugin: contributors extend the platform from their own repository through one versioned SDK, never by editing, patching, or testing base code.

## Requirements

### Validated
- Hot app rebuild timing under load (spike 03 PASS) — Phase 1
- Outbox dispatcher at 50 writers / ~1M events with zero skips (spike 14 PASS) — Phase 1
- Checkout completion races: zero duplicates / double charges (spike 13 PASS) — Phase 1
- Money and tax golden vectors (spike 12 PASS; spot-check recorded 2026-12-02) — Phase 1
- Stock reservation without oversell (spike 10 PASS) — Phase 1
- Plugin load / slot / loopback contract probes (spikes 01, 17, 18 PASS) — Phase 1
- TypeScript 6 alias, Rolldown reproducibility, Bun argon2 (probes a–c PASS) — Phase 1


(None yet — nothing is built; the design is documented only)

### Active

The authoritative list is `10-requirements-catalog.md` (328 numbered requirements in 45 groups, stable ids). The decision log (`09-decision-log.md`, D-1 to D-84) wins over any other document. Active scope for v1 (through 1.0):

- [ ] Kernel: setup mode on a SQLite system store, superadmin via one-time setup token, plugin loader and manager with capability enforcement, feature registry, RBAC scoped by platform/tenant/store (deny by default), settings, audit log and outbox, scoped data layer, idempotency keys, number series, scheduler, admin MFA, health/metrics/tracing (KRN, SYS, RBC, AUT, MFA, OPS, NUM, CDM)
- [ ] SQLite-to-PostgreSQL switch without a restart: write gate, copy, verify, atomic swap, boot record with generation number, rollback (SYS, HOT)
- [ ] Plugin system: manifest, SDK (two transports), slots (exclusive/multi/fan-out), lifecycle, no-restart activation by app swap, trust tiers, plugin UI layers (PLG, EXT, HOT, TRU)
- [ ] Required core plugins on the same SDK: PostgreSQL, catalog, pricing, inventory ledger with reservations, promotions (basic codes), customers with guest checkout, cart and checkout pipeline, orders with order-change ledger, payment/shipping/tax slots with manual defaults, notifications outbox, files, regions and stores, translations, signed outbound webhooks, reference admin, bulk APIs (COR, CAT, ORD, FUL, PRM, INV, TAX, SHP, CUS, NTF, MED, WHK, PRD, CUR)
- [ ] Contributor experience: plugin template, test harness with contract suites, CLI, signed plugin registry with review pipeline, plugin directory with one-click install/attach/detach, child-process path for unreviewed plugins (PLD, DX, UPG)
- [ ] Manifest-driven admin, generated typed storefront client SDK, documented Next.js starter storefront, reference nodemailer email plugin (ADM, API, LEG)
- [ ] Deployment, performance, and operations: one container image, plain Docker Compose reference, CDN-agnostic cache headers, k6 load test (~2000 concurrent users target), backup/export/import, staging flag, demo data and test mode, housekeeping, security headers/CSP (DEP, PRF, BKP, STG, DMO, TST, HKP, HDR, SEC)
- [ ] Phase 1 spike lab (the 11 documented spikes plus new spikes 12 to 18, with numeric thresholds) that proves or revise the riskiest assumptions before building (see `08-roadmap-risks-and-open-items.md` section 6)

### Out of Scope

- Payment providers, carriers, tax services, search, cloud storage, CDN integrations, Redis/Valkey, auth providers, analytics, subscriptions, GraphQL, CMS, loyalty, reviews, gift cards, wishlist, B2B, return/exchange workflows, region-specific legal features — all community plugins (D-22, D-39, D-41)
- Unlocking multi-tenant and multi-store modes 2-4, forced row-level security, tenant provisioning, per-tenant plugin enablement, scheduled business-data retention, translation admin screens, field-level RBAC — after 1.0 (D-51, D-55)
- Monorepo, Rust for the main API, microservices, remote plugins, paid plugins or monetization, built-in themeable storefront, self-service tenant sign-up — rejected (D-3, D-11, D-18, D-34, D-42, D-44)
- Executing the build inside GSD — execution is done in Cursor; this project only produces the plan
- Copying anything from Medusa's three proprietary Enterprise packages (RBAC, audit log, OIDC SSO) — designed independently (D-19)
- Time and effort estimates — deliberately not given; planning and estimation come later

## Context

- The design discussion is complete: 84 decisions recorded, no open design question. Two gates remain: the name gate (D-59) before any public repository, GitHub organization, or npm scope exists (done: the GitHub organization `stallforge` and the npm scope `@stallforge` are registered; no domain, D-98), and the pre-launch checklist (legal check, contribution files, registry key ceremony, penetration test).
- Reference platform: Medusa (https://github.com/medusajs/medusa). Its module isolation, workflows with compensation, and provider pattern are borrowed; its monorepo, opt-in RBAC, and source-edit customization are avoided.
- Evidence is uneven. Research documents mark what was verified; performance figures are targets and guesses, nothing has been measured. License and legal notes are research, not legal advice.
- The eight decisions that were Recommended (D-2, D-3, D-4, D-9, D-14, D-16, D-17, D-25) were confirmed, revised or fallback-adopted in one batch, D-93, on 2026-12-02, each linked to its verdict file. None remain Recommended.
- Known stale text in research files (superseded by later decisions): `research/core-features-and-pain-points.md` section 7 still says "flat rate" shipping and a "zero-tax default" (superseded by D-67, D-68); `research/extensibility-patterns-and-hot-loading.md` section 6 lists the visual editor as deferred (D-27 and D-51 make it a plugin); `research/medusa-analysis-and-license.md` is dated as of D-51.
- Source documents in this folder: `00-README.md` (index), `01` vision and glossary, `02` architecture, `03` core scope and data model, `04` plugin system, `05` security/RBAC/auth, `06` setup/database/deployment, `07` tech stack and repositories, `08` roadmap/risks/open items, `09` decision log, `10` requirements catalog, `11` discussion history, and four `research/` files.
- Repository structure (D-104, 2026-12-05, supersedes the planned polyrepo): Stallforge core is one monorepo `stallforge` with `packages/` (contracts, plugin-sdk, runtime, cli), `plugins/` (database-postgres and later core plugins), `templates/plugin-template` and shared root config; community plugins live in their own repositories. The seven built repositories are reference only. Where registry, admin, sdk client, storefront-starter, infra, docs and testkit live is decided when their phase starts.

## Constraints

- **Team**: One developer working with AI assistance — keep core scope small, features thin on day one, generate instead of hand-writing (R-11, R-21)
- **Tech stack**: TypeScript end to end, Node 26 LTS image with a Node 24.15 floor (Bun best-effort), Hono, OpenAPI 3.1, SQLite system store, PostgreSQL commerce database — fixed by D-2 to D-6, D-14
- **Dependency budget**: core runtime dependencies are only Hono, Ajv, and the OpenTelemetry API; everything else is Node built-ins or a plugin (D-28, D-58)
- **Architecture**: every varying behavior is a slot; core names no plugin; plugins import only the SDK; the SDK is the only door (D-25, LAY-03)
- **Security**: deny by default, CI fails on a route without a declared policy, no plugin sandbox claims, setup token with no default keys (D-13, D-42, R-19)
- **Deployment**: one container image configured by environment variables, no cloud or orchestrator dependency, one API process on day one (D-23, D-56)
- **Data foundations**: money in integer minor units, immutable order snapshots, scope columns on every table, idempotency keys, outbox — never deferred, only features on top (D-40, D-51)
- **Licensing**: Apache-2.0 (MIT-0 for the plugin template), DCO sign-off, no copying from Medusa Enterprise packages (D-18, D-19)
- **Process**: name gate done (GitHub organization `stallforge` and npm scope `@stallforge` registered; no domain, D-98); no time or effort estimates; this GSD project is planning-only, with execution in Cursor

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Rebuild from scratch, not fork Medusa (D-1) | Goals conflict with Medusa's structure | — Pending |
| Three layers: kernel, required core plugins, optional plugins (D-30) | Dogfooding proves the SDK; core stays replaceable | — Pending |
| Slot-everything rule, SDK as the only door (D-25) | Hook-only extension forces core edits | — Pending |
| Polyrepo, one repository per core plugin (D-11, D-52). Superseded by D-104 (2026-12-05): one Stallforge monorepo for core; original text kept as history | One job per repo; contributors touch one repo | Superseded |
| SQLite setup mode, then PostgreSQL plugin switch with no restart (D-6, D-24) | Zero-service start without two commerce dialects | — Pending |
| No restart enabling by app swap behind a stable handler (D-9) | Hono cannot add routes after start | — Pending (to prove by spike) |
| Plugins never run on a separate server; unreviewed ones only behind an off-by-default setting in a child process (D-42) | Plug and play inside one container; honest limits | — Pending |
| Built-in RBAC, always on, deny by default; authentication pluggable (D-8, D-13) | Closes the open-route gap in other platforms | — Pending |
| Data model and slots fixed on day one, features thin (D-40) | Retrofitting data models is what hurts | — Pending |
| Multi-tenant plumbing in 1.0, modes unlocked after 1.0 (D-31, D-51, D-55) | Scope columns are cheap now, expensive later | — Pending |
| No Redis on day one; in-process cache, database queue and locks (D-7) | Fewer moving parts | — Pending |
| Dependency budget: Hono, Ajv, OpenTelemetry API (D-58) | Small auditable core | — Pending |
| Public alpha after first end-to-end checkout (D-50) | Early feedback and plugin authors | — Pending |
| Stack refinements from research (user-approved 2026-11-30): Node 26 image with a Node 24.15 floor, Bun best-effort; Argon2id default password hash; budget = three direct dependencies plus `@hono/node-server`, Ajv formats as own checks; own route policy/validation layer; server-side plugin schema validation (no `unsafe-eval` in admin); Biome with a TypeScript 6 alias; Base UI; PostgreSQL 18 reference; npm OIDC trusted publishing; k6 baseline file; pinned Node minor; own migration runner | Closes verified risks from `.planning/research/` (STACK.md, PITFALLS.md); amends D-5, D-53, D-58, SYS-10 | — Pending |
| Phase structure re-sequenced into 0, 1, 2a, 2b, 3a, 3b, 4, 5; requirements tiered alpha/1.0/post-1.0; scope adds G-1, G-3, G-4, G-5 (user-approved 2026-11-30) | Research found testkit/CLI must precede core plugins and that spikes need thresholds; polyrepo D-11/D-52 kept as decided (later superseded by D-104, 2026-12-05) | — Pending |
| Process decisions from research (user-approved 2026-11-30): name decided in Phase 1 before the SDK/manifest freeze (PC-6, DX-09); invite-only alpha first (PC-7, DX-08); rollback = run the previous image, N+1 schema CI check (PC-9, UPG-04/06); dependency-budget exception process (PC-8, DEPB-04) | Cheap now, costly to retrofit; amends D-50, D-58, D-59, UPG-04 | — Pending |
| Scope trims to post-1.0 (user-delegated, recommended 2026-11-30): hermetic registry rebuild compare and community reviewers (O-3), contract suites for rare slots (O-5), typed custom fields (O-6), opt-in price conversion (O-7); data foundations stay | One-developer scope; no data-model change needed | — Pending |
| Added thin requirements from research: G-2 order address edit, G-6 payment-session shape, G-7 multi-tender payments, G-9 to G-13 (description format, private files, cart email, cart merge, tax-exempt input) | Contract shapes that are costly to change after slots freeze | — Pending |
| Proposed project name Stallforge (user-chosen 2026-12-01, trademark check pending): brand Stallforge, GitHub org, npm scope `@stallforge`, CLI and package base all `stallforge`, no domain (open source project, D-98); every README carries an "About the name" note; documents keep saying Commerce OS until the check passes | One clear brand with short package names; suited to online shopping | — Pending |
| This GSD project is planning-only; execution in Cursor | User preference for the build tool | — Pending |
| Full roadmap Phases 0-5 as the plan, requirement ids reused from the catalog | Execution is external, so a full map costs nothing extra and gives Cursor a complete plan | — Pending |

| Phase 2 freeze (D-99, 2026-12-02): contracts, plugin-sdk and workspace exist; freeze check exit 0; npm scope `@stallforge` registered; money spot-check by jeenlabs (12 vectors); packages `@stallforge/contracts` and `@stallforge/plugin-sdk` 0.1.0 published with GitHub Actions trusted publishing (since D-104, 2026-12-05, further publishing comes from the monorepo release workflow); 19 slots still shape-pending | Most volatile interfaces written and tested against a fake host before a second repository depends on them | Decided |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-11-30 after initialization*
