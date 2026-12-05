# Phase 4: Postgres, data layer, outbox, hot activation (2b) - Context

Monorepo: read .planning/MONOREPO-OVERRIDE.md first; it overrides repository, path, publishing and testing mechanics for Phases 2 to 4.1 (D-104, D-105, D-106).

**Gathered:** 2026-12-03
**Status:** Ready for planning
**Mode:** YOLO: Claude decided every gray area from the spike verdicts, the real Phase 3 code and the design documents; the owner can revise any decision. Owner decisions obeyed: one Postgres vendor in planning; mid-phase second-vendor checkpoint before close; worker role in this phase; SDK features method and translation files deferred; no child-process path (D-101).

<domain>
## Phase Boundary

An operator moves from SQLite to PostgreSQL through the setup page with no restart and a safe rollback. Commerce data access is scoped by tenant and store. Enabling a plugin needs no restart. The domain event outbox, queue, lock and cache providers, idempotency, number series, the worker role and the Postgres compose and CI pieces land here.

Not in this phase: core commerce plugins, tenancy modes 2 to 4, reverse migration after the flip, a Redis or Valkey cache plugin, child-process plugins, signed registry, SDK features method, translation files, admin UI beyond the setup page.

Requirements: 32 ids, each owned once (coverage table at the end).
</domain>

<decisions>
## Implementation Decisions

### Where the work lives
- **D-01:** One new repository, sibling of the planning repository: `database-postgres` (the official Postgres plugin, made from the plugin template, tier 0, slot `database`). The `pg` driver is bundled inside the plugin bundle by Rolldown and never enters `runtime` (DEPB-02, the dependency allow-list stays unchanged). Changed: `contracts` and `plugin-sdk` (0.3.0), `runtime` (0.2.0), `workspace` (`repos.json`). Seven repositories now; the D-97 tally gets a line at the gate. **Reversibility:** reversible.
- **D-02:** Runtime stays `.mjs` with JSDoc checked by TypeScript 7, no build step; the plugin repo uses the template layout. The product name appears only in the contracts brand module. **Reversibility:** reversible.
- **D-03:** Migration number ranges per plan so two plans never write the same file: 0070 scope and tenancy (04-05), 0080 outbox, queue, locks, invalidation, job ticks (04-06), 0090 idempotency, inbound events, number series (04-07), 0100 cutover ledger (04-08). A new source namespace `postgres` (PG-only SQL such as policies) is skipped by the portable-SQL checker; the `core` namespace stays portable and runs on both engines. **Reversibility:** reversible.
- **D-04:** Owner checkpoints: first push and creation of the `database-postgres` repository (04-02); the second-vendor test after 04-09; npm publish of `contracts`, `plugin-sdk` 0.3.0 and the plugin, plus clearing private flags (04-12). **Reversibility:** one-way for publish.

### Provider contract and plugin seam
- **D-05:** The `database` slot shape goes to 0.3.0 (still provisional, status experimental until a second provider exists). Handlers: `ping`, `test_connection`, `query` (one statement outside a transaction, mode `one`, `all` or `run`), `begin` (returns a plain-data transaction handle), `tx_query`, `commit`, `rollback`, `execute` (the brokered data operations for plugins), `migrate` (declared plugin tables), `close`. Every value crossing the slot is plain data, so handles are ids, never objects. **Reversibility:** costly.
- **D-06:** The kernel side is `runtime/src/database/provider.mjs`: it wraps the slot handlers into the same store interface the SQLite store already has (`exec`, `run`, `get`, `all`, `transaction`, `afterCommit`, `close`). Identity, audit, settings, vault and loader code run unchanged on either engine. Placeholders are written as `?` and translated to `$n` inside the plugin. The portable-SQL rules stay the contract for the `core` namespace. **Reversibility:** costly.
- **D-07:** The runtime holds one stable store object, `activeStore` (`src/database/active.mjs`), that delegates to the current provider. Modules keep their reference; the cutover retargets it. The boot record and its connection row stay in the SQLite file for ever (bootstrap anchor). **Reversibility:** costly.
- **D-08:** The official plugin ships inside the image as a prebuilt single-file bundle with its content hash pinned in an image allow-list file; "attach" means enabling it through the existing plugin admin routes. Tier 0 is recorded in the manifest; signature verification waits for the registry phase, so LAY-04 closes as "in-process tier 0, hash-pinned by the image build" and says so. **Reversibility:** reversible.

