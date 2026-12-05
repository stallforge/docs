# Vision, scope, and principles

Purpose: what the project is, who it is for, what is in and out of scope, the principles that every design choice follows, and the shared vocabulary.

Status: draft, current as of decision D-92

Related documents: 00-README.md, 02-architecture.md, 03-core-scope-and-data-model.md, 04-plugin-system.md, 09-decision-log.md, 10-requirements-catalog.md

## 1. Summary

Commerce OS is an open-source headless commerce platform rebuilt from scratch. The maintainers build a small kernel, a set of required core plugins that make a store work on install, and the tooling that lets the community build everything else as plugins. Contributors never edit, patch, or test base code: a plugin author works in their own repository, from a template, against a versioned SDK.

The project learns from Medusa (https://github.com/medusajs/medusa), whose module isolation, workflows with compensation, and provider pattern are good ideas worth borrowing, and whose monorepo structure, opt-in permissions, and application-source customization model are what this project deliberately avoids. No Medusa code is reused beyond what its MIT license allows, and RBAC, audit, and SSO are designed independently (D-19).

## 2. Goals

1. Fast, lightweight, smooth, with little and clean code.
2. Low server load with many concurrent users. The target is about 2000 concurrent users on a small deployment; this is a target and a guess until a load test measures it.
3. No loopholes in the design: deny by default, validated input at every boundary, and honest limits where perfect protection is impossible.
4. No hardcoded integrations. Everything variable is declared in data (a plugin manifest), not in code.
5. A manifest-driven admin where plugins add settings pages and screens without a rebuild.
6. Built-in RBAC, on by default, where a superuser creates several kinds of actors with granular permissions.
7. A single Stallforge monorepo for core (D-104), with community plugins in their own repositories. (Superseded by D-104 (2026-12-05): the earlier wording was a hand-built polyrepo, not a monorepo, so each repository has one job and its own history.)
8. Easy contribution: a plugin author needs one small repository, a template, and a test harness.
9. Plug-and-play plugins: a directory to browse, one-click install, attach, and detach, inside the project and never on a separate server.
10. Flexible tenancy: one tenant or many, one store or many, selected by a switch.

## 3. Audience

Developers first (D-34). The platform is API-first. It ships one documented Next.js starter storefront as a worked example, a minimal but complete reference admin, and no built-in themeable storefront or hosted login page. A merchant-friendly experience can be built on top by plugins.

## 4. Scope

### In scope (maintained by the project)

- The kernel (cannot be removed).
- The required core plugins: official, shipped in the image, built on the same SDK as community plugins, and each in its own repository created from the plugin template (D-52).
- Contributor tooling: the plugin SDK, an in-memory test harness with contract suites, a CLI, plugin templates per type, and the signed plugin registry.
- The manifest-driven admin shell and a reference admin.
- A generated typed client SDK for storefronts.
- A documented starter storefront (Next.js).
- Deployment recipes and load tests.
- The official plugins the maintainer keeps: the core plugins, the PostgreSQL database plugin, and one reference email plugin (SMTP through nodemailer) that proves the template (D-39).

### Out of scope (community plugins)

Payment providers, carriers, tax services, search, cloud file storage (S3, R2), image-variant processing, automatic exchange-rate feeds, invoice and credit-note generation, richer email template engines, backup scheduling and remote destinations, email sending beyond the reference plugin, audit and telemetry exporters (Grafana, Datadog), cache, queue and lock providers (Redis or Valkey), CDN and edge integrations (Cloudflare first), extra authentication methods and auth providers, analytics, subscriptions, GraphQL, CMS, loyalty, reviews, return, refund and exchange workflows, gift cards, wishlist, advanced promotion rules, advanced multi-warehouse allocation, B2B features, region-specific legal features (for example the EU withdrawal function), and self-service tenant sign-up.

## 5. The three layers at a glance

| Layer | What it holds | Who builds it |
|---|---|---|
| Kernel (cannot be removed) | Setup mode and the SQLite system store, superadmin login, plugin loader and manager, feature registry, RBAC scoped by tenant and store, settings, audit log and outbox, a data layer that enforces tenant and store scoping, idempotency keys, number series, a scheduler for plugin jobs, admin MFA, and shared primitives (money, ids, timestamps, namespaced metadata, translation keys) | Maintainer |
| Required core plugins (official, signed, in-process) | PostgreSQL database; catalog; pricing as a price table; inventory as a ledger with reservations; promotions with basic codes; customers and addresses with guest checkout; cart and a checkout pipeline whose steps are a slot; orders with separate state dimensions and an order-change ledger; payment, shipping, and tax slots with built-in defaults (manual payment, manual shipping zones, a manual tax rate table); notifications with an outbox and templates; files with local-disk storage; regions and stores; translations; signed outbound webhooks; a reference admin; bulk APIs | Maintainer |
| Optional plugins | Everything in the out-of-scope list | Community |

The required core plugins that deliver commerce stay dormant until a commerce-capable database provider (the PostgreSQL plugin) is active. Core plugins can be replaced only through an exclusive slot by a plugin that passes that slot's contract suite.

## 6. Guiding principles

1. **Slots for everything.** Every core behavior that can vary is a typed slot (a provider interface). The core contains no plugin names, and CI fails if core imports a plugin package (D-25).
2. **Complete data model and slots on day one; features start thin.** Retrofitting a data model is what hurts; a rich feature added later as a plugin is cheap (D-40).
3. **Deny by default.** Every route declares a policy, and a route without one returns 403 for everyone except the superuser (D-13).
4. **Authentication is pluggable; authorization is not.** A plugin decides who you are; the platform decides what you can do (D-8).
5. **Plugins never run on a separate server.** Official and reviewed plugins run in-process; unreviewed plugins need an explicit instance setting and run in a child process inside the same container. This is a guardrail, not a sandbox, and the documents never claim otherwise (D-42).
6. **Plug and play.** A signed directory, one-click install with capability approval, attach and detach with data kept by default, and no restart to enable a plugin (D-43, D-9).
7. **A dependency budget.** The core runtime dependency list is short and fixed (Hono, Ajv, and the OpenTelemetry API); everything else comes from Node built-ins or is a plugin (D-28, D-58).
8. **Deployment-neutral.** One container image, configured by environment variables, working behind any reverse proxy, with no dependency on a specific cloud, orchestrator, or hosting platform (D-23).
9. **Monorepo for core.** Packages and plugins are workspace folders with one job each and a fixed dependency direction (D-104). Superseded by D-104 (2026-12-05): the earlier principle was one repository per job (D-11).
10. **Nothing is silently broken.** After a core upgrade, plugins with an incompatible SDK range are disabled with a visible warning (D-33).
11. **Money and state are never held only in memory.** Money, orders, and security data are written in database transactions; memory buffers hold only low-value data.
12. **Independent design for RBAC, audit, and SSO.** Nothing is copied from Medusa's proprietary packages (D-19).
13. **Honesty about limits.** Targets are guesses, no time or effort estimates are given, research is marked by how well it was verified, and legal notes are not legal advice.

## 7. Non-goals

- No monorepo and no scaffolder-generated project structure.
- No Rust for the main API (D-3).
- No microservices: the monorepo is a source-control choice, and the runtime and plugins load into one process.
- No dependency on a specific cloud, hosting platform, or orchestrator in the base (D-23).
- No remote plugins: plugins never run on a separate server (D-42).
- No in-process unloading of plugin code: enabling a plugin needs no restart, but upgrades and removals leave the old code in memory until a restart, or until an out-of-process plugin is respawned (HOT-04).
- No paid plugins or monetization at first: the project is purely open source (D-18, D-35).
- No built-in themeable storefront or hosted login page (D-34).
- No self-service tenant sign-up in the core (D-44).

## 8. Glossary

| Term | Meaning |
|---|---|
| Actor | Any authenticated principal: a user, team, API key, or partner account. |
| App swap | Building a new application instance with the changed routes and replacing the old one atomically behind a stable handler, so plugins can be enabled without a restart. |
| Boot record | The small record in the system store that says which database is active, its generation number, and the migration state. |
| Bundle | The prebuilt single-file ESM file, with its dependencies inlined, in which a plugin ships. It is loaded from a content-hash path and is never installed through a package manager on the server. |
| Capability | A permission a plugin declares so it can call a given SDK operation. The operator approves it at install. |
| Contract suite | The tests every plugin of a given type must pass to be considered compatible. |
| Core plugin | An official, required plugin shipped in the image and built on the same SDK as community plugins. |
| Feature registry | The runtime's list of features enabled by installed plugins, read by the admin and storefront. |
| Idempotency key | A client-supplied key that makes a mutating request safe to retry; a repeated key returns the stored first response. |
| Kernel | The small set of runtime services that cannot be removed: setup mode, plugin loader, RBAC, settings, audit and outbox, the scoped data layer. |
| Manifest | The static file (`plugin.json`) in which a plugin declares its features, slots, dependencies, SDK range, settings, screens, policies, and actions. |
| Name gate | The checkpoint before the first public repository or GitHub organization is created, where the final project name is decided (D-59). Done: the GitHub organization `stallforge` and the npm scope `@stallforge` are registered; there is no domain (D-98). |
| Number series | A named, gapless, never-reused sequence of numbers allocated inside the caller's database transaction, used for order numbers, invoices, credit notes, and return numbers (D-60). |
| Operator | The person or team that runs an instance and installs plugins. In the multi-tenant modes the platform operator sits above tenants and is the only one who installs plugin code. |
| Optional plugin | Any plugin that is not a required core plugin; built by the community. |
| Order-change ledger | The versioned record of edits, returns, and refunds applied to an order. |
| Outbox | A table written in the same transaction as a state change so that events are delivered reliably after commit. |
| Plugin directory | The admin screen that lists plugins from registries and installs them with one click. |
| Policy | A permission of the form `resource:operation`, for example `product:read`. |
| Publishable key | A non-secret key that identifies a store, carries an allowed-origin list, and is used by a storefront to call the public API (D-61). |
| Reference admin | The minimal but complete admin screens that ship with the core: products, inventory, orders, customers, settings, roles, plugins, and the audit log. |
| Registry | A signed index of published plugins that instances fetch to show the plugin directory. Operators may add their own registries. |
| Reservation | A time-limited claim on stock made during checkout. |
| Reviewed label | A mark in the signed registry index meaning a maintainer read the plugin's code at that version. It is not a guarantee. |
| Scheduler | The kernel primitive that lets plugins register cron-style jobs; each job runs once per tick across several processes using a database lock (D-83). |
| Screen | A declarative JSON tree of allow-listed components that renders a page such as a login page; stored with draft and published versions. |
| Setup mode | The state before a commerce-capable database plugin is connected; only setup and plugin management are available and commerce is dormant. |
| Setup token | A one-time token printed to the server log at first boot and required to create the first superadmin. |
| Slot | A typed place in the core (a provider interface) that a plugin can fill. Each slot has a mode: exclusive (one active provider), multi (several active, chosen at use), or fan-out (every installed provider receives everything) (D-57). |
| Store | A storefront with its own domain, currency, and shipping, payment, and tax settings, selling products from its tenant's catalog. |
| Superadmin | The first administrator account, created in setup mode with the setup token. It holds the superuser role. |
| Superuser | The immutable role holding every permission (`*:*`). |
| System store | The built-in SQLite database used in setup mode for the superadmin, sessions, roles, settings, plugin state, audit entries, and the boot record. |
| Tenant | An organization that owns users, billing information, and data. |
| Trust tier | The way a plugin runs: official and reviewed plugins in-process, unreviewed plugins in a child process (only when the instance setting allows it). |
| Unreviewed plugin | A plugin without the reviewed label; installable only when the operator turns on an instance setting that is off by default. |
| Write gate | A short pause on writes (reads continue) used while the database is switched or the app is swapped. |
