# Setup, database switch and deployment

Purpose: describes how an instance starts (setup mode), how it moves from SQLite to PostgreSQL without a restart, how plugins activate live, how the project deploys anywhere containers run, and how it is meant to scale.

Status: draft, current as of decision D-92

Related documents:
- 00-README.md
- 01-vision-scope-and-principles.md
- 02-architecture.md
- 03-core-scope-and-data-model.md
- 04-plugin-system.md
- 05-security-rbac-and-auth.md
- 07-tech-stack-and-repositories.md
- 08-roadmap-risks-and-open-items.md
- 09-decision-log.md
- 10-requirements-catalog.md
- research/extensibility-patterns-and-hot-loading.md
- research/isolation-setup-and-database-switch.md

Everything numeric about performance is a target or a guess. Nothing has been load tested or benchmarked. Items marked [unverified] come from general knowledge or an unconfirmed source, and several are settled only by the spikes listed in 08-roadmap-risks-and-open-items.md.

## 1. Runtime states

| State | What runs | Commerce traffic |
|---|---|---|
| Setup mode | Kernel and the SQLite system store; no commerce database | None |
| Degraded setup mode | The same, entered when the active database is unreachable at boot | None; an admin warning is shown (SYS-09) |
| Active | Kernel, the PostgreSQL provider, required core plugins and attached plugins | Normal |
| Maintenance mode | The same as active, made read-only by an operator through the write gate (section 12.5) | Reads continue; writes return 503 with Retry-After (OPS-01) |

## 2. First-run flow (D-24, SYS-01 to SYS-11)

```mermaid
flowchart LR
  A["Setup mode: SQLite"] --> B["Create superadmin with setup token"]
  B --> C["Attach Postgres plugin"]
  C --> D["Connect and test"]
  D --> E["Migrate and swap"]
  E --> F["Commerce active on Postgres"]
  E -.->|"verification fails"| A
```

1. **Start.** One compose command starts setup mode and prints the setup token and URL in the logs (DEP-10). Commerce modules and all non-database plugins stay dormant (SYS-03).
2. **Create the superadmin.** The one-time setup token is required. Setup endpoints exist only while no admin exists, then return 404 permanently. The "no admin" check and the insert are one atomic transaction. Headless installs may supply the admin through environment variables, read once (SYS-02; see 05-security-rbac-and-auth.md section 5).
3. **Attach the Postgres plugin.** In setup mode the plugin manager offers only database plugins (SYS-01). The PostgreSQL plugin is an official required core plugin shipped in the image; the operator attaches it from the manager and nothing is downloaded.
4. **Connect.** The plugin's settings page collects connection details and offers a test-connection action that checks reachability, permissions, TLS, and that the target database is empty (SYS-06).
5. **Migrate and swap.** One click runs the procedure in section 5. No restart is needed.
6. **Commerce activates.** Commerce features switch on, and other plugins become installable. The admin home shows a setup checklist, which offers loading the demo data of section 12.2.

Only the superadmin, or a role holding the explicit permission, can install plugins or run the migration. The install screen shows the requested capabilities and requires approval (SYS-11).

## 3. System store (SYS-04)

The built-in SQLite database holds:

- the superadmin, sessions, roles and policies;
- settings and encrypted secrets;
- plugin registry state;
- audit entries;
- the boot record (section 6).

Only these system tables support both SQLite and PostgreSQL (D-6). Commerce modules are PostgreSQL-only. System tables use raw SQL through a thin adapter, with portable SQL only (no dialect-specific upserts or JSON operators) and one contract test suite run against both engines. Commerce and plugin data go through the SDK data API, which injects tenant and store scope (D-36). The adapter's choice between raw SQL and Kysely is closed for now: raw SQL, revisited only if the helper grows large. Kysely is not on the core dependency allow-list (D-58), and the PostgreSQL driver lives inside the Postgres plugin, not in the core.

