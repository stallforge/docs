# Phase 3: SQLite kernel, loader, walking skeleton, testkit/template/CLI v0 - Context

Monorepo: read .planning/MONOREPO-OVERRIDE.md first; it overrides repository, path, publishing and testing mechanics for Phases 2 to 4.1 (D-104, D-105, D-106).

**Gathered:** 2026-12-02
**Status:** Ready for planning
**Mode:** YOLO: Claude decided every gray area from the spike verdicts, the real Phase 2 code and the design documents. The owner can revise any decision before planning.

<domain>
## Phase Boundary

A fresh install starts in setup mode on the SQLite system store, enforces deny-by-default access, and loads a plugin made from the template through the loader. The testkit, template and CLI prove the contributor loop before any core plugin exists. Owner addition: the 19 slot suites that report "shape pending" get a written handler shape, spec, plugin cases and a tiny reference plugin, plus a generator and CI check against regression.

Not in this phase: PostgreSQL and the commerce stage, hot activation (D-9 app swap), outbox and idempotency store, RPC transport and child-process plugins, any core plugin, registry and signing, admin, generated client, MFA.

Requirements: 65 ids (the roadmap text says 66, its list holds 65, checked by script). See the coverage table at the end.

</domain>

<decisions>
## Implementation Decisions

### Where the work lives
- **D-01:** New repositories, siblings of the planning repository: `runtime` (kernel and container image, not on npm), `cli` (npm), `plugin-template` (npm, template files only). Changed: `contracts`, `plugin-sdk`, `workspace` (`repos.json` and generated workspace file). No separate `plugin-testkit` repository: the testkit stays in `plugin-sdk` (subpath `testkit`), so the count stays at six and the D-97 trigger is not tripped. **Reversibility:** reversible.
- **D-02:** `runtime` and `cli` are ES modules in `.mjs` with JSDoc types checked by TypeScript 7 (`checkJs`), hand-written `.d.ts` for public exports only, no build step. TypeScript source is for plugin authors (template uses `.ts`, bundled by Rolldown). The product name appears only in the brand module; environment variables use a prefix from the brand `slug` (upper case, hyphens to underscores). **Reversibility:** reversible.
- **D-03:** `contracts` and `plugin-sdk` go to 0.2.0 (minor bump, migration notes, public-surface list updated); `runtime`, `cli`, `plugin-template` start at 0.1.0. **Reversibility:** reversible.
- **D-04:** Owner checkpoints: creating the three GitHub repositories and the first push (03-01), npm publish of `contracts` and `plugin-sdk` 0.2.0 and `cli` and `plugin-template` 0.1.0, and clearing `private` flags (03-15). **Reversibility:** one-way for publish.
- **D-05:** Each plan owns its directories and a migration number range, so two plans in a wave never write the same file. Shared wiring (`runtime/src/kernel/assemble.mjs`, `src/main.mjs`) is created by 03-12 and extended only by later waves. Ranges: 0001-0009 store (03-02), 0010 secrets, settings, audit (03-05), 0020 identity (03-08), 0030 RBAC (03-09), 0040 loader (03-11), 0050 setup (03-12), 0060 plugin data (03-13). **Reversibility:** reversible.

