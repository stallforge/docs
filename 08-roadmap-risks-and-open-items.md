# Roadmap, risks, and open items

Purpose: the build sequence with milestones, deferrals, and spikes (and no time or effort estimates), plus every risk, every open question and its resolution, and the pre-launch checklist.

Status: draft, current as of decision D-92

Status: no code has been written. A GSD planning project in `.planning/` (research, tiered requirements, and an eight-phase roadmap, D-86) now supersedes the phase table below; this document keeps the original reasoning. This document records the answers from the open-items discussion (the deferrals, the public alpha, the spikes, the risks) so they are not lost. It gives no time or effort estimates, only sequence and scope.

Related documents: 00-README.md, 01-vision-scope-and-principles.md, 09-decision-log.md, 10-requirements-catalog.md, 11-discussion-history.md

## 1. How to read this document

The team is one developer, working with AI assistance. This document gives the order of work and the scope. It deliberately gives no time or effort estimates: planning and estimation come later, after more research and more decisions.

## 2. Phases

> **Superseded by D-86.** The current plan is `.planning/ROADMAP.md`: eight phases numbered 1 to 8 (GSD reserves 0): 1 spike lab and spec hardening, 2 contracts and SDK v0, 3 SQLite kernel with testkit/template/CLI, 4 Postgres and hot activation, 5 checkout skeleton and invite-only alpha, 6 remaining core plugins, 7 contributor experience, admin and registry, 8 hardening and launch. The table below is the original six-phase version.

| Phase | Focus | Exit criteria |
|---|---|---|
| 0. Spikes | The eleven spikes in section 6 | The riskiest assumptions are proven or the plan is revised |
| 1. Foundations | `contracts`, `plugin-sdk` v0, RBAC design | The manifest schema and SDK surface are reviewed; the RBAC model and the deny-by-default rule are specified and prototyped |
| 2. Runtime kernel | Setup mode and the SQLite system store, the database provider interface, the official PostgreSQL plugin with the migrate-and-swap flow, the plugin loader with capability enforcement and no-restart activation, the scoped data layer, built-in login, outbox, audit log, settings, container image, CLI skeleton | Setup mode works with the one-time token; the Postgres plugin connects and the migrate-and-swap flow succeeds, including a forced verification failure that rolls back; a plugin is enabled without a restart; settings validate; a container image builds, and health checks and graceful shutdown work |
| 3. Required core plugins | Catalog, pricing, inventory ledger, promotions with basic codes, customers with guest checkout, cart and checkout pipeline, orders with the order-change ledger, payment, shipping, and tax slots with defaults, notifications outbox, files, regions and stores, translations (tables, fallback, API), outbound webhooks, reference admin, bulk APIs, privacy export and erasure | A store completes a checkout with only core plugins and built-in providers on PostgreSQL; idempotency, stock reservation, order snapshot, and tenant-scope tests pass; product images upload and serve from local disk |
| 4. Contributor experience, plugin directory, starter storefront | Plugin templates and test harness with contract suites, the CLI (`create`, `dev`, `test`, `validate`, `publish`), the registry with signing and the review pipeline, the plugin directory with one-click install, attach, and detach, the child-process path and instance setting for unreviewed plugins (TRU-02, PLD-08), the manifest-driven admin and settings forms, screens editable as JSON, the documented Next.js starter storefront, the reference email plugin | A new plugin goes from `create` to a passing `test` and `validate` without touching base code; the registry and the plugin directory work; the starter storefront runs against the API and passes automated accessibility checks |
| 5. Hardening and proof | Load and penetration testing, documentation, the legal check, the pre-launch checklist | The 2000-user load test meets its targets; penetration test findings are closed; the legal check and the pre-launch checklist are done; one reference plugin proves the flow end to end; the core test suite also runs green in CI with two tenants |

The name gate (D-59) comes before the first public repository or GitHub organization, so before phase 1 publishes anything publicly. "Commerce OS" is the working name until then. (Done: the name Stallforge is decided, D-92; the GitHub organization `stallforge` and the npm scope `@stallforge` are registered; there is no domain, D-98.)

