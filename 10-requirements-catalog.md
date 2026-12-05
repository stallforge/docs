# Requirements Catalog

Purpose: the single, current list of numbered, testable requirements for the platform, grouped by area, with stable ids that roadmaps, plans and tests can reference.

Status: draft, current as of decision D-92

## Related documents

- 00-README.md
- 01-vision-scope-and-principles.md
- 02-architecture.md
- 03-core-scope-and-data-model.md
- 04-plugin-system.md
- 05-security-rbac-and-auth.md
- 06-setup-database-and-deployment.md
- 07-tech-stack-and-repositories.md
- 08-roadmap-risks-and-open-items.md
- 09-decision-log.md
- 11-discussion-history.md
- research/medusa-analysis-and-license.md
- research/extensibility-patterns-and-hot-loading.md
- research/isolation-setup-and-database-switch.md
- research/core-features-and-pain-points.md

## How to read this catalog

- **Ids are stable.** Each requirement is a group prefix plus a number (for example `SYS-07`). Ids are never renumbered or reused. If a requirement is dropped, it moves to the retired table instead of being deleted silently.
- **One testable sentence per requirement.** Where a requirement has several clauses, each clause should map to a test or a review check.
- **Decisions win.** Where earlier wording conflicted with a later decision, this catalog follows the later decision. The latest decision is D-92. Decision ids refer to 09-decision-log.md.
- **After 1.0.** A requirement or clause marked "(after 1.0)" is deliberately deferred until after the 1.0 release (D-51, D-55). The data foundations those features rely on are still built before 1.0.
- **Phases.** This catalog does not assign requirements to phases, because the requirement wording does not do so. Phasing lives in 08-roadmap-risks-and-open-items.md. To plan a roadmap, take a phase's goal, collect the requirement ids that serve it, and use the requirement text as the acceptance checks.
- **Day one.** Where a requirement says "from day one", the data model or interface must exist from the first implementation, even if the feature built on it is thin or deferred.

## Coverage map

| Group | Area | Explained in |
|---|---|---|
| KRN | Kernel | 02-architecture.md and 03-core-scope-and-data-model.md (kernel table) |
| LAY | Layers | 02-architecture.md and 03-core-scope-and-data-model.md |
| RBC | Role-based access control | 05-security-rbac-and-auth.md |
| AUT | Built-in authentication | 05-security-rbac-and-auth.md |
| SEC | Security | 05-security-rbac-and-auth.md |
| COR | Required core plugins | 03-core-scope-and-data-model.md |
| CDM | Core data model rules | 03-core-scope-and-data-model.md |
| MTS | Multi-tenant and multi-store | 03-core-scope-and-data-model.md |
| RET | Retention and privacy | 03-core-scope-and-data-model.md |
| LEG | Storefront legal scope | 03-core-scope-and-data-model.md |
| PLG | Plugin system | 04-plugin-system.md |
| EXT | Extensibility rules | 04-plugin-system.md |
| PLD | Plugin directory | 04-plugin-system.md |
| TRU | Plugin trust | 04-plugin-system.md and 05-security-rbac-and-auth.md |
| HOT | Hot activation | 06-setup-database-and-deployment.md (section 6) and 02-architecture.md (section 8) |
| ADM | Admin (extensions, language, reference screens) | 04-plugin-system.md (admin extensions, admin language) and 03-core-scope-and-data-model.md (reference admin) |
| SYS | System store, setup, database switch | 06-setup-database-and-deployment.md |
| DEP | Deployment neutrality | 06-setup-database-and-deployment.md |
| UPG | Upgrades | 06-setup-database-and-deployment.md |
| PRF | Performance and scale | 06-setup-database-and-deployment.md |
| DEPB | Dependency budget | 07-tech-stack-and-repositories.md |
| NUM | Number series | 03-core-scope-and-data-model.md |
| API | Storefront API access | 05-security-rbac-and-auth.md |
| CUR | Exchange rates | 03-core-scope-and-data-model.md |
| NTF | Notification templates | 03-core-scope-and-data-model.md |
| DX | Developer experience and governance | 04-plugin-system.md (versioning and contribution) and 07-tech-stack-and-repositories.md (repositories) |
| BKP | Backup and restore | 06-setup-database-and-deployment.md |
| MED | Media | 03-core-scope-and-data-model.md |
| TAX | Tax | 03-core-scope-and-data-model.md |
| SHP | Shipping | 03-core-scope-and-data-model.md |
| CUS | Customer accounts | 03-core-scope-and-data-model.md and 05-security-rbac-and-auth.md |
| CAT | Catalog baseline | 03-core-scope-and-data-model.md |
| ORD | Order lifecycle and payment timing | 03-core-scope-and-data-model.md |
| FUL | Fulfillment and refunds | 03-core-scope-and-data-model.md |
| PRM | Promotions | 03-core-scope-and-data-model.md |
| INV | Inventory details | 03-core-scope-and-data-model.md |
| DMO | Demo data | 03-core-scope-and-data-model.md and 06-setup-database-and-deployment.md |
| TST | Test mode | 03-core-scope-and-data-model.md, 05-security-rbac-and-auth.md, and 06-setup-database-and-deployment.md |
| WHK | Webhook events and delivery | 04-plugin-system.md (event envelope and catalog) and 05-security-rbac-and-auth.md (delivery safety) |
| HDR | Security headers and content security policy | 05-security-rbac-and-auth.md |
| HKP | Housekeeping and log retention | 06-setup-database-and-deployment.md and 03-core-scope-and-data-model.md (retention) |
| STG | Staging and environments | 06-setup-database-and-deployment.md |
| PRD | Product data model additions | 03-core-scope-and-data-model.md |
| MFA | Admin MFA and sessions | 05-security-rbac-and-auth.md |
| OPS | Operations (maintenance mode, doctor, scheduler) | 06-setup-database-and-deployment.md and 04-plugin-system.md (the scheduler in the SDK) |
| RT | Runtime policy | 07-tech-stack-and-repositories.md and 09-decision-log.md (D-85) |
| PAY | Reference payment plugin | 09-decision-log.md (D-87) and 03-core-scope-and-data-model.md |

Phasing for all groups: 08-roadmap-risks-and-open-items.md (original) and, since D-86, `.planning/ROADMAP.md`, where each requirement also has an alpha, 1.0 or post-1.0 tier in `.planning/REQUIREMENTS.md`.

## Rewritten for consistency

These ids keep their number but their text differs from earlier drafts, so reviewers comparing against older material know why.