### Reuse and replacement of Phase 2 code
- **D-06:** The kernel imports from `@stallforge/contracts`: manifest validation and SDK range check, `slots.json` and slot shapes, `error-codes.json`, `ids.mjs` (UUIDv7), API conventions helper, data-API types and reference-store tests, brand. From `@stallforge/plugin-sdk`: `buildFacade` and `METHODS`, `assertPlain`, loopback transport, host contract, `scan`, slot suites. Production code never imports `host-fake`, `testkit` or the SDK `loader.mjs`. **Reversibility:** costly.
- **D-07:** The fake host is replaced by the real kernel host. The in-memory `ReferenceStore` is replaced by a SQLite data backend that must pass the same data-API tests (the contracts reference-store tests act as its conformance suite). The SDK `loadPlugin` stays as the testkit loader; the kernel has its own loader built from the same pure pieces. Host areas (events, jobs, settings, network, crypto, audit, i18n) are re-implemented from a copy of the fake host code; conformance catches drift. **Reversibility:** costly.
- **D-08:** SDK 0.2.0 adds a `host-contract` export (methods every host implements, with the route call shape `{ method, path, params, query, headers, body }` to `{ status, headers, body }`, lowercase header names, parsed JSON body), a `conformance` export (`runHostConformance(adapter)`), `scan`, `slot-suites`, and `HOST_LIMITS` (timeout, block limit, breaker threshold, dispose cap) read by both hosts. The fake host gets the same guard. Adapter: `{ name, create(options) }` returning `{ load, unload, callHandler, callRoute, deliverWebhook, emitExternal, runJob, audit, emitted, setSetting, setSecret, state, close }`. **Reversibility:** costly.
- **D-09:** One conformance suite in groups: load and refuse (bad manifest, SDK range, forbidden import), slots, capability enforcement and audit of denials, plain-data rules, lifecycle and dispose, webhooks, data API, guard (sync throw, hang, block). It runs in `plugin-sdk` on the testkit host and in `runtime` on an in-process kernel (`createKernel({ dormancy: 'off', dataDir })`). A skipped group needs a stated reason; a silent skip fails. **Reversibility:** costly.

### HTTP layer and access control
- **D-10:** One wrapper, `defineRoute({ method, path, stages, policy, schema, handler })`. Hono is only the router; its `validator()`, `mount()`, `except()`, `bodyLimit()`, `serveStatic()` are not used. The policy is bound to the route object (method plus path template), never a URL pattern. Order: request id, body cap, JSON parse, Ajv validation, authentication, authorization, handler, error envelope with codes from `error-codes.json`, headers. Policy forms: `{ permission: 'resource:operation' }`, `{ authenticated: true }`, `{ public: true, reason }` (only setup, sign-in, health, webhooks). A route without policy still registers and answers 403 to all but the superuser (RBC-02). **Reversibility:** costly.
- **D-11:** `check:routes` imports the route registry and fails on a route without policy; `check:boundaries` fails on direct `app.get/post/...` outside the wrapper. Routes carry `stages` (`setup`, `system`, `commerce`); outside the current stage a route answers 404. **Reversibility:** reversible.
- **D-12:** Ajv: `Ajv2020`, strict, `$data` off, `allErrors: false`, 8.20.0 or later, OpenAPI keywords via `addKeyword`, query coercion per route, no `ajv-formats`; our own small formats module (`date-time`, `date`, `uuid`, `email`, `uri`, `ipv4`, `ipv6` via `net.isIP` and `URL.canParse`). OpenAPI emission is deferred. **Reversibility:** reversible.
- **D-13:** Every non-public route gets `nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` (HDR-01). Cookie `__Host-sid`: HttpOnly, Secure, SameSite Strict, Path `/`, no Domain. Cookie mode needs an https or localhost public URL; otherwise bearer tokens only, and `doctor` warns. **Reversibility:** reversible.
- **D-14:** `GET /health/live` (200 while the loop answers), `GET /health/ready` (store and migrations fine; details only for `system:read`), `GET /metrics` (hand-written text counters; needs `metrics:read` or a bearer token from a secret file; default deny). Tracing: `@opentelemetry/api` `^1.10.0` with a roughly 40-line span wrapper using route templates; no SDK, no `@hono/otel`. Logs: one JSON object per line on stdout with a redactor for keys like secret, token, password, authorization, cookie. **Reversibility:** reversible.