SQLite comes from the runtime's built-in module where available. Node's built-in SQLite module is a release candidate (no flag since Node 22.13), and Node 22 may print a warning; Bun's is stable [verified in the Node documentation]. The supported runtime is Node 26 LTS with Node 24.15 as the floor (D-5, D-85), and the Node minor is pinned. A fallback package for older Node versions is a native addon and would conflict with the no-install-scripts rule.

## 4. Database provider interface (SYS-05)

A provider implements connections, transactions, migrations, and queue and lock primitives. Two providers exist: the built-in SQLite provider and the official PostgreSQL plugin. All providers pass one contract test suite. Cache, queue and lock are themselves provider interfaces with defaults that use whichever database provider is active (KRN-10): a database-backed queue and locks (SQLite in setup mode, PostgreSQL after the switch) and an in-process cache.

## 5. Migrate-and-swap (SYS-07, SYS-08, R-16)

The set of tables copied is small, because commerce data does not exist in SQLite yet.

1. **Schema.** Run the schema migrations on PostgreSQL first, so the application creates the schema and only data is loaded.
2. **Write gate.** Reads continue. Writes are rejected with Retry-After or briefly queued. The same gate serves operator-toggled maintenance mode (section 12.5, OPS-01).
3. **Drain.** Wait for in-flight transactions, background jobs and timers to finish, with a timeout (HOT-02).
4. **Copy.** Copy system tables in dependency order using the application's own code with explicit type mapping. Do not use a generic converter.
5. **Verify.** Verify row counts and per-table checksums over canonically serialized rows.
6. **Identifiers.** Identifiers are non-sequential ids (ULIDs), so no sequence reset is needed (SYS-12). If any sequence exists, reset it after import. (Community migration reports show duplicate-key errors when sequences are not reset [verified in forum threads].)
7. **Swap.** Swap the provider reference atomically, write the boot record with the next generation number in the same transaction that flips the state (section 5.2), and lift the gate. Sessions are copied too, so the superadmin stays logged in.
8. **Rollback.** Any failure drops the PostgreSQL data, keeps SQLite, and lifts the gate.

A dry run is available. The write gate is brief by design; its length is unmeasured [unverified], and the cutover is one of the spikes.

### 5.1 Type rules (SYS-12, CDM-01, CDM-10)

- Money: integer minor units with a currency code.
- Timestamps: UTC, `timestamptz` on PostgreSQL, normalized in code.
- JSON: `jsonb` on PostgreSQL.
- Booleans: cast explicitly from SQLite 0 and 1 (a generic converter was reported to create some boolean columns as integers [verified in a forum thread]).
- Email uniqueness is case-insensitive (`citext` or a lower-cased unique index), because collations can differ.

### 5.2 Boot record and split-brain prevention (SYS-08, SYS-09)

A boot record in the system store holds:

- the active provider;
- the connection reference;
- a monotonically increasing generation number;
- the state (`active`, `migrating`, `retired`);
- the migration id;
- source and target checksums.

It is written in the same transaction that flips the state.

After the swap, the SQLite file is read-only (for example with `PRAGMA query_only`) except for the boot record. On boot, the runtime refuses any database whose generation is older than the record. If the active database is unreachable at boot, the runtime starts in degraded setup mode and warns the admin. It never writes commerce data to SQLite.

## 6. Hot activation (HOT-01 to HOT-05, D-9)

Enabling a plugin needs no restart.