### Migration runner (KRN-12)
- **D-09:** The existing runner in `src/store/migrate.mjs` gets a lock strategy seam: `sqlite-row` (today) and `pg-xact`. On Postgres each step runs in one transaction that first takes `pg_advisory_xact_lock(key)` (key derived from the source namespace), then re-reads the ledger, applies the step, writes the ledger row and commits. No session-level advisory lock anywhere. Statements are unnamed, `SET LOCAL lock_timeout` and `statement_timeout` are set per step, so it works behind PgBouncer in transaction mode. Kysely's Migrator is not used. The owner role runs migrations; the runtime role never has DDL rights. **Reversibility:** costly.

### Scope and data layer (MTS, CDM)
- **D-10:** Enforcement is app-layer predicate injection (spike 09 failed only on overhead; its pre-agreed fallback applies). Raw SQL is forbidden for plugins; the data API is the only door. Row-level security is a CI-verified backup: policies are created and forced on every scope-carrying table in the `postgres` namespace; the runtime role is not an owner and has no bypass; the data layer sets `app.tenant` and `app.store` with `set_config(..., true)` in the same round trip as the first statement of the transaction (batched: 16 percent p95 in the spike against 212 percent for a separate statement). The backup is on by default; the gate records the overhead measured on the real code and the owner may switch the default off. **Reversibility:** reversible (a setting).
- **D-11:** Every commerce and plugin table has non-null `tenant_id` and `store_id` from day one. `tenants` and `stores` tables hold a default tenant and default store created when the stage first becomes `commerce`. A `tenancy.mode` setting accepts only mode 1 now (modes 2 to 4 answer `not_available`); the two-tenant CI run unlocks the plumbing through a kernel option that is rejected outside a test environment. SDK calls carry tenant and store context, and audit rows gain `tenant_id` and `store_id` (nullable for system events). **Reversibility:** costly.
- **D-12:** Postgres data backend (`src/data/postgres-backend.mjs`) implements the existing four-member backend seam and passes the same data-API reference tests as the SQLite backend. Implicit columns on plugin tables: `id` (app-made UUIDv7), `tenant_id`, `store_id`, `version`, `created_at`, `updated_at`, `deleted_at`, and a namespaced `metadata` column validated by schema (CDM-10, CDM-11). Plugins add tables keyed by entity id and never add columns to core tables. The store time zone is a setting recorded at first commerce start. **Reversibility:** costly.
- **D-13:** Stock primitive: the data API gains one guarded atomic operation, `adjust`: `{ table, id, require: [{ field, op, value }], add: { field: delta }, set: {} }`, which updates in one statement and returns the row, or fails with `precondition_failed` when the guard is false (spike 10: zero oversell, zero unresolved deadlocks). Guards compare one field with a constant; an inventory plugin keeps an `available` column instead of guarding `on_hand - reserved`. Multi-row work uses `batch` with rows sorted by id. No private database path exists. **Reversibility:** costly.
- **D-14:** `uuidv7()` (PG 18) is a column default only on Postgres-only internal tables when the server is 18 or later; rows made through the data layer always carry app-made ids so both engines agree and the copy needs no re-keying (DEP-11). **Reversibility:** reversible.