### Setup mode and first superadmin
- **D-15:** Stage is derived: `setup` (no active superuser), `system` (superuser, no commerce database), `commerce` (Phase 4). In `setup` only setup, sign-in and sign-out, management of plugins of type `database`, and health answer. **Reversibility:** costly.
- **D-16:** Setup token: 32 random bytes, base64url, made at each boot while no superuser exists, printed once in a JSON log line with the setup URL (`PUBLIC_URL` or `http://localhost:<port>/setup`). Only its SHA-256 hash is stored (one row). Request: `{ token, email, password, display_name }`. One `BEGIN IMMEDIATE` transaction checks no superuser exists, inserts identity, credential and superuser assignment, deletes the token row, writes audit and flips the stage record; any failure rolls back. Wrong tokens are rate limited. Once a superuser exists the handlers answer 404 (checked in the same function, not by a route switch) and later boots print no token. Headless: `<PREFIX>_ADMIN_EMAIL` plus `<PREFIX>_ADMIN_PASSWORD` or `_FILE`, read once, only while no superuser exists, same transaction. **Reversibility:** costly.

### System store and migrations
- **D-17:** `SystemStore`: `exec`, `run`, `get`, `all`, `transaction(fn)`, all returning promises so Postgres can replace it in Phase 4. Backend `node:sqlite` `DatabaseSync` on `<DATA_DIR>/system.db`: `journal_mode=WAL`, `busy_timeout=5000`, `foreign_keys=ON`, `synchronous=FULL`; transactions are `BEGIN IMMEDIATE` with rollback on error. Portable SQL: no dialect upserts, UUIDv7 text ids, UTC ISO timestamps, JSON as text, email uniqueness on a normalized (NFC, lower case) column. No `better-sqlite3`. **Reversibility:** costly.
- **D-18:** Own runner, no Kysely. Forward-only `migrations/core/NNNN_name.sql`, one transaction each, recorded in `schema_migrations(namespace, id, checksum, applied_at)`; a changed checksum of an applied file stops boot. Lock: a `migration_lock` row taken in a `BEGIN IMMEDIATE` transaction (the seam for `pg_advisory_xact_lock`); a second instance waits, then rereads the ledger. **Reversibility:** costly.
- **D-19:** Plugin tables (PLG-04): the manifest declares tables and the host derives forward steps: create table, add nullable column, add index. Names become `p_<plugin>__<table>` with host-added `tenant_id`, `store_id`, `version`. Drops and type changes are refused until an RFC defines explicit plugin migrations. Steps are recorded under the plugin namespace with a declaration checksum. Reads "own migrations" as derived from the declaration; flagged for the owner. **Reversibility:** costly.
- **D-20:** Boot record (SYS-08): one row (provider, connection reference, generation, state `active|migrating|retired`, migration id, source and target checksums), changed by compare-and-set on `generation` in the transaction that flips the state. Phase 3 writes `sqlite`, 1, `active`. **Reversibility:** costly.
- **D-21:** Rows that can be scoped (assignments, API keys, settings, audit) carry nullable `tenant_id` and `store_id` (null means platform); identities, credentials, sessions are platform wide. No hierarchy table yet: scope matches by explicit id. **Reversibility:** costly.

### Crypto, secrets, audit, sessions
- **D-22:** Passwords: `crypto.argon2('argon2id')`, m=19456 KiB, t=2, p=1, 16-byte salt, 32-byte tag, PHC string. Verification also accepts `$scrypt$` (N=2^17, r=8, p=1) for imports and runtimes without argon2; weaker hashes are rehashed at sign-in. Length 12 to 128 after NFKC. At most 4 hashes at once. A missing identity still costs one dummy hash. External vectors: the probe c Argon2 set and RFC 7914 scrypt vectors. **Reversibility:** reversible.
- **D-23:** Vault: AES-256-GCM, 12-byte random nonce, associated data `secret_id|key_id`, stored as `v1.<key_id>.<nonce>.<ciphertext_and_tag>`. Keys from `<PREFIX>_MASTER_KEY` or `_FILE` as `<key_id>:<base64 of 32 bytes>`, optional `_PREVIOUS` entries for rotation. On a first install (empty data directory) without a key, one is generated to `<DATA_DIR>/master.key` (mode 0600, never overwritten). If encrypted rows exist and no key is available, boot fails; no default or fallback key. Plugin secret settings come from `<PREFIX>_SECRET_<PLUGIN>_<KEY>` or `_FILE`, go into the vault at start, and are never logged or returned. **Reversibility:** costly.
- **D-24:** `audit_log` rows: id, time, actor type and id, action, target, scope, outcome, redacted details, request id. `audit.record(tx, entry)` needs a transaction handle, so security entries share the change's transaction by construction. Only a short low-value list may use `audit.recordBuffered` (bounded, flushed on shutdown). Rejected capability calls are written at once in their own transaction. After commit, entries fan out to `audit-sink` plugins. Audited: roles, policies, assignments, API keys, plugin install and approval, setting changes, rejected capability calls, sign-in failures, setup. **Reversibility:** reversible.
- **D-25:** Sessions: 32 random bytes, base64url, stored as SHA-256 hash; absolute life 14 days, idle 24 hours (configurable); identity `auth_epoch` invalidates all sessions on password or provider change. Lockout: 5 consecutive failures lock the credential for 15 minutes, doubling up to 24 hours, kept in the credential row, plus a per-IP limit. Reset and verification links go to `outbox_messages`. Identity, credentials and sessions are separate tables; each hash carries an algorithm tag. **Reversibility:** reversible.

