# Phase 2: Platform contracts and SDK v0 - Context

Monorepo: read .planning/MONOREPO-OVERRIDE.md first; it overrides repository, path, publishing and testing mechanics for Phases 2 to 4.1 (D-104, D-105, D-106).

**Gathered:** 2026-12-02
**Status:** Ready for planning
**Mode:** Owner chose YOLO: Claude decided every gray area from the Phase 1 spike evidence. No questions were asked. The owner can revise any decision before planning.

<domain>
## Phase Boundary

Specify the most volatile interfaces minimally and prove them against a fake host: the manifest schema, the slot registry, the money and tax spec with golden vectors, the idempotency protocol, the transaction-context model, the plugin lifecycle, and the plugin data API shape. Ship SDK v0 with an always-serialize loopback transport, public-surface diff tooling, and the polyrepo day-one tooling (workspace meta-checkout, cross-repo CI, lockstep release, single brand module, rules and commit hook in the first repository, RFC process and changelog template, Biome plus TypeScript 7).

Not in this phase: the real RPC transport (Phase 7), the loader and setup mode (Phase 3), the Postgres plugin itself (Phase 4), any core plugin, the registry, the admin, the generated client.

Requirements: PLG-03, EXT-02, EXT-09, EXT-10, TRU-04, CDM-01, CDM-15, DX-03, DX-04, DX-06, DX-10, DX-11, DX-12.

</domain>

<decisions>
## Implementation Decisions

### Where the work lives
- **D-01:** Phase 2 builds three new repositories (GitHub names `contracts`, `plugin-sdk`, `workspace` under the organization; npm packages `@stallforge/contracts` and `@stallforge/plugin-sdk` once the scope is registered), created by Cursor beside this documents folder: `contracts` (schemas, specs, vectors, RFC and changelog templates, public-surface list, brand module), `plugin-sdk` (SDK v0, fake host, loopback transport; the design documents already call this repository plugin-sdk, and `sdk` there means the later generated storefront client), and `workspace` (meta-checkout, cross-repo CI, lockstep release). `spike-lab/` stays as read-only evidence. Drafted code in `spike-lab/lib-sdk/` (manifest schema, facade, loader, loopback transport, plain-data check) is the starting point and is copied, never imported. — **Reversibility:** costly — repository boundaries are published contracts once a second repository depends on them.
- **D-02:** The product name must not appear in source code (`.mjs`, `.ts`, `.js`, workflow files) outside one brand module in `contracts` (`brand`: display name, package scope, CLI name; no domain, because the project is open source and has none). Metadata files may carry the name because package names need the scope: `package.json`, `package-lock.json`, `README.md`, `CHANGELOG.md`, `repos.json`, and the rules and hook text. The CI brand check enforces the source-code rule and keeps those metadata files in one allow-list. The workspace file has a neutral name (`polyrepo.code-workspace`). The rename script changes the brand module and the `scope` field in `repos.json` and prints the metadata files that still need a manual edit. The name is the placeholder `stallforge`. The last plan of the phase is a freeze gate that stops until the npm scope is registered or the owner records an explicit waiver (the GitHub organization is already registered; there is no domain). — **Reversibility:** reversible — one module, one script, a short metadata list.
- **D-21:** Cursor workspace and repository layout are part of the plans, not a separate manual step. Plan 02-01 starts by writing a text layout note and a minimal multi-root workspace file in the parent folder (`planning` plus `contracts`), creates `contracts` as a sibling of the planning repository (never inside it), and installs the rules and hooks in it. Every plan names the repository it works in and its path, and tells Cursor to run git as `git -C <path>`, to confirm which repository it is in before committing, and to ask the owner before the first push or the first GitHub repository creation. Each later plan that creates a repository adds its folder to the workspace file. In plan 02-07 the `workspace` repository takes over that file and regenerates it from `repos.json`. — **Reversibility:** reversible.