### Cutover and provider switch (SYS-07, SYS-09)
- **D-15:** Sequence, built from spike 05 and the nine-point crash matrix of spike 15: (1) test-connection passes; (2) owner-role migrations run on the empty target; (3) boot record CAS to state `migrating` with a migration id; (4) write gate closes and in-flight work drains with a timeout; (5) system tables copy in dependency order by application code with explicit type mapping; (6) row counts and per-table checksums verify; (7) one Postgres transaction writes the marker row (`cutover_ledger`: migration id, new generation, checksums) and commits; (8) boot record CAS to state `active`, provider `postgres`, generation plus one, in a SQLite transaction; (9) `activeStore` retargets, stage becomes `commerce`, the app swaps (D-23), the gate lifts. Boot recovery: state `migrating` with a Postgres marker for that migration id rolls forward; without the marker it rolls back (Postgres data dropped, SQLite stays active, gate lifted). Exactly one database is active at every kill point. **Reversibility:** costly.
- **D-16:** After the flip SQLite is retired: the store over the file allows writes only to `boot_record`, `boot_connection` and a degraded-mode recovery row (a CI test asserts it). The runtime never deletes the file. Reverse migration is not offered; the safe rollback is the automatic pre-flip path (flagged for the owner). **Reversibility:** costly.
- **D-17:** Generation rule: Postgres holds `system_generation` (one row). At boot the runtime refuses to open a database whose generation is older than the boot record. The connection URL is stored encrypted with the existing vault envelope and the master key (never a default) in `boot_connection` beside the boot record, because the vault table itself moves to Postgres. **Reversibility:** costly.
- **D-18:** Boot decisions: (a) no SQLite boot record but the optional connection secret file is set and the Postgres target holds a generation: refuse setup mode with exit code `config` and a clear message (wiped-volume redeploy); (b) active Postgres unreachable at boot: degraded setup mode, a fresh recovery token printed once (hash stored in the SQLite recovery row), only health, status and `POST /setup/recover` (retry or replace connection) answer, commerce data is never written to SQLite; (c) healthy: normal start. **Reversibility:** costly.

### Setup page, TLS and connection policy (SYS-06)
- **D-19:** The setup page is one server-rendered HTML document with a small inline script and a strict CSP nonce, no libraries, no build step (`src/setup/page.mjs`). Steps: token and superadmin; attach the Postgres plugin; connection form (owner URL, runtime URL, pooled or direct, TLS mode, optional CA PEM); test-connection results; migrate with progress. **Reversibility:** reversible.
- **D-20:** TLS policy (spike 16: one vendor, `SELF_SIGNED_CERT_IN_CHAIN` against the public trust store). Default `verify-full` with the Node trust store. A pasted CA PEM gives `verify-ca-pinned` (stored as a setting, shown as a fingerprint). The only unverified option is `encrypted-unverified`: it needs a typed acknowledgement, is audited, shows a banner in admin responses and a `doctor` warning at every boot. Nothing ever falls back silently, and test-connection reports the exact error code and the choices. Plain text connections are refused unless the host is loopback or a compose service name flagged as local. **Reversibility:** reversible.
- **D-21:** test-connection checks: reachability, server version 16 or later, TLS result, role facts (runtime role not superuser, no row-level-security bypass, owns no tables; owner role can create), pooler detection (spike 16 method), transaction lock under the pooled URL, extension list, and an empty target (no `system_generation`, no user tables). **Reversibility:** reversible.

### Hot activation and write gate (HOT, OPS-01)
- **D-22:** One module `src/gate/` holds the write gate (reads continue, writes get 503 with `Retry-After`), the in-flight counter, drain with timeout (default 10 seconds, a setting), and timer and job drain through the existing timer tracker. The same gate serves maintenance mode (setting `maintenance.enabled`, toggle route with permission `system:maintenance`), cutover and app swap. Routes marked `gateExempt` (health, sign-in, the toggle itself) pass. **Reversibility:** reversible.
- **D-23:** App swap: a stable `fetch` handler holds the current app. `activate(plugin)` closes the gate, drains, builds a new app with `buildApp(state)`, warms it with one request, swaps the reference, awaits disposal of the old plugin instance (all handles released), lifts the gate. Any failure keeps the old app and lifts the gate. Spikes 03 and 04 passed, so hot swap is the default; `ACTIVATION=restart` selects restart-to-activate through the same `buildApp(state)` as the fallback. ES modules are never evicted, so a counter of loaded plugin versions drives a `restart_recommended` flag (plugin admin responses and `/health/ready` details) at 10 loaded versions. **Reversibility:** reversible.
- **D-24:** Bundle handling (HOT-03): bundles are written to `data/plugins/<sha256>/` only after the hash matches, imported by that content path with a fresh load key, never re-imported at the same path, no package manager and no install script. Phase 3 built most of it; this phase adds an audit test. **Reversibility:** reversible.

