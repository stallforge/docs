# Project Research Summary

**Project:** Commerce OS (placeholder name), headless plugin-first open-source commerce platform
**Domain:** Developer-first headless commerce: tiny kernel, required core plugins, signed plugin registry, SQLite-to-PostgreSQL live switch, built by one developer
**Researched:** 2026-11-30
**Confidence:** MEDIUM-HIGH (stack versions HIGH; features and pitfalls MEDIUM; build-order and risk findings are analysis with no measured data, since no code exists)

> **Status note.** This research is a verify-and-challenge pass over documented decisions (D-1 to D-84, 328 requirements, risk register R-1 to R-27). Nothing in the "PROPOSED CHANGES" section is settled. Each item needs explicit user approval and a matching decision-log edit before the roadmapper treats it as fact. Where the documented decision and a proposal conflict, the documented decision stands until approved.

## Executive Summary

Commerce OS is a Medusa/Vendure/Saleor-class headless commerce platform whose bet is a tiny kernel plus everything-else-as-plugin, with install-and-go (SQLite setup mode, then a no-restart switch to PostgreSQL), one-click signed plugin install, and always-on deny-by-default RBAC. Comparable systems (Medusa, Vendure, Backstage, VS Code, Grafana) confirm the layering: kernel, required core plugins, optional plugins, slots, and an SDK as the only door. The structure is sound. The weakness is in cross-cutting contracts nobody owns (transaction context, plugin data API, cross-plugin reads, plugin lifecycle under app swap) and in a plan that has zero evidence behind its load-bearing decisions (D-9 app swap, D-25 slot-everything).

The recommended approach is to keep the architecture and decisions, and change sequencing. Run the spikes that shape the SDK data API first (with numeric pass/fail thresholds), build a walking skeleton (one plugin through loader, harness and CLI) before any breadth, bring the testkit/template/CLI forward ahead of the core plugins, split the kernel and checkout phases so the public alpha is a phase boundary, and put one real payment provider (not just the manual one) behind the payment slot before freezing its contract. Develop commerce plugins against PostgreSQL directly so the highest-risk items (hot activation, SQLite-to-PostgreSQL switch) are off the critical path, each with a cheap documented fallback (restart-to-activate; choose a database in setup then restart once).

The key risks are: (1) slot contracts frozen against only the manual providers; (2) checkout completion races (hold expiry mid-payment, webhook-before-browser, paid-but-no-order) with no single owner; (3) money/tax arithmetic specified at principle level only; (4) outbox cursor ordering that silently skips events; (5) boot record living only on SQLite on a possibly ephemeral disk (redeploy re-enters setup mode); (6) in-process plugins as a reliability and trust risk beyond what the facade suggests; (7) polyrepo coordination cost for one developer; and (8) scope creep inside the "complete" spec (no alpha/1.0/post-1.0 tag on requirements). Each has a concrete mitigation below, and most are fixed by editing the plan or a spike, not code.

## Key Findings

### Recommended Stack

The documented stack is mostly confirmed, with several facts outdated by 2026-11-30 and three dependency-budget gaps that need an owner decision. Full detail in STACK.md.

