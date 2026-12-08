# Requirements: Stallforge (placeholder name)

**Defined:** 2026-11-30
**Core Value:** A store works on install and everything else is a plugin: contributors extend the platform from their own repository through one versioned SDK, never by editing, patching, or testing base code.

**Source of truth:** `10-requirements-catalog.md` (ids are stable and reused here) and `09-decision-log.md` (wins on conflict). This file adds a **tier tag** to every requirement and records the research-driven additions the user approved.

**Tier tags** (research change C6, approved): `[alpha]` = needed for the first end-to-end checkout and invite-only alpha (Phase 3a boundary); `[1.0]` = required before the 1.0 release; `[post-1.0]` = deferred by D-51 / D-55 and listed under v2. Tiers are frozen as of 2026-12-02 by D-96; changes follow the displacement rule in the "Tier freeze" section below.

## Tier freeze

Frozen on 2026-12-02; see D-96 in `09-decision-log.md`.

A new core requirement, or a promotion of a requirement into the core, must name the existing requirement it displaces and give a retrofit-cost argument (cheap to add as a plugin later, costly to retrofit into the data model or the SDK); otherwise it becomes post-1.0 or a plugin. The owner approves every exception. Alpha requirements must stay mapped to phase 5 or earlier.


**Execution note:** this GSD project is planning-only; building happens in Cursor.

## v1 Requirements

Requirements for the 1.0 release (including the alpha subset). Each maps to roadmap phases.

### Kernel (KRN)

- [x] **KRN-01** [alpha] The runtime loads installed plugins from a configured list at startup.
- [x] **KRN-02** [alpha] The loader validates each plugin manifest against the contracts schema and refuses to load a plugin whose declared SDK range is incompatible, with a clear error.
- [x] **KRN-03** [alpha] The runtime enforces each plugin's declared capabilities on every SDK call.
- [x] **KRN-04** [alpha] Settings declared in manifests are validated at startup, and missing required settings fail fast with a readable message.
- [x] **KRN-05** [alpha] Secret settings are read from environment variables or mounted secret files, encrypted when stored (SYS-10), and never written to plain config files or logs.
- [x] **KRN-06** [alpha] A migrations runner applies core migrations and each plugin's namespaced migrations in a deterministic order, with a lock so only one instance migrates.
- [x] **KRN-07** [alpha] An event bus delivers domain events using an outbox written in the same transaction as the state change; the outbox is a database table delivered in process, behind a queue provider interface so it can be replaced.
- [x] **KRN-08** [alpha] An audit log records every role, policy, assignment, plugin install, setting change, and rejected capability call. Security-relevant entries are written in the same database transaction as the change. Only low-value access entries may be batched in memory, and that buffer is flushed on shutdown. An audit sink interface lets plugins forward entries to other systems, and retention is configurable.
- [x] **KRN-09** [alpha] Health, readiness, and metrics endpoints exist, and OpenTelemetry tracing is wired from the start.
- [x] **KRN-10** [alpha] Cache, queue, and lock are provider interfaces whose defaults are an in-process cache and a database-backed queue and locks that use whichever database provider is active (SQLite in setup mode, PostgreSQL after the switch).
- [x] **KRN-11** [alpha] The in-process cache is bounded by maximum memory and per-entry TTL, and the in-memory write buffer is used only for low-value data, never for money or security data, and is flushed on shutdown.
- [x] **KRN-12** [alpha] The platform has its own migration runner that uses transaction-level locks only, with no reliance on session-level advisory locks, so it works behind a PgBouncer in transaction mode; Kysely's Migrator is not used. **[NEW, research stack findings; refines KRN-06]**

### Role-based access control (RBC)

- [x] **RBC-01** [alpha] RBAC is always loaded and is required to boot.
- [x] **RBC-02** [alpha] Every route declares a policy, and a route with no declared policy returns 403 for everyone except the superuser.
- [x] **RBC-03** [alpha] CI fails if any route lacks a declared policy.
- [x] **RBC-04** [alpha] A superuser can create actors of several types (staff user, team, API key, partner account) and assign roles to them.
- [x] **RBC-05** [alpha] A role is a named set of policies of the form `resource:operation`, and wildcards are allowed (for example `product:*`).
- [x] **RBC-06** [1.0] An assignment can be narrowed beyond its platform, tenant, or store scope (MTS-07), for example to a region or sales channel.
- [x] **RBC-07** [alpha] The superuser role is immutable, and the last superuser cannot be deleted or demoted.
- [x] **RBC-08** [alpha] The first superuser is created during setup mode with the one-time setup token, or from environment variables read once for headless installs (SYS-02).
- [x] **RBC-09** [alpha] Plugins declare their own policies in the manifest, and installing a plugin registers them.
- [x] **RBC-10** [alpha] Resolved permissions are cached through the cache provider (in process on day one) and invalidated when roles or assignments change.
- [x] **RBC-11** [alpha] API keys authenticate as an `api-key` actor with their own role assignments.
- [ ] **RBC-12** [1.0] The admin provides a role editor (a resource by operation matrix) and hides navigation and actions the actor cannot use.

### Required core plugins (COR)

- [x] **COR-01** [alpha] Product has title, handle, status, description, and images, and Variant has a SKU, options, a requires-shipping flag (PRD-01), and optional quantity rules (PRD-08); prices live in the price table (CDM-03) and stock in the inventory ledger (CDM-05), not on the variant.
- [x] **COR-02** [alpha] Customer (guest and registered, CUS-01 to CUS-08) and Address exist.
- [x] **COR-03** [alpha] Cart holds items, currency, addresses, the selected shipping option, totals, and promotion adjustment lines (COR-16), and it enforces the variant quantity rules (PRD-08) and skips shipping when no line requires it (PRD-02).
- [x] **COR-04** [alpha] An order is created from a cart in one transaction, after the payment provider confirms authorization (ORD-04), with separate order, payment, fulfillment, and return state dimensions (CDM-06, ORD-01) and an immutable snapshot of prices at purchase (CDM-02).
- [x] **COR-05** [alpha] A payment interface ships with a built-in manual provider, and any plugin of type payment implements the same interface.
- [x] **COR-06** [alpha] A shipping interface ships with a built-in manual provider with shipping zones, flat-rate, free-over-threshold, and local-pickup options (SHP-01 to SHP-04), and plugins implement the fulfillment interface.
- [x] **COR-07** [alpha] A tax interface ships with a built-in manual rate-table provider (TAX-01 to TAX-03), which charges zero tax when no rule matches, and plugins implement the tax interface.
- [x] **COR-08** [alpha] Core entities are extensible: plugins add their own tables linked by id and may add typed metadata fields and custom field definitions (PRD-05, PRD-06), but never add columns to core tables.
- [x] **COR-09** [alpha] The server computes all totals, discounts, and taxes, and the client never supplies a price.
- [x] **COR-10** [alpha] Checkout uses an idempotency key so retries never create a second order or charge.
- [x] **COR-11** [alpha] Stock is reserved atomically during checkout (a conditional update or row lock) so it cannot be oversold, reservations expire, and the allocation, backorder, and hold rules follow INV-01 to INV-05.
- [x] **COR-12** [alpha] Public (store) routes expose only allowed fields, defined per route.
- [x] **COR-13** [1.0] Excluded from core (optional plugins): the customer return and exchange workflows and screens, subscriptions, B2B, gift cards, wishlist, reviews, search, and advanced promotion rules; operator refunds and cancellations are in core (FUL-02), and the data foundations the plugins need are in core (see CDM).
- [x] **COR-14** [alpha] A file storage interface ships with a built-in local-disk provider, so product images work from day one without any plugin (media rules: MED-01 to MED-04).
- [x] **COR-15** [1.0] A notification interface ships with a built-in outbox provider that records messages without sending them, and sending email is a plugin (for example SMTP through nodemailer); templates follow NTF-01 to NTF-06.
- [x] **COR-16** [1.0] Promotions provide adjustment lines on carts and order lines and basic percentage and fixed-amount codes, and advanced rules are optional plugins.
- [x] **COR-17** [alpha] Inventory is a ledger of stock levels per location, with reservations (CDM-05), the per-variant flags, the location priority order, and the low-stock event in INV-01 to INV-05.
- [x] **COR-18** [1.0] Translations use translation tables with a locale fallback chain (CDM-12); admin translation screens come later (after 1.0).
- [x] **COR-19** [1.0] Outbound webhooks are signed, retried with backoff, de-duplicated, and delivered from the outbox, following the event and delivery rules in WHK-01 to WHK-09 (D-78).
- [ ] **COR-20** [1.0] A reference admin provides the Home, Sell, Configure, and Platform screens of D-71 (ADM-11), and plugin screens attach to it through the UI extension tree (EXT-05).
- [x] **COR-21** [1.0] Bulk APIs support idempotency, and import and export screens are optional plugins.
- [x] **COR-22** [1.0] For refunds and returns, the order-change ledger, the payment refund method, and operator-initiated refunds and cancellations (FUL-02) are in core, and the customer return workflow and its screens are a plugin (FUL-03).
- [x] **COR-23** [1.0] A cart has an optional email field and emits a cart.updated event, so abandoned-cart plugins can be built. **[NEW, research G-11]**
- [x] **COR-24** [1.0] A guest cart is merged into the customer's cart when the customer logs in. **[NEW, research G-12]**

### Plugin system (PLG)

- [x] **PLG-01** [alpha] A plugin ships as a prebuilt single-file bundle with a `plugin.json` manifest, created from a template, with its dependencies bundled at build time and nothing installed from a package manager on the server.
- [x] **PLG-02** [alpha] A plugin imports only the plugin SDK, never runtime internals, and the loader rejects a plugin that imports internals.
- [ ] **PLG-03** [alpha] The manifest declares name, version, license, type, supported SDK range, capabilities, allowed network domains, features provided, slots filled, dependencies, settings schema, policies, tables, routes, screens, admin extensions, actions, events subscribed and emitted, added order states and allowed transitions (ORD-02), and translation files per locale (ADM-08).
- [x] **PLG-04** [alpha] Plugin tables are namespaced to the plugin and migrated by the plugin's own migrations.
- [ ] **PLG-05** [1.0] Plugin settings render in the admin as a generated form, with no UI code from the author.
- [ ] **PLG-06** [alpha] Plugin types (database, payment, shipping, tax, notification, template engine, file, media transform, search, auth, cache, queue, lock, rate provider, allocation strategy, backup destination, audit sink, telemetry exporter, CDN, generic, admin extension) each have a contract interface and a contract test suite in the test harness. **[Research O-5, user-approved: full contract suites for about six slots at alpha (database, payment, shipping, tax, notification, file); suites for the remaining slots are written when a real plugin of that type appears.]**
- [x] **PLG-07** [alpha] The CLI provides `create`, `dev`, `test`, `validate`, and `publish`, where `publish` builds the single-file bundle and prepares the registry entry.
- [x] **PLG-08** [alpha] `validate` checks the manifest, compares declared capabilities with actual SDK usage, and checks the SDK range.
- [ ] **PLG-09** [1.0] A registry repository is the source of truth for listed plugins, and a contributor adds one entry by pull request (the signed index is built from it, PLD-11).
- [ ] **PLG-10** [1.0] Installing, upgrading, and removing a plugin are audited, and removal keeps plugin data by default.
- [x] **PLG-11** [alpha] The base never needs editing for a plugin to work, and the runtime never imports a plugin by name.