## 3. Milestones and release staging

Milestones in order of sequence:

| Milestone |
|---|
| Spikes done and the plan revised |
| Setup, the Postgres switch, and a plugin loading |
| First end-to-end checkout on the core plugins; public alpha ships (D-50) |
| Plugin template and plugin directory demo |

The alpha ships after the first end-to-end checkout, so early developers can try it and plugin authors can start. It starts invite-only (5 to 10 named developers) and opens publicly with the plugin directory (D-88). The SDK stays pre-1.0 and may change, with a changelog and migration notes, until 1.0 (D-45, D-50). The promise of no breaking changes in minor versions starts at SDK 1.0.

## 4. Deferred until after 1.0 (D-51)

| Deferred feature | Why it is safe | What stays in 1.0 |
|---|---|---|
| Unlocking the multi-tenant and multi-store modes | The scope columns, scoped data layer, and RBAC levels are already in the data model | One tenant and one store; the scope plumbing; a default tenant and store with a small settings API and CLI; a CI run of the core tests with two tenants |
| Scheduled retention enforcement | The policy storage, anonymization, export, and erasure requests are what privacy law needs | Per-class policy settings, anonymization, export and erasure requests, and session and cart expiry |
| Translation admin screens | The translation tables, fallback chain, and API are the hard-to-retrofit part | Tables, fallback, and the API |

Data foundations are never deferred, only features built on top of them. Visual and live editors (for screens, emails, or pages) are not deferrals: they are plugins and not part of core (D-27, D-51), so core keeps only settings pages, the screen schema and renderer, and JSON editing through the admin and API.

The exact split of multi-tenant work is in D-55. After 1.0 it covers selecting modes 2 to 4, forced row-level security, the rules for switching modes, the tenant provisioning API and CLI, tenant suspend, export, and delete, store domain verification by DNS, and per-tenant plugin enablement. Optional field-level and conditional RBAC policies beyond scope (RBC-13) also come after 1.0, unscheduled and driven by real demand.

## 5. Solo scope rules

- Build a thin end-to-end slice early: after phase 2, get one plugin working through the loader before widening anything.
- Fix the data model and slots completely on day one, but implement each core feature thinly at first (for example basic discount codes, not a rules engine).
- Generate instead of hand-writing: types and the client SDK from OpenAPI, admin settings forms from schemas, boilerplate from templates.
- Add plugin template types only when a real plugin needs them; start with generic and payment.
- Create repositories as they are needed, starting with `contracts`, `plugin-sdk`, and `runtime`, not all at once. Each core plugin gets its own repository, created from the plugin template when its phase needs it (D-52). The boundaries stay the same; the repositories just appear in order.
- Defer field-level and conditional RBAC (RBC-13, unscheduled), a registry website, the nightly integration job (run it by hand at first), GraphQL, and the multi-tenant unlock (D-51).
- Automate the maintainer workload: registry pull requests run `validate`, the contract suites, and the review gate in CI, with reviewed and unreviewed labels, so one maintainer is not the bottleneck.

Sequencing note (a consequence of D-37 and D-42, not a new decision): the child-process path for unreviewed plugins (TRU-02) is built after the in-process path. Until it exists, the instance setting that allows unreviewed plugins is not offered, and only official or reviewed plugins can be installed.

## 6. Spikes

Spikes test the riskiest assumptions cheaply. Each one settles a specific risk or decision. Since D-86 each spike has a numeric pass or fail threshold and a verdict file (see `.planning/ROADMAP.md`, Appendix A); spikes 1, 2, 3, 4, 5, 9 and 10 run in Phase 1 together with new spikes 12 to 18 (`.planning/research/PITFALLS.md`), and spikes 6, 7, 8 and 11 move to Phase 7 because they gate only the child-process tier, plugin UI layer 3, and the install flow.