**Core technologies:**
- **Node.js 26.13.x LTS (image), floor 24.15**: server runtime. D-5 ("Node 24 LTS primary") is OUTDATED: Node 26 has been Active LTS since 2026-10-28; Node 24 is Maintenance. Node >= 25 is required for `--allow-net`, so D-42's network-isolated child-process plugin path needs Node 25+ (in practice 26).
- **TypeScript 7.0.2 (typecheck) plus `@typescript/typescript6` alias for API-dependent tools**: TS 7 (native Go) ships no compiler API; typescript-eslint and likely openapi-typescript need the TS 6 alias. Use `erasableSyntaxOnly` and `verbatimModuleSyntax`.
- **Hono 4.13.23+ with `@hono/node-server` 2.1.11+**: HTTP. Late route add throws, but the app-swap behind a stable fetch handler works (verified locally). Heavy 2026 advisory cadence (validator, mount, except, bodyLimit, serveStatic): never rely on those for security; enforce policy and validation in our own route wrapper.
- **Ajv 8.20+ (`Ajv2020`, strict, `$data` off) plus own formats; `@opentelemetry/api ^1.10.0`**: validation and instrumentation. Budget is "three direct dependencies" in practice plus `@hono/node-server` and 4 Ajv transitive packages.
- **`node:sqlite` (system store), PostgreSQL 18 (reference), raw SQL plus thin adapter, own migration runner**: `node:sqlite` is release-candidate stability; no `better-sqlite3`. PG 19 shipped 2026-11-19, so use 18 and add 19 to nightly. Do not use Kysely `Migrator` (session advisory locks conflict with PgBouncer transaction pooling).
- **Argon2id via built-in `crypto.argon2`** (Node 24.7+) replaces scrypt as the default hash; keep scrypt verify for fallback and imports.
- **OpenAPI 3.1 (not 3.2.1 yet), openapi-typescript, openapi-fetch, Redocly lint**: contract and SDK generation.
- **Vite 8, React 19, TanStack Router, Tailwind 4, Base UI (`@base-ui/react`), Next.js 16 starter**: admin and storefront. Resolves "Radix or Base UI": choose Base UI.
- **Biome (or oxlint plus tsgolint), Vitest 5, Playwright, k6 2.x, Rolldown, npm 12 with trusted publishing**: tooling. typescript-eslint is blocked on TS 7.

**Do not use:** `hono/validator`, `@hono/standard-validator`, `hono-openapi`, `@hono/zod-openapi`, `@hono/otel`, Kysely `Migrator`, `better-sqlite3`, self-hosted runners for publish, global Ajv `coerceTypes`/`$data`.

### Expected Features

Platform comparison (Medusa, Vendure, Saleor verified at "core or plugin" level; Sylius/WooCommerce/Shopify not re-verified). Full detail in FEATURES.md.

**Must have (table stakes, mostly covered by the documented scope):**
- Products, variants, options, categories, plus **collections and tags as defined entities (G-3, spec ambiguity today)**
- Multi-currency price table, stock with reservations, discount codes, cart and checkout with server-computed totals, shipping zones, tax lines, orders with split payment/fulfillment state, operator refunds, customers with guest checkout, RBAC, admin, outbound webhooks, typed API plus SDK
- **Guest order lookup (G-4)** and **a way to take real card payments (G-5)**: both missing today

**Should have (differentiators, align with Core Value):**
- Works on install (SQLite setup mode to PostgreSQL switch), one-click signed plugin install with capability approval, always-on deny-by-default RBAC and audit, per-slot contract test suites, manifest-driven admin, idempotency/gapless numbering/immutable snapshots as primitives, honest trust model

**Defer (post-1.0 or v2+):**
- Typed custom field definitions (O-6), opt-in price conversion (O-7), hermetic rebuild compare and community reviewers (O-3), webhook replay UI, admin RTL and bundle budgets, contract suites for rarely used slots; draft orders (preserve invariant now), line edits with repricing, returns/exchanges, gift cards/store credit, subscriptions, B2B, search, GraphQL, advanced promotions, multi-tenant unlock

**Gaps needing requirement-level decisions (see PROPOSED CHANGES):** G-1 draft-order invariant (HIGH), G-5 first-party payment plugin (HIGH), G-2/G-3/G-4/G-6/G-7 (MEDIUM), G-8 to G-14 (LOW to MEDIUM).

### Architecture Approach

Three-layer design confirmed against comparable systems. The plan is structurally right; the risks are in unowned cross-cutting contracts and in sequencing. Full detail in ARCHITECTURE.md.

**Major components:**
1. **contracts / plugin-sdk** — manifest schema, event envelope, error model, slot registry (names and modes), capability facade; leaf-most, most volatile, keep pre-1.0 deliberately
2. **runtime (kernel)** — boot, setup mode, loader/installer, `buildApp(state)`, RBAC, scoped data layer, outbox, idempotency, number series, scheduler, write gate; must never import a plugin
3. **core-plugin-postgres plus domain core plugins** — one repo each, SDK as the only door; Postgres plugin is the first loaded in every install
4. **plugin-testkit / cli / plugin-template** — in-memory host, contract suites, create/test/validate; plus a **host-conformance suite** so the fake host cannot diverge from the real one
5. **registry, admin, sdk-client, storefront-starter** — signed index and automated gate; public-API-only clients

