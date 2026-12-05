# Architecture

Purpose: how Commerce OS (placeholder name) is structured: the three layers, slots, the runtime, the plugin SDK, how requests and plugin changes flow, and how the layers map to repositories.

Status: draft, current as of decision D-92

Related documents:
- 00-README.md
- 01-vision-scope-and-principles.md
- 03-core-scope-and-data-model.md
- 04-plugin-system.md
- 05-security-rbac-and-auth.md
- 06-setup-database-and-deployment.md
- 07-tech-stack-and-repositories.md
- 08-roadmap-risks-and-open-items.md
- 09-decision-log.md
- 10-requirements-catalog.md

Conventions: "Decided", "Recommended" and similar words follow the decision log (09-decision-log.md). Numbers marked as guesses or targets are planning figures, not measurements; nothing here has been load tested. Interface names such as `IPaymentProvider` are provisional until the contracts repository defines them.

## 1. Overview

Commerce OS is a headless commerce platform built as a very small kernel, a set of required core plugins, and optional plugins. Everything that can vary (payment, tax, shipping, database, auth, storage, email, CDN, cache, screens) is a typed slot that a plugin fills. The core never names a plugin, and every plugin, including the project's own core plugins, reaches the runtime only through one versioned plugin SDK (D-25, D-30, EXT-01, LAY-03).

One instance is one container. On day one it runs one API process, with background jobs in the same process by default, and no external service other than the PostgreSQL database that the official Postgres plugin connects to after first-run setup (D-7, D-24, PRF-09).

## 2. The three layers

| Layer | What it is | Contents | Can it be removed or replaced? |
|---|---|---|---|
| Kernel | The smallest runtime that can start, be administered, and load plugins | Setup mode and superadmin login; the plugin loader, plugin manager, and feature registry; RBAC scoped by tenant and store; schema-driven settings; the audit log and outbox; the scoped data layer, idempotency keys, and number series; the scheduler for plugin jobs; the migrations runner; the SQLite system store; health, readiness, and metrics endpoints | No (LAY-01) |
| Required core plugins | Official plugins shipped in the image and built on the same SDK as community plugins, so the SDK is proven by the product itself | PostgreSQL database provider; catalog; pricing; inventory with reservations; promotions (basic codes); customers and addresses with guest checkout; cart and checkout pipeline; orders with an order-change ledger; payment, shipping, and tax slots with built-in defaults; notifications with the outbox; files with local-disk storage; regions and stores; translations; signed outbound webhooks; the reference admin; bulk APIs | Not uninstallable while something depends on them. Replaceable only through an exclusive slot, by a plugin that passes that slot's contract suite (LAY-02) |
| Optional plugins | Everything else, built by the community, plus the one nodemailer reference plugin we maintain | Payment providers, carriers, tax services, search, SMTP email, cloud file storage, CDN and edge integrations, extra login methods, audit sinks and telemetry exporters, cache, queue, and lock providers, exchange-rate feeds, template engines, image-variant plugins, backup destinations, invoice generation, subscriptions, B2B, returns and refund workflows, gift cards, wishlist, reviews, region-specific legal features | Yes; installed, attached, detached, and removed by the operator |

Core plugins run in-process, are signed by the project, and use only the public SDK; CI fails if one imports a private runtime API (LAY-03, LAY-04). Required core plugins stay dormant until a commerce-capable database provider is active (SYS-03).

```mermaid
flowchart TB
  subgraph Clients["Clients"]
    SF["Storefront (Next.js starter)"]
    AD["Admin (manifest-driven SPA)"]
    EX["Other API clients"]
  end
  subgraph Instance["One instance: one container, one API process on day one"]
    subgraph Optional["Optional plugins"]
      OP1["Payment providers"]
      OP2["Search"]
      OP3["SMTP email"]
      OP4["CDN and edge"]
      OP5["Your plugin"]
    end
    subgraph Core["Required core plugins (official, same SDK)"]
      C1["Catalog, pricing, inventory, promotions"]
      C2["Customers, cart, checkout pipeline"]
      C3["Orders and order-change ledger"]
      C4["Payment, shipping, tax slots with defaults"]
      C5["Files, translations, webhooks, reference admin"]
      C6["PostgreSQL database provider"]
    end
    SDK{{"Plugin SDK: the only door"}}
    subgraph Kernel["Kernel (cannot be removed)"]
      K1["Setup mode, superadmin login"]
      K2["Plugin loader, manager, feature registry"]
      K3["RBAC, settings, audit log, outbox"]
      K4["Scoped data layer, idempotency, number series"]
      K5["SQLite system store"]
    end
  end
  Clients -->|"REST and OpenAPI"| Instance
  Optional --> SDK
  Core --> SDK
  SDK --> Kernel
```