| Id | What changed |
|---|---|
| KRN-03 | Removed a pointer to an earlier document section; capability enforcement is described in 02-architecture.md and 04-plugin-system.md |
| RBC-08 | First superuser now follows the setup flow (SYS-02) instead of a separate bootstrap command |
| COR-01, COR-11, COR-13 | Prices and stock no longer live on the variant; stock is reserved, not decremented; optional plugins list updated |
| COR-03, COR-04 | Aligned with promotion adjustment lines (COR-16) and separate order states (CDM-06) |
| PLG-01 | A plugin ships as a prebuilt bundle with a manifest; nothing is installed from a package manager on the server |
| PLG-03, PLG-06, PLG-07, PLG-09 | Manifest fields, plugin types, CLI behavior and the registry now match the extensibility and directory decisions |
| PRF-05, PRF-07, PRF-09 | No Redis; one API process on day one with jobs running inside it; a separate worker needs a shared cache plugin; a pooler only when several processes run or the connection cap is low, and not in the plain compose reference (D-56); edge rate limiting comes from a CDN plugin |
| DEP-01 | The API runs background jobs on day one; a separate worker role needs a shared cache plugin (D-56) |
| DEPB-01, DEPB-02 | The allow-list is Hono, Ajv, and the OpenTelemetry API; the PostgreSQL driver lives inside the Postgres plugin (D-58) |
| PLD-03, PLD-09, PLD-16 | Bundles are served by the registry's CI rebuild, and instances download only from the official or operator-added registries or an uploaded bundle (D-54) |
| EXT-02, EXT-03, EXT-10, PLG-03, AUT-05, LAY-02 | Slot modes are exclusive, multi, and fan-out (D-57) instead of replace and extend |
| RBC-13 | After 1.0, unscheduled (D-55) |
| SEC-04, SEC-07, SEC-09 | Built-in per-process rate limiting; secrets encrypted at rest; reviewed label rules follow the plugin directory |
| DEP-05 | State lives in the active database and one data directory that also holds the system store and plugin bundles |
| SYS-07 | Sequence reset applies only if sequences exist |
| HOT-03, HOT-04 | Signature wording matches the plugin directory; child-process plugins are respawned |
| EXT-07, EXT-09 | JSON editing in core, with visual editors as plugins; SDK stability rules live in UPG-03 and UPG-05 |
| TRU-06 | The registry index is signed and pins bundle hashes; author signatures are an extra signal |
| MTS-01, MTS-04, MTS-09, MTS-10, MTS-12, MTS-14, MTS-15, PLD-10 | Marked after 1.0 exactly as D-55 splits the multi-tenant work; the scope plumbing, the default tenant and store, the SDK context, RBAC scope levels, operator-only installs, and tenant-aware cache keys stay in 1.0 |
| COR-14, COR-15 | The file and notification interfaces are extended by the media rules (MED-01 to MED-04) and the template rules (NTF-01 to NTF-06) |
| PLG-06, EXT-10 | Plugin types and slot modes now include the rate provider, template engine, media transform, and backup destination (D-57 extended by D-62, D-63, D-65, D-66) |
| AUT-02, MTS-08 | Customer sessions for headless storefronts may be opaque bearer tokens (API-04), and the store is resolved from the publishable key first, then the host (API-02) |
| UPG-01, SEC-10 | Migrations run only after the backup gate (BKP-04), and the default upload types follow MED-04 |
| COR-02, COR-04 | Customers follow the account rules (CUS-01 to CUS-08), and an order is created after the provider confirms authorization with four separate state dimensions (ORD-01, ORD-04) |
| COR-05, COR-06, COR-07 | The built-in defaults are now a manual provider, manual shipping zones (SHP-01 to SHP-04), and a manual tax rate table (TAX-01 to TAX-03), replacing the flat-rate and zero-tax wording (D-67, D-68) |
| COR-11, COR-17, CDM-05 | Inventory details follow INV-01 to INV-05 (D-76) |
| COR-13, COR-22 | Operator refunds and cancellations are in core (FUL-02), and only the customer return workflow is a plugin (D-74) |
| COR-20 | The reference admin follows the screens in D-71 (ADM-11) |
| CDM-04, CDM-06 | Tax class is a core field (TAX-03), and the default state sets and plugin-declared states are in ORD-01 and ORD-02 |
| RET-02 | Self-service export and deletion follow CUS-06 |
| NUM-05 | Test-mode orders use a separate series (TST-03) |
| EXT-10, PLG-03, PLG-06 | The allocation strategy is an exclusive slot (D-76), and the manifest also declares order states and transitions and translation files per locale (D-73, D-69) |
| COR-19 | Webhook event shape and delivery rules follow WHK-01 to WHK-09 (D-78) |
| SEC-05, HOT-05 | The content security policy and default headers follow HDR-01 to HDR-07 (D-79) |
| PLG-03 | The manifest also declares the frontend script, frame, and connect origins a payment plugin needs (HDR-06) |
| RET-07 | Operational tables are pruned at 1.0 by the housekeeping job (HKP-01 to HKP-05); only business-data retention enforcement is after 1.0 (D-80) |
| BKP-02, BKP-04 | Exports exclude secrets by default (STG-06), and a staging copy is made with export and import (STG-04) |
| TST-02 | A staging instance forces payments into test mode (STG-02) |
| COR-01, COR-03, COR-08 | Variants carry a requires-shipping flag and quantity rules (PRD-01, PRD-08), carts enforce them and skip shipping when no line requires it (PRD-02), and plugins may also contribute custom field definitions (PRD-05, PRD-06) |
| SHP-03 | Weight and dimensions use the canonical units in PRD-03 (D-82) |
| AUT-04 | Admin MFA follows MFA-01 to MFA-05 (D-83) |
| PRF-05 | Scheduler jobs registered by plugins also run inside the API process on day one (OPS-03) |
| SYS-07 | The write gate also serves maintenance mode (OPS-01) |

## Retired requirements

| Id | Reason |
|---|---|
| None | No requirement became obsolete. Overlapping requirements (for example COR-08 and CDM-11, COR-10 and CDM-08 and SEC-02, COR-11 and CDM-05, RBC-08 and SYS-02) are kept with consistent wording. |

## KRN: Kernel

- **KRN-01** The runtime loads installed plugins from a configured list at startup.
- **KRN-02** The loader validates each plugin manifest against the contracts schema and refuses to load a plugin whose declared SDK range is incompatible, with a clear error.
- **KRN-03** The runtime enforces each plugin's declared capabilities on every SDK call.
- **KRN-04** Settings declared in manifests are validated at startup, and missing required settings fail fast with a readable message.
- **KRN-05** Secret settings are read from environment variables or mounted secret files, encrypted when stored (SYS-10), and never written to plain config files or logs.
- **KRN-06** A migrations runner applies core migrations and each plugin's namespaced migrations in a deterministic order, with a lock so only one instance migrates.
- **KRN-07** An event bus delivers domain events using an outbox written in the same transaction as the state change; the outbox is a database table delivered in process, behind a queue provider interface so it can be replaced.
- **KRN-08** An audit log records every role, policy, assignment, plugin install, setting change, and rejected capability call. Security-relevant entries are written in the same database transaction as the change. Only low-value access entries may be batched in memory, and that buffer is flushed on shutdown. An audit sink interface lets plugins forward entries to other systems, and retention is configurable.
- **KRN-09** Health, readiness, and metrics endpoints exist, and OpenTelemetry tracing is wired from the start.
- **KRN-10** Cache, queue, and lock are provider interfaces whose defaults are an in-process cache and a database-backed queue and locks that use whichever database provider is active (SQLite in setup mode, PostgreSQL after the switch).
- **KRN-11** The in-process cache is bounded by maximum memory and per-entry TTL, and the in-memory write buffer is used only for low-value data, never for money or security data, and is flushed on shutdown.
- **KRN-12** The platform has its own migration runner that uses transaction-level locks only, with no reliance on session-level advisory locks, so it works behind a PgBouncer in transaction mode; Kysely's Migrator is not used. (new in the 2026-11-30 research pass: research stack findings; refines KRN-06)

## RBC: Role-based access control

- **RBC-01** RBAC is always loaded and is required to boot.
- **RBC-02** Every route declares a policy, and a route with no declared policy returns 403 for everyone except the superuser.
- **RBC-03** CI fails if any route lacks a declared policy.
- **RBC-04** A superuser can create actors of several types (staff user, team, API key, partner account) and assign roles to them.
- **RBC-05** A role is a named set of policies of the form `resource:operation`, and wildcards are allowed (for example `product:*`).
- **RBC-06** An assignment can be narrowed beyond its platform, tenant, or store scope (MTS-07), for example to a region or sales channel.
- **RBC-07** The superuser role is immutable, and the last superuser cannot be deleted or demoted.
- **RBC-08** The first superuser is created during setup mode with the one-time setup token, or from environment variables read once for headless installs (SYS-02).
- **RBC-09** Plugins declare their own policies in the manifest, and installing a plugin registers them.
- **RBC-10** Resolved permissions are cached through the cache provider (in process on day one) and invalidated when roles or assignments change.
- **RBC-11** API keys authenticate as an `api-key` actor with their own role assignments.
- **RBC-12** The admin provides a role editor (a resource by operation matrix) and hides navigation and actions the actor cannot use.
- **RBC-13** (after 1.0, unscheduled) Field-level filtering and conditional policies beyond scope are optional, and are added after 1.0 when real demand appears (D-55).

## COR: Required core plugins