### Outbox, providers, jobs, worker (KRN-07, KRN-10, CDM-09, OPS-03, PRF-05)
- **D-25:** `event_outbox` is a portable `core` table (ids text, payload text JSON): event id, tenant, store, entity type, entity id, entity version, event name, payload, status (`pending`, `done`, `dead`), attempts, available_at, claimed_by, claimed_until, created_at; unique on entity id plus version. Events are written through the host events area inside the caller's transaction (CDM-09). The relay claims by status; on Postgres with `FOR UPDATE SKIP LOCKED` and a rule that only the lowest pending version of an entity is claimable (per-entity order, no skipped rows; spike 14: zero skips, p95 lag 70.6 ms). Delivery is at least once; consumers record `(subscriber, event id)` in `processed_events` for idempotency. Failures back off, then `dead`. Done rows are pruned. SQLite uses a single-claimer variant. **Reversibility:** costly (event ids reach plugins).
- **D-26:** Queue, lock and cache are provider interfaces with built-in defaults: database-backed queue (`job_queue`), locks (transaction-level advisory lock on Postgres; a lease table for locks held across transactions), in-process cache. Shared invalidation uses a polled `cache_invalidations` table, not LISTEN/NOTIFY (unsafe under transaction pooling), plus a TTL on every entry (D-56). **Reversibility:** reversible.
- **D-27:** Scheduled jobs run once per tick across processes: inside a transaction, take `pg_advisory_xact_lock` on `(job, tick)`, check then insert a `job_ticks` row, and only the inserter runs the job. SQLite keeps the in-process behaviour. **Reversibility:** reversible.
- **D-28:** Worker role: the `worker` command (today it exits with a "reserved" message). It runs the outbox relay, the cron tick runner, queue consumers and the cache invalidation poller, loads the enabled plugin set (jobs and event subscribers live in plugins) and follows activation changes by polling a `plugin_epoch` value; it serves only a health port. It refuses to start unless Postgres is active and invalidation polling is on. `<PREFIX>_JOBS=inline|worker` decides whether the API process runs background work (`inline` is the default, so one process still works). **Reversibility:** reversible.

### Idempotency, numbers, rate limit (CDM-08, NUM, SEC-04)
- **D-29:** Mutating routes declare `idempotent: true`; the route layer uses the contracts idempotency reference logic with a table store (scope, key, request hash, state, response). Four tests: replay returns the first response, same key with a different body is rejected, concurrent duplicate waits or answers conflict, crash before record leaves the key reusable. Inbound webhooks dedupe by `(source, event id)` in `inbound_events`. **Reversibility:** costly.
- **D-30:** Number series: `number_series` (tenant, store, name, prefix, include year, pad width, start, next value, scope level `store` default or `tenant`) and `number_issued` (series, number, document type, document id, voided at, void reason). The host `numbers.allocate(tx, ...)` runs `UPDATE ... next_value = next_value + 1` inside the caller's transaction and callers allocate last, so a rollback consumes nothing. Issued rows are never updated or deleted by any code path (voiding sets `voided_at`); the year comes from the store time zone. The SDK gets a `numbers` area behind a capability. **Reversibility:** costly.
- **D-31:** Public-route rate limit: per-process token bucket keyed by `tenant:store:client` on every route with a `public` policy; 429 with `Retry-After`; client address from the socket unless a trusted-proxy setting says otherwise. **Reversibility:** reversible.

### Containers, CI, upgrades (DEP-11, UPG)
- **D-32:** Compose profiles: `postgres` (PostgreSQL 18, health check, init script making an owner role and a runtime role from secret files), `pooler` (optional PgBouncer, transaction mode), `worker` (same image, `worker` command). No default passwords; `.env.example` lists empty variables. **Reversibility:** reversible.
- **D-33:** CI: Postgres service container with a matrix of 16 and 18 on every change, 19 in a nightly schedule, in `runtime` and `database-postgres`. Jobs added: scope two-tenant run, outbox soak (short on change, long nightly), cutover crash matrix, and the N+1 schema job. **Reversibility:** reversible.
- **D-34:** N+1 job (UPG-04, UPG-06): applies new migrations to a database made by the previous release tag and runs that release read-path smoke suite against it (no previous tag: passes and says so). A linter rejects `DROP`, `RENAME` and new `NOT NULL` without default unless marked as a contract step one release after its expand step. Plugin migrations declare `lock_timeout_ms` and `statement_timeout_ms` (optional manifest fields, defaults 5 s and 30 s, caps checked in CI). **Reversibility:** reversible.
- **D-35:** Second-vendor checkpoint: `tools/vendor-probe.mjs` (built in 04-09) runs test-connection, pooled lock, roles, TLS mode and a full cutover against scratch data on any vendor, using environment variables from a file outside the repositories. The owner supplies a second vendor (not Supabase) after 04-09. The gate (04-12) lists which vendors actually ran and records the caveat if only one did. **Reversibility:** reversible.