- **App swap.** Hono cannot add routes after it starts serving; the router compiles on the first request and adding a route afterwards throws, which the maintainers have confirmed is by design [verified: Hono documentation and an issue]. The runtime therefore keeps a stable fetch handler. On any plugin change it builds a new app with core and plugin routes and swaps the reference atomically. In-flight requests finish on the old app (HOT-01). Rebuild time with many routes is unmeasured [unverified; spike].
- **Bundles.** Plugin bundles are prebuilt single-file ESM, hash-verified (and signed) before being written to the data directory, and loaded from a content-hash path (for example `plugins/<name>/<sha256>.mjs`). A path is never re-imported (HOT-03). No package manager and no install scripts run on the server.
- **Unloading.** ESM modules cannot be unloaded; replaced code stays resident [verified in several write-ups]. Upgrade and removal deactivate the plugin and drop references, and the old code stays in memory (HOT-04). The admin counts loaded versions and shows "restart recommended" past a threshold. Memory growth per loaded version on Node is unmeasured [unverified; spike]. Out-of-process (tier 1) plugins are respawned instead.
- **Plugin UI.** The admin loads plugin UI as ESM from same-origin content-hash URLs, with React shared through a static import map (it cannot be added after load) and a strict content security policy (HOT-05).

## 7. Deployment neutrality (D-23, DEP)

The base depends on no specific cloud, hosting platform or orchestrator.

| Requirement | Summary |
|---|---|
| DEP-01 | One standard container image built from a plain Dockerfile; one image can serve every role, selected by a command or flag: the API, which also runs background jobs on day one, and a separate worker once a shared cache plugin exists (D-56) |
| DEP-02 | All configuration from environment variables or mounted secret files, with a documented schema validated at startup; nothing requires editing files inside the image |
| DEP-03 | Liveness and readiness endpoints; graceful shutdown on SIGTERM that finishes in-flight requests, flushes buffers and releases locks |
| DEP-04 | Works behind any reverse proxy: the public base URL is configurable, and forwarded address and protocol headers are honored only when the proxy is configured as trusted |
| DEP-05 | Persistent state lives only in the active database (SQLite in setup mode, PostgreSQL afterward) and one configurable data directory. The data directory holds the SQLite system store and boot record, uploads, plugin bundles and, unless the master key is supplied through the environment, the master key file. The hosting platform owns volumes and backups |
| DEP-06 | A plain compose file runs the whole stack; nothing requires Kubernetes, a specific cloud or a vendor SDK |
| DEP-07 | Migrations run as an explicit command, and optionally on boot behind a flag, so any deployment tool can run them as a pre-deploy step |
| DEP-08 | Runs as a non-root user, with a read-only root filesystem where possible; logs go to standard output as structured lines |
| DEP-09 | The reference deployment is a plain Docker Compose file with the app container and a Postgres container, with an option to point at a separate Postgres host; the load test runs against it |
| DEP-10 | The quickstart is one compose command that starts setup mode and prints the setup token and URL in the logs |

The reference deployment and quickstart (D-47) are examples and a defined environment for the load test, not a required platform. Plugins never run on a separate server (D-42).

## 8. Upgrades (D-33, D-45, UPG)

- A self-hosted instance upgrades by pulling a new image. Migrations run on start with expand-and-contract steps and lock timeouts, and only after the backup gate is satisfied: a verified export or the operator's acknowledgement of a platform-level backup (UPG-01, BKP-04; see section 12).
- Plugins whose declared SDK range is incompatible with the new version are disabled automatically, with a visible warning in the admin. They are never silently broken (UPG-02, R-24).
- From SDK 1.0, the SDK has no breaking changes in minor versions. Before 1.0 it may change with a changelog and migration notes. Deprecations last at least one major version, and a compatibility test kit is published (UPG-03).
- The current and previous SDK major are both supported for 12 months after a new major ships, using a thin compatibility layer for mechanical differences. A new major ships at most once a year (UPG-05).
- The operator can roll back to the previous image when the backup taken before migration is restored (UPG-04).

## 9. Caching and the CDN plugin type (D-20, PRF-02, PRF-03, PRF-08)

The base is CDN-agnostic. It sends explicit `Cache-Control` headers per route, marks cacheable responses and emits purge events when cached data changes. A CDN plugin (Cloudflare is the first recommended one; a free plan existed at last check, so verify current terms) applies purges and edge rules, and can add edge rate limiting and bot protection.

| Cacheable at the edge | Never cached (always reaches the server) |
|---|---|
| Pre-rendered product and category pages | Checkout, cart, account and admin |
| Images, CSS, JavaScript | Login |
| Public API reads that rarely change | Payments |