### Admin (ADM)

- [ ] **ADM-01** [1.0] The admin renders navigation, settings pages, widgets, pages, and row or bulk actions from manifests.
- [ ] **ADM-02** [1.0] Adding a plugin requires no admin rebuild.
- [ ] **ADM-03** [1.0] Branding (logo, colors, names) is configurable through settings, not code.
- [ ] **ADM-04** [1.0] Every admin extension declares the permission needed to see it.
- [ ] **ADM-05** [1.0] The admin and storefront bundle sizes have budgets enforced in CI.
- [ ] **ADM-06** [1.0] All admin strings are externalized into translation files (D-69).
- [ ] **ADM-07** [1.0] Each admin user selects a language, with fallback to the instance default and then English.
- [ ] **ADM-08** [1.0] Plugins ship translation files per locale declared in their manifest, with English fallback.
- [ ] **ADM-09** [1.0] The component kit uses logical CSS properties so right-to-left languages can be added.
- [ ] **ADM-10** [1.0] Dates, numbers, and money use the platform's built-in formatting.
- [ ] **ADM-11** [1.0] The reference admin provides the Home, Sell, Configure, and Platform screens listed in D-71.
- [ ] **ADM-12** [1.0] The admin uses only the public API.
- [ ] **ADM-13** [1.0] Plugin settings and screen schemas are validated on the server only; the admin renders forms from the schema without compiling it in the browser, so the admin needs no `unsafe-eval` (HDR-02). **[NEW, research P-23]**
- [ ] **ADM-14** [1.0] The admin component kit builds on Base UI primitives. **[NEW, research stack finding]**

### Performance and scale (PRF)

- [ ] **PRF-01** [1.0] The target is 2000 concurrent users on a small deployment, to be validated by a load test (a target, not a measurement).
- [ ] **PRF-02** [1.0] Browsing traffic is served from a CDN or cache, and only checkout and account actions always reach the database.
- [x] **PRF-03** [1.0] Product, category, and region reads are cached in the in-process cache (through the cache provider) and invalidated by the mutation that changes them.
- [x] **PRF-04** [alpha] File uploads are streamed to storage and never buffered in memory; the built-in local-disk provider streams to disk, and cloud file plugins may use presigned direct uploads.
- [x] **PRF-05** [1.0] Background jobs, including scheduler jobs registered by plugins (OPS-03), run inside the API process on day one, a separate worker process is supported only once a shared cache plugin exists (or notification-based invalidation is added later), and the number of API processes follows PRF-09 (D-56).
- [ ] **PRF-06** [1.0] A load test runs in CI against the reference deployment (DEP-09) and fails the build on a p95 latency regression beyond a set threshold.
- [ ] **PRF-07** [1.0] A connection pooler in transaction mode is added when several processes run or the database has a low connection cap, with tenant context set per transaction when pooling (MTS-04); the plain compose reference does not include one, the documentation says when to add one, and the load test decides whether the default setup needs it (D-56).
- [x] **PRF-08** [1.0] The base is CDN-agnostic: it sends explicit `Cache-Control` headers per route, marks cacheable responses, and emits purge events when cached data changes; a CDN plugin applies purges and edge rules, and checkout, cart, account, and admin responses are never cached (`no-store`).
- [ ] **PRF-09** [1.0] Day one runs a single API process with background jobs inside it, and running several API processes or a separate worker requires a shared cache plugin or notification-based cache invalidation so caches stay consistent; every cache entry also has a TTL as a safety net, and rate limiting is per process, supplemented by edge rate limiting from a CDN plugin when installed.
- [ ] **PRF-10** [1.0] The k6 load test compares p95 latency against a stored baseline file, because k6 thresholds are absolute. **[NEW, research stack findings; refines PRF-06]**

### Security (SEC)

- [x] **SEC-01** [alpha] Every request is schema-validated at the boundary, and only parameterized queries are used.
- [x] **SEC-02** [alpha] Idempotency keys are required on checkout and payment actions.
- [ ] **SEC-03** [1.0] Webhook signatures are verified, with replay protection.
- [x] **SEC-04** [1.0] Rate limiting is built in on all public routes (per process, keyed by tenant and store when more than one exists), and bot protection on login and checkout comes from a CDN plugin when installed.
- [ ] **SEC-05** [1.0] A strict content security policy, secure cookies, and CSRF defenses appropriate to the session setup are in place, with the default headers and the admin policy defined in HDR-01 to HDR-07 (D-79).
- [x] **SEC-06** [alpha] Dependency audit and static analysis run in CI, with few dependencies and pinned versions.
- [x] **SEC-07** [alpha] Secrets are never stored in plain text: stored secrets are encrypted at rest (SYS-10), and the master key and signing key come from the environment or mounted secret files.
- [ ] **SEC-08** [1.0] An external penetration test is completed before the first stable release.
- [ ] **SEC-09** [1.0] No community plugin that handles money or customer data receives the reviewed label until a maintainer has reviewed it (PLD-14), and unreviewed ones need the instance setting (PLD-08).
- [x] **SEC-10** [1.0] Uploaded files get type and size validation (raster images only by default, MED-04), random server-generated names, no execution, path traversal protection, no personal data in file names, and image metadata stripped where feasible, and they are served from a separate path or domain and may be cached by a CDN plugin.
- [x] **SEC-11** [alpha] Route policy enforcement and request validation are implemented in the platform's own route wrapper; Hono's `validator()`, path-scoped middleware, and OpenAPI helper packages are not relied on for security. **[NEW, research stack findings]**

### Deployment neutrality (DEP)

- [x] **DEP-01** [alpha] The runtime ships as a standard container image built from a plain Dockerfile, and one image can serve every role, selected by a command or flag: the API, which also runs background jobs on day one, and a separate worker once a shared cache plugin exists (D-56).
- [x] **DEP-02** [alpha] All configuration comes from environment variables or mounted secret files, with a documented schema validated at startup, and nothing requires editing files inside the image.
- [x] **DEP-03** [alpha] Liveness and readiness endpoints exist, and the process shuts down gracefully on SIGTERM by finishing in-flight requests, flushing buffers, and releasing locks.
- [ ] **DEP-04** [1.0] The runtime works behind any reverse proxy, with a configurable public base URL and forwarded address and protocol headers honored only when the proxy is configured as trusted.
- [x] **DEP-05** [alpha] Persistent state lives only in the active database (SQLite in setup mode, PostgreSQL afterward) and one configurable data directory that holds the system store, uploads, and plugin bundles (and the master key file, unless the key is supplied by environment), and the hosting platform owns volumes and backups.
- [x] **DEP-06** [alpha] A plain compose file runs the whole stack, and nothing in the base requires a container orchestrator, a specific cloud, or a vendor SDK.
- [ ] **DEP-07** [1.0] Migrations run as an explicit command, and optionally on boot behind a flag, so any deployment tool can run them as a pre-deploy step.
- [x] **DEP-08** [alpha] The container runs as a non-root user, with a read-only root filesystem where possible, and logs go to standard output as structured lines.
- [ ] **DEP-09** [1.0] The reference deployment is a plain compose file with the app container and a Postgres container, with an option to point at a separate Postgres host, and the load test runs against it.
- [x] **DEP-10** [alpha] The quickstart is one compose command that starts setup mode and prints the setup token and URL in the logs.
- [ ] **DEP-11** [alpha] The reference PostgreSQL version is 18, PostgreSQL 19 runs in the nightly job, and ids use the native `uuidv7()` where the database generates them. **[NEW, research stack findings]**

### System store, setup, and database switch (SYS)

- [x] **SYS-01** [alpha] First run starts setup mode on the SQLite system store, and the only available actions are creating the superadmin, signing in, and managing plugins of the database type.
- [x] **SYS-02** [alpha] A one-time setup token is generated at first boot and printed to the server log and is required to create the first superadmin; setup endpoints exist only while no admin exists and then return 404 permanently, the "no admin" check and the admin insert are one atomic transaction, and headless installs may supply the admin through environment variables read once.
- [x] **SYS-03** [alpha] Commerce modules (product, cart, order) and all non-database plugins stay dormant until a commerce-capable database provider is active.
- [x] **SYS-04** [alpha] The system store holds the superadmin, sessions, roles and policies, settings, encrypted secrets, plugin registry state, audit entries, and the boot record, and only these system tables support both SQLite and PostgreSQL.
- [x] **SYS-05** [alpha] A database provider interface (connection, transactions, migrations, queue and lock primitives) is implemented by the built-in SQLite provider and by the official Postgres plugin, and all providers pass one contract test suite.
- [x] **SYS-06** [alpha] The Postgres plugin's settings page collects connection details and offers a test-connection action that checks reachability, permissions, TLS, and that the target database is empty.
- [x] **SYS-07** [alpha] Migrate runs the schema migrations on Postgres, enters a write gate (reads continue, writes are rejected with Retry-After or briefly queued, and the same gate serves maintenance mode, OPS-01), drains in-flight work with a timeout, copies the system tables in dependency order using application code with explicit type mapping, verifies row counts and per-table checksums, resets any sequences that exist, swaps the provider atomically, and lifts the gate; any failure drops the Postgres data, keeps SQLite, and lifts the gate, and a dry run is available.
- [x] **SYS-08** [alpha] A boot record in the system store holds the active provider, the connection reference, a monotonically increasing generation number, the state (active, migrating, retired), the migration id, and the source and target checksums, and it is written in the same transaction that flips the state.
- [x] **SYS-09** [alpha] After the switch the SQLite file is read-only except for the boot record, the runtime refuses to open any database whose generation is older than the boot record, and if the active database is unreachable at boot the runtime starts in degraded setup mode and warns the admin without ever writing commerce data to SQLite.
- [x] **SYS-10** [alpha] Passwords are hashed with Argon2id via built-in `crypto.argon2` (m=19456, t=2, p=1); scrypt is kept for fallback verification and hash imports. Stored secrets are encrypted with AES-256-GCM using a master key that is generated at install, stored with owner-only permissions or supplied by environment, versioned with a key id, and never replaced by a default, and token signing uses a separate key from the environment.
- [x] **SYS-11** [alpha] Only the superadmin, or a role holding the explicit permission, can install plugins or run the migration, and the install screen shows the capabilities a plugin requests and requires approval before it is enabled.
- [x] **SYS-12** [alpha] Money is stored as integer minor units, timestamps in UTC, identifiers as non-sequential ids (for example ULIDs), and email uniqueness is case-insensitive.