## 3. Slots, the SDK, and the manifest

**Slots.** A slot is a typed place in the core (a provider interface) that a plugin can fill. Every slot has one of three modes (D-57, EXT-10): exclusive (exactly one active provider, such as the database, the cache, the login provider, the exchange-rate provider, the template engine, the media transform, or the stock allocation strategy), multi (several active providers, one chosen at use, such as payment, shipping, and backup destinations), or fan-out (every installed provider receives everything, such as audit sinks and event subscribers). Extra login methods contribute to the active login provider. Two plugins claiming one exclusive slot is a conflict and fails at activation with a clear message (EXT-03). The kernel ships a built-in default for every slot a store needs to function on install; each default is replaceable by a plugin. 04-plugin-system.md lists the slot types, their provisional contract names, and their defaults.

**The slot-everything rule.** Every core behavior that can vary is a slot from day one. Hook-only extension is not used, because a missing hook forces a core edit. The core contains no plugin names, and CI fails if core imports a plugin package (D-25, EXT-01, PLG-11).

**The SDK is the only door.** A plugin imports only the plugin SDK and never runtime internals; the loader rejects a plugin that does (PLG-02). The SDK is narrow, async-only, serializable, and under strict semantic versioning (EXT-09, TRU-04). It has two transports with identical typing: in-process, for official and reviewed plugins, and an RPC transport for the child-process path used by unreviewed plugins (D-37, D-42).

**The manifest.** Each plugin ships a static manifest that declares the features it provides, the slots it fills (each slot is exclusive, multi, or fan-out), its dependencies, its supported SDK range, its capabilities, settings, policies, screens, actions, events, tables, routes, and license. The runtime can inspect the manifest before running any plugin code (EXT-02). A feature registry lists the features enabled by installed plugins, and the admin and storefront read it to show or hide options (EXT-04). Load order comes from a topological sort of declared dependencies, never priorities (EXT-03).

**Cross-plugin data.** Plugins own namespaced tables of their own and never add columns to core tables; every entity carries a validated, namespaced metadata column, and plugin tables key to entity ids (CDM-11). Reads across plugin boundaries go through declared capabilities and the owning plugin's service API. A dedicated link mechanism between plugins is not specified (see section 12).

## 4. The runtime

The runtime is one Hono process behind a stable fetch handler. It is delivered as one container image; one image can serve every role, selected by a command or flag (DEP-01). On day one there is only the API role, and it also runs background jobs (D-56).

Boot sequence (illustrative, derived from KRN and SYS requirements):
1. Read configuration from environment variables, validated against a documented schema (DEP-02, KRN-04).
2. Open the SQLite system store and read the boot record.
3. If no commerce-capable database provider is active, start in setup mode; otherwise connect the active provider and check that the database generation is not older than the boot record (SYS-09).
4. Load the core plugins, then the installed plugins in dependency order, after validating each manifest and its SDK range (KRN-01, KRN-02).
5. Build the app instance (core routes plus plugin routes) and install it behind the stable fetch handler.
6. Serve, with health and readiness endpoints and graceful shutdown on SIGTERM that finishes in-flight requests, flushes buffers, and releases locks (KRN-09, DEP-03).