| # | Spike | Settles |
|---|---|---|
| 1 | Load one plugin from a manifest, enforce one capability check, and run its test through the harness | D-25, D-26, the SDK facade (R-4) |
| 2 | Measure memory growth from loading many distinct plugin bundle hashes on Node (Bun is best-effort, D-85) | R-15, D-9, HOT-04 |
| 3 | Measure Hono app rebuild time at 500 to 5,000 routes | R-3, D-9 |
| 4 | Prove drain-and-swap under load, including background jobs and timers | HOT-02, D-9 |
| 5 | Prove the SQLite-to-Postgres cutover, including a deliberate verification failure and rollback | R-16, D-24, SYS-07 |
| 6 | Measure plugin-host IPC latency and throughput (Bun to Bun, Bun to Node, Node to Node), spawn and respawn time, and behavior on a killed process | R-18, D-42, TRU-02 |
| 7 | Check that Node permission flags actually block network, file, child-process, and worker access | R-17, D-42 |
| 8 | Prove a shared React instance for plugin UI under the content security policy | HOT-05 |
| 9 | Prove tenant scoping: the scoped data layer plus forced row-level security with per-transaction context, including attempted cross-tenant reads from a plugin | R-22, MTS-03, MTS-04 |
| 10 | Prove atomic stock reservation under concurrent checkout | CDM-05, COR-11 |
| 11 | Prove the plugin install flow end to end: download, hash and signature verification, storage, enabling by app swap, detach, and the child-process path for an unreviewed plugin | D-43, PLD-03, PLD-08 |

## 7. Risks

The research pass (2026-11-30) found 30 further pitfalls, most of them not covered below; they are in `.planning/research/PITFALLS.md` with warning signs, prevention, and the phase that addresses each (`.planning/ROADMAP.md`, Appendix C).