### Hot activation (HOT)

- [x] **HOT-01** [alpha] Enabling a plugin needs no restart: a new app instance is built with core and plugin routes and swapped atomically behind a stable fetch handler, and in-flight requests finish on the old instance. **[Fallback if spikes 3/4 fail: restart-to-activate through the same `buildApp(state)`.]**
- [x] **HOT-02** [alpha] Before a provider or app swap, writes are gated and in-flight work, including background jobs and timers, drains with a timeout.
- [x] **HOT-03** [alpha] Plugin bundles are prebuilt single-file ESM, hash-verified (and author-signed where a signature is present) before being written to the data directory, loaded from a content-hash path, and never re-imported at the same path, and no package manager and no install scripts run on the server.
- [ ] **HOT-04** [1.0] Upgrade and removal deactivate the plugin and drop references while the old code stays in memory, the admin shows "restart recommended" past a threshold of loaded versions, and plugins running as child processes (TRU-02) are respawned instead.
- [ ] **HOT-05** [1.0] The admin loads plugin UI at runtime as ESM from same-origin content-hash URLs, with React shared through a static import map and the strict content security policy in HDR-02.

### Extensibility rules (EXT)

- [x] **EXT-01** [alpha] Every core behavior that varies is a typed slot, the core contains no plugin names, and CI fails if core imports a plugin package.
- [ ] **EXT-02** [alpha] The manifest declares contribution points (features provided, slots filled, dependencies, SDK version range, settings schema, screens, policies, and actions) and is static, validated at load, and inspectable before any plugin code runs.
- [x] **EXT-03** [alpha] Conflicts (two plugins claiming one exclusive slot, a missing dependency, an incompatible SDK range) fail at activation with a clear message, and load order comes from a topological sort of declared dependencies, not priorities.
- [x] **EXT-04** [alpha] A feature registry (endpoint and SDK) lists enabled features, and the admin and storefront show or hide options from it.
- [ ] **EXT-05** [1.0] A typed UI extension tree lets the admin define attachment points, plugins attach to them, config can disable them, and predicates on features and permissions gate visibility.
- [ ] **EXT-06** [1.0] Plugin settings pages are generated from JSON Schema plus a UI schema, with conditional fields, validation shared with the server, secret fields, and plugin-declared actions (for example "test connection").
- [ ] **EXT-07** [1.0] Editable screens are JSON trees of components from an allow-listed registry, stored as draft and published versions with per-locale text and edited as JSON through the admin and API (visual or live editors are plugins, not part of core), validated on save so that raw HTML, CSS, and script are never accepted and URLs are validated, with credential-handling blocks core-owned and not editable, and editing requires a `screen:update` permission, is audited, and publishing emits a cache purge event.
- [ ] **EXT-08** [1.0] Design tokens are CSS variables (Tailwind v4 theme) distributed as a versioned component package, and plugins use tokens, not their own styling systems.
- [ ] **EXT-09** [alpha] The SDK is narrow and under semver, plugins declare a compatibility range that is checked at load, every slot has a contract test suite, and deprecation and stability rules follow UPG-03 and UPG-05.
- [ ] **EXT-10** [alpha] Every slot has a mode (D-57): exclusive (one active provider, and a second claimant fails at activation) for database, cache, queue, lock, file storage, search, CDN, tax (per store), the login provider, notification per channel, the exchange-rate provider, the notification template engine, the media transform, and the stock allocation strategy; multi (several active, chosen at use) for payment, shipping and fulfillment, and backup destinations; fan-out (every installed provider receives everything) for audit sinks, telemetry exporters, and event subscribers.

### Built-in authentication (AUT)

- [x] **AUT-01** [alpha] Email and password login is built in from the platform's own crypto primitives and sessions.
- [x] **AUT-02** [alpha] Sessions use random 256-bit tokens stored hashed, HttpOnly SameSite cookies (or an opaque bearer token that a headless storefront keeps in its own cookie, API-04), in-process login rate limiting, and lockout.
- [x] **AUT-03** [alpha] Password reset and verification links go to the notification outbox until an email plugin is installed.
- [x] **AUT-04** [alpha] Identity (stable id, email, verified flag) is owned by the platform, and credentials, sessions, and MFA are separate tables keyed to the identity, with the hash algorithm tagged on each hash, and admin MFA follows MFA-01 to MFA-05 (D-83).
- [ ] **AUT-05** [1.0] The login provider slot is exclusive (for example Better-Auth or Supabase Auth replaces the built-in login) and additional login methods contribute methods to the active provider (D-57), providers return a verified identity id, and RBAC stays in the platform.
- [ ] **AUT-06** [1.0] A replacement auth plugin provides a documented migration path (identities imported and, where possible, password hashes imported and rehashed on login), accounts are linked by email only when verified, changing the auth provider bumps a session epoch that invalidates all sessions, and MFA may require re-enrollment.

### Dependency budget (DEPB)

- [x] **DEPB-01** [alpha] The core runtime dependency allow-list is Hono, Ajv, and the OpenTelemetry API, CI fails on an added runtime dependency without a recorded decision, and everything else (hashing, sessions, ids, JSON logs to standard output, and SQLite) comes from Node built-ins (D-58). **[Refined by DEPB-03 (user-approved research PC-3): the allow-list is three direct dependencies plus the Node server adapter, checked across the lockfile tree.]**
- [ ] **DEPB-02** [alpha] Everything outside the allow-list is a plugin, including the PostgreSQL driver, which lives inside the Postgres plugin.
- [x] **DEPB-03** [alpha] The dependency budget is recorded honestly as three direct dependencies (Hono, Ajv, OpenTelemetry API) plus the Node server adapter `@hono/node-server`; CI checks the full lockfile tree, including transitive packages, against a recorded allow-list. Ajv string formats are implemented as our own small checks, with no `ajv-formats` dependency. **[NEW, research PC-3; refines D-58]**
- [ ] **DEPB-04** [alpha] An exception to the dependency budget needs a decision-log entry stating the package, the reason, and why a Node built-in or a plugin is not enough; the budget stays strict by default. **[NEW, user-approved research PC-8; refines D-58]**

### Plugin trust (TRU)

- [x] **TRU-01** [alpha] Official or reviewed plugins run in-process behind the SDK interface, and a CI scan rejects imports of file, network, and child-process modules in plugin bundles unless the manifest allows them.
- [ ] **TRU-02** [1.0] Unreviewed plugins can be installed only when the instance setting is on, and they run as one child process each inside the same container with a scrubbed environment and runtime permission flags over a coarse-grained RPC; network access is brokered through a host function limited to the domains the manifest declares and the operator approved, data access is brokered through coarse operations, and the core supervises with heartbeats and capped backoff, rejects pending calls when the process exits, and applies upgrades by spawning the new process, waiting until it is ready, swapping routes, and killing the old one. **[Amended by research PC-1: requires Node >= 25 (`--allow-net`); the doctor command reports why the path is refused on older Node.]**
- [x] **TRU-03** [alpha] No plugin runs on a separate server; sensitive plugins are official or reviewed (in-process), or unreviewed and accepted by the operator through the instance setting (child process), the database provider is always official and in-process, and this is a guardrail, not a sandbox, so operators who run their own container orchestration may add isolation outside the project.
- [ ] **TRU-04** [alpha] The SDK is async-only and serializable, so it has two transports (in-process and RPC) with identical typing, plugins never see process, file-system, or network objects, outbound network goes through a host function with a domain allow-list, and database access for sensitive plugins is brokered through coarse operations, never raw SQL or credentials.
- [x] **TRU-05** [alpha] Payment calls carry idempotency keys and are never retried automatically when non-idempotent.
- [ ] **TRU-06** [1.0] The registry index is signed and pins each bundle's hash (PLD-04, PLD-12), author signatures are an additional trust signal where present, capabilities are approved on install, and install scripts never run.

### Layers (LAY)

- [x] **LAY-01** [alpha] There are three layers: the kernel (cannot be removed), required core plugins (official, shipped in the image), and optional plugins.
- [x] **LAY-02** [alpha] Core plugins are flagged required in their manifest, cannot be uninstalled while something depends on them, and may be replaced only through an exclusive slot by a plugin that passes that slot's contract suite.
- [x] **LAY-03** [alpha] Core plugins use only the public SDK, and CI fails if a core plugin imports a private runtime API, so the SDK is proven by the product's own features.
- [ ] **LAY-04** [alpha] Core plugins run in-process (tier 0) and are signed by the project.

### Multi-tenant and multi-store (MTS)

- [x] **MTS-01** [alpha] A configuration switch selects one of four modes (one tenant and one store, one tenant with several stores, several tenants with one store each, or several tenants with several stores), and a default tenant and a default store always exist; at 1.0 the default tenant and store exist and only the first mode is available, and selecting modes 2 to 4 comes after 1.0 (D-55).
- [x] **MTS-02** [alpha] Every commerce table, and every plugin table, carries mandatory tenant and store scope columns from day one, even in the single-tenant mode.
- [x] **MTS-03** [alpha] All data access goes through a scoped data layer that injects tenant and store scope, the plugin data API injects the same scope, and plugins cannot run unscoped queries or read across tenants.
- [x] **MTS-05** [alpha] A tenant owns users, billing information, and data, catalog and customers belong to the tenant, each store chooses which products it sells, and a store has its own domain, currency, shipping, payment, and tax settings.
- [ ] **MTS-06** [1.0] Only the platform operator installs plugin code, and tenants enable and configure plugins from the installed list, per tenant and, where it makes sense, per store.
- [x] **MTS-07** [alpha] RBAC assignments scope at three levels: platform, tenant, and store.
- [x] **MTS-08** [alpha] The store is resolved from the publishable key first and then from the request host (API-02), and cache keys, CDN cache keys, and rate limits include the tenant and store.
- [x] **MTS-10** [alpha] The plumbing for all four modes is built on day one, the modes with more than one tenant or store are unlocked only after the isolation tests pass and that unlock is scheduled after 1.0 (D-51, D-55), and until then the core test suite runs in CI with two tenants to keep the plumbing honest (the unlock is after 1.0; the plumbing is in 1.0).
- [x] **MTS-11** [alpha] Plugin SDK calls carry the tenant and store context, and the audit log records it.
- [x] **MTS-12** [1.0] Tenants and stores are provisioned through the API and CLI, which are the source of truth, and the reference admin has a screen that calls the same API (tenant provisioning is after 1.0); at 1.0 a small settings API and CLI configure the one default store (D-55).
- [x] **MTS-13** [1.0] Self-service sign-up is not in the core, and the provisioning API is designed so that a sign-up plugin can call it.