**Key patterns to follow:** one `buildApp(state)` used by boot, swap and restart fallback; plugin lifecycle split into `activate`/`routes`/`dispose` (not one `register()`); contract suites extracted from the first implementation; transactional outbox with per-subscriber cursors and claim-by-status; plugin-set epoch column on day one; always-serialize dev transport; walking skeleton before breadth.

**Under-weighted architecture risks (not in the R-register):** undefined transaction-context contract across the RPC transport (Risk 4, HIGH); cross-plugin read composition and where service contracts live (Risk 5); restricted plugin data API shape is the hardest SDK decision; fake-host divergence (Risk 7); setup-mode UI has no owner (Risk 8); tier-0 in-process trust is weaker than the facade suggests (Risk 1).

### Critical Pitfalls

Top items from PITFALLS.md (30 total; P-1 to P-14 critical). Most are fixable by editing the plan or a spike now.

1. **Slot contracts frozen against the manual provider (P-1)** — separate "slot exists" (name, mode) from "contract frozen" (two real implementations); build one real Stripe-style payment plugin from the template before the alpha; full suites for only ~6 slots at alpha.
2. **No validation loop for spikes (P-2)** — every spike gets a numeric go/no-go and a verdict file; a "Recommended" decision cannot be cited as settled until its spike has a verdict.
3. **Checkout completion has no single owner (P-3)** — one idempotent `completeCart(cartId)` serialized by row lock, called from both browser and webhook; extend reservation to `payment_pending`; defined commit-failure void branch; reconciliation job for paid-but-no-order.
4. **Money/tax spec at principle level only (P-4)** — write the calculation spec in `contracts` (allocation, rounding point, inclusive policy, provider-authoritative totals, rates as basis points/decimal strings, string-encoded bigint on the wire); golden test vectors; store inputs on each order line.
5. **Outbox cursor skips events (P-5)** and **boot record on ephemeral disk (P-6)** — claim by status with `SKIP LOCKED`, per-entity version; PostgreSQL reverse marker so setup mode is refused when a live database exists.
6. **Also high priority:** cutover crash matrix with background writers and STRICT tables (P-7); managed Postgres poolers, locks, two-role split (P-8); in-process plugin reliability, timeouts, circuit breakers, `deactivate` (P-9); rollback must mean "run previous image", not restore backup (P-10); registry takeover/abandonment/key-loss/expiry (P-11); semver surface larger than the SDK (P-12); premature polyrepo (P-13); scope creep, tag every requirement alpha/1.0/post-1.0 (P-14).

## PROPOSED CHANGES (require user approval, not settled)

### A. Changes to documented decisions