Defaults and operating rules:
- **Process model.** One API process on day one so the in-process cache stays consistent (PRF-09). Background jobs run inside the API process on day one. A separate worker process, or several API processes, are supported only once a shared cache plugin exists, or once notification-based cache invalidation is added later (PRF-05, PRF-09, D-56). Every cache entry also has a TTL as a safety net.
- **Cache, queue, lock.** These are provider interfaces. Defaults are a bounded in-process cache and a database-backed queue and locks that use the active database (SQLite in setup mode, PostgreSQL after the switch). The in-memory write buffer holds only low-value data, never money or security data, and is flushed on shutdown (KRN-10, KRN-11).
- **Events.** Domain events go through an outbox written in the same transaction as the state change and delivered in process, behind a queue provider interface so it can be replaced (KRN-07, CDM-09).
- **Scoped data access.** All data access goes through a scoped data layer that injects tenant and store scope; plugins use the same scope through the SDK data API and cannot run unscoped queries (MTS-02, MTS-03, D-36).
- **Compensation.** A small compensation runner, built on transactions and the outbox, is recommended for the few external calls that need undoing, such as payment (D-17, a recommendation not yet confirmed).
- **Persistent state.** PostgreSQL plus one configurable data directory (uploads, plugin bundles, and the SQLite system store file); the hosting platform owns volumes and backups (DEP-05).
- **Configuration.** Environment variables or mounted secret files only; nothing requires editing files inside the image (DEP-02).

## 5. Capability enforcement

Each plugin receives an SDK facade built at load time that contains only the operations its manifest declares. A call outside the declared capabilities does not exist on the facade. For calls made on behalf of a person or key, the runtime also checks the acting actor's RBAC policies and assignment scope (KRN-03, RBC-02).

```mermaid
sequenceDiagram
  participant P as Plugin code
  participant S as SDK facade
  participant R as Runtime
  participant C as Core plugin service
  participant A as Audit log
  P->>S: sdk.orders.list()
  S->>R: is orders:read declared in the manifest?
  R->>R: check the actor's RBAC policy and scope
  alt declared and allowed
    R->>C: list orders with tenant and store scope injected
    C-->>P: orders
  else not declared or not allowed
    R->>A: record the rejected call
    R-->>P: 403 rejected
  end
```

Honest limit: for in-process plugins this protects against mistakes and overreach, not against hostile code, because an in-process plugin shares the process and its privileges. Capability checks must never be described as a sandbox (D-42, TRU-03, R-4, R-17). See section 9 and 04-plugin-system.md for what is done about it.

## 6. Setup mode and the switch to PostgreSQL

A new instance starts in setup mode on the SQLite system store and serves no commerce traffic. In setup mode the only actions are creating the superadmin, signing in, and managing plugins of the database type (SYS-01, SYS-03). The first superadmin is created with a one-time setup token that is printed to the server log at first boot; the setup endpoints exist only while no admin exists and then return 404 permanently, and the "no admin" check and the admin insert are one atomic transaction (SYS-02). Headless installs may supply the admin through environment variables read once.

```mermaid
flowchart LR
  S0["Setup mode on SQLite, setup token printed to the log"] --> S1["Create the superadmin"]
  S1 --> S2["Attach the Postgres plugin (it ships in the image; only database plugins are offered)"]
  S2 --> S3["Connect and test the connection"]
  S3 --> S4["Migrate"]
  S4 --> S5["Commerce active on PostgreSQL, other plugins installable"]
  S4 -. "verification fails: drop the Postgres copy, stay on SQLite" .-> S0
```

The migrate step (SYS-07), with no restart:

```mermaid
flowchart TB
  M1["Run schema migrations on PostgreSQL"] --> M2["Write gate on: reads continue, writes rejected with Retry-After or briefly queued, in-flight work drains with a timeout"]
  M2 --> M3["Copy the system tables in dependency order with explicit type mapping, reset any sequences"]
  M3 --> M4["Verify row counts and per-table checksums"]
  M4 -->|"match"| M5["Swap the provider atomically, write the boot record with the next generation number"]
  M5 --> M6["SQLite becomes read-only except for the boot record, write gate off"]
  M4 -->|"mismatch or any failure"| M7["Drop the PostgreSQL data, keep SQLite, write gate off"]
```

Split-brain protection: the boot record holds the active provider, the connection reference, a monotonically increasing generation number, the state (active, migrating, retired), the migration id, and the source and target checksums, and it is written in the same transaction that flips the state (SYS-08). After the switch the runtime refuses to open any database whose generation is older than the boot record, and if the active database is unreachable at boot it starts in degraded setup mode, warns the admin, and never writes commerce data to SQLite (SYS-09). Only the system tables work on both SQLite and PostgreSQL; commerce modules are PostgreSQL-only (SYS-04, D-6).