### Core data model rules (CDM)

- [ ] **CDM-01** [alpha] Money is stored as integer minor units with an ISO 4217 currency code and an exponent lookup, and a documented rounding policy applies per line.
- [x] **CDM-02** [alpha] Orders keep immutable snapshots of price, tax lines, addresses, product title, SKU, currency, and the exchange rate used, on the order line itself.
- [x] **CDM-03** [alpha] Prices live in a price table with variant, currency, store or market, optional customer group, validity window, and minimum quantity.
- [x] **CDM-04** [alpha] Every price carries an includes-tax flag, every order line stores its tax lines (jurisdiction, rate, amount, rounding mode), tax calculation is a provider slot, and tax class is a core field (TAX-03).
- [x] **CDM-05** [alpha] Inventory is a ledger per location with reservations that expire, reservations are claimed atomically, and the manage-inventory and allow-backorder flags exist (INV-01).
- [x] **CDM-06** [alpha] Order state is held as separate dimensions (order, payment, fulfillment, return), stored as extensible strings, with a transition log; the default state sets are in ORD-01 and plugins add states through their manifest (ORD-02).
- [x] **CDM-07** [alpha] Edits, returns, and refunds are versioned order changes in a ledger.
- [x] **CDM-08** [alpha] Mutating APIs accept idempotency keys and return the stored first response, and inbound webhooks are de-duplicated by event id.
- [x] **CDM-09** [alpha] Events are written to the outbox in the same transaction as the data.
- [x] **CDM-10** [alpha] Identifiers are prefixed, time-sortable ids, timestamps are UTC, each entity has created, updated, and deleted columns and a version column for optimistic locking, and the store's time zone is recorded.
- [x] **CDM-11** [alpha] Every entity has a validated, namespaced metadata column, and plugins add their own tables keyed by entity id and never add columns to core tables.
- [x] **CDM-12** [1.0] Translatable content lives in translation tables (entity, locale, field) with a locale fallback chain.
- [x] **CDM-13** [alpha] Addresses are structured with ISO country and subdivision codes and keep a formatted snapshot, and validation is a slot.
- [x] **CDM-14** [alpha] Guest checkout works without creating a customer record.
- [ ] **CDM-15** [alpha] The API contract provides cursor pagination, allow-listed filters, sort, and field selection, a stable error envelope with machine-readable codes, a versioning header with a deprecation policy, and bulk operations.

### Retention and privacy (RET)

- [x] **RET-01** [1.0] A retention policy is set per data class (audit logs, carts, sessions, customers, orders, files) with the options keep forever, anonymize after N days, or delete after N days, and scheduled enforcement of age-based policies follows RET-07.
- [x] **RET-02** [1.0] Customer data export and deletion are built in, including self-service by the customer (CUS-06).
- [x] **RET-03** [1.0] A deletion request is honored by anonymization, unless the data class is set to keep forever or a legal hold applies, and order financial records follow their configured policy.
- [x] **RET-04** [1.0] When keep forever is set on a class that holds personal data, the admin shows a warning that it may conflict with privacy law, the operator is responsible for compliance, and a legal check is advised.
- [x] **RET-05** [1.0] Consent records store a timestamp and the policy version.
- [x] **RET-06** [1.0] A no-delete mode makes chosen classes append-only or soft-deleted.

### Upgrades (UPG)

- [ ] **UPG-01** [1.0] A self-hosted instance upgrades by pulling a new image, and migrations run on start using expand-and-contract steps with lock timeouts, and only after the backup gate (BKP-04) is satisfied.
- [ ] **UPG-02** [1.0] Plugins whose declared SDK range is incompatible with the new version are disabled automatically with a visible warning in the admin, and are never silently broken.
- [ ] **UPG-03** [1.0] From SDK 1.0 the SDK has no breaking changes in minor versions, before 1.0 it may change with a changelog and migration notes, deprecations last at least one major version, and a compatibility test kit is published.
- [x] **UPG-04** [1.0] Rollback means running the previous image: the new schema stays readable by the previous version's code (checked in CI) and migrations follow expand-then-contract; restoring a backup is disaster recovery only. **[Rewritten by user-approved research PC-9]**
- [ ] **UPG-05** [1.0] The current and previous SDK major are both supported for 12 months after a new major ships, using a thin compatibility layer for mechanical differences, and a new major ships at most once a year.
- [x] **UPG-06** [1.0] CI runs a job that checks the new schema is readable by the previous release's code (N+1 schema compatibility), and plugin migrations declare lock and statement timeouts. **[NEW, user-approved research PC-9]**

### Plugin directory (PLD)

- [ ] **PLD-01** [1.0] The admin lists available plugins from registries (the official signed index and any registries the operator adds), and each entry shows name, description, version, license, requested capabilities, dependencies, the reviewed label, and whether it is compatible with this instance's SDK.
- [ ] **PLD-02** [1.0] A bundle can also be uploaded through the admin or the CLI for offline installs, with the same verification as a registry install.
- [ ] **PLD-03** [1.0] One-click install checks compatibility, shows the capabilities and dependencies and requires approval, downloads only from the official registry or a registry the operator added (or uses an uploaded bundle), verifies the SHA-256 (and the author signature when present), stores the bundle in the data directory, enables it by app swap, and opens its configuration page.
- [ ] **PLD-04** [1.0] The project signs the registry index, each entry pins the bundle's SHA-256, and the reviewed label is part of the signed index.
- [ ] **PLD-05** [1.0] Detach disables a plugin and keeps its data by default, removing its data is a separate explicit action with confirmation and an audit entry, and a plugin that another attached plugin depends on cannot be detached.
- [ ] **PLD-06** [1.0] Upgrading follows the install flow and tells the operator when old code will remain in memory (HOT-04), and there are no automatic upgrades without approval.
- [ ] **PLD-07** [1.0] The registry can revoke a version, instances show a warning, and a version flagged critical is disabled automatically with an audit entry and a notice.
- [ ] **PLD-08** [1.0] Unreviewed plugins can be installed only when the instance setting is on (off by default), and the install shows a prominent warning and the requested capabilities and needs explicit confirmation.
- [ ] **PLD-09** [1.0] The instance installs only from the official registry, registries the operator has added, or an uploaded bundle, never from an arbitrary URL (D-54).
- [ ] **PLD-10** [1.0] Tenants attach plugins by enabling and configuring them from the installed list (per-tenant enablement is after 1.0; at 1.0 there is one tenant), and installing plugin code stays operator-only (MTS-06).
- [ ] **PLD-11** [1.0] The index is built in CI from the registry repo and served as static files from a project domain, the default URL ships with the runtime, and the operator can configure a mirror or an additional registry.
- [ ] **PLD-12** [1.0] The index is signed with a two-level Ed25519 scheme (the root public key is embedded in the runtime image, the offline root key signs a CI signing key that expires after about 90 days, and the signing key signs the index), the index carries a version number, an expiry, and the revocation list, instances reject unsigned, expired, or older-version indexes, and a documented key rotation procedure exists.
- [ ] **PLD-13** [1.0] Every plugin version passes an automated gate: a valid manifest, declared capabilities that match actual use, no forbidden imports, a license, a clean dependency audit, a passing contract suite, and a rebuild of the bundle from the tagged source in an isolated build with no network and no secrets whose hash must match. **[Research O-3, user-approved: the isolated network-less rebuild-and-hash-compare is post-1.0; the other automated gate checks stay in 1.0.]**
- [ ] **PLD-14** [1.0] A human reviews a plugin on first listing and on any release that adds capabilities, network domains, or significant dependencies, and the reviewed label means a maintainer read the code at that version.
- [ ] **PLD-16** [1.0] The registry serves the bundles its own CI rebuilt from the tagged source, pinned by hash, so authors host nothing and instances download only from the official registry or registries the operator added (D-54).

### Storefront legal scope (LEG)

- [x] **LEG-01** [1.0] The core keeps consent records (timestamp and policy version), order event dates, and the order-change ledger, so region-specific plugins have the data they need.
- [ ] **LEG-02** [1.0] The starter storefront captures consent and terms acceptance at checkout.
- [ ] **LEG-03** [1.0] Region-specific features, such as the EU withdrawal function and VAT display rules, are an optional plugin.
- [ ] **LEG-04** [1.0] The starter storefront targets WCAG 2.2 AA, with automated accessibility checks in CI for browsing, cart, checkout, and login.
- [ ] **LEG-05** [1.0] The documentation states that a manual accessibility audit and legal compliance remain the merchant's responsibility, and lists the known obligations.

### Number series (NUM)

- [x] **NUM-01** [alpha] Number series are named and scoped per store by default, and configurable to per tenant (D-60).
- [x] **NUM-02** [alpha] A number is allocated inside the caller's database transaction, so a rolled-back transaction never consumes a number.
- [x] **NUM-03** [alpha] A series format is configurable with a prefix, the year, a zero-padded counter, and a starting number.
- [x] **NUM-04** [alpha] An issued number is immutable and never reused, and a voided document is recorded, not deleted.
- [x] **NUM-05** [alpha] Each order has a per-store customer-facing number from a series in addition to its internal id, and test-mode orders use a separate series (TST-03).
- [x] **NUM-06** [1.0] Invoice and credit-note generation is an optional plugin that draws numbers from the series, and legal numbering rules remain the merchant's responsibility.

### Storefront API access (API)