### Claude's Discretion
File names inside named directories, SQL column order, log line names, copy chunk size (start at 500 rows), default timeouts (10 s drain, 5 s lock, 30 s statement), setup page wording. Plans keep tests as behavior lists and draft code only for non-trivial logic.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read slices, not whole files; Grep first (project rules).**

- `.planning/ROADMAP.md` lines 79-89; `.planning/REQUIREMENTS.md` (the 32 ids, by id).
- `09-decision-log.md`: D-9, D-24, D-36, D-40, D-51, D-55, D-56, D-58, D-60, D-83, D-97, D-100, D-101.
- Design docs `02-architecture.md`, `03-core-scope-and-data-model.md` (outbox, CDM), `06-setup-database-and-deployment.md` (first-run flow, line 47), `07-tech-stack-and-repositories.md` (plugin repositories).
- `.claude/CLAUDE.md` Technology Stack (pg 8.23, PG 18 reference, 16 or later supported, 19 nightly, own runner with transaction locks, no Kysely Migrator, PgBouncer, uuidv7, jsonb null cast note).
- Phase 1 verdicts (`.planning/phases/01-spike-lab-and-spec-hardening/verdicts/`): spikes 03, 04, 05, 09, 10, 13, 14, 15, 16 (VERDICT.md only).
- Phase 3: summaries 03-02, 03-11, 03-12, 03-13, 03-16 and `03-CONTEXT.md` D-05, D-15, D-16.
- Code: `runtime/src/{store,data,kernel,setup,loader,host,commands}`, `runtime/compose.yaml`; `contracts/slot-shapes/database.json`, `contracts/src/{data-api,idempotency}`; `plugin-sdk/src/{host-contract,facade,conformance}`.
</canonical_refs>

<code_context>
## Existing Code Insights

- The store interface (`exec`, `run`, `get`, `all`, `transaction`, `afterCommit`) is already promise based and the portable-SQL checker already limits `core` migrations to TEXT, INTEGER and BIGINT, so the same system code can run on Postgres.
- The boot record already has provider, connection ref, generation, state, migration id and both checksums, changed only by compare-and-set inside the caller's transaction; the `commerce` stage is currently refused by `stage.mjs`.
- The data backend seam has a SQLite backend only; the `database` slot has three handlers; the worker command is a stub; the notification outbox is separate from the domain event outbox.
- Pattern: plans embed drafted untested code; Cursor builds and fixes minimally; no plan, requirement or decision numbers in files Cursor writes or in git messages.
</code_context>

<deferred>
## Deferred Ideas

- Reverse migration (Postgres back to SQLite) and an `adopt` command for a wiped volume; Redis or Valkey cache plugin; unlocking tenancy modes 2 to 4 (after 1.0); signature verification and the signed registry (Phase 7); child-process plugins (Phase 7); SDK features method and translation files; OpenAPI emission; guarded updates over expressions of several fields; audit hash chain; admin UI beyond the setup page.
</deferred>

## Plan split

Twelve plans, built in numeric order. Each has at most 4 tasks and stays under 50 KB; tests are behavior lists, code is drafted only for non-trivial logic. Two plans in the same wave never write the same file; `src/kernel/assemble.mjs` is edited by 04-03 (store proxy), 04-04 (gate and swap), 04-08 (retarget) and 04-09 (boot decisions), always in different waves.