| # | Documented | Proposed | Source | Notes |
|---|---|---|---|---|
| PC-1 | D-5: Node 24 LTS primary | Node 26 image and primary CI; Node 24.15+ floor; Node >= 25 required to enable unreviewed-plugin child path | STACK | Facts changed. `doctor` reports why the child path is refused on Node 24 |
| PC-2 | SYS-10/AUT-01: scrypt default | Argon2id default via `crypto.argon2`, scrypt as fallback/import | STACK | No new dependency |
| PC-3 | D-58: "three dependencies" | Reword to three direct plus `@hono/node-server` (owner decision) and 4 Ajv transitive; CI allow-list checks the full lockfile tree; decide formats policy (built-in checks vs `ajv-formats`) | STACK | Two explicit owner decisions |
| PC-4 | D-11 / D-52: polyrepo with early core-plugin repos (superseded by D-104, 2026-12-05: one monorepo) | Keep the boundary, defer the repository split until first external contributor or alpha (one local workspace); OR if split stays, day-one cross-repo integration CI on every contract change, workspace meta-checkout, lockstep pre-1.0 releases | ARCHITECTURE Risk 6, PITFALLS P-13 | Conflicts with locked D-11. Needs explicit decision; also record a trigger for revisiting D-11 |
| PC-5 | D-39: no first-party real payment provider | One first-party reference payment plugin (Stripe-style, hosted fields/redirect), built from the template, 3-D Secure test checkout as an alpha exit criterion | FEATURES G-5, PITFALLS P-1 | Widens D-39 |
| PC-6 | D-59: name gate before first public repo | Settle the name before the SDK specifier and manifest schema freeze (before Phase 1 freezes, and at latest before the second core-plugin repo); else route all brand strings via one `brand.ts` and use neutral signature context strings | PITFALLS P-16, ARCHITECTURE | |
| PC-7 | D-50: public alpha after first checkout | Launch ladder: private, invite-only alpha (5 to 10 named developers), then public; `ALPHA.md`, issue templates, no discussions until Phase 4 | PITFALLS P-18 | |
| PC-8 | D-58 dependency posture as "law" | Allow a vetted-dependency exception process for security primitives | PITFALLS P-17 | Posture change |
| PC-9 | UPG-04 "roll back = restore backup" | Reword as disaster recovery; enforce N+1 schema readable by N code (CI job); plugin migration contract with lock/statement timeouts | PITFALLS P-10 | |
| PC-10 | Bun as secondary runtime (D-5) | Declare Bun best-effort/unsupported until after 1.0; run spikes on Node only first | PITFALLS P-28, STACK | |

### B. Changes to documented phases (ARCHITECTURE C1 to C5, plus pitfalls)

| # | Documented | Proposed |
|---|---|---|
| C1 | Phase 4 holds testkit, template, CLI after Phase 3 | Move testkit v0, template v0, CLI `create/test/validate` ahead of core plugins (Phase 3 cannot start without them: LAY-02, D-52). `publish`, registry, directory stay in Phase 4 |
| C2 | Phase 0 runs all 11 spikes | Run 1, 2, 3, 4, 5, 9, 10 in Phase 0; defer 6, 7, 8, 11 to the components they gate. Add spikes 12 to 18 |
| C3 | Phase 2 kernel as one block | Split into 2a (SQLite kernel, loader, hello plugin, testkit) and 2b (DB provider, Postgres, migrate-and-swap, data layer, outbox, hot activation) |
| C4 | Phase 3 one block, alpha between 3 and 4 | Split into 3a (checkout skeleton, public alpha boundary) and 3b (remaining core plugins) |
| C5 | Phase 2 exit has no setup UI named | Add a tiny dependency-free setup-mode HTML page served by the kernel to Phase 2b |
| C6 | Requirement catalog has no tier | Tag all 328 requirements `alpha`, `1.0`, or `post-1.0` as the first roadmap deliverable; freeze rule after Phase 0 (P-14) |

### C. Requirement-level additions or clarifications (from FEATURES)

- **G-1 (HIGH):** write the invariant now that the Orders core plugin allows a staff-created, pre-payment, no-reservation order convertible by transition (even if draft orders stay a plugin per D-84); conflicts with ORD-04 as written.
- **G-2:** minimal operator edit of address/contact on unfulfilled orders via the ledger, audit-logged.
- **G-3:** define collections, tags, product type as entities in COR-01.
- **G-4:** guest order retrieval token (or email plus order number), rate limited.
- **G-6/G-7:** payment-session data shape for the storefront; several payment records from different providers per order; reserve customer-on-provider reference.
- **G-9 to G-13:** description format (plain/Markdown), private files with signed URLs, cart email field and `cart.updated`, cart merge on login, tax provider receives customer/group.
- **O-items (cuts and tiers):** defer O-3 hermetic rebuild and community reviewers, O-6 typed custom fields, O-7 price conversion, O-5 suites for rare slots; keep thin tenancy (O-10).
- **P-14 candidates to re-open for the alpha cut:** MFA recovery codes, IP allow-lists, handle redirects, order timeline (D-83/D-84 additions).

## Implications for Roadmap

The documented phases 0 to 5 are broadly right. Suggested structure (reflects proposals C1 to C6; the roadmapper should present these as options pending approval):