### RBAC
- **D-26:** Roles hold allow-only policies `resource:operation` (`resource:operation` or `resource:*`; `*:*` only for the superuser role). Actors: `staff`, `team`, `api-key`, `partner`, with role assignments at platform, tenant or store scope. The `superuser` role is seeded, immutable, and every mutation path calls one `assertNotLastSuperuser(tx)` in its transaction (`BEGIN IMMEDIATE` serializes races). Manifest `policies` go to a `policy_registry` table at registration; roles may name any valid string. API keys: `<id>.<secret>` shown once, secret stored as SHA-256, prefix kept for display, scope, expiry, revoke; they act as `api-key` actors with their own assignments. **Reversibility:** costly.
- **D-27:** Resolved permissions sit in a bounded in-process cache (max bytes by size accounting, LRU, per-entry TTL; KRN-11) behind the `cache` slot interface; a `permissions_generation` counter bumped in the same transaction as any role or assignment change invalidates it. The write buffer is for low-value data only and flushes on shutdown. **Reversibility:** reversible.

### Plugin loader
- **D-28:** List: `<DATA_DIR>/plugins.json`, entries `{ name, dir, enabled, trust }`, `dir` under `<DATA_DIR>/plugins/` or the image directory, `trust` `official` or `reviewed`. `plugin_registry` records state (`installed`, `awaiting_approval`, `active`, `refused`, `deactivated`, `dormant`). Boot-time loading only; a runtime enable answers `restart_required: true`. **Reversibility:** reversible.
- **D-29:** Activation order, each step refusing with a closed-list code and a readable message naming the plugin: manifest schema, SDK range, bundle scan, dependency graph (Kahn sort, ties by name; a cycle or missing dependency refuses the dependent), approval, exclusive slot claim (`slot_conflict` naming the holder), settings, table steps, import with a fresh module instance, `activate(ctx)` under the guard, route registration. Plugin routes mount at `/plugins/<name>/` through the same wrapper with a declared or core policy. Handlers are called by exported name over the loopback transport. **Reversibility:** costly.
- **D-30:** Settings (KRN-04) are validated at boot. A missing required setting of a plugin flagged `required` aborts boot (exit 2) with a readable message; in any other plugin it marks the plugin `refused` and `doctor` fails. **Reversibility:** reversible.
- **D-31:** Layers: kernel (`runtime/src`), required core plugins (image directory, `required: true`), optional plugins. `required` is a new optional manifest boolean (contracts 0.2.0, 03-04). A required plugin, or one others depend on, cannot be disabled or removed (`precondition_failed`). A claimant replacing a required plugin in an exclusive slot is accepted only if the slot's plugin suite from `plugin-sdk` passes against its bundle at approval. Dormancy (SYS-03): in stages `setup` and `system` only plugins of type `database` and `example` activate; others register as `dormant`. Test kernels pass `dormancy: 'off'`; the process entry cannot. **Reversibility:** reversible.
- **D-32:** Approval (SYS-11) needs `plugin:install`; the call echoes the capability list shown to the operator and stores `plugin_approvals(plugin, version, capabilities_hash, approved_by, time)`; changed capabilities need a new approval. Headless: `plugin approve <name> --capabilities <list>` (audited). `GET /api/features` lists features of active plugins (EXT-04). **Reversibility:** reversible.