- **COR-01** Product has title, handle, status, description, and images, and Variant has a SKU, options, a requires-shipping flag (PRD-01), and optional quantity rules (PRD-08); prices live in the price table (CDM-03) and stock in the inventory ledger (CDM-05), not on the variant.
- **COR-02** Customer (guest and registered, CUS-01 to CUS-08) and Address exist.
- **COR-03** Cart holds items, currency, addresses, the selected shipping option, totals, and promotion adjustment lines (COR-16), and it enforces the variant quantity rules (PRD-08) and skips shipping when no line requires it (PRD-02).
- **COR-04** An order is created from a cart in one transaction, after the payment provider confirms authorization (ORD-04), with separate order, payment, fulfillment, and return state dimensions (CDM-06, ORD-01) and an immutable snapshot of prices at purchase (CDM-02).
- **COR-05** A payment interface ships with a built-in manual provider, and any plugin of type payment implements the same interface.
- **COR-06** A shipping interface ships with a built-in manual provider with shipping zones, flat-rate, free-over-threshold, and local-pickup options (SHP-01 to SHP-04), and plugins implement the fulfillment interface.
- **COR-07** A tax interface ships with a built-in manual rate-table provider (TAX-01 to TAX-03), which charges zero tax when no rule matches, and plugins implement the tax interface.
- **COR-08** Core entities are extensible: plugins add their own tables linked by id and may add typed metadata fields and custom field definitions (PRD-05, PRD-06), but never add columns to core tables.
- **COR-09** The server computes all totals, discounts, and taxes, and the client never supplies a price.
- **COR-10** Checkout uses an idempotency key so retries never create a second order or charge.
- **COR-11** Stock is reserved atomically during checkout (a conditional update or row lock) so it cannot be oversold, reservations expire, and the allocation, backorder, and hold rules follow INV-01 to INV-05.
- **COR-12** Public (store) routes expose only allowed fields, defined per route.
- **COR-13** Excluded from core (optional plugins): the customer return and exchange workflows and screens, subscriptions, B2B, gift cards, wishlist, reviews, search, and advanced promotion rules; operator refunds and cancellations are in core (FUL-02), and the data foundations the plugins need are in core (see CDM).
- **COR-14** A file storage interface ships with a built-in local-disk provider, so product images work from day one without any plugin (media rules: MED-01 to MED-04).
- **COR-15** A notification interface ships with a built-in outbox provider that records messages without sending them, and sending email is a plugin (for example SMTP through nodemailer); templates follow NTF-01 to NTF-06.
- **COR-16** Promotions provide adjustment lines on carts and order lines and basic percentage and fixed-amount codes, and advanced rules are optional plugins.
- **COR-17** Inventory is a ledger of stock levels per location, with reservations (CDM-05), the per-variant flags, the location priority order, and the low-stock event in INV-01 to INV-05.
- **COR-18** Translations use translation tables with a locale fallback chain (CDM-12); admin translation screens come later (after 1.0).
- **COR-19** Outbound webhooks are signed, retried with backoff, de-duplicated, and delivered from the outbox, following the event and delivery rules in WHK-01 to WHK-09 (D-78).
- **COR-20** A reference admin provides the Home, Sell, Configure, and Platform screens of D-71 (ADM-11), and plugin screens attach to it through the UI extension tree (EXT-05).
- **COR-21** Bulk APIs support idempotency, and import and export screens are optional plugins.
- **COR-22** For refunds and returns, the order-change ledger, the payment refund method, and operator-initiated refunds and cancellations (FUL-02) are in core, and the customer return workflow and its screens are a plugin (FUL-03).
- **COR-23** A cart has an optional email field and emits a cart.updated event, so abandoned-cart plugins can be built. (new in the 2026-11-30 research pass: research G-11)
- **COR-24** A guest cart is merged into the customer's cart when the customer logs in. (new in the 2026-11-30 research pass: research G-12)

## PLG: Plugin system

- **PLG-01** A plugin ships as a prebuilt single-file bundle with a `plugin.json` manifest, created from a template, with its dependencies bundled at build time and nothing installed from a package manager on the server.
- **PLG-02** A plugin imports only the plugin SDK, never runtime internals, and the loader rejects a plugin that imports internals.
- **PLG-03** The manifest declares name, version, license, type, supported SDK range, capabilities, allowed network domains, features provided, slots filled, dependencies, settings schema, policies, tables, routes, screens, admin extensions, actions, events subscribed and emitted, added order states and allowed transitions (ORD-02), and translation files per locale (ADM-08).
- **PLG-04** Plugin tables are namespaced to the plugin and migrated by the plugin's own migrations.
- **PLG-05** Plugin settings render in the admin as a generated form, with no UI code from the author.
- **PLG-06** (full contract suites for about six slots at alpha; the rest are written when a real plugin of that type appears, D-89) Plugin types (database, payment, shipping, tax, notification, template engine, file, media transform, search, auth, cache, queue, lock, rate provider, allocation strategy, backup destination, audit sink, telemetry exporter, CDN, generic, admin extension) each have a contract interface and a contract test suite in the test harness.
- **PLG-07** The CLI provides `create`, `dev`, `test`, `validate`, and `publish`, where `publish` builds the single-file bundle and prepares the registry entry.
- **PLG-08** `validate` checks the manifest, compares declared capabilities with actual SDK usage, and checks the SDK range.
- **PLG-09** A registry repository is the source of truth for listed plugins, and a contributor adds one entry by pull request (the signed index is built from it, PLD-11).
- **PLG-10** Installing, upgrading, and removing a plugin are audited, and removal keeps plugin data by default.
- **PLG-11** The base never needs editing for a plugin to work, and the runtime never imports a plugin by name.

## ADM: Admin

- **ADM-01** The admin renders navigation, settings pages, widgets, pages, and row or bulk actions from manifests.
- **ADM-02** Adding a plugin requires no admin rebuild.
- **ADM-03** Branding (logo, colors, names) is configurable through settings, not code.
- **ADM-04** Every admin extension declares the permission needed to see it.
- **ADM-05** The admin and storefront bundle sizes have budgets enforced in CI.
- **ADM-06** All admin strings are externalized into translation files (D-69).
- **ADM-07** Each admin user selects a language, with fallback to the instance default and then English.
- **ADM-08** Plugins ship translation files per locale declared in their manifest, with English fallback.
- **ADM-09** The component kit uses logical CSS properties so right-to-left languages can be added.
- **ADM-10** Dates, numbers, and money use the platform's built-in formatting.
- **ADM-11** The reference admin provides the Home, Sell, Configure, and Platform screens listed in D-71.
- **ADM-12** The admin uses only the public API.
- **ADM-13** Plugin settings and screen schemas are validated on the server only; the admin renders forms from the schema without compiling it in the browser, so the admin needs no `unsafe-eval` (HDR-02). (new in the 2026-11-30 research pass: research P-23)
- **ADM-14** The admin component kit builds on Base UI primitives. (new in the 2026-11-30 research pass: research stack finding)

## PRF: Performance and scale

- **PRF-01** The target is 2000 concurrent users on a small deployment, to be validated by a load test (a target, not a measurement).
- **PRF-02** Browsing traffic is served from a CDN or cache, and only checkout and account actions always reach the database.
- **PRF-03** Product, category, and region reads are cached in the in-process cache (through the cache provider) and invalidated by the mutation that changes them.
- **PRF-04** File uploads are streamed to storage and never buffered in memory; the built-in local-disk provider streams to disk, and cloud file plugins may use presigned direct uploads.
- **PRF-05** Background jobs, including scheduler jobs registered by plugins (OPS-03), run inside the API process on day one, a separate worker process is supported only once a shared cache plugin exists (or notification-based invalidation is added later), and the number of API processes follows PRF-09 (D-56).
- **PRF-06** A load test runs in CI against the reference deployment (DEP-09) and fails the build on a p95 latency regression beyond a set threshold.
- **PRF-07** A connection pooler in transaction mode is added when several processes run or the database has a low connection cap, with tenant context set per transaction when pooling (MTS-04); the plain compose reference does not include one, the documentation says when to add one, and the load test decides whether the default setup needs it (D-56).
- **PRF-08** The base is CDN-agnostic: it sends explicit `Cache-Control` headers per route, marks cacheable responses, and emits purge events when cached data changes; a CDN plugin applies purges and edge rules, and checkout, cart, account, and admin responses are never cached (`no-store`).
- **PRF-09** Day one runs a single API process with background jobs inside it, and running several API processes or a separate worker requires a shared cache plugin or notification-based cache invalidation so caches stay consistent; every cache entry also has a TTL as a safety net, and rate limiting is per process, supplemented by edge rate limiting from a CDN plugin when installed.
- **PRF-10** The k6 load test compares p95 latency against a stored baseline file, because k6 thresholds are absolute. (new in the 2026-11-30 research pass: research stack findings; refines PRF-06)

## SEC: Security

- **SEC-01** Every request is schema-validated at the boundary, and only parameterized queries are used.
- **SEC-02** Idempotency keys are required on checkout and payment actions.
- **SEC-03** Webhook signatures are verified, with replay protection.
- **SEC-04** Rate limiting is built in on all public routes (per process, keyed by tenant and store when more than one exists), and bot protection on login and checkout comes from a CDN plugin when installed.
- **SEC-05** A strict content security policy, secure cookies, and CSRF defenses appropriate to the session setup are in place, with the default headers and the admin policy defined in HDR-01 to HDR-07 (D-79).
- **SEC-06** Dependency audit and static analysis run in CI, with few dependencies and pinned versions.
- **SEC-07** Secrets are never stored in plain text: stored secrets are encrypted at rest (SYS-10), and the master key and signing key come from the environment or mounted secret files.
- **SEC-08** An external penetration test is completed before the first stable release.
- **SEC-09** No community plugin that handles money or customer data receives the reviewed label until a maintainer has reviewed it (PLD-14), and unreviewed ones need the instance setting (PLD-08).
- **SEC-10** Uploaded files get type and size validation (raster images only by default, MED-04), random server-generated names, no execution, path traversal protection, no personal data in file names, and image metadata stripped where feasible, and they are served from a separate path or domain and may be cached by a CDN plugin.
- **SEC-11** Route policy enforcement and request validation are implemented in the platform's own route wrapper; Hono's `validator()`, path-scoped middleware, and OpenAPI helper packages are not relied on for security. (new in the 2026-11-30 research pass: research stack findings)