Details, security of the setup token and keys, and deployment are in 06-setup-database-and-deployment.md and 05-security-rbac-and-auth.md.

## 7. Request path and load profile

The design relies on most traffic being browsing that never reaches the application. The target of about 2000 concurrent users is a target to validate, not a measurement; the figure of a few hundred requests per second after caching is a planning guess (PRF-01, PRF-06).

```mermaid
flowchart LR
  B["Browser"] -->|"GET product pages"| CDN["CDN or edge cache (CDN plugin), pre-rendered pages"]
  CDN -->|"miss"| API["API process (Hono)"]
  API -->|"read"| RD["In-process cache"]
  RD -->|"miss"| PG[("PostgreSQL")]
  B -->|"POST checkout or account actions"| API
  API -->|"transaction with idempotency key"| PG
  PG -.->|"invalidate after commit"| RD
```

| Cached at the edge | Never cached (always reaches the server) |
|---|---|
| Pre-rendered product and category pages | Checkout |
| Images, CSS, JavaScript | Login and account pages |
| Public API reads that rarely change | Cart changes, payments, admin |

Rules:
- The base is CDN-agnostic. It sends explicit `Cache-Control` headers per route, marks cacheable responses, and emits purge events when cached data changes; a CDN plugin (Cloudflare is the first recommended one) applies purges and edge rules. Checkout, cart, account, and admin responses send `no-store`, and a test asserts it for every non-public route. Cache rules are allow-lists (PRF-08, D-20, R-12).
- Product, category, and region reads come from the in-process cache and are invalidated by the mutation that changes them, after commit (PRF-03).
- File uploads are streamed and never buffered in memory (PRF-04).
- Rate limiting on day one is per process in the base; a CDN plugin can add edge rate limiting and bot protection when installed (SEC-04, PRF-09).
- In the multi-tenant and multi-store modes, cache keys, CDN cache keys, and rate limits include the tenant and store, and the request host resolves to a store (MTS-08).
- A connection pooler in transaction mode is added when several processes run or the database has a low connection cap (PRF-07, D-56). The plain compose reference does not include one; the documentation says when to add one, and the load test decides.

## 8. No-restart activation: the app swap