### Containment and trust
- **D-33:** SDK `scan` (used by the loader and `cli validate`) reads the single-file ESM bundle and rejects imports of `node:fs`, `fs/promises`, `node:net`, `node:http(s|2)`, `node:dgram`, `node:dns`, `node:tls`, `node:child_process`, `node:worker_threads`, `node:cluster`, `node:vm`, `node:module`, `node:process`; any bare specifier except the SDK and `node:buffer|util|events|path|url|assert|string_decoder`; runtime internals; non-literal `import()` or `require()`; `eval`, `new Function`, `process.env`, `process.binding`, direct `fetch(`. Stricter than TRU-01: v0 has no manifest exception field (an RFC adds one). It also maps SDK call sites to capabilities with `METHODS` (PLG-08): used but undeclared is an error, declared but unused a warning. It is a heuristic; the facade and host check enforce. **Reversibility:** reversible.
- **D-34:** Guard around every plugin entry (handler, route, webhook, job, event, activate): timeout 5000 ms (operator-configurable, never raised by a manifest); a synchronous part over the block limit (default 250 ms, measured around the call) opens the breaker at once; a synchronous throw or error outside the closed code list is a failure, domain errors from the list are not; five consecutive failures open it. Open means `deactivated`: routes answer 503 `unavailable`, handlers reject, jobs cancel, `dispose` is awaited under its cap, audit is written, and only an operator action or restart reactivates (no half-open in v0). A first block is detected only after it ends; the docs say so. Health stays green; plugin states show in ready details. **Reversibility:** reversible.
- **D-35:** Unload awaits `dispose` (cap 10 s), then checks timers tracked per plugin (testkit tracker logic reused) are zero; a leak is audited and sets restart recommended. ES modules are never evicted: each load counts, and at 10 loads the ready details, log and `doctor` recommend a restart (spikes 02, 04). **Reversibility:** reversible.
- **D-36:** In-process only. The child-process path is not built (needs the RPC transport, Phase 7); the loopback transport stays the only one. `trust` accepts `official` and `reviewed`; `unreviewed` is refused with `precondition_failed`. Instance setting `allow_unreviewed_plugins` exists, default false; `doctor` reports the path unavailable next to the Node check (needs Node 25 or later for `--allow-net`; the Node 26 image qualifies). Docs say guardrail, not sandbox (TRU-03). **Reversibility:** reversible.
- **D-37:** `DataBackend` seam: Phase 3 ships the SQLite backend for the seven brokered operations (scope injection, allow-listed filters, cursor pagination) passing the contracts reference-store tests; Phase 4 adds PostgreSQL. No raw SQL for plugins. **Reversibility:** costly.

### CLI, template, bundling
- **D-38:** `plugin-template` has two folders: `example` (walking skeleton, TypeScript, one capability) and `payment` (mirrors the fake payment plugin). Other slot folders come when their phase needs them; per-slot reference plugins live in `plugin-sdk` fixtures. `cli` depends on the template package and reads it with `import.meta.resolve`. **Reversibility:** reversible.
- **D-39:** CLI: `create <name> --type <folder>`, `dev` (testkit host, reruns on change), `test` (unit tests plus the slot suite), `validate` (manifest, SDK range, scan, capability usage), `publish` (build, validate, write `dist/<name>-<version>/` with `index.mjs`, `plugin.json`, `registry-entry.json` with SHA-256), and a thin author `doctor`. The runtime has its own `doctor` (D-44). **Reversibility:** reversible.
- **D-40:** Rolldown pinned exactly to the probe b version (1.3.4), configured inside the CLI (single-file ESM, minified, no source maps, platform node, nothing external), so the template has no bundler config. The version goes into `registry-entry.json`. `publish` builds twice in different temporary directories and fails if hashes differ. **Reversibility:** reversible.