| ID | Risk | Mitigation |
|---|---|---|
| R-1 | Core scope creep makes the base large and slow | Keep a written rule: only the entities and extension points in COR-01 to COR-22; everything else is a plugin |
| R-2 | The SDK is unstable early, breaking plugin authors | The SDK stays pre-1.0 until 1.0 (D-50); then strict semver with the current and previous major supported for 12 months (D-45) |
| R-3 | Hono cannot add routes after it starts (confirmed by its maintainers) | Build a new app instance and swap it behind a stable fetch handler (HOT-01); measure rebuild time with many routes (spike 3) |
| R-4 | Plugins that share the process could run malicious code | Review and signing (D-49), capability approval, unreviewed plugins off by default and run in a child process when allowed (D-42); capability checks are never presented as a sandbox |
| R-5 | Polyrepo coordination overhead (superseded by D-104, 2026-12-05: core is one monorepo, so the risk is gone for core; it remains only between the monorepo and community plugin repositories) | Compatibility ranges, a nightly integration job, templates for new repositories |
| R-6 | Bun compatibility gaps with vendor SDKs | Node 26 LTS (Node 24.15 floor) is the supported runtime (D-5, D-85); Bun is best-effort and unsupported until after 1.0 |
| R-7 | A custom saga runner is a reliability risk | Keep it small, limit compensation to external calls, adopt an existing engine if requirements grow |
| R-8 | An auth plugin (Better-Auth, Supabase Auth) may not map cleanly to the platform's identity and RBAC model | Identity and RBAC stay in the platform (AUT-04, AUT-05); replacement plugins must provide a migration path (AUT-06); verify with the first auth plugin |
| R-9 | Legal exposure from reusing Medusa-derived ideas or code | Reuse design only; independent design of RBAC, audit, and SSO (D-19); a lawyer's check before launch |
| R-10 | The plan's sequence and scope are assumptions | Revisit them after the spikes and at each milestone |
| R-11 | A single maintainer is a bottleneck for reviews, security reports, and support, and a burnout risk | Automate registry checks, keep core scope small, publish contribution and security policies, and promise no response-time guarantees |
| R-12 | A CDN cache rule caches a private or per-user response and shows it to someone else | Private routes always send `no-store`; a test asserts this for every non-public route; cache rules are allow-lists, not deny-lists |
| R-13 | In-memory state is lost on a crash and is not shared across processes (stale cache, per-process rate limits, buffered entries) | Run one API process on day one; buffer only low-value data; write security and money data in the database transaction; add a shared cache plugin before running several processes |
| R-14 | A database-backed queue and locks may limit throughput as load grows | Keep queue and lock behind provider interfaces; measure in the load test; add a queue or lock plugin when needed |
| R-15 | Old plugin code stays in memory after upgrades and removals (ESM cannot be unloaded) | Content-hash paths, a count of loaded versions with a restart-recommended threshold, and respawn for out-of-process plugins |
| R-16 | The SQLite-to-Postgres cutover loses or corrupts data, or leaves two databases receiving writes | Write gate, application-level copy, checksums, a generation number in the boot record, read-only SQLite after the switch, rollback on failure, and spike 5 |
| R-17 | Node's permission model is a guardrail, not a security boundary, and Bun has no confirmed equivalent; with no remote plugins and a non-root container, an unreviewed plugin has no strong isolation | Review, signing, and capability approval; unreviewed plugins are off by default and run in a child process only when the operator accepts the risk; never market capability checks as a sandbox; operators may add container isolation outside the project |
| R-18 | A plugin host process adds latency and lifecycle complexity | Coarse-grained calls only, one process per plugin, supervised restarts, and keep checkout and product reads in core |
| R-19 | Takeover during the setup window, or a default or fallback master key | One-time setup token, setup endpoints removed once an admin exists, a generated and versioned master key with no default |
| R-20 | Better-Auth builds its database adapter at construction, so a database swap would require rebuilding it | Auth plugins are installed only after the Postgres switch (D-24) |
| R-21 | Required core plugins and the multi-tenant plumbing make the core much larger for one developer | Fix the data model and slots completely but implement features thinly; defer the multi-tenant unlock (D-51); revisit the scope after the spikes |
| R-22 | A tenant isolation bug leaks one tenant's data to another | A mandatory scoped data layer, forced row-level security as backup, isolation tests that must pass before unlocking multi-tenant modes, and tenant context in every SDK call |
| R-23 | Keep-forever retention conflicts with privacy law | Per-class policy, an admin warning, anonymization on deletion requests, and a legal check before launch |
| R-24 | Auto-disabling incompatible plugins after an upgrade removes features a shop depends on | A visible warning, a backup before migration, rollback to the previous image, and a published compatibility test kit |
| R-25 | The registry signing key or the index host is compromised | An offline root key, key rotation, hash pins in the index, author signatures where present, and revocation |
| R-26 | The reviewed label becomes a bottleneck for one maintainer | Clear review criteria, automated checks in the registry pipeline, and the unreviewed path stays available behind the instance setting |
| R-27 | Building untrusted plugin source in the registry pipeline could be abused to attack the build system | Isolated containers with no network and no secrets, resource limits, and short-lived build environments |

## 8. Open questions and resolutions