## DEP: Deployment neutrality

- **DEP-01** The runtime ships as a standard container image built from a plain Dockerfile, and one image can serve every role, selected by a command or flag: the API, which also runs background jobs on day one, and a separate worker once a shared cache plugin exists (D-56).
- **DEP-02** All configuration comes from environment variables or mounted secret files, with a documented schema validated at startup, and nothing requires editing files inside the image.
- **DEP-03** Liveness and readiness endpoints exist, and the process shuts down gracefully on SIGTERM by finishing in-flight requests, flushing buffers, and releasing locks.
- **DEP-04** The runtime works behind any reverse proxy, with a configurable public base URL and forwarded address and protocol headers honored only when the proxy is configured as trusted.
- **DEP-05** Persistent state lives only in the active database (SQLite in setup mode, PostgreSQL afterward) and one configurable data directory that holds the system store, uploads, and plugin bundles (and the master key file, unless the key is supplied by environment), and the hosting platform owns volumes and backups.
- **DEP-06** A plain compose file runs the whole stack, and nothing in the base requires a container orchestrator, a specific cloud, or a vendor SDK.
- **DEP-07** Migrations run as an explicit command, and optionally on boot behind a flag, so any deployment tool can run them as a pre-deploy step.
- **DEP-08** The container runs as a non-root user, with a read-only root filesystem where possible, and logs go to standard output as structured lines.
- **DEP-09** The reference deployment is a plain compose file with the app container and a Postgres container, with an option to point at a separate Postgres host, and the load test runs against it.
- **DEP-10** The quickstart is one compose command that starts setup mode and prints the setup token and URL in the logs.
- **DEP-11** The reference PostgreSQL version is 18, PostgreSQL 19 runs in the nightly job, and ids use the native `uuidv7()` where the database generates them. (new in the 2026-11-30 research pass: research stack findings)

## SYS: System store, setup, and database switch

- **SYS-01** First run starts setup mode on the SQLite system store, and the only available actions are creating the superadmin, signing in, and managing plugins of the database type.
- **SYS-02** A one-time setup token is generated at first boot and printed to the server log and is required to create the first superadmin; setup endpoints exist only while no admin exists and then return 404 permanently, the "no admin" check and the admin insert are one atomic transaction, and headless installs may supply the admin through environment variables read once.
- **SYS-03** Commerce modules (product, cart, order) and all non-database plugins stay dormant until a commerce-capable database provider is active.
- **SYS-04** The system store holds the superadmin, sessions, roles and policies, settings, encrypted secrets, plugin registry state, audit entries, and the boot record, and only these system tables support both SQLite and PostgreSQL.
- **SYS-05** A database provider interface (connection, transactions, migrations, queue and lock primitives) is implemented by the built-in SQLite provider and by the official Postgres plugin, and all providers pass one contract test suite.
- **SYS-06** The Postgres plugin's settings page collects connection details and offers a test-connection action that checks reachability, permissions, TLS, and that the target database is empty.
- **SYS-07** Migrate runs the schema migrations on Postgres, enters a write gate (reads continue, writes are rejected with Retry-After or briefly queued, and the same gate serves maintenance mode, OPS-01), drains in-flight work with a timeout, copies the system tables in dependency order using application code with explicit type mapping, verifies row counts and per-table checksums, resets any sequences that exist, swaps the provider atomically, and lifts the gate; any failure drops the Postgres data, keeps SQLite, and lifts the gate, and a dry run is available.
- **SYS-08** A boot record in the system store holds the active provider, the connection reference, a monotonically increasing generation number, the state (active, migrating, retired), the migration id, and the source and target checksums, and it is written in the same transaction that flips the state.
- **SYS-09** After the switch the SQLite file is read-only except for the boot record, the runtime refuses to open any database whose generation is older than the boot record, and if the active database is unreachable at boot the runtime starts in degraded setup mode and warns the admin without ever writing commerce data to SQLite.
- **SYS-10** Passwords are hashed with Argon2id from the platform's crypto module (scrypt is kept for fallback verification and hash imports; D-85), stored secrets are encrypted with AES-256-GCM using a master key that is generated at install, stored with owner-only permissions or supplied by environment, versioned with a key id, and never replaced by a default, and token signing uses a separate key from the environment.
- **SYS-11** Only the superadmin, or a role holding the explicit permission, can install plugins or run the migration, and the install screen shows the capabilities a plugin requests and requires approval before it is enabled.
- **SYS-12** Money is stored as integer minor units, timestamps in UTC, identifiers as non-sequential ids (for example ULIDs), and email uniqueness is case-insensitive.

## HOT: Hot activation

- **HOT-01** (fallback if the app-swap spikes fail: restart-to-activate through the same app build, D-86) Enabling a plugin needs no restart: a new app instance is built with core and plugin routes and swapped atomically behind a stable fetch handler, and in-flight requests finish on the old instance.
- **HOT-02** Before a provider or app swap, writes are gated and in-flight work, including background jobs and timers, drains with a timeout.
- **HOT-03** Plugin bundles are prebuilt single-file ESM, hash-verified (and author-signed where a signature is present) before being written to the data directory, loaded from a content-hash path, and never re-imported at the same path, and no package manager and no install scripts run on the server.
- **HOT-04** Upgrade and removal deactivate the plugin and drop references while the old code stays in memory, the admin shows "restart recommended" past a threshold of loaded versions, and plugins running as child processes (TRU-02) are respawned instead.
- **HOT-05** The admin loads plugin UI at runtime as ESM from same-origin content-hash URLs, with React shared through a static import map and the strict content security policy in HDR-02.

## EXT: Extensibility rules

- **EXT-01** Every core behavior that varies is a typed slot, the core contains no plugin names, and CI fails if core imports a plugin package.
- **EXT-02** The manifest declares contribution points (features provided, slots filled, dependencies, SDK version range, settings schema, screens, policies, and actions) and is static, validated at load, and inspectable before any plugin code runs.
- **EXT-03** Conflicts (two plugins claiming one exclusive slot, a missing dependency, an incompatible SDK range) fail at activation with a clear message, and load order comes from a topological sort of declared dependencies, not priorities.
- **EXT-04** A feature registry (endpoint and SDK) lists enabled features, and the admin and storefront show or hide options from it.
- **EXT-05** A typed UI extension tree lets the admin define attachment points, plugins attach to them, config can disable them, and predicates on features and permissions gate visibility.
- **EXT-06** Plugin settings pages are generated from JSON Schema plus a UI schema, with conditional fields, validation shared with the server, secret fields, and plugin-declared actions (for example "test connection").
- **EXT-07** Editable screens are JSON trees of components from an allow-listed registry, stored as draft and published versions with per-locale text and edited as JSON through the admin and API (visual or live editors are plugins, not part of core), validated on save so that raw HTML, CSS, and script are never accepted and URLs are validated, with credential-handling blocks core-owned and not editable, and editing requires a `screen:update` permission, is audited, and publishing emits a cache purge event.
- **EXT-08** Design tokens are CSS variables (Tailwind v4 theme) distributed as a versioned component package, and plugins use tokens, not their own styling systems.
- **EXT-09** The SDK is narrow and under semver, plugins declare a compatibility range that is checked at load, every slot has a contract test suite, and deprecation and stability rules follow UPG-03 and UPG-05.
- **EXT-10** Every slot has a mode (D-57): exclusive (one active provider, and a second claimant fails at activation) for database, cache, queue, lock, file storage, search, CDN, tax (per store), the login provider, notification per channel, the exchange-rate provider, the notification template engine, the media transform, and the stock allocation strategy; multi (several active, chosen at use) for payment, shipping and fulfillment, and backup destinations; fan-out (every installed provider receives everything) for audit sinks, telemetry exporters, and event subscribers.

## AUT: Built-in authentication

- **AUT-01** Email and password login is built in from the platform's own crypto primitives and sessions.
- **AUT-02** Sessions use random 256-bit tokens stored hashed, HttpOnly SameSite cookies (or an opaque bearer token that a headless storefront keeps in its own cookie, API-04), in-process login rate limiting, and lockout.
- **AUT-03** Password reset and verification links go to the notification outbox until an email plugin is installed.
- **AUT-04** Identity (stable id, email, verified flag) is owned by the platform, and credentials, sessions, and MFA are separate tables keyed to the identity, with the hash algorithm tagged on each hash, and admin MFA follows MFA-01 to MFA-05 (D-83).
- **AUT-05** The login provider slot is exclusive (for example Better-Auth or Supabase Auth replaces the built-in login) and additional login methods contribute methods to the active provider (D-57), providers return a verified identity id, and RBAC stays in the platform.
- **AUT-06** A replacement auth plugin provides a documented migration path (identities imported and, where possible, password hashes imported and rehashed on login), accounts are linked by email only when verified, changing the auth provider bumps a session epoch that invalidates all sessions, and MFA may require re-enrollment.