### Phase 0: Spike lab and spec hardening
**Rationale:** Nothing is evidenced yet; spikes shape the SDK data API, so they must run before SDK v0, and they need pass/fail numbers or they cannot fail.
**Delivers:** Verdict files per spike (hypothesis, threshold, method, result, verdict, decisions changed); requirement tiering (alpha/1.0/post-1.0); name decision; polyrepo decision; consistency script; `Recommended` decisions flipped to confirmed or revised.
**Spikes:** 1, 2, 3, 4, 5, 9, 10 (per C2), extended: spike 10 covers checkout races (P-3), deadlock order, hot row, promo caps (P-20); spike 5 covers the crash matrix, background writers, STRICT tables, loop lag (P-7); spike 4 includes loop-block and sync-throw plugin scenarios (P-9); spikes 3 and 8 cover Ajv compile cost and admin CSP (P-23). Add 12 (money/tax golden vectors), 13 (checkout races), 14 (outbox concurrency), 16 (managed Postgres probe), 17 (Stripe-style slot reality check), 18 (loopback transport). Verify the open STACK items (Linux app-swap timing, TS 6 alias with openapi-typescript, Rolldown reproducibility, `crypto.argon2` on Bun, Standard Webhooks spec text, trusted-publisher bootstrap).
**Avoids:** P-2, P-14, P-16, P-19, P-28.

### Phase 1: Platform contracts and SDK v0
**Rationale:** Everything depends on these; they are the most volatile interface, so freeze minimally.
**Delivers:** Platform contracts (manifest schema, scope/actor types, event envelope with per-entity `entity_version`, error model, slot registry names and modes, DB-provider interface), money and tax calculation spec, idempotency protocol spec (scope tuple, request hash, in-flight, TTL), public-surface list and CI diff tooling, transaction-context model, plugin lifecycle `activate`/`routes`/`dispose`, data API shape, always-serialize transport. Mark all slots `experimental` until two implementations exist.
**Uses:** TypeScript 7 with TS 6 alias, Ajv2020, OpenAPI 3.1, Biome.
**Avoids:** P-1, P-4, P-12, P-15, P-21 (anonymization rule), P-22.
**Research flag:** NEEDS research-phase for the plugin data API and transaction context (Risks 4 and 5; hardest SDK decisions, leading option only LOW confidence).

### Phase 2a: SQLite kernel, loader, walking skeleton, testkit/template/CLI v0
**Rationale:** First real SDK feedback earlier; testkit/template/CLI are prerequisites for core plugins (C1).
**Delivers:** Setup, deny-by-default RBAC with route-policy CI check, settings/secrets, audit, topological loader, `buildApp`, hello plugin through loader and harness, host-conformance suite, `cli create/test/validate`.
**Implements:** kernel A, testkit, template, CLI.
**Avoids:** P-9 (timeouts, circuit breaker, deactivate), P-15, P-17 (human-only-review list, external vectors).
**Research flag:** Standard patterns for most; skip research-phase except the auth/crypto glue (use external test vectors).

### Phase 2b: Postgres, data layer, outbox, hot activation
**Rationale:** Commerce plugins are built against PostgreSQL directly, so the switch is not on their critical path.
**Delivers:** `core-plugin-postgres`, migrate-and-swap with rollback and crash matrix, setup-mode HTML UI, scoped data layer, transaction context, idempotency, number series (allocate last, gap-tolerant orders), claim-by-status outbox with soak test, scheduler, write gate, PostgreSQL reverse marker, pooler probe and two-role split, N+1 schema CI, hot activation by app swap (fallback: restart-to-activate via the same `buildApp`).
**Avoids:** P-5, P-6, P-7, P-8, P-10, P-22, P-24, P-29.
**Research flag:** NEEDS research-phase (switch, pooler behavior, outbox ordering, app-swap drain).