- [x] **API-01** [alpha] Each store has a publishable key that identifies the store, carries an allowed-origin list with default deny, and can limit which public routes it may reach (D-61).
- [x] **API-02** [alpha] The store is resolved from the publishable key first, then from the request host.
- [x] **API-03** [alpha] Secret keys are for server-to-server use, act as an api-key actor with RBAC roles, are store-scoped, and can be created, rotated, and revoked.
- [x] **API-04** [alpha] A customer session is an opaque bearer token that the storefront keeps in its own HttpOnly cookie, and the API may set a SameSite cookie directly when the API and storefront share a site.
- [x] **API-05** [1.0] Rate limits apply per key and per IP and are stricter on login, checkout, and password reset routes.

### Exchange rates (CUR)

- [x] **CUR-01** [1.0] Exchange rates come from an exclusive rate-provider slot whose default is a manual, optionally dated rate table, and the core fetches no rates from the network (D-62).
- [x] **CUR-02** [1.0] A variant is sold in a currency only if it has a price in that currency, unless the store enables opt-in price conversion, which is off by default. **[Research O-7, user-approved: opt-in price conversion is post-1.0; at 1.0 a variant is sold only in currencies it has an explicit price in.]**

### Notification templates (NTF)

- [x] **NTF-01** [1.0] Notification templates are owned by the notifications core plugin and stored per store, locale, and event (D-63).
- [x] **NTF-02** [1.0] Templates are rendered by a built-in logic-less renderer that escapes variables by default and allows no scripts.
- [x] **NTF-03** [1.0] Default templates exist for order confirmation, shipping confirmation, password reset, and email verification.
- [x] **NTF-04** [1.0] Templates are editable as text through the admin and API with a preview using sample data (a visual email builder, if wanted, is a plugin).
- [x] **NTF-05** [1.0] Richer template engines are plugins through an exclusive template-engine slot.
- [x] **NTF-06** [1.0] Without a sending plugin, messages are recorded in the outbox, which the admin can view.

### Developer experience and governance (DX)

- [ ] **DX-01** [1.0] The first release ships four required documents: the quickstart and operator guide, the generated API reference, the plugin authoring guide, and the starter storefront tutorial (D-64).
- [ ] **DX-02** [1.0] The API reference is generated from the OpenAPI contract.
- [ ] **DX-03** [1.0] Changes to the SDK, the manifest, and the public API follow an RFC process in the contracts package of the Stallforge monorepo (D-104), with about two weeks of public discussion for breaking changes.
- [ ] **DX-04** [1.0] A changelog follows semantic versioning and includes migration notes, and deprecations are announced in advance.
- [ ] **DX-05** [1.0] A SECURITY file describes vulnerability reporting and a disclosure timeline.
- [ ] **DX-06** [alpha] Lint and format use Biome (oxlint with tsgolint as the fallback); TypeScript 7 is used for type checking, with a TypeScript 6 alias for tools that need the compiler API (for example openapi-typescript). **[NEW, research stack findings]**
- [ ] **DX-07** [1.0] SDK and contract packages (and the CLI) are published from the monorepo release workflow with npm OIDC trusted publishing from GitHub-hosted runners, with provenance and staged publishing. **[Reworded for the monorepo 2026-12-05 by D-104; NEW, research stack findings; refines D-53]**
- [ ] **DX-08** [alpha] The alpha starts invite-only with 1 to 10 named developers (the maintainer is the first), an ALPHA.md, and issue templates, and opens publicly at the registry and plugin directory phase (GSD Phase 7; research label "Phase 4"). **[NEW, user-approved research PC-7; amends D-50]**
- [ ] **DX-09** [alpha] The final project name is decided in Phase 1, before Phase 2 freezes the manifest schema and the SDK specifier, and brand strings are still routed through one module so a late rename stays cheap. (name: Stallforge, trademark check skipped, D-92; the GitHub organization `stallforge` and the npm scope `@stallforge` are both registered and done; the project has no domain, D-98) **[NEW, user-approved research PC-6; refines D-59]**
- [ ] **DX-10** [alpha] Every code repository carries the common rules (`common-*`) and its own project rules (`project-<name>-*`) and a commit-message hook that enforces Conventional Commits, a lowercase summary of at most 72 characters, no plan, phase, task, requirement or decision numbers in git text, and a DCO sign-off; every commit is SSH-signed. (new, user-approved 2026-12-01: engineering conventions, D-91)
- [ ] **DX-11** [alpha] Each repository uses two branches by default: `main` (protected, merged only by the owner through a pull request using a merge commit) and `active-dev` (the AI commits and pushes small signed commits and opens the promotion pull request when asked); releases are plain semver on signed annotated tags with a changelog generated from conventional commits and migration notes. (new, user-approved 2026-12-01: engineering conventions, D-91)
- [ ] **DX-12** [alpha] Testing follows the common testing rule: tests are written first for code with logic and run against real dependencies, with external services replaced only by a recorded fake behind the plugin slot (D-105, no plain mocks), every check fails before the change and passes after it, skipped tests are reported as not run, browser flows are saved Playwright specs, and test data is fake and recorded in an untracked local file. (new, user-approved 2026-12-01: engineering conventions, D-91)
- [ ] **DX-13** [alpha] Every test run streams live, unbuffered, timestamped detail to a per-run log file, labels each resource it creates with `stallforge-test=<run-id>`, registers cleanup at creation (also on failure, timeout, SIGINT and SIGTERM), uses one PostgreSQL 18 server per run with at most 2 concurrent test containers and 4 parallel suites, and ends with a created/removed/remaining summary and a leak check where a leak fails the run; one root sweeper runs as preflight and after (D-105). (new, owner-approved 2026-12-05: testing model, D-105)
- [ ] **DX-14** [alpha] Long testing is split into stages or shards, each with its own live log, timeout, cleanup and leak check; the merge gate and the nightly run are split as in the testing rules; the done gate is the local CI wrapper (actionlint, zizmor, biome check, then act), and a missing tool or Docker is reported NOT RUN, never passed (D-105). (new, owner-approved 2026-12-05: testing model, D-105)

### Backup and restore (BKP)

- [ ] **BKP-01** [1.0] The core provides export and import of a whole instance with a verification step (D-65).
- [ ] **BKP-02** [1.0] The export archive contains streamed per-table data, settings, the installed plugin list and versions, and a manifest of the files in the data directory, and it excludes secrets unless the operator explicitly includes them with a passphrase (STG-06).
- [ ] **BKP-03** [1.0] Scheduling and shipping backups to remote storage is a backup plugin type, and several destinations are allowed.
- [ ] **BKP-04** [1.0] Before a migration or upgrade, the runtime requires either a verified export or the operator's explicit acknowledgement that a platform-level backup exists.
- [ ] **BKP-05** [1.0] The documentation covers platform-level database dumps and volume snapshots for large stores.

### Media (MED)

- [x] **MED-01** [1.0] The core stores original files with metadata (type, size, alt text, optional dimensions) (D-66).
- [x] **MED-02** [1.0] Image variants come from an exclusive media-transform slot or from the storefront framework's image optimization.
- [x] **MED-03** [1.0] The core ships no image processing library.
- [x] **MED-04** [1.0] Uploads allow raster images only by default, the allowed-types list is a setting, and SVG requires an explicit opt-in.
- [x] **MED-05** [1.0] Private files (for example digital goods) are stored separately from public files and served only through signed, expiring URLs. **[NEW, research G-10]**

### Tax (TAX)

- [x] **TAX-01** [alpha] The default tax provider is a manual rate table matched by country, optional region, and tax class, with validity dates and a priority order (D-67).
- [x] **TAX-02** [alpha] When no rule matches, the tax amount is zero.
- [x] **TAX-03** [alpha] Tax class is a core field on products, variants, and shipping methods, defaults to standard, and the list is operator-extendable.
- [x] **TAX-04** [1.0] The tax slot receives the customer and customer group, so tax-exempt customers can be supported by providers. **[NEW, research G-13]**

### Shipping (SHP)

- [x] **SHP-01** [alpha] The default shipping provider supports shipping zones defined by country and region lists (D-68).
- [x] **SHP-02** [alpha] Each zone has options of type flat rate, free above a subtotal threshold, or local pickup at a stock location, each with a delivery estimate and a tax class.
- [x] **SHP-03** [1.0] Variants have optional weight, dimensions, origin country, and customs code fields, and weight and dimensions use the canonical units in PRD-03.
- [x] **SHP-04** [1.0] Weight-based tiers and carrier rates and labels are provided by plugins.

### Customer accounts (CUS)

- [x] **CUS-01** [1.0] Customers can manage a profile and multiple addresses with defaults (D-70).
- [x] **CUS-02** [1.0] Customers can view their order history.
- [x] **CUS-03** [1.0] Customers can reset their password.
- [x] **CUS-04** [1.0] Email verification is a per-store setting that is off by default.
- [x] **CUS-05** [1.0] Guest orders can be claimed by an account only after the email address is verified.
- [x] **CUS-06** [1.0] Customers can export their data and request deletion themselves.
- [x] **CUS-07** [1.0] Customer groups are named groups that the price table and promotions can reference.
- [x] **CUS-08** [alpha] Customers and admin users are separate actor types with separate logins.
- [x] **CUS-09** [alpha] A guest can retrieve their own order through a rate-limited order lookup token, or email plus order number, without an account. **[NEW, research G-4]**

### Catalog baseline (CAT)

- [x] **CAT-01** [alpha] The catalog API filters by category, collection, tag, price range, availability, and option values (D-72).
- [x] **CAT-02** [alpha] The catalog API sorts by price, newest, and title.
- [x] **CAT-03** [1.0] The catalog API provides a basic keyword match over title, handle, and SKU, and the search slot provides facet counts and relevance ranking.
- [x] **CAT-04** [alpha] Collections, tags, and product type are defined entities in the catalog core plugin, in addition to categories (CAT-01, PRM-03, and PRD-07 already refer to them). **[NEW, research G-3]**
- [x] **CAT-05** [1.0] Product descriptions have a defined format (plain text or Markdown), never raw HTML. **[NEW, research G-9]**

### Order lifecycle and payment timing (ORD)