## DEPB: Dependency budget

- **DEPB-01** (wording refined by DEPB-03 and DEPB-04, D-85, D-88) The core runtime dependency allow-list is Hono, Ajv, and the OpenTelemetry API, CI fails on an added runtime dependency without a recorded decision, and everything else (hashing, sessions, ids, JSON logs to standard output, and SQLite) comes from Node built-ins (D-58).
- **DEPB-02** Everything outside the allow-list is a plugin, including the PostgreSQL driver, which lives inside the Postgres plugin.
- **DEPB-03** The dependency budget is recorded honestly as three direct dependencies (Hono, Ajv, OpenTelemetry API) plus the Node server adapter `@hono/node-server`; CI checks the full lockfile tree, including transitive packages, against a recorded allow-list. Ajv string formats are implemented as our own small checks, with no `ajv-formats` dependency. (new in the 2026-11-30 research pass: research PC-3; refines D-58)
- **DEPB-04** An exception to the dependency budget needs a decision-log entry stating the package, the reason, and why a Node built-in or a plugin is not enough; the budget stays strict by default. (new in the 2026-11-30 research pass: user-approved research PC-8; refines D-58)

## TRU: Plugin trust

- **TRU-01** Official or reviewed plugins run in-process behind the SDK interface, and a CI scan rejects imports of file, network, and child-process modules in plugin bundles unless the manifest allows them.
- **TRU-02** (requires Node 25 or later, D-85) Unreviewed plugins can be installed only when the instance setting is on, and they run as one child process each inside the same container with a scrubbed environment and runtime permission flags over a coarse-grained RPC; network access is brokered through a host function limited to the domains the manifest declares and the operator approved, data access is brokered through coarse operations, and the core supervises with heartbeats and capped backoff, rejects pending calls when the process exits, and applies upgrades by spawning the new process, waiting until it is ready, swapping routes, and killing the old one.
- **TRU-03** No plugin runs on a separate server; sensitive plugins are official or reviewed (in-process), or unreviewed and accepted by the operator through the instance setting (child process), the database provider is always official and in-process, and this is a guardrail, not a sandbox, so operators who run their own container orchestration may add isolation outside the project.
- **TRU-04** The SDK is async-only and serializable, so it has two transports (in-process and RPC) with identical typing, plugins never see process, file-system, or network objects, outbound network goes through a host function with a domain allow-list, and database access for sensitive plugins is brokered through coarse operations, never raw SQL or credentials.
- **TRU-05** Payment calls carry idempotency keys and are never retried automatically when non-idempotent.
- **TRU-06** The registry index is signed and pins each bundle's hash (PLD-04, PLD-12), author signatures are an additional trust signal where present, capabilities are approved on install, and install scripts never run.

## LAY: Layers

- **LAY-01** There are three layers: the kernel (cannot be removed), required core plugins (official, shipped in the image), and optional plugins.
- **LAY-02** Core plugins are flagged required in their manifest, cannot be uninstalled while something depends on them, and may be replaced only through an exclusive slot by a plugin that passes that slot's contract suite.
- **LAY-03** Core plugins use only the public SDK, and CI fails if a core plugin imports a private runtime API, so the SDK is proven by the product's own features.
- **LAY-04** Core plugins run in-process (tier 0) and are signed by the project.

## MTS: Multi-tenant and multi-store

- **MTS-01** A configuration switch selects one of four modes (one tenant and one store, one tenant with several stores, several tenants with one store each, or several tenants with several stores), and a default tenant and a default store always exist; at 1.0 the default tenant and store exist and only the first mode is available, and selecting modes 2 to 4 comes after 1.0 (D-55).
- **MTS-02** Every commerce table, and every plugin table, carries mandatory tenant and store scope columns from day one, even in the single-tenant mode.
- **MTS-03** All data access goes through a scoped data layer that injects tenant and store scope, the plugin data API injects the same scope, and plugins cannot run unscoped queries or read across tenants.
- **MTS-04** When multi-tenant mode is on (after 1.0), PostgreSQL row-level security is enabled as defense in depth, with forced row-level security for table owners, tenant context set per transaction when a pooler is used, and the tenant id first in composite indexes.
- **MTS-05** A tenant owns users, billing information, and data, catalog and customers belong to the tenant, each store chooses which products it sells, and a store has its own domain, currency, shipping, payment, and tax settings.
- **MTS-06** Only the platform operator installs plugin code, and tenants enable and configure plugins from the installed list, per tenant and, where it makes sense, per store.
- **MTS-07** RBAC assignments scope at three levels: platform, tenant, and store.
- **MTS-08** The store is resolved from the publishable key first and then from the request host (API-02), and cache keys, CDN cache keys, and rate limits include the tenant and store.
- **MTS-09** Moving from single to multi mode is supported, and moving from multi back to single is allowed only when exactly one tenant and one store remain (after 1.0).
- **MTS-10** The plumbing for all four modes is built on day one, the modes with more than one tenant or store are unlocked only after the isolation tests pass and that unlock is scheduled after 1.0 (D-51, D-55), and until then the core test suite runs in CI with two tenants to keep the plumbing honest (the unlock is after 1.0; the plumbing is in 1.0).
- **MTS-11** Plugin SDK calls carry the tenant and store context, and the audit log records it.
- **MTS-12** Tenants and stores are provisioned through the API and CLI, which are the source of truth, and the reference admin has a screen that calls the same API (tenant provisioning is after 1.0); at 1.0 a small settings API and CLI configure the one default store (D-55).
- **MTS-13** Self-service sign-up is not in the core, and the provisioning API is designed so that a sign-up plugin can call it.
- **MTS-14** A tenant can be suspended, exported, and deleted, following its retention policy (after 1.0).
- **MTS-15** A store's custom domain is verified through a DNS record before it goes live (after 1.0).

## CDM: Core data model rules

- **CDM-01** Money is stored as integer minor units with an ISO 4217 currency code and an exponent lookup, and a documented rounding policy applies per line.
- **CDM-02** Orders keep immutable snapshots of price, tax lines, addresses, product title, SKU, currency, and the exchange rate used, on the order line itself.
- **CDM-03** Prices live in a price table with variant, currency, store or market, optional customer group, validity window, and minimum quantity.
- **CDM-04** Every price carries an includes-tax flag, every order line stores its tax lines (jurisdiction, rate, amount, rounding mode), tax calculation is a provider slot, and tax class is a core field (TAX-03).
- **CDM-05** Inventory is a ledger per location with reservations that expire, reservations are claimed atomically, and the manage-inventory and allow-backorder flags exist (INV-01).
- **CDM-06** Order state is held as separate dimensions (order, payment, fulfillment, return), stored as extensible strings, with a transition log; the default state sets are in ORD-01 and plugins add states through their manifest (ORD-02).
- **CDM-07** Edits, returns, and refunds are versioned order changes in a ledger.
- **CDM-08** Mutating APIs accept idempotency keys and return the stored first response, and inbound webhooks are de-duplicated by event id.
- **CDM-09** Events are written to the outbox in the same transaction as the data.
- **CDM-10** Identifiers are prefixed, time-sortable ids, timestamps are UTC, each entity has created, updated, and deleted columns and a version column for optimistic locking, and the store's time zone is recorded.
- **CDM-11** Every entity has a validated, namespaced metadata column, and plugins add their own tables keyed by entity id and never add columns to core tables.
- **CDM-12** Translatable content lives in translation tables (entity, locale, field) with a locale fallback chain.
- **CDM-13** Addresses are structured with ISO country and subdivision codes and keep a formatted snapshot, and validation is a slot.
- **CDM-14** Guest checkout works without creating a customer record.
- **CDM-15** The API contract provides cursor pagination, allow-listed filters, sort, and field selection, a stable error envelope with machine-readable codes, a versioning header with a deprecation policy, and bulk operations.

## RET: Retention and privacy