Rules:
- Private responses send `no-store`, and a test asserts it for every non-public route (R-12). Cache rules are allow-lists, so a new route is not cached until someone chooses to cache it.
- A product change emits a purge event, and the CDN plugin purges the affected URLs.
- Product, category and region reads use the in-process cache (through the cache provider), with invalidation by the mutation that changes the data, after commit.
- Cached values never include data that differs by actor unless the actor is part of the key. Cache keys, CDN cache keys and rate limits include the tenant and store from 1.0, even though only one tenant and store exist until the modes unlock after 1.0 (MTS-08, D-55).
- Uploaded images live on local disk on day one and are cached at the edge; cloud object storage arrives later as a plugin.

## 10. Day-one simplifications (D-7, D-21, D-22, KRN-10, KRN-11)

Redis is not required on day one. Cache, queue and lock are provider interfaces, so adding Redis or Valkey later is a plugin, not a rewrite. If a Redis plugin is built, verify its current license terms first; Redis changed its license in 2024 and Valkey is a permissively licensed alternative to evaluate [unverified].

| Area | Day one | Tradeoff | Later |
|---|---|---|---|
| Cache | In-process, with a memory cap and TTL | Each process has its own copy, so several processes can disagree | Shared cache plugin, or invalidation through database notifications |
| Queue and events | Database outbox and a database-backed queue | Lower throughput than a dedicated queue | Queue provider plugin |
| Locks | Database locks | Tied to the database | Lock provider plugin |
| Rate limits | Per process, plus edge limits from a CDN plugin when installed | Per-process limits are not global | Shared limiter through a cache plugin |
| Write buffer | In-memory batching of low-value writes, flushed on shutdown | Lost if the process crashes | Never used for money or security data |
| Images | Local disk, streamed uploads | Needs backups; tied to one disk | Cloud storage plugin |
| Email | Outbox table records messages | Nothing is sent until an email plugin is installed | SMTP through the nodemailer plugin |
| Audit log | Database table in the same transaction | Grows over time and needs a retention setting | Sink plugins (Grafana, Datadog) |
| Operational tables | A built-in housekeeping job in the API process prunes them (HKP-01, section 12.3) | Defaults may not suit every store, so they are settings | Scheduled retention enforcement for business data (RET-07, after 1.0) |
| Backups | Built-in export and import of a whole instance, plus platform-level dumps and snapshots | The logical export is slower than a platform dump for large stores | Backup destination plugins (scheduling and remote shipping) |

Rules:
- Until the PostgreSQL plugin is connected, the project runs in setup mode and serves no commerce traffic.
- Run one API process on day one so the cache stays consistent (PRF-09, R-13).
- Background jobs run inside the API process on day one. A separate worker process is supported only once a shared cache plugin exists, or once notification-based invalidation is added later, because a worker that changes data would otherwise leave the API's cache stale (D-56, PRF-05).
- Every cache entry also has a TTL as a safety net (D-56). A TTL alone is not enough for money or stock, which is why a separate worker waits for a shared cache.
- Security audit entries and anything involving money are never held only in memory.
- The cache is bounded (KRN-11).

## 11. Performance and scaling plan

The target is about 2000 concurrent users on a small deployment (PRF-01). This is a target and a guess, not a measurement. The first real numbers come from the load test in the last phase.

### 11.1 Where the load goes

```mermaid
flowchart LR
  B[Browser] -->|GET product pages| CDN["CDN or edge cache, pre-rendered"]
  CDN -->|miss| API["API (Hono)"]
  API -->|get| RD["In-process cache"]
  RD -->|miss| PG[("PostgreSQL")]
  B -->|POST checkout| API
  API -->|"transaction and idempotency key"| PG
  PG -.->|invalidate after commit| RD
```