### Manifest v0 (PLG-03, EXT-02)
- **D-03:** The manifest is static JSON, validated against one JSON Schema (draft 2020-12, checked with Ajv strict) before any plugin code runs. It carries `manifest_version: 0`. Unknown top-level fields are rejected (no `x-` extension space in v0). Required: name, version, license, type, `sdk` range, capabilities. Everything else in PLG-03 is optional, defaulting to empty, and validated when present: network domains, features provided, slots filled (each with a mode claim), dependencies, settings schema, policies, tables, routes, screens, admin extensions, actions, events subscribed and emitted, order states and transitions, translation files, webhooks. — **Reversibility:** one-way — a published manifest schema breaks every plugin when its shape changes.
- **D-04:** Settings schema supports a write-only secret setting, declared as `type: "secret"` (no default value allowed; forced change FC-4). Secrets never appear in logs, admin responses, exports or the plugin's own reads. The plugin does not read secret values: the host substitutes them into outbound calls (D-12) or computes with them (D-12). — **Reversibility:** costly — secret handling is relied on by every payment-style plugin.
- **D-05:** Inbound webhooks are declared in the manifest as `webhooks: [{ name, handler }]`. The host routes `POST /webhooks/<plugin>/<name>`, calls the exported handler with `{ headers, body_text, body_base64 }`, guarantees lowercase header names and the raw body byte for byte, and answers with the handler's returned `{ status, body_text }` (forced change FC-2). — **Reversibility:** one-way — webhook receivers rely on raw-body guarantees.
- **D-06:** Tables are declared in the manifest with columns, a closed type set (`text`, `integer`, `bigint_string`, `boolean`, `timestamp_iso`, `json`, `money`), unique keys and indexes (forced change FC-5). Tenant and store scope columns are never declared by plugins: the host adds them to every table and every query (CDM scope rule). Migrations are the host's job in Phase 3/4; Phase 2 specifies the declaration only. — **Reversibility:** one-way — declared tables become real data.

### Slot registry (EXT-10)
- **D-07:** `contracts` holds one `slots.json`: slot name, mode (`exclusive`, `multi`, `fan-out`), contract version, status. Every slot is `experimental` until two implementations exist. The mode list is exactly the D-57 list in EXT-10. A manifest that claims a mode different from the registry fails validation; a second claimant of an exclusive slot fails at activation (tested in the fake host). A contract test suite file exists per slot, even if v0 holds only the shape and one example case. — **Reversibility:** costly — slot names and modes are cited by plugins.