- [x] **ORD-01** [alpha] Orders have separate order, payment, fulfillment, and return state dimensions with the default state sets in D-73.
- [x] **ORD-02** [alpha] Plugins declare added states and allowed transitions in their manifest, and the core validates and logs every transition.
- [x] **ORD-03** [alpha] Payments are recorded as a ledger of authorizations, captures, and refunds.
- [x] **ORD-04** [alpha] An order is created only after the payment provider confirms authorization. **[Clarified by research G-1: see ORD-10 for staff-created pre-payment orders.]**
- [x] **ORD-05** [alpha] An asynchronous payment creates a pending order whose stock reservation lasts longer.
- [x] **ORD-06** [alpha] Capture timing is a per-store setting with automatic capture at placement as the default, plus capture on fulfillment and manual capture.
- [x] **ORD-07** [1.0] Canceling an order releases its reservation and voids or refunds the payment through the provider.
- [x] **ORD-08** [1.0] Each order has a timeline built from its transition log and events (D-84).
- [x] **ORD-09** [1.0] Staff can add internal notes to an order, and notes are audit-logged.
- [x] **ORD-10** [alpha] The Orders core plugin allows a staff-created, pre-payment order with no stock reservation that can be converted to a normal order by a validated transition, even though full draft-order workflows stay a plugin (D-84). **[NEW, research G-1; refines ORD-04]**
- [x] **ORD-11** [1.0] An operator can edit the shipping address and contact details of an unfulfilled order through the order-change ledger, and the edit is audit-logged. **[NEW, research G-2]**

### Fulfillment and refunds (FUL)

- [x] **FUL-01** [1.0] A fulfillment record holds the order lines and quantities, the stock location, the shipping method, the carrier, tracking numbers, shipped and delivered timestamps, and provider data, and supports partial fulfillment (D-74).
- [x] **FUL-02** [1.0] Operators can refund and cancel orders in core through payment actions.
- [x] **FUL-03** [1.0] The customer return workflow is a plugin that uses the order-change ledger, the payment refund method, inventory ledger entries, and the credit-note series.

### Promotions (PRM)

- [x] **PRM-01** [1.0] Built-in promotions support percentage off, fixed amount off, and free shipping, applied as adjustment lines (D-75).
- [x] **PRM-02** [1.0] Promotion conditions are a minimum subtotal, a validity window, a total usage limit, and a per-customer usage limit.
- [x] **PRM-03** [1.0] A promotion can target the whole order, shipping, or selected products, collections, and categories.
- [x] **PRM-04** [1.0] One code applies per cart, and stacking, automatic discounts, and bundle or tiered rules come from plugins.
- [x] **PRM-05** [1.0] Discounts reduce the taxable amount before tax is computed.

### Inventory details (INV)

- [x] **INV-01** [alpha] Variants have manage-inventory and allow-backorder flags (D-76).
- [x] **INV-02** [alpha] Each store has a priority order of stock locations, and a line is fulfilled from the first location with enough stock without splitting by default.
- [x] **INV-03** [1.0] Allocation strategy is an exclusive slot for advanced strategies.
- [x] **INV-04** [alpha] Reservation holds are store settings that default to 15 minutes during checkout and 3 days for pending-payment orders.
- [x] **INV-05** [1.0] The core emits a low-stock event when a variant crosses its threshold.

### Demo data (DMO)

- [ ] **DMO-01** [1.0] A CLI command and an admin button load idempotent, flagged, removable demo data with generated placeholder images (D-77).

### Test mode (TST)

- [x] **TST-01** [1.0] Each store has a test or live mode flag (D-77).
- [ ] **TST-02** [1.0] Payment plugins must use sandbox credentials when the store is in test mode, and a staging instance forces test mode (STG-02).
- [x] **TST-03** [1.0] Test-mode orders are flagged, use a separate number series, and can be purged in one action.

### Webhook events and delivery (WHK)

- [x] **WHK-01** [1.0] Webhook events use an envelope with id, type, time, and data, plus tenant and store ids and the API version (D-78).
- [x] **WHK-02** [1.0] The core event catalog has one JSON Schema per event in the contracts repo, versioned with the API.
- [x] **WHK-03** [1.0] Each event carries a snapshot of the primary entity with allow-listed fields plus its id.
- [x] **WHK-04** [1.0] Deliveries are signed with HMAC-SHA256 over the timestamp and body, and secret rotation keeps the old secret valid for an overlap period.
- [x] **WHK-05** [1.0] Failed deliveries retry with exponential backoff for about 24 hours and then move to a dead-letter state.
- [x] **WHK-06** [1.0] The admin shows a delivery log with replay.
- [x] **WHK-07** [1.0] Endpoints must use HTTPS (localhost is allowed in test mode), and private and internal addresses are blocked by default with an explicit allow-list override.
- [x] **WHK-08** [1.0] Deliveries have a short timeout, and an endpoint that keeps failing is disabled with a notice.
- [x] **WHK-09** [1.0] Ordering is not guaranteed, and every event carries an id and a sequence number.

### Security headers and content security policy (HDR)

- [x] **HDR-01** [alpha] The core sets nosniff, a restrictive referrer policy, and no-store on private routes by default for the API and the admin (D-79).
- [ ] **HDR-02** [1.0] The admin content security policy allows scripts and styles only from its own origin, forbids framing and unsafe-eval, and uses a per-response nonce for the inline import map.
- [x] **HDR-03** [alpha] Cookies are HttpOnly, Secure, and SameSite, with the `__Host-` prefix where possible.
- [ ] **HDR-04** [1.0] Relaxing a default header requires an explicit setting that shows a warning.
- [ ] **HDR-05** [1.0] HSTS and TLS belong to the reverse proxy, and the core sends HSTS only when it knows it is behind HTTPS.
- [ ] **HDR-06** [1.0] Payment plugins declare the script, frame, and connect origins they need in their manifest, and the install screen shows them for approval.
- [ ] **HDR-07** [1.0] The API exposes the declared payment origins so a storefront can build its content security policy.

### Housekeeping and log retention (HKP)

- [x] **HKP-01** [1.0] A built-in housekeeping job in the API process prunes only operational tables (D-80).
- [x] **HKP-02** [1.0] Its changeable defaults are 7 days for processed outbox events and idempotency keys, 30 days after expiry for sessions, 30 days after last activity for anonymous carts, and 30 days for webhook delivery logs and notification outbox messages.
- [x] **HKP-03** [1.0] Reset and verification link bodies in the outbox are redacted after 24 hours.
- [x] **HKP-04** [1.0] Housekeeping never touches orders, customers, or the audit log.
- [x] **HKP-05** [1.0] Application logs go to standard output as structured JSON, and the hosting platform retains them.

### Staging and environments (STG)

- [ ] **STG-01** [1.0] An instance environment flag selects production or staging (D-81).
- [ ] **STG-02** [1.0] In staging, payments are forced into test mode and emails and webhooks go to the outbox only.
- [ ] **STG-03** [1.0] The admin shows a banner in staging.
- [ ] **STG-04** [1.0] A staging copy is created with export and import.
- [ ] **STG-05** [1.0] Import offers an optional sanitize step that replaces customer emails, phones, and addresses with fake values.
- [ ] **STG-06** [1.0] Exports exclude secrets by default, and including them needs an explicit option and a passphrase.

### Product data model additions (PRD)

- [x] **PRD-01** [alpha] Each variant has a requires-shipping flag (D-82).
- [x] **PRD-02** [alpha] Checkout skips the shipping address and shipping method when no line requires shipping.
- [x] **PRD-03** [alpha] Weight is stored in grams and dimensions in millimeters.
- [x] **PRD-04** [1.0] Each store has a display unit system (metric or imperial) used to convert for display.
- [x] **PRD-07** [1.0] When a product or collection handle changes, the old handle is kept per store and the API resolves it to the current handle with a redirect indication.
- [x] **PRD-08** [alpha] Variants have optional minimum, maximum, and increment quantities that the cart and checkout enforce (D-84).

### Admin MFA and sessions (MFA)

- [ ] **MFA-01** [1.0] Admin users can enroll in time-based one-time-code MFA and receive recovery codes (D-83).
- [ ] **MFA-02** [1.0] MFA can be made mandatory per role.
- [ ] **MFA-03** [1.0] MFA is implemented with Node's built-in crypto and adds no dependency.
- [ ] **MFA-04** [1.0] Each user can list and revoke their own sessions.
- [ ] **MFA-05** [1.0] An optional admin IP allow-list can be set.

### Operations (OPS)

- [x] **OPS-01** [1.0] An operator can toggle maintenance mode, which makes the instance read-only through the write gate: reads continue and writes return 503 with Retry-After (D-83).
- [x] **OPS-02** [1.0] A doctor command checks configuration, database connectivity, migration state, plugin compatibility, clock skew, and that the data directory is writable, and exits non-zero on failure.
- [x] **OPS-03** [1.0] The SDK lets plugins register cron-style jobs, and each job runs once per tick across several processes using a database lock.
- [ ] **OPS-04** [1.0] Failed scheduler jobs are retried and logged, and the admin shows each job's last run and status.

### Reference payment plugin (new from research) (PAY)

- [ ] **PAY-01** [alpha] One first-party reference payment plugin (hosted fields or redirect, no card data touches the platform) is built from the plugin template, honors test mode (TST-02), and completes a 3-D Secure test-mode checkout before the alpha. **[NEW, research G-5 / PC-5; widens D-39]**
- [x] **PAY-02** [alpha] The payment slot defines the storefront-side payment session contract (how a storefront starts, completes, and confirms a payment with any payment plugin) before the slot is frozen. **[NEW, research G-6]**
- [x] **PAY-03** [alpha] An order can have several payment records from different providers (multiple tenders) in the payment ledger (ORD-03), so gift card and store-credit plugins remain possible. **[NEW, research G-7]**

### Runtime policy (new from research) (RT)

- [x] **RT-01** [alpha] The container image runs Node 26 LTS with Node 24.15 as the supported floor; Bun is best-effort and unsupported until after 1.0, and the doctor command (OPS-02) reports the Node version and which features it disables. **[NEW, research PC-1 and PC-10; amends D-5]**
- [x] **RT-02** [alpha] The Node minor version is pinned in the image, and CI fails if the `node:sqlite` API changes (it is release-candidate stability). **[NEW, research stack findings]**

## v2 Requirements

Deferred until after 1.0 (D-51, D-55). Tracked but not in the current roadmap. Their data foundations are still built before 1.0.