- **RET-01** A retention policy is set per data class (audit logs, carts, sessions, customers, orders, files) with the options keep forever, anonymize after N days, or delete after N days, and scheduled enforcement of age-based policies follows RET-07.
- **RET-02** Customer data export and deletion are built in, including self-service by the customer (CUS-06).
- **RET-03** A deletion request is honored by anonymization, unless the data class is set to keep forever or a legal hold applies, and order financial records follow their configured policy.
- **RET-04** When keep forever is set on a class that holds personal data, the admin shows a warning that it may conflict with privacy law, the operator is responsible for compliance, and a legal check is advised.
- **RET-05** Consent records store a timestamp and the policy version.
- **RET-06** A no-delete mode makes chosen classes append-only or soft-deleted.
- **RET-07** (after 1.0, for scheduled enforcement) Scheduled age-based enforcement of retention policies for business data is deferred until after 1.0 (D-51), and at 1.0 per-class policy settings, anonymization, export and erasure requests, and the housekeeping job's pruning of operational tables (HKP-01 to HKP-05) work.

## UPG: Upgrades

- **UPG-01** A self-hosted instance upgrades by pulling a new image, and migrations run on start using expand-and-contract steps with lock timeouts, and only after the backup gate (BKP-04) is satisfied.
- **UPG-02** Plugins whose declared SDK range is incompatible with the new version are disabled automatically with a visible warning in the admin, and are never silently broken.
- **UPG-03** From SDK 1.0 the SDK has no breaking changes in minor versions, before 1.0 it may change with a changelog and migration notes, deprecations last at least one major version, and a compatibility test kit is published.
- **UPG-04** Rollback means running the previous image: the new schema stays readable by the previous release's code (checked in CI, UPG-06) and migrations follow expand-then-contract; restoring a backup is disaster recovery only (D-88).
- **UPG-05** The current and previous SDK major are both supported for 12 months after a new major ships, using a thin compatibility layer for mechanical differences, and a new major ships at most once a year.
- **UPG-06** CI runs a job that checks the new schema is readable by the previous release's code (N+1 schema compatibility), and plugin migrations declare lock and statement timeouts. (new in the 2026-11-30 research pass: user-approved research PC-9)

## PLD: Plugin directory

- **PLD-01** The admin lists available plugins from registries (the official signed index and any registries the operator adds), and each entry shows name, description, version, license, requested capabilities, dependencies, the reviewed label, and whether it is compatible with this instance's SDK.
- **PLD-02** A bundle can also be uploaded through the admin or the CLI for offline installs, with the same verification as a registry install.
- **PLD-03** One-click install checks compatibility, shows the capabilities and dependencies and requires approval, downloads only from the official registry or a registry the operator added (or uses an uploaded bundle), verifies the SHA-256 (and the author signature when present), stores the bundle in the data directory, enables it by app swap, and opens its configuration page.
- **PLD-04** The project signs the registry index, each entry pins the bundle's SHA-256, and the reviewed label is part of the signed index.
- **PLD-05** Detach disables a plugin and keeps its data by default, removing its data is a separate explicit action with confirmation and an audit entry, and a plugin that another attached plugin depends on cannot be detached.
- **PLD-06** Upgrading follows the install flow and tells the operator when old code will remain in memory (HOT-04), and there are no automatic upgrades without approval.
- **PLD-07** The registry can revoke a version, instances show a warning, and a version flagged critical is disabled automatically with an audit entry and a notice.
- **PLD-08** Unreviewed plugins can be installed only when the instance setting is on (off by default), and the install shows a prominent warning and the requested capabilities and needs explicit confirmation.
- **PLD-09** The instance installs only from the official registry, registries the operator has added, or an uploaded bundle, never from an arbitrary URL (D-54).
- **PLD-10** Tenants attach plugins by enabling and configuring them from the installed list (per-tenant enablement is after 1.0; at 1.0 there is one tenant), and installing plugin code stays operator-only (MTS-06).
- **PLD-11** The index is built in CI from the registry repo and served as static files from a project domain, the default URL ships with the runtime, and the operator can configure a mirror or an additional registry.
- **PLD-12** The index is signed with a two-level Ed25519 scheme (the root public key is embedded in the runtime image, the offline root key signs a CI signing key that expires after about 90 days, and the signing key signs the index), the index carries a version number, an expiry, and the revocation list, instances reject unsigned, expired, or older-version indexes, and a documented key rotation procedure exists.
- **PLD-13** (the isolated network-less rebuild-and-hash compare is after 1.0, D-89) Every plugin version passes an automated gate: a valid manifest, declared capabilities that match actual use, no forbidden imports, a license, a clean dependency audit, a passing contract suite, and a rebuild of the bundle from the tagged source in an isolated build with no network and no secrets whose hash must match.
- **PLD-14** A human reviews a plugin on first listing and on any release that adds capabilities, network domains, or significant dependencies, and the reviewed label means a maintainer read the code at that version.
- **PLD-15** (after 1.0, D-89) Review notes are public and signed, name the reviewer and the version they cover, and the maintainer may invite trusted community reviewers.
- **PLD-16** The registry serves the bundles its own CI rebuilt from the tagged source, pinned by hash, so authors host nothing and instances download only from the official registry or registries the operator added (D-54).

## LEG: Storefront legal scope

- **LEG-01** The core keeps consent records (timestamp and policy version), order event dates, and the order-change ledger, so region-specific plugins have the data they need.
- **LEG-02** The starter storefront captures consent and terms acceptance at checkout.
- **LEG-03** Region-specific features, such as the EU withdrawal function and VAT display rules, are an optional plugin.
- **LEG-04** The starter storefront targets WCAG 2.2 AA, with automated accessibility checks in CI for browsing, cart, checkout, and login.
- **LEG-05** The documentation states that a manual accessibility audit and legal compliance remain the merchant's responsibility, and lists the known obligations.

## NUM: Number series

- **NUM-01** Number series are named and scoped per store by default, and configurable to per tenant (D-60).
- **NUM-02** A number is allocated inside the caller's database transaction, so a rolled-back transaction never consumes a number.
- **NUM-03** A series format is configurable with a prefix, the year, a zero-padded counter, and a starting number.
- **NUM-04** An issued number is immutable and never reused, and a voided document is recorded, not deleted.
- **NUM-05** Each order has a per-store customer-facing number from a series in addition to its internal id, and test-mode orders use a separate series (TST-03).
- **NUM-06** Invoice and credit-note generation is an optional plugin that draws numbers from the series, and legal numbering rules remain the merchant's responsibility.

## API: Storefront API access

- **API-01** Each store has a publishable key that identifies the store, carries an allowed-origin list with default deny, and can limit which public routes it may reach (D-61).
- **API-02** The store is resolved from the publishable key first, then from the request host.
- **API-03** Secret keys are for server-to-server use, act as an api-key actor with RBAC roles, are store-scoped, and can be created, rotated, and revoked.
- **API-04** A customer session is an opaque bearer token that the storefront keeps in its own HttpOnly cookie, and the API may set a SameSite cookie directly when the API and storefront share a site.
- **API-05** Rate limits apply per key and per IP and are stricter on login, checkout, and password reset routes.

## CUR: Exchange rates

- **CUR-01** Exchange rates come from an exclusive rate-provider slot whose default is a manual, optionally dated rate table, and the core fetches no rates from the network (D-62).
- **CUR-02** (opt-in conversion is after 1.0, D-89) A variant is sold in a currency only if it has a price in that currency, unless the store enables opt-in price conversion, which is off by default.
- **CUR-03** (after 1.0, D-89) When a conversion is used, the rate is snapshotted on the order line, and reporting converts with the same rates.

## NTF: Notification templates

- **NTF-01** Notification templates are owned by the notifications core plugin and stored per store, locale, and event (D-63).
- **NTF-02** Templates are rendered by a built-in logic-less renderer that escapes variables by default and allows no scripts.
- **NTF-03** Default templates exist for order confirmation, shipping confirmation, password reset, and email verification.
- **NTF-04** Templates are editable as text through the admin and API with a preview using sample data (a visual email builder, if wanted, is a plugin).
- **NTF-05** Richer template engines are plugins through an exclusive template-engine slot.
- **NTF-06** Without a sending plugin, messages are recorded in the outbox, which the admin can view.

## DX: Developer experience and governance