### Data API shape (TRU-04, CDM-15)
- **D-08:** A plugin reaches data only through brokered, declarative operations: `data.get`, `data.list`, `data.insert`, `data.insert_if_absent`, `data.update` (with `expected_version`), `data.delete`, and `data.batch`. There is no raw SQL for any plugin (spike 9: with only row-level security, rewriting the context leaked 5,000 rows; with the layer's operations, 0 of 33 attacks leaked). No callbacks cross the SDK (spike 18), so there is no open transaction: `data.batch` runs a list of write operations atomically with preconditions (all or nothing), which also covers atomic de-duplication (forced change FC-3). `data.list` returns a page and a cursor string, never a stream. — **Reversibility:** one-way — every plugin is written against this shape.
- **D-09:** List queries use cursor pagination, allow-listed filters, sort and field selection (CDM-15). Filters and sorts are only allowed on `id`, on columns that have a declared index, and on unique-key columns (a unique key is an index). — **Reversibility:** costly.
- **D-10:** Sensitive atomic work is a named coarse host operation, not plugin SQL: for example stock reservation (spike 10: conditional update, ordered locking, hot row at 50 reservations per second) and the cart-completion lock (spike 13). v0 specifies only the operation shapes; Phase 5 and 6 implement them. — **Reversibility:** costly.

### Transaction context and lifecycle
- **D-11:** Transaction-context model: the host sets tenant and store context once per database transaction, batched, and not per statement (spike 9: 16% overhead batched against 212% per statement, with the 10% bar missed, so the adopted rule is application-layer predicate injection as the enforcement and row-level security as a CI-verified backup). On the RPC transport the plugin never holds a transaction; it sends one `data.batch`. The lifecycle is `activate(ctx)`, `routes`, `dispose()`. `dispose()` must await closing everything the plugin opened. Timers and jobs go through registrar functions on the context, never raw `setInterval`, and the testkit fails a plugin that leaves a raw timer (spike 4 raw-timer control). The host counts loaded plugin versions since the last restart and the contract exposes it for the admin "restart recommended" notice after about 10 versions (spike 2: about 2 MB resident per loaded 256 KB bundle, and ES modules are never evicted). — **Reversibility:** one-way — plugin authors write against the lifecycle.

### SDK surface (spikes 17 and 18, forced changes)
- **D-12:** SDK v0 areas, all async and plain-data only: `data`, `events` (names of exported handlers, no functions), `jobs`, `settings`, `network.fetch`, `crypto`, `audit`, `i18n`. Rules from spike 18: dates are ISO strings, binary is base64 text, `undefined` is rejected (omit or null), errors are plain `{ code, message, details }`, money is a string of minor units, numbers are only counts and sequences. `network.fetch` returns `{ status, headers, body_text }`, takes `timeout_ms` (default 10 000, maximum 30 000) and offers `response: 'json'` (forced change FC-6); secret placeholders in headers and body are substituted by the host. `crypto` offers `hmac` (SHA-256, key named by a secret setting, so the plugin never reads the key), `random_bytes`, `sha256` and constant-time compare (forced change FC-1). — **Reversibility:** one-way — the public surface.
- **D-13:** `contracts` holds a closed list of error codes (forced change FC-8) and an event catalog for the payment slot (forced change FC-7) starting with `payment.status_changed`; additions go through the RFC process. The stable API error envelope for HTTP (CDM-15) reuses the same codes. — **Reversibility:** costly.

### Money and idempotency specs (CDM-01)
- **D-14:** Money on the wire is a string of integer minor units plus an ISO 4217 currency code, with an exponent lookup. Tax rates are integer basis points (for example 825 for 8.25%); decimal-string rates are not in v0 and need an RFC. Rounding is per line only, in the cart's named mode (`half_up` default, `half_even` allowed). The spec is `contracts/money.md` plus the 61 golden vectors from spike 12 and a reference function carried over from `spike-lab/spike-12-money-vectors/money.mjs`. Largest-remainder allocation, the cumulative refund rule and `keep_gross`/`keep_net` are as in the spike's `RULES.md`. The spec is marked **provisional**: the owner accepted Cursor's own spot-check on 2026-12-02 and no human has checked a vector, so a human spot-check is a listed gate before any money code is released as 1.0. — **Reversibility:** one-way — stored amounts and refunds depend on these rules.
- **D-15:** Idempotency protocol: header `Idempotency-Key`; scope tuple (tenant, store, caller identity, route template); request hash is SHA-256 of the canonical body; states `in_flight` and `completed`; default TTL 24 hours. Same key and different hash gives an error `idempotency_key_reuse`; a repeat while in flight gives HTTP 409 with `Retry-After`; a repeat after completion replays the stored response with the header `Idempotent-Replayed: true`. — **Reversibility:** one-way — clients retry against it.

### Stability and process (EXT-09, DX-03, DX-04)
- **D-16:** The SDK is under semver. `contracts/public-surface.json` lists every exported symbol with its signature hash and stability (`stable` or `experimental`). A CI tool diffs it against the last release and fails the build on a removed, renamed or changed `stable` entry unless the major version changes (pre-1.0: a minor bump plus a changelog migration note). `experimental` entries may change in a minor release. Plugins declare an `sdk` range, checked at load. — **Reversibility:** costly.
- **D-17:** The RFC process and changelog template live in `contracts` (semver, migration notes, deprecation announced in advance). The 14-day public discussion for breaking changes starts at the first public release; before that, an RFC is a recorded decision with its rationale. — **Reversibility:** reversible.

### Polyrepo day-one tooling
- **D-18:** `workspace` holds `repos.json` and a plain-Node script (no dependencies) that clones every repository side by side. A GitHub Actions workflow in `contracts` runs the integration tests of `plugin-sdk` and the other dependents on every `contracts` change, using each repository's `active-dev` head. One release script publishes lockstep pre-1.0 versions through npm trusted publishing on GitHub-hosted runners. The revisit trigger from the decision log stands: 5 repositories touched in 3 consecutive logical changes. — **Reversibility:** costly.
- **D-19:** The first repository (`contracts`) installs the common rules, the project rules, commitlint and husky, DCO sign-off on, and the plans tell Cursor to keep plan, requirement and decision numbers out of git (D-91 conventions). Each later repository gets the same set on creation. — **Reversibility:** reversible.
- **D-20:** Tooling pins from the stack research and verified by Phase 1 probes: TypeScript 7.0.2 for type-checking with `@typescript/typescript6` aliased only for tools that need the compiler API (probe a passed), Biome for lint and format, Node 26 as the image and primary CI target with a Node 24.15 floor in the CI matrix, Bun not claimed. Rolldown is not used in this phase (nothing is bundled yet); its exact pin and the byte-identical rebuild check (probe b passed) move to the plugin template work in the next phase. — **Reversibility:** reversible.

### Claude's Discretion
- Exact file layout inside each repository, test file names, and the names of internal helper modules.
- The wording of readable manifest validation errors (they must name the field path and the rule broken).
- The closed list of error codes and the initial payment event catalog beyond the examples named above, to be drafted from `spike-17-slot-reality/forced-changes.md` and `FAKEPAY-API.md`.
- Which Phase 1 probe outputs are copied into fixtures.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing. Read slices, not whole files.**

### Phase decisions and evidence
- `.planning/ROADMAP.md` lines 55-65 — Phase 2 goal and five success criteria.
- `.planning/REQUIREMENTS.md` — PLG-03, EXT-02, EXT-09, EXT-10, TRU-04, CDM-01, CDM-15, DX-03, DX-04, DX-06, DX-10, DX-11, DX-12 (find by id with Grep).
- `09-decision-log.md` — D-9 (no-restart enable, confirmed), D-25, D-37, D-57 (slot modes), D-91 (engineering conventions), D-93, D-95 to D-97.
- `.planning/phases/01-spike-lab-and-spec-hardening/verdicts/INDEX.md` — all Phase 1 judgments.

### SDK and plugin contract evidence
- `spike-lab/spike-17-slot-reality/forced-changes.md` — the 8 forced SDK changes (FC-1 to FC-8).
- `spike-lab/spike-17-slot-reality/SDK-DOCS.md` and `FAKEPAY-API.md` — the SDK stand-in and the payment slot contract.
- `spike-lab/spike-18-loopback/VERDICT.md` (Notes) — the plain-data rules.
- `spike-lab/lib-sdk/` — manifest schema, facade, loader, loopback transport, plain-data check, fake host (copy, do not import).
- `spike-lab/spike-01-plugin-load/` — the hello plugin and malformed-manifest cases.

### Data, money, lifecycle evidence
- `spike-lab/spike-09-tenant-scoping/VERDICT.md` — context cost, raw-SQL leak, adopted fallback.
- `spike-lab/spike-10-stock-reservation/VERDICT.md` and `spike-lab/lib-stock/` — reservation shape.
- `spike-lab/spike-12-money-vectors/` — `RULES.md`, `vectors.json`, `money.mjs`, `reference_decimal.py`.
- `spike-lab/spike-02-bundle-memory/VERDICT.md` and `spike-04-drain-swap/VERDICT.md` — memory per version, timer and handle rules.

### Rules and process
- `.cursor/rules/` — Cursor rules, commit hook, branch and testing rules.
- `.planning/research/STACK.md` — pins and the decision verification matrix.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `spike-lab/lib-sdk/` (manifest.schema.json, facade, loader, plain-data check, direct and loopback transports, fake host): the working draft of what SDK v0 formalises.
- `spike-lab/spike-12-money-vectors/money.mjs` plus `vectors.json`: the reference function and golden vectors for the money spec.
- `spike-lab/spike-18-loopback/suite.mjs` and `adversarial.mjs`: the contract suite and rejection cases for the loopback transport.

### Established Patterns
- Results and verdicts follow `thresholds.json` check ids; contract tests should record pass or fail the same way.
- Plan documents embed the drafted code, and Cursor creates the files, runs them and fixes minimally.

### Integration Points
- The `plugin-sdk` repository imports only `contracts`; plugins import only `plugin-sdk`; core names no plugin (LAY-03).
- The fake host in `plugin-sdk` is what Phase 3's real loader replaces behind the same interface.

</code_context>

<specifics>
## Specific Ideas

- Carry forward three recorded caveats: (1) the money vectors have no human spot-check yet, so the money spec ships as provisional; (2) spike 16 used one vendor (two projects) and logged a certificate-verification error, which matters for Phase 4, not here; (3) spike 04 passed only after its harness was fixed, so the lifecycle tests must include the raw-timer control from the start.

</specifics>

<deferred>
## Deferred Ideas

- Real RPC transport and child-process plugins: Phase 7.
- Loader, setup mode and the testkit CLI: Phase 3.
- Decimal-string tax rates, OpenAPI 3.2, a second SDK transport beyond loopback: later, by RFC.
- Hot-load optimisation for the per-version memory growth (for example worker isolation): after alpha, only if the restart notice proves too disruptive.
- Second managed Postgres vendor for spike 16: before Phase 4 relies on pooled connections.

</deferred>

---

*Phase: 2-Platform contracts and SDK v0*
*Context gathered: 2026-12-02 (YOLO: decided by Claude from spike evidence)*