- **RBC-13** [post-1.0] (after 1.0, unscheduled) Field-level filtering and conditional policies beyond scope are optional, and are added after 1.0 when real demand appears (D-55).
- **MTS-04** [post-1.0] When multi-tenant mode is on (after 1.0), PostgreSQL row-level security is enabled as defense in depth, with forced row-level security for table owners, tenant context set per transaction when a pooler is used, and the tenant id first in composite indexes.
- **MTS-09** [post-1.0] Moving from single to multi mode is supported, and moving from multi back to single is allowed only when exactly one tenant and one store remain (after 1.0).
- **MTS-14** [post-1.0] A tenant can be suspended, exported, and deleted, following its retention policy (after 1.0).
- **MTS-15** [post-1.0] A store's custom domain is verified through a DNS record before it goes live (after 1.0).
- **RET-07** [post-1.0] (after 1.0, for scheduled enforcement) Scheduled age-based enforcement of retention policies for business data is deferred until after 1.0 (D-51), and at 1.0 per-class policy settings, anonymization, export and erasure requests, and the housekeeping job's pruning of operational tables (HKP-01 to HKP-05) work.
- **PLD-15** [post-1.0] Review notes are public and signed, name the reviewer and the version they cover, and the maintainer may invite trusted community reviewers.
- **CUR-03** [post-1.0] When a conversion is used, the rate is snapshotted on the order line, and reporting converts with the same rates.
- **PRD-05** [post-1.0] Operators and plugins can define typed custom fields (string, number, boolean, date, enumeration) on core entities.
- **PRD-06** [post-1.0] Custom fields are namespaced, validated on write, shown in the admin through generated forms, and exposed in the API.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Payment providers other than the one reference plugin, carriers, tax services, search, cloud storage, CDN integrations, Redis/Valkey, auth providers, analytics, subscriptions, GraphQL, CMS, loyalty, reviews, gift cards, wishlist, B2B, return/exchange workflows, region-specific legal features | Community plugins (D-22, D-39, D-41) |
| Unlocking multi-tenant modes 2-4, forced row-level security, tenant provisioning, per-tenant plugin enablement, scheduled business-data retention, translation admin screens, field-level RBAC | After 1.0 (D-51, D-55), listed under v2 |
| Monorepo, Rust API, microservices, remote plugins, paid plugins, built-in themeable storefront, self-service tenant sign-up | Rejected (D-3, D-11, D-18, D-34, D-42, D-44) |
| Executing the build inside GSD | Execution is done in Cursor |
| Copying Medusa Enterprise packages (RBAC, audit log, OIDC SSO) | Proprietary; designed independently (D-19) |
| Time and effort estimates | Deliberately not given |

## Research proposals NOT adopted (recorded, not requirements)