### Slot shapes for the 19 pending slots (owner requirement)
- **D-41:** Shapes are data in `contracts`: `slot-shapes/<slot>.json` (format 1), validated by `schemas/slot-shape.schema.json`: slot, contract version, handlers (name, summary, input and output schema, error codes, example input and output), events, rules (plain sentences), plugin cases. A case is `steps: [{ handler, input, expect: { output | error }, as }]` with `{ "$step": "name.path" }` substitution, deterministic for any conforming plugin. Error codes must exist in `error-codes.json` (new ones need a changelog note). Payment moves to the same format and keeps its extra hand-written cases (webhook, events). Tool `slot-shapes-sync` writes `handlers` into `slots.json`, writes `specs/slot-<name>.md` for every slot, and has `--check`. **Reversibility:** costly.
- **D-42:** `plugin-sdk` runs shapes generically (`defineSuite` reads the shape; host cases from the mode, plugin cases from the shape). One tiny reference plugin per slot in `fixtures/slots/<slot>/` (plugin.json plus a roughly 40-line in-memory `index.mjs`); a generic mutation test corrupts each handler output and requires the suite to fail. Guards: `slot-shapes-sync --check` (contracts CI) and `gen-slot-suites --check` (plugin-sdk) fail on a missing shape, reference plugin or any `not_run` for shape; the cross-repo workflow runs both. The `database` shape is provisional (Phase 4 may revise it); `event-subscriber` uses `handleEvent(envelope)`. **Reversibility:** costly.

### Container, compose, CI
- **D-43:** Image: official `node:26-slim` pinned to an exact patch (26.13.0 or later), digest read from the registry when Cursor writes the file (never invented in a plan); non-root; `npm ci --omit=dev --ignore-scripts`; read-only root with tmpfs `/tmp`; volume `/data`; `HEALTHCHECK` via a small Node script; roles by command (`serve`, `doctor`, `migrate`, `plugin approve`; `worker` is reserved, D-56). Compose: one service, port on 127.0.0.1, `stop_grace_period: 30s`, `.env.example` without keys; `docker compose up` prints token and URL. **Reversibility:** reversible.
- **D-44:** SIGTERM: stop accepting, mark not ready, drain in-flight requests (25 s), flush audit and cache buffers, dispose plugins in reverse order (10 s each), release the migration lock, close SQLite, exit 0; a second signal exits 1. `doctor` (OPS-02, RT-01) checks config schema, store, migration ledger, plugin compatibility and states, clock skew (wall against monotonic clock), data directory writable, master key present, cookie mode, restart-recommended; prints the Node version and each disabled feature (child-process path, Bun unsupported); exits non-zero on any failed check. **Reversibility:** reversible.
- **D-45:** CI in every new and changed repository: lint, format check, typecheck, tests on Node 26 (latest) and Node 24.15.0. The Phase 2 matrix never ran, so the 24.15 jobs must run and a first red result is fixed, not skipped. Runtime checks: `check:deps` (reads `package-lock.json`, fails on any package, transitive included, outside `dependency-allowlist.json`), `check:routes`, `check:boundaries` (no plugin names or plugin package imports in `src`; core plugins import only the SDK), `check:sqlite-api` (snapshot of the `node:sqlite` module, `DatabaseSync` and `StatementSync` names, compared on each matrix Node and in a nightly job), `npm audit --omit=dev`, brand and plan-id checks. Allow-list start: hono, `@hono/node-server`, ajv and its four transitive packages, `@opentelemetry/api`, the two internal packages. **Reversibility:** reversible.

### Claude's Discretion
- File layout, test names, error wording (must name the plugin or field and the rule), columns beyond those named, log field names.
- The JSON Schema of each of the 19 shapes within D-41, drawn from `04-plugin-system.md` section 5.1 and `02-architecture.md`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning. Read slices, not whole files; Grep first.**