- Most traffic is browsing, and it ends at the CDN or the in-process cache. Only checkout and account actions always reach PostgreSQL.
- Expected load after caching is a few hundred requests per second [guess]. A commerce API is database-bound, so effort belongs in indexes, caching and connection handling, not in the HTTP framework. Published raw-throughput benchmarks (hello-world HTTP) show large gaps between runtimes that mostly disappear for database-bound work; those figures are not ours [unverified].

### 11.2 Day one

- One API process; background jobs run inside the API process. A separate worker process comes only once a shared cache plugin exists, or notification-based invalidation is added later (D-56, PRF-05). Every cache entry also has a TTL as a safety net.
- The database driver's own connection pool, sized for one process, is expected to stay well under the database's default connection limit [guess].
- Connection-pooler-safe design from the start: tenant context is set per transaction when pooling (PRF-07, MTS-04). A pooler in transaction mode (pgBouncer) becomes useful when several processes run, or when the database has a low connection cap (PRF-07, D-56). The plain compose reference does not include one. The documentation says when to add one, and the load test decides whether the default setup needs it.

### 11.3 When it saturates

Measure first with the load test, then, in order:
1. Add a shared cache plugin (Redis or Valkey) behind the cache provider.
2. Run more API processes, which is safe once the cache is shared.
3. Add a queue or lock plugin if the database-backed versions limit throughput.
4. Move PostgreSQL to its own host if it is not already; the app is stateless apart from the data directory.

### 11.4 Budgets and tests (PRF-06, ADM-05)

- A k6 load test runs in CI against the reference deployment and fails the build on a p95 latency regression beyond a set threshold.
- Bundle-size budgets for the admin and the starter storefront.

## 12. Observability, backup and restore

- Health and readiness endpoints, structured JSON logs with request ids, a metrics endpoint, and OpenTelemetry tracing from the start (KRN-09, DEP-03, DEP-08). Exporters for Grafana, Datadog and other systems are plugins (D-22).

### 12.1 Backup and restore (D-65, BKP)

- **Built-in export and import (BKP-01).** The core exports a whole instance as a portable archive and imports it, with a verification step. The archive holds the data as streamed per-table files, the settings, the installed plugin list and versions, and a manifest of the files in the data directory (BKP-02). Secrets such as payment keys and webhook secrets are excluded by default; including them needs an explicit option and a passphrase (STG-06). It can be restored on a fresh installation, so it also supports moving between hosts.
- **Large stores (BKP-05).** The documentation tells operators to use platform-level database dumps and volume snapshots. The logical export is a portable copy, not a replacement for them.
- **What to back up.** PostgreSQL, the data directory (uploads, plugin bundles, the SQLite boot record), and the master key, stored separately from the data it protects. The hosting platform owns volumes and the platform-level backups (DEP-05).
- **Backup destinations (BKP-03).** Scheduling backups and shipping them to remote storage is a backup plugin type with a multi slot, so several destinations can be active at once. The core does not schedule or ship backups itself.
- **The backup gate before a migration (BKP-04, UPG-01).** Before a migration or an upgrade runs, the runtime requires either a verified export or the operator's explicit acknowledgement that a platform-level backup exists. The migration does not run until one of the two is confirmed, so a failed upgrade is always recoverable.
- **Test the restore.** An untested backup is not a backup.

### 12.2 Demo data and test mode (D-77, DMO, TST)

- **Demo data (DMO-01).** A CLI command and an admin button on the setup checklist load a small sample catalog, shipping zones, tax rates and a discount code, so the quickstart and the storefront tutorial have a working store within minutes. Loading is idempotent, the records are flagged as demo, and they can be removed again without touching real data. The seed generates simple placeholder images, so no photos are bundled. Demo data needs commerce to be active, so it can be loaded only after the PostgreSQL switch (SYS-03).
- **Test mode (TST-01 to TST-03).** Each store has a test or live mode flag. In test mode every payment plugin uses its sandbox credentials. Orders placed in test mode are flagged as test, draw their numbers from a separate number series so live invoice numbering stays gapless, and can be purged in one action. This lets a store be tried end to end without real charges.