- **DX-01** The first release ships four required documents: the quickstart and operator guide, the generated API reference, the plugin authoring guide, and the starter storefront tutorial (D-64).
- **DX-02** The API reference is generated from the OpenAPI contract.
- **DX-03** Changes to the SDK, the manifest, and the public API follow an RFC process in the contracts package of the Stallforge monorepo (D-104), with about two weeks of public discussion for breaking changes.
- **DX-04** A changelog follows semantic versioning and includes migration notes, and deprecations are announced in advance.
- **DX-05** A SECURITY file describes vulnerability reporting and a disclosure timeline.
- **DX-06** Lint and format use Biome (oxlint with tsgolint as the fallback); TypeScript 7 is used for type checking, with a TypeScript 6 alias for tools that need the compiler API (for example openapi-typescript). (new in the 2026-11-30 research pass: research stack findings)
- **DX-07** SDK and contract packages (and the CLI) are published from the monorepo release workflow with npm OIDC trusted publishing from GitHub-hosted runners, with provenance and staged publishing. (Reworded for the monorepo 2026-12-05 by D-104; new in the 2026-11-30 research pass: research stack findings; refines D-53)
- **DX-08** The alpha starts invite-only with 5 to 10 named developers, an ALPHA.md, and issue templates, and opens publicly at the registry and plugin directory phase (GSD Phase 7; research label "Phase 4"). (new in the 2026-11-30 research pass: user-approved research PC-7; amends D-50)
- **DX-09** The final project name is decided in Phase 1, before Phase 2 freezes the manifest schema and the SDK specifier, and brand strings are still routed through one module so a late rename stays cheap. (name: Stallforge, trademark check skipped, D-92; the GitHub organization `stallforge` and the npm scope `@stallforge` are both registered and done; the project has no domain, D-98) (new in the 2026-11-30 research pass: user-approved research PC-6; refines D-59)
- **DX-10** Every code repository carries the common rules (`common-*`) and its own project rules (`project-<name>-*`) and a commit-message hook that enforces Conventional Commits, a lowercase summary of at most 72 characters, no plan, phase, task, requirement or decision numbers in git text, and a DCO sign-off; every commit is SSH-signed. (new, user-approved 2026-12-01: engineering conventions, D-91)
- **DX-11** Each repository uses two branches by default: `main` (protected, merged only by the owner through a pull request using a merge commit) and `active-dev` (the AI commits and pushes small signed commits and opens the promotion pull request when asked); releases are plain semver on signed annotated tags with a changelog generated from conventional commits and migration notes. (new, user-approved 2026-12-01: engineering conventions, D-91)
- **DX-12** Testing follows the common testing rule: tests are written first for code with logic and run against real dependencies, with external services replaced only by a recorded fake behind the plugin slot (D-105, no plain mocks), every check fails before the change and passes after it, skipped tests are reported as not run, browser flows are saved Playwright specs, and test data is fake and recorded in an untracked local file. (new, user-approved 2026-12-01: engineering conventions, D-91)
- **DX-13** Every test run streams live, unbuffered, timestamped detail to a per-run log file, labels each resource it creates with `stallforge-test=<run-id>`, registers cleanup at creation (also on failure, timeout, SIGINT and SIGTERM), uses one PostgreSQL 18 server per run with at most 2 concurrent test containers and 4 parallel suites, and ends with a created/removed/remaining summary and a leak check where a leak fails the run; one root sweeper runs as preflight and after (D-105). (new, owner-approved 2026-12-05: testing model, D-105)
- **DX-14** Long testing is split into stages or shards, each with its own live log, timeout, cleanup and leak check; the merge gate and the nightly run are split as in the testing rules; the done gate is the local CI wrapper (actionlint, zizmor, biome check, then act), and a missing tool or Docker is reported NOT RUN, never passed (D-105). (new, owner-approved 2026-12-05: testing model, D-105)

## BKP: Backup and restore

- **BKP-01** The core provides export and import of a whole instance with a verification step (D-65).
- **BKP-02** The export archive contains streamed per-table data, settings, the installed plugin list and versions, and a manifest of the files in the data directory, and it excludes secrets unless the operator explicitly includes them with a passphrase (STG-06).
- **BKP-03** Scheduling and shipping backups to remote storage is a backup plugin type, and several destinations are allowed.
- **BKP-04** Before a migration or upgrade, the runtime requires either a verified export or the operator's explicit acknowledgement that a platform-level backup exists.
- **BKP-05** The documentation covers platform-level database dumps and volume snapshots for large stores.

## MED: Media

- **MED-01** The core stores original files with metadata (type, size, alt text, optional dimensions) (D-66).
- **MED-02** Image variants come from an exclusive media-transform slot or from the storefront framework's image optimization.
- **MED-03** The core ships no image processing library.
- **MED-04** Uploads allow raster images only by default, the allowed-types list is a setting, and SVG requires an explicit opt-in.
- **MED-05** Private files (for example digital goods) are stored separately from public files and served only through signed, expiring URLs. (new in the 2026-11-30 research pass: research G-10)

## TAX: Tax

- **TAX-01** The default tax provider is a manual rate table matched by country, optional region, and tax class, with validity dates and a priority order (D-67).
- **TAX-02** When no rule matches, the tax amount is zero.
- **TAX-03** Tax class is a core field on products, variants, and shipping methods, defaults to standard, and the list is operator-extendable.
- **TAX-04** The tax slot receives the customer and customer group, so tax-exempt customers can be supported by providers. (new in the 2026-11-30 research pass: research G-13)

## SHP: Shipping

- **SHP-01** The default shipping provider supports shipping zones defined by country and region lists (D-68).
- **SHP-02** Each zone has options of type flat rate, free above a subtotal threshold, or local pickup at a stock location, each with a delivery estimate and a tax class.
- **SHP-03** Variants have optional weight, dimensions, origin country, and customs code fields, and weight and dimensions use the canonical units in PRD-03.
- **SHP-04** Weight-based tiers and carrier rates and labels are provided by plugins.

## CUS: Customer accounts

- **CUS-01** Customers can manage a profile and multiple addresses with defaults (D-70).
- **CUS-02** Customers can view their order history.
- **CUS-03** Customers can reset their password.
- **CUS-04** Email verification is a per-store setting that is off by default.
- **CUS-05** Guest orders can be claimed by an account only after the email address is verified.
- **CUS-06** Customers can export their data and request deletion themselves.
- **CUS-07** Customer groups are named groups that the price table and promotions can reference.
- **CUS-08** Customers and admin users are separate actor types with separate logins.
- **CUS-09** A guest can retrieve their own order through a rate-limited order lookup token, or email plus order number, without an account. (new in the 2026-11-30 research pass: research G-4)

## CAT: Catalog baseline

- **CAT-01** The catalog API filters by category, collection, tag, price range, availability, and option values (D-72).
- **CAT-02** The catalog API sorts by price, newest, and title.
- **CAT-03** The catalog API provides a basic keyword match over title, handle, and SKU, and the search slot provides facet counts and relevance ranking.
- **CAT-04** Collections, tags, and product type are defined entities in the catalog core plugin, in addition to categories (CAT-01, PRM-03, and PRD-07 already refer to them). (new in the 2026-11-30 research pass: research G-3)
- **CAT-05** Product descriptions have a defined format (plain text or Markdown), never raw HTML. (new in the 2026-11-30 research pass: research G-9)

## ORD: Order lifecycle and payment timing

- **ORD-01** Orders have separate order, payment, fulfillment, and return state dimensions with the default state sets in D-73.
- **ORD-02** Plugins declare added states and allowed transitions in their manifest, and the core validates and logs every transition.
- **ORD-03** Payments are recorded as a ledger of authorizations, captures, and refunds.
- **ORD-04** An order is created only after the payment provider confirms authorization.
- **ORD-05** An asynchronous payment creates a pending order whose stock reservation lasts longer.
- **ORD-06** Capture timing is a per-store setting with automatic capture at placement as the default, plus capture on fulfillment and manual capture.
- **ORD-07** Canceling an order releases its reservation and voids or refunds the payment through the provider.
- **ORD-08** Each order has a timeline built from its transition log and events (D-84).
- **ORD-09** Staff can add internal notes to an order, and notes are audit-logged.
- **ORD-10** The Orders core plugin allows a staff-created, pre-payment order with no stock reservation that can be converted to a normal order by a validated transition, even though full draft-order workflows stay a plugin (D-84). (new in the 2026-11-30 research pass: research G-1; refines ORD-04)
- **ORD-11** An operator can edit the shipping address and contact details of an unfulfilled order through the order-change ledger, and the edit is audit-logged. (new in the 2026-11-30 research pass: research G-2)

## FUL: Fulfillment and refunds

- **FUL-01** A fulfillment record holds the order lines and quantities, the stock location, the shipping method, the carrier, tracking numbers, shipped and delivered timestamps, and provider data, and supports partial fulfillment (D-74).
- **FUL-02** Operators can refund and cancel orders in core through payment actions.
- **FUL-03** The customer return workflow is a plugin that uses the order-change ledger, the payment refund method, inventory ledger entries, and the credit-note series.

## PRM: Promotions