- `.planning/ROADMAP.md` lines 67-77; `.planning/REQUIREMENTS.md` (the 65 ids, by id).
- `09-decision-log.md`: D-9, D-13, D-23, D-25, D-36, D-42, D-56, D-58, D-93, D-95 to D-99.
- `.claude/CLAUDE.md` Technology Stack (pins, route layer, Ajv, runtime policy, dependency audit).
- Design docs `02`, `04` (sections 3 to 6, 9), `05`, `06`, `07` in the root folder.
- Phase 1 verdicts INDEX; spikes 01, 02, 04, 15, 18; probes a, b, c.
- Phase 2: `02-CONTEXT.md`, `02-05` to `02-08` summaries; repositories `contracts` and `plugin-sdk` (files named in D-06 to D-09).

</canonical_refs>

<code_context>
## Existing Code Insights

- Reusable: contracts validators, registry, error codes, UUIDv7, reference store, brand module, bootstrap tool; SDK facade, plain check, loopback transport, fake host (copy source), timer tracker, slot suites, fake payment plugin.
- Pattern: plans embed drafted untested code; Cursor creates, runs and fixes minimally; no plan ids in git or source.
- Integration: plugins import only the SDK; the kernel names no plugin; the conformance suite ties testkit host and kernel together.
- Carry forward: Node 24.15 never ran in Phase 2; `main` protection and the cross-repo read token are open owner actions.

</code_context>

<deferred>
## Deferred Ideas

- Phase 4: PostgreSQL, commerce stage, outbox, idempotency store, hot activation, scope hierarchy. Phase 7: RPC transport, child-process plugins, signed registry.
- Later: MFA (D-83), audit hash chain, key rotation command, `cli migrate/export/import/demo`, separate `plugin-testkit` repository, template folders for every slot, OpenAPI emission, Docker Hardened Images, worker role, plugin migration format beyond declarative steps, a manifest allowance for file or network modules.

</deferred>

## Plan split

Fifteen plans (above the 9 to 12 aim: HTTP and access control, identity, loader, host areas and slot shapes each needed their own). At most 5 tasks each. Two plans in one wave never write the same file (D-05).

| Plan | Title | Repository | Wave | depends_on | Key files |
|---|---|---|---|---|---|
| 03-01 | Repository bootstrap, runtime scaffold, config, logging, CI guards | runtime (also cli, plugin-template, workspace) | 1 | none | `repos.json`, `src/config/`, `src/log/`, `tools/check-deps.mjs`, `ci.yml` |
| 03-02 | System store, migration runner, boot record | runtime | 2 | 03-01 | `src/store/`, `migrations/core/0001*`, `tools/check-sqlite-api.mjs` |
| 03-03 | SDK 0.2.0: host contract, conformance suite, scan, limits | plugin-sdk | 2 | none | `src/host-contract.mjs`, `src/conformance/`, `src/scan.mjs`, `src/host-fake.mjs`, `package.json` |
| 03-04 | Contracts 0.2.0: 19 slot shapes, schema, sync tool, `required` flag | contracts | 2 | none | `slot-shapes/*.json`, `schemas/slot-shape.schema.json`, `tools/slot-shapes-sync.mjs`, `specs/slot-*.md` |
| 03-05 | Crypto, secrets vault, audit writer | runtime | 3 | 03-02 | `src/crypto/`, `src/secrets/`, `src/audit/`, `migrations/core/0010*` |
| 03-06 | HTTP route layer, validation, headers, health, metrics, tracing | runtime | 3 | 03-01 | `src/http/`, `src/validate/`, `src/obs/`, `tools/check-routes.mjs`, `tools/check-boundaries.mjs` |
| 03-07 | Shape-driven slot suites, 19 reference plugins, generator, CI guard | plugin-sdk | 3 | 03-03, 03-04 | `src/slot-suite.mjs`, `slot-suites/*`, `fixtures/slots/*`, `tools/gen-slot-suites.mjs` |
| 03-08 | Identity, sessions, sign-in, lockout, outbox | runtime | 4 | 03-05, 03-06 | `src/auth/`, `migrations/core/0020*` |
| 03-09 | RBAC, actors, API keys, permission cache | runtime | 4 | 03-05, 03-06 | `src/rbac/`, `src/cache/`, `migrations/core/0030*` |
| 03-10 | Plugin template and CLI (create, dev, test, validate, publish) | cli, plugin-template | 4 | 03-03, 03-07 | `cli/src/`, `cli/bin/`, `plugin-template/templates/` |
| 03-11 | Loader pipeline, registry, layers, dormancy, settings | runtime | 5 | 03-02, 03-03, 03-05, 03-09 | `src/loader/`, `migrations/core/0040*` |
| 03-12 | Setup mode, first superadmin, kernel assembly, entry point | runtime | 5 | 03-06, 03-08, 03-09 | `src/setup/`, `src/kernel/assemble.mjs`, `src/main.mjs`, `migrations/core/0050*` |
| 03-13 | Host areas, plugin data backend, dispatch, capability enforcement | runtime | 6 | 03-11, 03-12 | `src/host/`, `src/data/`, `migrations/core/0060*` |
| 03-14 | Guard and breaker, scan wiring, approval, feature registry, boundary checks | runtime | 7 | 03-13 | `src/guard/`, `src/loader/approve.mjs`, `src/features/` |
| 03-15 | Container, compose, SIGTERM, doctor, conformance on both hosts, gate, owner checklist, records | runtime (also plugin-sdk, workspace) | 8 | 03-01 to 03-14 | `Dockerfile`, `compose.yaml`, `src/ops/`, `test/conformance.test.mjs`, summary and decision-log text |