### 12.3 Housekeeping and log retention (D-80, HKP-01 to HKP-05)

Operational tables grow without bound if nothing cleans them, so waiting for the post-1.0 retention enforcement is not an option. A built-in housekeeping job runs in the API process at 1.0 and prunes only operational tables (HKP-01). It never touches orders, customers, or the audit log (HKP-04); scheduled enforcement of business-data retention stays after 1.0 (RET-07).

| Data | Default (changeable) |
|---|---|
| Processed outbox events | Pruned after 7 days |
| Idempotency keys | Pruned after 7 days |
| Expired sessions | Pruned 30 days after expiry |
| Anonymous carts | Pruned 30 days after last activity |
| Webhook delivery logs | Pruned after 30 days |
| Notification outbox messages | Pruned after 30 days |

Reset and verification link bodies in the outbox are redacted after 24 hours (HKP-03). They stay readable until then so an operator with no email plugin can use them. Application logs go to standard output as structured JSON, and the hosting platform owns their retention (HKP-05).

### 12.4 Staging (D-81, STG-01 to STG-06)

Operators will want to try an upgrade or a new plugin against a copy of real data, and a careless copy could charge real cards, email real customers, or call production webhook endpoints.

- **Environment flag.** An instance environment flag selects production or staging (STG-01). Staging forces payments into test mode, sends emails and webhooks to the outbox only (STG-02), and shows an admin banner so nobody mistakes it for live (STG-03).
- **Creating a copy.** A staging copy is made with export and import (STG-04). Import offers an optional sanitize step that replaces customer emails, phones, and addresses with fake values (STG-05).
- **Secrets.** Exports exclude secrets by default, so a copy cannot act with production credentials; including them needs an explicit option and a passphrase (STG-06). After restoring on staging, the operator enters sandbox credentials.

### 12.5 Maintenance mode, the doctor command, and the scheduler (D-83, OPS-01 to OPS-04)

- **Maintenance mode (OPS-01).** An operator can toggle maintenance mode, which makes the instance read-only. It reuses the write gate designed for the database switch: reads continue, and writes return 503 with Retry-After. It is useful before a migration, an upgrade or an export.
- **The doctor command (OPS-02).** A diagnostics command checks the configuration, database connectivity, migration state, plugin compatibility with the installed SDK, clock skew, and that the data directory is writable. It exits non-zero on any failure, so it works in a deployment pipeline as well as for a person, and it gives support conversations a common starting point.
- **The scheduler (OPS-03, OPS-04).** Plugins register cron-style jobs through the SDK (see 04-plugin-system.md, section 4). Each job runs once per tick even when several processes are running, because the run takes a database lock first. Failed jobs are retried and logged, and the admin shows each job's last run and status. On day one the scheduler runs inside the API process, like the other background jobs (D-56, PRF-05). The housekeeping job of section 12.3 is one such job.

## 13. Verification and spikes

Spikes that settle the open points in this document:
- Drain-and-swap under load, including background jobs and timers.
- The SQLite-to-PostgreSQL cutover with a deliberate verification failure and rollback.
- Memory growth from loading many distinct plugin bundle hashes, and Hono app rebuild time at 500 to 5,000 routes.
- Shared React for plugin UI under the content security policy.
- The plugin install flow end to end.

Tests that cover this document's rules: the housekeeping job prunes the operational tables with the default ages and never touches business data (HKP-01, HKP-04), outbox link bodies are redacted after 24 hours (HKP-03), a staging instance forces test mode and keeps emails and webhooks in the outbox (STG-02), and an export excludes secrets unless explicitly included (STG-06). Maintenance mode answers writes with 503 and Retry-After while reads continue (OPS-01), the doctor command exits non-zero when any check fails (OPS-02), and a scheduler job runs once per tick across several processes and is retried when it fails (OPS-03, OPS-04).

The full spike list is in 08-roadmap-risks-and-open-items.md.