Hono cannot add routes after it has started serving; its maintainers confirmed this is by design (https://github.com/honojs/hono/issues/3026). So enabling a plugin builds a whole new app instance and swaps a reference behind a stable fetch handler (HOT-01, D-9). This pattern is recommended and still to be proven by spike; the rebuild time with many routes is unmeasured (R-3).

```mermaid
sequenceDiagram
  participant Op as Operator
  participant L as Loader
  participant H as Stable fetch handler
  participant V1 as App v1
  participant V2 as App v2
  Op->>L: enable a plugin
  L->>L: verify the bundle hash and load it from its content-hash path
  L->>V2: build a new app with core routes and plugin routes
  L->>H: gate writes and drain in-flight write work with a timeout
  L->>H: swap the reference to App v2
  H->>V2: new requests go to App v2
  V1-->>H: in-flight reads finish on App v1
  L->>L: drop the App v1 reference, lift the write gate
```

Limits:
- Plugin bundles are prebuilt single-file ESM, hash-verified (and author-signed where a signature is present), loaded from a content-hash path, and never re-imported at the same path; no package manager and no install scripts run on the server (HOT-03).
- ESM modules cannot be unloaded. Upgrading or removing a plugin deactivates it and drops references, but the old code stays in memory until a restart. The admin shows "restart recommended" past a threshold of loaded versions. Plugins running as child processes are respawned instead (HOT-04, R-15).
- Writes are gated and drained before a swap; reads that are already in flight finish on the old instance (HOT-01, HOT-02). Background jobs and timers must be covered by the drain.

## 9. Trust tiers at a glance

No option found in the research gives both strong isolation and full npm compatibility. Plugins never run on a separate server (D-42, TRU-03).

| Tier | Who | Where it runs | Notes |
|---|---|---|---|
| 0 | Official and reviewed plugins, and all core plugins | In-process behind the SDK interface | A CI scan rejects imports of file, network, and child-process modules in plugin bundles unless the manifest allows them (TRU-01) |
| 1 | Unreviewed plugins, allowed only when the "allow unreviewed plugins" instance setting is on (off by default) | One child process each inside the same container, with a scrubbed environment, runtime permission flags, brokered network access limited to approved domains, and brokered coarse data operations | A guardrail, not a sandbox, inside one non-root container (TRU-02, PLD-08, R-17) |
| Later (optional) | Tiny logic-only hooks | WebAssembly sandbox | Not planned for 1.0 |

The database provider is always official and in-process. Sensitive plugins (payments, customer data) run in-process only if official or reviewed; no community payment plugin receives the reviewed label until the maintainers have reviewed it (D-38). The real protections are review, signing, capability approval, the off-by-default instance setting, and the operator's own choice. See 04-plugin-system.md and 05-security-rbac-and-auth.md.

## 10. Multi-tenant and multi-store in the architecture

A switch selects one of four modes (one or many tenants, times one or many stores). A default tenant and a default store always exist, and mandatory tenant and store scope columns are on every commerce and plugin table from day one (D-31, MTS-01, MTS-02). Unlocking the modes beyond one tenant and one store is deferred until after 1.0, and until then the core test suite runs in CI with two tenants to keep the plumbing honest (D-51, D-55, MTS-10). Row-level security in PostgreSQL is defense in depth behind the scoped data layer, not a substitute for it (MTS-04). Only the platform operator installs plugin code; tenants enable and configure from the installed list (MTS-06). The data-model rules are in 03-core-scope-and-data-model.md.

## 11. How the layers map to repositories

Stallforge core is one monorepo (D-104, supersedes the polyrepo of D-11, D-52, D-90, D-97): `packages/` (contracts, plugin-sdk, runtime, cli), `plugins/` (database-postgres and later core plugins), `templates/plugin-template`, and shared root config. Community plugins live in their own repositories, created from the template. In the table below, read "repository" as "workspace folder" for everything that is part of core; the layer split and dependency direction are unchanged.

| Layer or piece | Repository |
|---|---|
| Specs and shared types | contracts (OpenAPI, event schemas, plugin manifest JSON Schema, generated types) |
| The only door | plugin-sdk |
| Kernel | runtime (only the kernel; core plugins are not in it) |
| Required core plugins | one repository each, created from the plugin template (for example core-plugin-catalog, core-plugin-pricing, core-plugin-inventory, core-plugin-orders) |
| Contributor tooling | plugin-testkit, cli, plugin-template |
| Plugin directory | registry (a signed index) |
| Admin and storefront | admin, sdk (storefront client), storefront-starter |
| Operations | infra (compose recipes, load tests, nightly job), dev-config |
| Optional plugins | one repository per plugin, built from the template |

```mermaid
flowchart BT
  contracts["contracts"]
  psdk["plugin-sdk"] --> contracts
  runtime["runtime (kernel)"] --> contracts
  runtime -->|"implements the host side"| psdk
  coreplugin["core plugin (official, one repository each)"] --> psdk
  coreplugin --> testkit
  coreplugin -.->|"created from"| template
  client["sdk (storefront client)"] --> contracts
  admin["admin"] --> client
  starter["storefront-starter"] --> client
  testkit["plugin-testkit"] --> psdk
  cli["cli"] --> testkit
  cli --> runtime
  template["plugin-template"] --> testkit
  plugin["plugin (official or community)"] --> psdk
  plugin --> testkit
  plugin -.->|"created from"| template
  registry["registry"] -.->|"lists"| plugin
```

A plugin never depends on the runtime. That is what lets runtime releases ship without breaking plugins. 07-tech-stack-and-repositories.md has the monorepo layout (the old polyrepo table there is history, superseded by D-104).

## 12. Not yet specified or provisional

- **Cross-plugin links.** A formal mechanism for declaring relationships between plugins' data is not specified; section 3 describes the rule in force (namespaced tables keyed by entity id, reads through capabilities and service APIs).
- **SDK surface.** The SDK surface is v1 and to be refined in the contracts phase; interface names are provisional.
- **Unproven assumptions.** App swap, no-restart enabling, drain-and-swap under load, the SQLite-to-PostgreSQL cutover, plugin-host messaging speed, Node permission flags, shared React for plugin UI, tenant scoping, atomic stock reservation, and the plugin install flow are all to be proven by the eleven spikes listed in 08-roadmap-risks-and-open-items.md.