### Phase 3a: Checkout skeleton and (invite-only) alpha
**Rationale:** The first end-to-end checkout is the real milestone (D-50); breadth is not needed for it.
**Delivers:** In order: regions/stores, catalog (with collections/tags), pricing, inventory (balance row plus ledger), customers (guest, order lookup), cart/checkout (`completeCart`, `payment_pending` holds, reconciliation), manual payment/shipping/tax, orders with complete snapshots; one real payment plugin passing a 3-D Secure test checkout; golden vectors green; read-composition approach decided before catalog/pricing/inventory.
**Avoids:** P-1, P-3, P-4, P-20, P-21, P-25.
**Research flag:** NEEDS research-phase for payment-provider integration (async capture, webhooks, exponent mapping), tax-provider authoritative totals, read-model composition.

### Phase 3b: Remaining core plugins
**Delivers:** Promotions, notifications outbox, files (private/signed), translations, webhooks (signed, entity_version, connection-time SSRF check), bulk APIs, privacy export and erasure with PII registry; contract suites extracted per slot.
**Avoids:** P-26, P-27, P-21, P-25.
**Research flag:** Standard patterns; verify Standard Webhooks signing spec text.

### Phase 4: Contributor experience, admin, SDK client, registry
**Delivers:** Generated typed client, admin shell (schema-generated screens, server-side validation of plugin schemas to avoid `unsafe-eval`), starter storefront (browse, cart, checkout, account), registry (signed index, automated gate with forbidden globals/dynamic code, diff review for sensitive types, maintainer 2FA/CODEOWNERS, lifecycle states, two embedded root keys, expiry semantics), directory/one-click install, `cli publish`, extra template types, child-process tier (Node >= 25) last.
**Avoids:** P-11, P-12, P-23, P-30.
**Research flag:** NEEDS research-phase for registry trust and signing; child-process tier needs spikes 6, 7, 11b.

### Phase 5: Hardening and launch
**Delivers:** k6 baseline-comparison load test (include single-SKU scenario, series enabled), backup/restore, staging flag, demo data, nightly integration, pentest plus focused security-module review, legal check, key ceremony with key-loss drill, index-freshness monitoring.
**Avoids:** P-11, P-17, P-24.
**Research flag:** Standard patterns.

### Phase Ordering Rationale

- Dependency order from FEATURES and ARCHITECTURE agree: primitives, SDK, kernel, DB provider, then catalog, pricing, inventory, cart/checkout, orders; outbox before webhooks/notifications; OpenAPI before admin; frozen interfaces before contract suites.
- ORD-04 couples orders to the payment slot, so payment ledger plus manual provider (and now a real provider) precede order testing.
- The two highest-risk differentiators (hot activation, live DB switch) each have a documented fallback that leaves the data model and manifest unchanged, so they are gated by spikes and kept off the commerce critical path.
- Pitfalls that are cheap now and costly later (money spec, idempotency protocol, event versioning, transaction context, PII registry, brand string handling, role split) are all front-loaded to Phases 0 to 2.

### Research Flags

Phases likely needing deeper research during planning (`/gsd-plan-phase --research-phase <N>`):
- **Phase 1:** plugin data API shape and transaction-context model (hardest SDK decisions)
- **Phase 2b:** SQLite-to-PostgreSQL cutover, managed Postgres/pooler behavior, outbox ordering, app-swap drain under load
- **Phase 3a:** real payment provider integration, tax provider authoritative totals, storefront payment-session contract, read-composition approach
- **Phase 4:** registry trust pipeline, signing and key management; child-process tier

Phases with standard patterns (skip research-phase): **Phase 2a** (except auth/crypto glue), **Phase 3b**, **Phase 5**.

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH (versions), MEDIUM (forward tooling) | Registry metadata, official docs, and local runs on Node 26.13.1 for key mechanisms; timings indicative only; Linux container behavior untested |
| Features | MEDIUM | Medusa/Vendure/Saleor verified from single-source vendor docs; Sylius/WooCommerce/Shopify not re-verified; "table stakes" is inferred, demand not measured |
| Architecture | MEDIUM-HIGH | Component boundaries HIGH (agree with all comparables); build order and risk findings MEDIUM (analysis, no measurements); the plugin data API hypothesis is LOW |
| Pitfalls | MEDIUM | Domain practice plus a few verified facts (Ajv CSP, PgBouncer, outbox ordering, Stripe currencies); solo-maintainer and spec-drift items are judgment |