- **PRM-01** Built-in promotions support percentage off, fixed amount off, and free shipping, applied as adjustment lines (D-75).
- **PRM-02** Promotion conditions are a minimum subtotal, a validity window, a total usage limit, and a per-customer usage limit.
- **PRM-03** A promotion can target the whole order, shipping, or selected products, collections, and categories.
- **PRM-04** One code applies per cart, and stacking, automatic discounts, and bundle or tiered rules come from plugins.
- **PRM-05** Discounts reduce the taxable amount before tax is computed.

## INV: Inventory details

- **INV-01** Variants have manage-inventory and allow-backorder flags (D-76).
- **INV-02** Each store has a priority order of stock locations, and a line is fulfilled from the first location with enough stock without splitting by default.
- **INV-03** Allocation strategy is an exclusive slot for advanced strategies.
- **INV-04** Reservation holds are store settings that default to 15 minutes during checkout and 3 days for pending-payment orders.
- **INV-05** The core emits a low-stock event when a variant crosses its threshold.

## DMO: Demo data

- **DMO-01** A CLI command and an admin button load idempotent, flagged, removable demo data with generated placeholder images (D-77).

## TST: Test mode

- **TST-01** Each store has a test or live mode flag (D-77).
- **TST-02** Payment plugins must use sandbox credentials when the store is in test mode, and a staging instance forces test mode (STG-02).
- **TST-03** Test-mode orders are flagged, use a separate number series, and can be purged in one action.

## WHK: Webhook events and delivery

- **WHK-01** Webhook events use an envelope with id, type, time, and data, plus tenant and store ids and the API version (D-78).
- **WHK-02** The core event catalog has one JSON Schema per event in the contracts repo, versioned with the API.
- **WHK-03** Each event carries a snapshot of the primary entity with allow-listed fields plus its id.
- **WHK-04** Deliveries are signed with HMAC-SHA256 over the timestamp and body, and secret rotation keeps the old secret valid for an overlap period.
- **WHK-05** Failed deliveries retry with exponential backoff for about 24 hours and then move to a dead-letter state.
- **WHK-06** The admin shows a delivery log with replay.
- **WHK-07** Endpoints must use HTTPS (localhost is allowed in test mode), and private and internal addresses are blocked by default with an explicit allow-list override.
- **WHK-08** Deliveries have a short timeout, and an endpoint that keeps failing is disabled with a notice.
- **WHK-09** Ordering is not guaranteed, and every event carries an id and a sequence number.

## HDR: Security headers and content security policy

- **HDR-01** The core sets nosniff, a restrictive referrer policy, and no-store on private routes by default for the API and the admin (D-79).
- **HDR-02** The admin content security policy allows scripts and styles only from its own origin, forbids framing and unsafe-eval, and uses a per-response nonce for the inline import map.
- **HDR-03** Cookies are HttpOnly, Secure, and SameSite, with the `__Host-` prefix where possible.
- **HDR-04** Relaxing a default header requires an explicit setting that shows a warning.
- **HDR-05** HSTS and TLS belong to the reverse proxy, and the core sends HSTS only when it knows it is behind HTTPS.
- **HDR-06** Payment plugins declare the script, frame, and connect origins they need in their manifest, and the install screen shows them for approval.
- **HDR-07** The API exposes the declared payment origins so a storefront can build its content security policy.

## HKP: Housekeeping and log retention

- **HKP-01** A built-in housekeeping job in the API process prunes only operational tables (D-80).
- **HKP-02** Its changeable defaults are 7 days for processed outbox events and idempotency keys, 30 days after expiry for sessions, 30 days after last activity for anonymous carts, and 30 days for webhook delivery logs and notification outbox messages.
- **HKP-03** Reset and verification link bodies in the outbox are redacted after 24 hours.
- **HKP-04** Housekeeping never touches orders, customers, or the audit log.
- **HKP-05** Application logs go to standard output as structured JSON, and the hosting platform retains them.

## STG: Staging and environments

- **STG-01** An instance environment flag selects production or staging (D-81).
- **STG-02** In staging, payments are forced into test mode and emails and webhooks go to the outbox only.
- **STG-03** The admin shows a banner in staging.
- **STG-04** A staging copy is created with export and import.
- **STG-05** Import offers an optional sanitize step that replaces customer emails, phones, and addresses with fake values.
- **STG-06** Exports exclude secrets by default, and including them needs an explicit option and a passphrase.

## PRD: Product data model additions

- **PRD-01** Each variant has a requires-shipping flag (D-82).
- **PRD-02** Checkout skips the shipping address and shipping method when no line requires shipping.
- **PRD-03** Weight is stored in grams and dimensions in millimeters.
- **PRD-04** Each store has a display unit system (metric or imperial) used to convert for display.
- **PRD-05** (after 1.0, D-89) Operators and plugins can define typed custom fields (string, number, boolean, date, enumeration) on core entities.
- **PRD-06** (after 1.0, D-89) Custom fields are namespaced, validated on write, shown in the admin through generated forms, and exposed in the API.
- **PRD-07** When a product or collection handle changes, the old handle is kept per store and the API resolves it to the current handle with a redirect indication.
- **PRD-08** Variants have optional minimum, maximum, and increment quantities that the cart and checkout enforce (D-84).

## MFA: Admin MFA and sessions

- **MFA-01** Admin users can enroll in time-based one-time-code MFA and receive recovery codes (D-83).
- **MFA-02** MFA can be made mandatory per role.
- **MFA-03** MFA is implemented with Node's built-in crypto and adds no dependency.
- **MFA-04** Each user can list and revoke their own sessions.
- **MFA-05** An optional admin IP allow-list can be set.

## OPS: Operations

- **OPS-01** An operator can toggle maintenance mode, which makes the instance read-only through the write gate: reads continue and writes return 503 with Retry-After (D-83).
- **OPS-02** A doctor command checks configuration, database connectivity, migration state, plugin compatibility, clock skew, and that the data directory is writable, and exits non-zero on failure.
- **OPS-03** The SDK lets plugins register cron-style jobs, and each job runs once per tick across several processes using a database lock.
- **OPS-04** Failed scheduler jobs are retried and logged, and the admin shows each job's last run and status.

## PAY: Reference payment plugin

- **PAY-01** One first-party reference payment plugin (hosted fields or redirect, no card data touches the platform) is built from the plugin template, honors test mode (TST-02), and completes a 3-D Secure test-mode checkout before the alpha. (new in the 2026-11-30 research pass: research G-5 / PC-5; widens D-39)
- **PAY-02** The payment slot defines the storefront-side payment session contract (how a storefront starts, completes, and confirms a payment with any payment plugin) before the slot is frozen. (new in the 2026-11-30 research pass: research G-6)
- **PAY-03** An order can have several payment records from different providers (multiple tenders) in the payment ledger (ORD-03), so gift card and store-credit plugins remain possible. (new in the 2026-11-30 research pass: research G-7)

## RT: Runtime policy

- **RT-01** The container image runs Node 26 LTS with Node 24.15 as the supported floor; Bun is best-effort and unsupported until after 1.0, and the doctor command (OPS-02) reports the Node version and which features it disables. (new in the 2026-11-30 research pass: research PC-1 and PC-10; amends D-5)
- **RT-02** The Node minor version is pinned in the image, and CI fails if the `node:sqlite` API changes (it is release-candidate stability). (new in the 2026-11-30 research pass: research stack findings)

## Unresolved points

None. The multi-tenant split (which MTS requirements and which part of PLD-10 are after 1.0), the conditional pooler requirement (PRF-07), the timing of RBC-13, and the 1.0 scope of provisioning (a small settings API and CLI for the one default store; tenant provisioning after 1.0) are settled by D-55 and D-56.

## Totals

| Group | Count |
|---|---|
| KRN | 12 |
| RBC | 13 |
| COR | 24 |
| PLG | 11 |
| ADM | 14 |
| PRF | 10 |
| SEC | 11 |
| DEP | 11 |
| SYS | 12 |
| HOT | 5 |
| EXT | 10 |
| AUT | 6 |
| DEPB | 4 |
| TRU | 6 |
| LAY | 4 |
| MTS | 15 |
| CDM | 15 |
| RET | 7 |
| UPG | 6 |
| PLD | 16 |
| LEG | 5 |
| NUM | 6 |
| API | 5 |
| CUR | 3 |
| NTF | 6 |
| DX | 14 |
| BKP | 5 |
| MED | 5 |
| TAX | 4 |
| SHP | 4 |
| CUS | 9 |
| CAT | 5 |
| ORD | 11 |
| FUL | 3 |
| PRM | 5 |
| INV | 5 |
| DMO | 1 |
| TST | 3 |
| WHK | 9 |
| HDR | 7 |
| HKP | 5 |
| STG | 6 |
| PRD | 8 |
| MFA | 5 |
| OPS | 4 |
| PAY | 3 |
| RT | 2 |
| **Total** | **360** |