| ID | Question | Resolution | Reference | Status |
|---|---|---|---|---|
| OQ-1 | License, and the legal check | Handled by the pre-launch checklist; nothing blocks design | D-18, D-19 | Resolved |
| OQ-2 | Team size and timeline | One developer; the roadmap sequence is in section 2, with the solo scope rules in section 5 | D-39, D-51 | Resolved |
| OQ-3 | Final project name and the GitHub organization | Decided at a gate before the first public repository, GitHub organization, npm scope, or registry domain exists (so before phase 1 publishing); a shortlist is brainstormed at the gate; "Commerce OS" remains the placeholder until then | D-59, pre-launch checklist | Resolved (a gate; done: GitHub organization and npm scope `@stallforge` registered, no domain per D-98) |
| OQ-4 | Is multi-tenancy in scope for v1? | Yes, as a switch with four modes; the unlock is scheduled after 1.0 | D-31, D-51 | Resolved |
| OQ-5 | Is the minimal core list right? | The scope is defined by three layers, the thin-features principle, and the core scope decision | D-30, D-40, D-41 | Resolved |
| OQ-6 | Hosting target for the reference deployment | Plain Docker Compose with an option for a separate Postgres host, and a one-command quickstart | D-47 | Resolved |
| OQ-7 | How the project's own SDK, contracts, and tooling packages are published (a private registry or public npm) | Public npm under a project scope, with provenance; the scope name follows the final name | D-53, D-59 | Resolved; now published from the Stallforge monorepo release workflow (D-104, 07-tech-stack-and-repositories.md "Publishing from the monorepo") |
| OQ-8 | Currencies and regions model in core | Multi-currency from the start through the price table and per-store currency | CDM-01, CDM-03 | Resolved |
| OQ-9 | A hosted marketplace UI, or is the registry repository enough? | The registry is enough at first; free and open plugins only | D-35, D-43 | Resolved |
| OQ-10 | Build the out-of-process plugin tier first? | No: in-process first behind a two-transport SDK | D-37 | Resolved |
| OQ-11 | Query layer for the dual-dialect system tables | Raw SQL with a thin adapter; everything else through the SDK data API | D-36 | Resolved |
| OQ-12 | How community plugins touching payments or customer data run | No remote plugins; official and reviewed plugins in-process, unreviewed ones only with the instance setting, in a child process | D-42, D-38 | Resolved |
| OQ-13 | Bun or Node for the runtime and plugin hosts | Node 26 LTS with a Node 24.15 floor is supported; Bun is best-effort (D-85) | D-5, D-85 | Resolved |
| OQ-14 | Which official plugins the maintainer keeps | The core plugins, the Postgres plugin, and the nodemailer reference plugin | D-39 | Resolved |
| OQ-15 | Which storefront legal obligations the starter implements | The core exposes the data, an optional EU compliance plugin carries region-specific features, and the starter targets WCAG 2.2 AA; a legal check is still advised | D-46 | Resolved |
| OQ-16 | How tenants and stores are provisioned | API and CLI first with an admin screen on top; no self-service sign-up in the core | D-44 | Resolved |
| OQ-17 | The SDK support window | The current and previous major for 12 months; the promise starts at SDK 1.0 | D-45 | Resolved |
| OQ-18 | Where the signed registry index lives and who holds the key | Built in CI, served from a project domain, signed with a two-level Ed25519 scheme | D-48 | Resolved |
| OQ-19 | Criteria and process for the reviewed label | An automated gate on every version, human review on first listing and risky changes, the maintainer first and trusted community reviewers later | D-49 | Resolved |
| OQ-20 | How the official core plugins are laid out in repositories | One repository per core plugin, created from the plugin template and added as each phase needs it; the runtime repository holds only the kernel; every repository is Apache-2.0 except the template (MIT-0) | D-52 | Resolved |
| OQ-21 | Who hosts the plugin bundles that instances download | The registry serves the bundles its own CI rebuilt from the tagged source, pinned by hash; instances download only from the official registry, an operator-added registry, or an uploaded bundle | D-54, PLD-16 | Resolved |
| OQ-22 | Which multi-tenant work is in 1.0, and when optional field-level RBAC happens | The scope plumbing stays in 1.0 and the modes, provisioning, row-level security, and per-tenant plugin enablement come after 1.0; RBC-13 comes after 1.0, unscheduled | D-55 | Resolved |
| OQ-23 | Whether the reference deployment includes a connection pooler, and how a separate worker keeps the cache fresh | No pooler in the reference (PRF-07 is conditional); jobs run inside the API process on day one; a separate worker needs a shared cache plugin; all cache entries have a TTL | D-56 | Resolved |
| OQ-24 | Slot modes | Exclusive, multi, and fan-out, with the slots listed in D-57 | D-57, EXT-10 | Resolved |
| OQ-25 | The core runtime dependency allow-list | Hono, Ajv, and the OpenTelemetry API; everything else from Node built-ins | D-58, DEPB-01 | Resolved |
| OQ-26 | Order and invoice numbering | A generic number-series primitive in the kernel; per-store sequential order numbers alongside the internal id; gapless allocation inside the caller's transaction; scope per store by default, per tenant when configured; invoice generation is an optional plugin | D-60, NUM-01 to NUM-06 | Resolved |
| OQ-27 | How a storefront identifies its store and carries a customer session | A publishable key per store with an allowed-origin list, falling back to the host; secret keys for server-to-server use; an opaque bearer token kept in the storefront's own HttpOnly cookie, or an API-set cookie on the same site; per-key and per-IP rate limits | D-61, API-01 to API-05 | Resolved |
| OQ-28 | Exchange rates and prices missing in a currency | An exclusive rate-provider slot with a manual rate table by default; the core fetches nothing; a variant is sold only in currencies it has a price in, unless opt-in conversion is on | D-62, CUR-01 to CUR-03 | Resolved |
| OQ-29 | Who owns the notification templates | The notifications core plugin, with a built-in logic-less renderer, four default templates, text editing with a preview at 1.0, and richer engines as plugins | D-63, NTF-01 to NTF-06 | Resolved |
| OQ-30 | Developer experience and governance requirements | Four required release documents, an API reference generated from the contract, an RFC process in the contracts repository, a changelog with migration notes, and a SECURITY file | D-64, DX-01 to DX-05 | Resolved |
| OQ-31 | Backup, export and restore | Built-in export and import with verification, platform-level dumps for large stores, backup destinations as a plugin type, and a backup gate before migrations and upgrades | D-65, BKP-01 to BKP-05 | Resolved |
| OQ-32 | Image variants and default upload types | Originals only in the core; variants through a media-transform slot or the storefront framework; raster images only by default, with SVG as an explicit opt-in | D-66, MED-01 to MED-04 | Resolved |
| OQ-33 | The default tax provider and whether tax class is a core field | A built-in manual rate table (country, region, tax class, validity dates, priority) with zero tax when nothing matches; tax class is a core field defaulting to standard, with an operator-extendable list | D-67, TAX-01 to TAX-03 | Resolved |
| OQ-34 | The default shipping provider and physical attributes | A built-in manual provider with zones, flat-rate, free-over-threshold and local-pickup options; optional weight, dimensions, origin country and customs code as core fields on variants; weight-based rates and carriers as plugins | D-68, SHP-01 to SHP-04 | Resolved |
| OQ-35 | Admin language and right-to-left support | English only at 1.0 with every string externalized, a language per admin user, plugin translation files with English fallback, built-in formatting, and logical CSS properties from day one | D-69, ADM-06 to ADM-10 | Resolved |
| OQ-36 | What customer accounts include at 1.0 | Profile, addresses, order history, password reset, email verification (a per-store setting, off by default), guest-order claiming after verification, self-service export and deletion, and customer groups; customers and admin users are separate actor types | D-70, CUS-01 to CUS-08 | Resolved |
| OQ-37 | The scope of the reference admin | Home, Sell, Configure and Platform screens with no analytics; the admin uses only the public API | D-71, ADM-11, ADM-12 | Resolved |
| OQ-38 | The catalog baseline without a search plugin | Filters, sorting and a basic keyword match; facets and ranking through the search slot | D-72, CAT-01 to CAT-03 | Resolved |
| OQ-39 | The order lifecycle, state extension and capture timing | Small default state sets per dimension; plugin-declared states and transitions validated by the core; a payment ledger; an order created after authorization; automatic capture by default with a per-store setting | D-73, ORD-01 to ORD-07 | Resolved |
| OQ-40 | Fulfillment records and where refunds and returns live | Shipment records with partial fulfillment; operator refunds and cancellations in core; the customer return workflow as a plugin | D-74, FUL-01 to FUL-03 | Resolved |
| OQ-41 | The scope of built-in promotions | Percentage, fixed amount and free shipping codes with conditions and targets; one code per cart; stacking and richer rules from plugins | D-75, PRM-01 to PRM-05 | Resolved |
| OQ-42 | Inventory details: allocation, reservation holds and flags | A priority order of locations with no line splitting, an exclusive allocation slot, holds of 15 minutes and 3 days as store settings, and manage-inventory and allow-backorder flags | D-76, INV-01 to INV-05 | Resolved |
| OQ-43 | Demo data and test mode | An idempotent, removable demo data command and admin button with generated placeholder images; a per-store test or live flag with sandbox credentials, flagged orders and a separate number series | D-77, DMO-01, TST-01 to TST-03 | Resolved |
| OQ-44 | The webhook event contract and delivery rules | Our own envelope with CloudEvents-compatible fields and a catalog of events with a JSON Schema each in the contracts repository, versioned with the API; snapshot payloads with allow-listed fields plus the entity id; signed, retried, logged delivery with replay, HTTPS only, private addresses blocked by default | D-78, WHK-01 to WHK-09 | Resolved |
| OQ-45 | Default security headers and the content security policy | The core sets strict documented defaults for the API and the admin, and relaxing one needs an explicit setting with a warning; payment plugins declare their frontend origins in the manifest, shown at install and exposed through the API | D-79, HDR-01 to HDR-07 | Resolved |
| OQ-46 | Log retention and housekeeping of operational tables | A built-in housekeeping job prunes operational tables with changeable defaults and redacts outbox link bodies after 24 hours; business-data retention enforcement stays after 1.0; application logs go to standard output | D-80, HKP-01 to HKP-05 | Resolved |
| OQ-47 | A staging or clone workflow | An environment flag with safe staging defaults, created through export and import with optional sanitizing; secrets excluded from exports by default | D-81, STG-01 to STG-06 | Resolved |
| OQ-48 | Which product and data model items belong in core (requires-shipping flag, canonical units, custom field definitions, handle history) | All four are in core, because each changes a core table or the API contract: a requires-shipping flag per variant, grams and millimeters with per-store display conversion, typed custom field definitions alongside metadata, and handle history with redirects | D-82, PRD-01 to PRD-07 | Resolved |
| OQ-49 | Which security and operations items belong in core | Admin MFA with recovery codes, a session list with revoke and an optional IP allow-list (no dependency); an operator maintenance mode on the existing write gate; a doctor diagnostics command; a scheduler primitive for plugin cron jobs | D-83, MFA-01 to MFA-05, OPS-01 to OPS-04 | Resolved |
| OQ-50 | Which operator workflow items belong in core | Minimum, maximum and increment quantities per variant, and an order timeline with internal notes are in core; abandoned-cart events, scheduled publishing, preview tokens and operator-created draft orders are plugins | D-84, PRD-08, ORD-08, ORD-09 | Resolved |