**Overall confidence:** MEDIUM-HIGH for stack and structure; MEDIUM for sequencing and risk severity until spikes produce numbers.

### Gaps to Address

- **No evidence behind D-9 and D-25 (and D-2, D-3, D-4, D-14, D-16, D-17 still "Recommended"):** Phase 0 spikes with thresholds; flip statuses only with verdict files.
- **Plugin data API shape (Risk 5):** spikes 9 and 10 decide; do not allow a private DB back door for any official plugin.
- **Transaction context across RPC transport (Risk 4):** specify before SDK v0 freezes; accept that child-process plugins cannot join transactions and say so.
- **Cross-plugin read composition:** decide a cached, event-invalidated storefront read model before Phase 3a.
- **`node:sqlite` stability label:** RC in Node 24.22 and 26.13 docs per STACK, but Node 22 docs show an older label; pin the Node minor, CI job fails on API change.
- **Standard Webhooks signing details:** spec page did not show header/signature format; verify before contract freeze.
- **Permission-flag gaps (`node:sqlite`, open file descriptors):** documented against v26/v27; re-verify on the actual Node floor when running spike 7. Permission model is a seat belt, not a boundary.
- **Typed custom fields (O-6):** doc 03 claims a core table change is required; unverified, test before accepting.
- **Sylius, WooCommerce, commercetools draft order, order-edit and returns behavior:** unverified; low priority.
- **Registry first-publish under the name gate (D-59):** how a new package gets its first trusted-publisher config needs an interactive 2FA path; verify.
- **PostgreSQL 19** is 11 days old; keep 18 as reference and add 19 to nightly.
- **Hardened-JS (SES) for tier 0 payment plugins:** LOW-confidence idea, treat as a question, not a recommendation.

## Sources

### Primary (HIGH confidence)
- nodejs/Release schedule and Node v24/v26 API docs (sqlite, permissions, crypto, typescript) — runtime policy, `--allow-net`, `node:sqlite` stability
- npm registry `latest` metadata for every package listed in STACK.md; Hono, `@hono/node-server`, Ajv, OpenTelemetry JS, Vite 8, Base UI, Next.js, k6, PostgreSQL versioning pages — versions and advisories
- TypeScript 7.0 announcement; npm trusted publishing docs and GitHub changelogs; OWASP Password Storage Cheat Sheet
- Ajv security guidance (https://ajv.js.org/security.html) — `unsafe-eval` and CSP
- Backstage backend system docs; VS Code extension host docs; Vendure plugin docs
- Project documents (authoritative): PROJECT.md, 02, 03, 04, 05, 06, 08, 10, research/core-features-and-pain-points.md
- Local runs on Node v26.13.1: route swap, route compile timings, Ajv strict behavior, permission-model denial, `fork()` IPC

### Secondary (MEDIUM confidence)
- Medusa, Vendure, Saleor docs for draft orders, order edit, import/export, plugin distribution, test tooling
- Medusa v2 module/link architecture; Grafana backend plugins; graphile-worker performance docs
- PgBouncer feature matrix; event-driven.io outbox ordering article; Stripe currencies page
- Bun v1.4 post; Standard Webhooks site (spec details not shown); oxlint/tsgolint coverage; Redis 8 licensing; Docker Hardened Images

### Tertiary (LOW confidence, needs validation)
- Shopify headless and checkout extensibility (search results only)
- Grafana current signature rules (old version docs)
- Hardened-JS/SES for plugin isolation (general knowledge)
- Items tagged [domain] or [inference] in PITFALLS.md (allocation remainders, tax-inclusive policy, checkout race analysis, registry takeover patterns, polyrepo cost, solo-maintainer burnout path)

Detailed sources and confidence tags remain in STACK.md, FEATURES.md, ARCHITECTURE.md and PITFALLS.md.

---
*Research completed: 2026-11-30*
*Ready for roadmap: yes, after the PROPOSED CHANGES above are accepted, rejected or amended by the user*