Plan 03-15 is the largest; its planner may split it into an ops plan and a gate plan (03-15, 03-16) if it exceeds the size limit.

### Coverage table (one primary owner per id)

| Plan | Requirement ids |
|---|---|
| 03-01 | DEP-02, HKP-05, DEP-05, DEPB-01, DEPB-03, SEC-06, RT-01 |
| 03-02 | SYS-04, SYS-08, KRN-06, SYS-12, RT-02 |
| 03-03 | TRU-01 |
| 03-04 | none (owner addition: slot shapes; supports LAY-02 via the `required` flag) |
| 03-05 | SYS-10, SEC-07, KRN-05, KRN-08 |
| 03-06 | SEC-01, SEC-11, RBC-01, RBC-02, RBC-03, HDR-01, KRN-09 |
| 03-07 | none (owner addition: no slot suite reports shape pending) |
| 03-08 | AUT-01, AUT-02, AUT-03, AUT-04, HDR-03 |
| 03-09 | RBC-04, RBC-05, RBC-07, RBC-10, RBC-11, MTS-07, KRN-11 |
| 03-10 | PLG-01, PLG-07, PLG-08 |
| 03-11 | KRN-01, KRN-02, KRN-04, EXT-03, PLG-11, LAY-01, LAY-02, SYS-03, RBC-09 |
| 03-12 | SYS-01, SYS-02, RBC-08 |
| 03-13 | PLG-04, KRN-03 |
| 03-14 | PLG-02, TRU-03, LAY-03, EXT-01, SYS-11, EXT-04 |
| 03-15 | DEP-01, DEP-03, DEP-06, DEP-08, DEP-10, OPS-02 |

Total 65 ids, none missing, none twice (checked by script against the roadmap line).

---

*Phase: 3-SQLite kernel, loader, walking skeleton, testkit/template/CLI v0*
*Context gathered: 2026-12-02 (YOLO: decided by Claude from spike evidence and the Phase 2 code)*

## Build order rule (added after plan checks)

Cursor builds the plans one at a time in numeric order (03-01, 03-02, ... 03-16), never in parallel. Waves in the plan files only show which plans could run side by side. Several plans in the same wave append to the same shared files (public-surface list, runtime CHANGELOG, runtime test folders). Because the build is sequential, each plan must append to those files and never overwrite earlier content. Plan 03-15 splits into 03-15 and 03-16; the final records are in 03-16.