| Plan | Title | Repository | Wave | depends_on | Requirement ids | Key files |
|---|---|---|---|---|---|---|
| 04-01 | Contracts and SDK 0.3.0: database slot shape, `adjust`, numbers, manifest timeouts | contracts, plugin-sdk | 1 | none | none (enabler) | `contracts/slot-shapes/database.json`, `contracts/src/data-api/reference-store.mjs`, manifest schema, `plugin-sdk/src/{facade,host-contract}.mjs`, `slot-suites/database` |
| 04-02 | Official Postgres plugin | database-postgres, workspace | 2 | 04-01 | DEPB-02, DEP-11, LAY-04 | `src/index.ts`, `src/pool.ts`, `src/tls.ts`, `src/handlers/*.ts`, `.github/workflows/*`, `workspace/repos.json` |
| 04-03 | Provider seam, store proxy, transaction-lock migration runner | runtime | 2 | 04-01 | KRN-12 | `src/database/{provider,active}.mjs`, `src/store/migrate.mjs`, `src/kernel/assemble.mjs`, image plugin allow-list |
| 04-04 | Write gate, maintenance mode, app swap, hot activation | runtime | 3 | 04-03 | HOT-01, HOT-02, HOT-03, OPS-01 | `src/gate/*`, `src/http/swap.mjs`, `src/loader/lifecycle.mjs`, `src/plugin-admin/*`, `src/kernel/assemble.mjs` |
| 04-05 | Scope foundation and scoped Postgres data layer with RLS backup | runtime | 3 | 04-02, 04-03 | MTS-01, MTS-02, MTS-03, MTS-10, MTS-11, CDM-10, CDM-11 | `migrations/core/0070_*`, `migrations/postgres/*`, `src/data/{postgres-backend,sqlite-backend}.mjs`, `src/tenancy/*`, `tools/check-scope.mjs` |
| 04-06 | Outbox, queue, lock and cache providers, job tick lock | runtime | 4 | 04-03, 04-05 | KRN-07, KRN-10, CDM-09, OPS-03 | `migrations/core/0080_*`, `src/outbox/*`, `src/providers/*`, `src/host/{events,jobs}.mjs` |
| 04-07 | Idempotency, number series, public rate limit | runtime | 4 | 04-05 | CDM-08, NUM-01, NUM-02, NUM-03, NUM-04, SEC-04 | `migrations/core/0090_*`, `src/idempotency/*`, `src/numbers/*`, `src/http/{layer,route,public-limit}.mjs` |
| 04-08 | Cutover engine, retired SQLite, crash matrix | runtime | 5 | 04-04, 04-06, 04-07 | SYS-07 | `migrations/core/0100_*`, `src/cutover/*`, `src/store/{boot-record,retired-store}.mjs`, `src/kernel/assemble.mjs` |
| 04-09 | Setup page, test-connection, boot decisions, TLS policy, vendor probe | runtime | 6 | 04-02, 04-08 | SYS-06, SYS-09 | `src/setup/{page,routes}.mjs`, `src/kernel/boot-checks.mjs`, `src/database/tls-policy.mjs`, `tools/vendor-probe.mjs` |
| 04-10 | Worker role | runtime | 6 | 04-06, 04-08 | PRF-05 | `src/commands/worker.mjs`, `src/worker/*`, `src/config/schema.mjs`, `src/main.mjs` |
| 04-11 | Conformance on Postgres, compose, CI matrix, N+1 job | runtime, database-postgres | 7 | 04-09, 04-10 | SYS-05, UPG-04, UPG-06 | `compose.yaml`, `docker/postgres-init/*`, `.github/workflows/*`, `tools/check-n1.mjs`, `test/conformance/*` |
| 04-12 | Gate: owner checklist and closing records | runtime, workspace, planning | 8 | 04-11 | none (gate) | freeze check, `owner-gates.json`, the pasteable records below |

Owner checkpoint after 04-09: second-vendor probe (D-35). The phase cannot close without either its result or the owner's recorded waiver.

### Coverage check

Checked by a one-line node script against ROADMAP.md line 82 when written: 32 of 32 ids, none missing, none doubled.

### Closing records (text for pasting at the gate; claim only what runs show)

Decision-log row (next free number): "Phase 4 results (date). Freeze check exit E, gaps G. Repositories: contracts, plugin-sdk, workspace, runtime, cli, plugin-template, database-postgres. Cutover crash matrix: one active database at K of K kill points; forced verification failures all rolled back; migration lock held under a pooled URL on vendors V. Two-tenant run leaked R rows; RLS backup cost P percent p95 (default on or off). Outbox soak: S events, skipped 0, order violations 0, p95 lag L ms. Swap under load lost W writes, live handles after disposal H. Accepted gaps: vendors V only, no reverse migration, tier 0 hash-pinned without signatures, modules never evicted."

Requirement status text: "Each id: Done (evidence: test or CI job name) or Partial (what remains). LAY-04 is Partial until signature verification exists. SYS-05 and DEP-11 name the PostgreSQL versions that ran."