- PC-4 (defer polyrepo split): not adopted; D-11 / D-52 stood at the time (superseded by D-104, 2026-12-05: core is one monorepo). The roadmap added the mitigations (day-one cross-repo CI, workspace checkout, lockstep pre-1.0 releases).
- G-8 (CSV import CLI) and G-14 (customer return flow at 1.0): not adopted; G-14 is an accepted trade-off (returns stay a plugin, D-74).

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| KRN-01 | Phase 3 | Done |
| KRN-02 | Phase 3 | Done |
| KRN-03 | Phase 3 | Done |
| KRN-04 | Phase 3 | Done |
| KRN-05 | Phase 3 | Done |
| KRN-06 | Phase 3 | Done |
| KRN-07 | Phase 4 | Done |
| KRN-08 | Phase 3 | Done |
| KRN-09 | Phase 3 | Done with caveat |
| KRN-10 | Phase 4 | Done |
| KRN-11 | Phase 3 | Done |
| KRN-12 | Phase 4 | Done |
| RBC-01 | Phase 3 | Done |
| RBC-02 | Phase 3 | Done |
| RBC-03 | Phase 3 | Done |
| RBC-04 | Phase 3 | Done |
| RBC-05 | Phase 3 | Done |
| RBC-06 | Phase 6 | Complete |
| RBC-07 | Phase 3 | Done |
| RBC-08 | Phase 3 | Done |
| RBC-09 | Phase 3 | Done |
| RBC-10 | Phase 3 | Done |
| RBC-11 | Phase 3 | Done |
| RBC-12 | Phase 7 | Pending |
| COR-01 | Phase 5 | Complete |
| COR-02 | Phase 5 | Complete |
| COR-03 | Phase 5 | Complete |
| COR-04 | Phase 5 | Complete |
| COR-05 | Phase 5 | Complete |
| COR-06 | Phase 5 | Complete |
| COR-07 | Phase 5 | Complete |
| COR-08 | Phase 5 | Complete |
| COR-09 | Phase 5 | Complete |
| COR-10 | Phase 5 | Complete |
| COR-11 | Phase 5 | Complete |
| COR-12 | Phase 5 | Complete |
| COR-13 | Phase 6 | Complete |
| COR-14 | Phase 5 | Complete |
| COR-15 | Phase 6 | Complete |
| COR-16 | Phase 6 | Complete |
| COR-17 | Phase 5 | Complete |
| COR-18 | Phase 6 | Complete |
| COR-19 | Phase 6 | Complete |
| COR-20 | Phase 7 | Pending |
| COR-21 | Phase 6 | Complete |
| COR-22 | Phase 6 | Complete |
| COR-23 | Phase 6 | Complete |
| COR-24 | Phase 6 | Complete |
| PLG-01 | Phase 3 | Done |
| PLG-02 | Phase 3 | Done |
| PLG-03 | Phase 2 | Done |
| PLG-04 | Phase 3 | Done with caveat |
| PLG-05 | Phase 7 | Pending |
| PLG-06 | Phase 5 | Pending |
| PLG-07 | Phase 3 | Done with caveat |
| PLG-08 | Phase 3 | Done with caveat |
| PLG-09 | Phase 7 | Pending |
| PLG-10 | Phase 7 | Pending |
| PLG-11 | Phase 3 | Done |
| ADM-01 | Phase 7 | Pending |
| ADM-02 | Phase 7 | Pending |
| ADM-03 | Phase 7 | Pending |
| ADM-04 | Phase 7 | Pending |
| ADM-05 | Phase 7 | Pending |
| ADM-06 | Phase 7 | Pending |
| ADM-07 | Phase 7 | Pending |
| ADM-08 | Phase 7 | Pending |
| ADM-09 | Phase 7 | Pending |
| ADM-10 | Phase 7 | Pending |
| ADM-11 | Phase 7 | Pending |
| ADM-12 | Phase 7 | Pending |
| ADM-13 | Phase 7 | Pending |
| ADM-14 | Phase 7 | Pending |
| PRF-01 | Phase 8 | Pending |
| PRF-02 | Phase 8 | Pending |
| PRF-03 | Phase 5 | Complete |
| PRF-04 | Phase 5 | Complete |
| PRF-05 | Phase 4 | Done with caveat |
| PRF-06 | Phase 8 | Pending |
| PRF-07 | Phase 8 | Pending |
| PRF-08 | Phase 6 | Complete |
| PRF-09 | Phase 8 | Pending |
| PRF-10 | Phase 8 | Pending |
| SEC-01 | Phase 3 | Done |
| SEC-02 | Phase 5 | Complete |
| SEC-03 | Phase 5 | Pending |
| SEC-04 | Phase 4 | Done with caveat |
| SEC-05 | Phase 8 | Pending |
| SEC-06 | Phase 3 | Done with caveat |
| SEC-07 | Phase 3 | Done |
| SEC-08 | Phase 8 | Pending |
| SEC-09 | Phase 7 | Pending |
| SEC-10 | Phase 6 | Complete |
| SEC-11 | Phase 3 | Done |
| DEP-01 | Phase 3 | Done with caveat |
| DEP-02 | Phase 3 | Done |
| DEP-03 | Phase 3 | Done |
| DEP-04 | Phase 8 | Pending |
| DEP-05 | Phase 3 | Done |
| DEP-06 | Phase 3 | Done with caveat |
| DEP-07 | Phase 8 | Pending |
| DEP-08 | Phase 3 | Done |
| DEP-09 | Phase 8 | Pending |
| DEP-10 | Phase 3 | Done with caveat |
| DEP-11 | Phase 4 | Done with caveat |
| SYS-01 | Phase 3 | Done |
| SYS-02 | Phase 3 | Done |
| SYS-03 | Phase 3 | Done |
| SYS-04 | Phase 3 | Done |
| SYS-05 | Phase 4 | Done with caveat |
| SYS-06 | Phase 4 | Done with caveat |
| SYS-07 | Phase 4 | Done with caveat |
| SYS-08 | Phase 3 | Done |
| SYS-09 | Phase 4 | Done with caveat |
| SYS-10 | Phase 3 | Done with caveat |
| SYS-11 | Phase 3 | Done with caveat |
| SYS-12 | Phase 3 | Done |
| HOT-01 | Phase 4 | Done |
| HOT-02 | Phase 4 | Done with caveat |
| HOT-03 | Phase 4 | Done with caveat |
| HOT-04 | Phase 7 | Pending |
| HOT-05 | Phase 7 | Pending |
| EXT-01 | Phase 3 | Done |
| EXT-02 | Phase 2 | Done |
| EXT-03 | Phase 3 | Done |
| EXT-04 | Phase 3 | Done with caveat |
| EXT-05 | Phase 7 | Pending |
| EXT-06 | Phase 7 | Pending |
| EXT-07 | Phase 7 | Pending |
| EXT-08 | Phase 7 | Pending |
| EXT-09 | Phase 2 | Done with caveat (19 slots shape pending) |
| EXT-10 | Phase 2 | Done |
| AUT-01 | Phase 3 | Done |
| AUT-02 | Phase 3 | Done |
| AUT-03 | Phase 3 | Done |
| AUT-04 | Phase 3 | Done |
| AUT-05 | Phase 7 | Pending |
| AUT-06 | Phase 7 | Pending |
| DEPB-01 | Phase 3 | Done |
| DEPB-02 | Phase 4 | Done |
| DEPB-03 | Phase 3 | Done |
| DEPB-04 | Phase 1 | Pending |
| TRU-01 | Phase 3 | Done with caveat |
| TRU-02 | Phase 7 | Pending |
| TRU-03 | Phase 3 | Done with caveat |
| TRU-04 | Phase 2 | Done |
| TRU-05 | Phase 5 | Complete |
| TRU-06 | Phase 7 | Pending |
| LAY-01 | Phase 3 | Done with caveat |
| LAY-02 | Phase 3 | Done with caveat |
| LAY-03 | Phase 3 | Done with caveat |
| LAY-04 | Phase 4 | Done with caveat |
| MTS-01 | Phase 4 | Done with caveat |
| MTS-02 | Phase 4 | Done |
| MTS-03 | Phase 4 | Done with caveat |
| MTS-05 | Phase 5 | Complete |
| MTS-06 | Phase 7 | Pending |
| MTS-07 | Phase 3 | Done with caveat |
| MTS-08 | Phase 5 | Complete |
| MTS-10 | Phase 4 | Done with caveat |
| MTS-11 | Phase 4 | Done |
| MTS-12 | Phase 6 | Complete |
| MTS-13 | Phase 6 | Complete |
| CDM-01 | Phase 2 | Done with caveat (money.md checked; spot-check recorded) |
| CDM-02 | Phase 5 | Complete |
| CDM-03 | Phase 5 | Complete |
| CDM-04 | Phase 5 | Complete |
| CDM-05 | Phase 5 | Complete |
| CDM-06 | Phase 5 | Complete |
| CDM-07 | Phase 5 | Complete |
| CDM-08 | Phase 4 | Done with caveat |
| CDM-09 | Phase 4 | Done |
| CDM-10 | Phase 4 | Done with caveat |
| CDM-11 | Phase 4 | Done |
| CDM-12 | Phase 6 | Complete |
| CDM-13 | Phase 5 | Complete |
| CDM-14 | Phase 5 | Complete |
| CDM-15 | Phase 2 | Done |
| RET-01 | Phase 6 | Complete |
| RET-02 | Phase 6 | Complete |
| RET-03 | Phase 6 | Complete |
| RET-04 | Phase 6 | Complete |
| RET-05 | Phase 6 | Complete |
| RET-06 | Phase 6 | Complete |
| UPG-01 | Phase 8 | Pending |
| UPG-02 | Phase 7 | Pending |
| UPG-03 | Phase 8 | Pending |
| UPG-04 | Phase 4 | Done with caveat |
| UPG-05 | Phase 8 | Pending |
| UPG-06 | Phase 4 | Done with caveat |
| PLD-01 | Phase 7 | Pending |
| PLD-02 | Phase 7 | Pending |
| PLD-03 | Phase 7 | Pending |
| PLD-04 | Phase 7 | Pending |
| PLD-05 | Phase 7 | Pending |
| PLD-06 | Phase 7 | Pending |
| PLD-07 | Phase 7 | Pending |
| PLD-08 | Phase 7 | Pending |
| PLD-09 | Phase 7 | Pending |
| PLD-10 | Phase 7 | Pending |
| PLD-11 | Phase 7 | Pending |
| PLD-12 | Phase 7 | Pending |
| PLD-13 | Phase 7 | Pending |
| PLD-14 | Phase 7 | Pending |
| PLD-16 | Phase 7 | Pending |
| LEG-01 | Phase 6 | Complete |
| LEG-02 | Phase 7 | Pending |
| LEG-03 | Phase 8 | Pending |
| LEG-04 | Phase 7 | Pending |
| LEG-05 | Phase 8 | Pending |
| NUM-01 | Phase 4 | Done |
| NUM-02 | Phase 4 | Done |
| NUM-03 | Phase 4 | Done |
| NUM-04 | Phase 4 | Done |
| NUM-05 | Phase 5 | Complete |
| NUM-06 | Phase 6 | Complete |
| API-01 | Phase 5 | Complete |
| API-02 | Phase 5 | Complete |
| API-03 | Phase 5 | Complete |
| API-04 | Phase 5 | Complete |
| API-05 | Phase 5 | Complete |
| CUR-01 | Phase 6 | Complete |
| CUR-02 | Phase 6 | Complete |
| NTF-01 | Phase 6 | Complete |
| NTF-02 | Phase 6 | Complete |
| NTF-03 | Phase 6 | Complete |
| NTF-04 | Phase 6 | Complete |
| NTF-05 | Phase 6 | Complete |
| NTF-06 | Phase 6 | Complete |
| DX-01 | Phase 8 | Pending |
| DX-02 | Phase 7 | Pending |
| DX-03 | Phase 2 | Done |
| DX-04 | Phase 2 | Done |
| DX-05 | Phase 5 | Pending |
| DX-06 | Phase 2 | Done |
| DX-07 | Phase 5 | Pending |
| DX-08 | Phase 5 | Pending |
| DX-09 | Phase 1 | Pending |
| DX-10 | Phase 2 | Done |
| DX-11 | Phase 2 | Done with caveat (main protected on public repos) |
| DX-12 | Phase 2 | Done |
| DX-13 | Phase 2 | Pending |
| DX-14 | Phase 2 | Pending |
| BKP-01 | Phase 8 | Pending |
| BKP-02 | Phase 8 | Pending |
| BKP-03 | Phase 8 | Pending |
| BKP-04 | Phase 8 | Pending |
| BKP-05 | Phase 8 | Pending |
| MED-01 | Phase 6 | Complete |
| MED-02 | Phase 6 | Complete |
| MED-03 | Phase 6 | Complete |
| MED-04 | Phase 5 | Complete |
| MED-05 | Phase 6 | Complete |
| TAX-01 | Phase 5 | Complete |
| TAX-02 | Phase 5 | Complete |
| TAX-03 | Phase 5 | Complete |
| TAX-04 | Phase 6 | Complete |
| SHP-01 | Phase 5 | Complete |
| SHP-02 | Phase 5 | Complete |
| SHP-03 | Phase 6 | Complete |
| SHP-04 | Phase 6 | Complete |
| CUS-01 | Phase 6 | Complete |
| CUS-02 | Phase 6 | Complete |
| CUS-03 | Phase 6 | Complete |
| CUS-04 | Phase 6 | Complete |
| CUS-05 | Phase 6 | Complete |
| CUS-06 | Phase 6 | Complete |
| CUS-07 | Phase 6 | Complete |
| CUS-08 | Phase 5 | Complete |
| CUS-09 | Phase 5 | Complete |
| CAT-01 | Phase 5 | Complete |
| CAT-02 | Phase 5 | Complete |
| CAT-03 | Phase 6 | Complete |
| CAT-04 | Phase 5 | Complete |
| CAT-05 | Phase 6 | Complete |
| ORD-01 | Phase 5 | Complete |
| ORD-02 | Phase 5 | Complete |
| ORD-03 | Phase 5 | Complete |
| ORD-04 | Phase 5 | Complete |
| ORD-05 | Phase 5 | Complete |
| ORD-06 | Phase 5 | Complete |
| ORD-07 | Phase 6 | Complete |
| ORD-08 | Phase 6 | Complete |
| ORD-09 | Phase 6 | Complete |
| ORD-10 | Phase 5 | Complete |
| ORD-11 | Phase 6 | Complete |
| FUL-01 | Phase 6 | Complete |
| FUL-02 | Phase 6 | Complete |
| FUL-03 | Phase 6 | Complete |
| PRM-01 | Phase 6 | Complete |
| PRM-02 | Phase 6 | Complete |
| PRM-03 | Phase 6 | Complete |
| PRM-04 | Phase 6 | Complete |
| PRM-05 | Phase 6 | Complete |
| INV-01 | Phase 5 | Complete |
| INV-02 | Phase 5 | Complete |
| INV-03 | Phase 6 | Complete |
| INV-04 | Phase 5 | Complete |
| INV-05 | Phase 6 | Complete |
| DMO-01 | Phase 8 | Pending |
| TST-01 | Phase 5 | Complete |
| TST-02 | Phase 5 | Pending |
| TST-03 | Phase 5 | Complete |
| WHK-01 | Phase 6 | Complete |
| WHK-02 | Phase 6 | Complete |
| WHK-03 | Phase 6 | Complete |
| WHK-04 | Phase 6 | Complete |
| WHK-05 | Phase 6 | Complete |
| WHK-06 | Phase 6 | Complete |
| WHK-07 | Phase 6 | Complete |
| WHK-08 | Phase 6 | Complete |
| WHK-09 | Phase 6 | Complete |
| HDR-01 | Phase 3 | Done with caveat |
| HDR-02 | Phase 7 | Pending |
| HDR-03 | Phase 3 | Done |
| HDR-04 | Phase 8 | Pending |
| HDR-05 | Phase 8 | Pending |
| HDR-06 | Phase 7 | Pending |
| HDR-07 | Phase 7 | Pending |
| HKP-01 | Phase 6 | Complete |
| HKP-02 | Phase 6 | Complete |
| HKP-03 | Phase 6 | Complete |
| HKP-04 | Phase 6 | Complete |
| HKP-05 | Phase 3 | Done |
| STG-01 | Phase 8 | Pending |
| STG-02 | Phase 8 | Pending |
| STG-03 | Phase 8 | Pending |
| STG-04 | Phase 8 | Pending |
| STG-05 | Phase 8 | Pending |
| STG-06 | Phase 8 | Pending |
| PRD-01 | Phase 5 | Complete |
| PRD-02 | Phase 5 | Complete |
| PRD-03 | Phase 5 | Complete |
| PRD-04 | Phase 6 | Complete |
| PRD-07 | Phase 6 | Complete |
| PRD-08 | Phase 5 | Complete |
| MFA-01 | Phase 7 | Pending |
| MFA-02 | Phase 7 | Pending |
| MFA-03 | Phase 7 | Pending |
| MFA-04 | Phase 7 | Pending |
| MFA-05 | Phase 7 | Pending |
| OPS-01 | Phase 4 | Done |
| OPS-02 | Phase 3 | Done |
| OPS-03 | Phase 4 | Done |
| OPS-04 | Phase 7 | Pending |
| PAY-01 | Phase 5 | Pending |
| PAY-02 | Phase 5 | Complete |
| PAY-03 | Phase 5 | Complete |
| RT-01 | Phase 3 | Done |
| RT-02 | Phase 3 | Done with caveat |

**Coverage:**
- v1 requirements: 350 total (alpha: 165, 1.0: 185)
- v2 (post-1.0): 10 (not mapped, by design)
- Mapped to phases: 350
- Unmapped: 0
- Phase numbers are GSD numbers (1 to 8; GSD reserves 0 as a backlog sentinel). Mapping to the research labels: Phase 1 = 0, Phase 2 = 1, Phase 3 = 2a, Phase 4 = 2b, Phase 5 = 3a (alpha boundary), Phase 6 = 3b, Phase 7 = research Phase 4, Phase 8 = research Phase 5. Text elsewhere in this file that says "Phase 0", "Phase 3a" or "Phase 4" uses the research labels, except DX-08 and DX-09, which cite GSD numbers.

---
*Requirements defined: 2026-11-30*
*Last updated: 2026-12-05 after DX-13 and DX-14 were added (testing model, D-105); earlier: 2026-12-02 after Phase 3 closing records*