No design question is open. Two items are gates and not design questions: the name gate (D-59) before the first public repository or package, and the pre-launch checklist below.

## 9. Pre-launch checklist

None of these block design. The first two items are gates that come before phase 1 publishes anything publicly; the rest must be finished before the first public release.

- The name gate (D-59; done, no domain per D-98): decide the final name before the first public repository, GitHub organization, npm scope, or registry domain is created. Criteria: short and pronounceable; the npm scope, GitHub organization, and a domain are free; a basic trademark search for software and e-commerce is clean; it does not imply any link to Medusa. Brainstorm a shortlist at the gate.
- Publish the SDK and contract packages (and the CLI) on public npm under the project scope `@stallforge`, with provenance (D-53), from the monorepo release workflow (D-104; steps in 07-tech-stack-and-repositories.md "Publishing from the monorepo").
- A lawyer's one-time check of: the independent design of RBAC, audit, and SSO (with a short design log showing the work started from requirements and the standard RBAC model), retention and erasure, and the storefront obligations.
- A CONTRIBUTING file stating DCO sign-off, a NOTICE file, a SECURITY file for vulnerability reports, and a short code of conduct.
- License headers, and a dependency license check in CI.
- The registry key ceremony: generate the offline root key on a hardware key, embed the public key in the runtime, and document rotation.
- The external penetration test and the 2000-user load test results.
