# Architecture Research

**Domain:** Plugin-first headless commerce platform (tiny kernel, plugin SDK, signed plugin registry, polyrepo (superseded by D-104, 2026-12-05: core is one monorepo; research kept as history), one developer)
**Researched:** 2026-11-30
**Confidence:** MEDIUM-HIGH. Component boundaries are HIGH, because the documented design agrees with every comparable system studied. Build order is MEDIUM, because it is derived from dependency analysis of the documents and has no measured data. Risk findings are MEDIUM, and each is tagged below.

**Scope note.** The architecture in `02-architecture.md`, `04-plugin-system.md` and `06-setup-database-and-deployment.md` is NOT redone here. This file does four things: (1) checks it against comparable systems, (2) confirms the component boundaries and data flows, (3) proposes a build order with spike gates, (4) flags what the documents under-weight. Confidence tags: `[HIGH]` is an official source read this session or a direct reading of the project documents. `[MEDIUM]` is a corroborated secondary source or well-established engineering knowledge. `[LOW]` is a single unverified source, which is not to be treated as authoritative.

---

## Standard Architecture

### Verdict on the documented architecture

The three-layer design (kernel, required core plugins, optional plugins, with slots and an SDK as the only door) matches how every comparable plugin host is built. The structural choices are sound. The weaknesses are not in the layering. They are in **cross-cutting contracts that no layer owns**: the transaction context, the plugin data API, cross-plugin reads, and the plugin lifecycle under app swap. They are covered in "Architectural Risks the Documents Under-Weight".

### System overview (confirmed, with the gaps drawn in)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ CLIENTS      Storefront (Next.js starter)   Admin SPA   Other API clients │
│              (all through REST/OpenAPI; admin uses only the public API)   │
├──────────────────────────────────────────────────────────────────────────┤
│ EDGE         Stable fetch handler ──► current App instance (swap target)  │
│              Cache-Control per route, purge events, per-process rate limit │
├──────────────────────────────────────────────────────────────────────────┤
│ OPTIONAL PLUGINS (one repo each, from template)                           │
│   payments · carriers · tax svc · search · SMTP · S3 · CDN · auth · ...   │
├──────────────────────────────────────────────────────────────────────────┤
│ REQUIRED CORE PLUGINS (one repo each, same SDK)                           │
│   postgres · regions/stores · catalog · pricing · inventory · promotions  │
│   customers · cart/checkout · orders · payment/ship/tax defaults          │
│   notifications · files · translations · webhooks · admin · bulk APIs     │
│   ┌───────────────────────────────────────────────────────────────────┐   │
│   │ GAP A: read composition (catalog+price+stock in one response)      │   │
│   │ GAP B: transaction context shared across plugin service calls      │   │
│   └───────────────────────────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────────────────┤
│ PLUGIN SDK  ("only door": per-plugin capability facade, two transports)   │
├──────────────────────────────────────────────────────────────────────────┤
│ KERNEL (runtime repo)                                                     │
│   boot/config · setup mode · plugin loader/manager/installer · app builder│
│   RBAC · settings/secrets · audit · scoped data layer · outbox · idempotency
│   number series · scheduler · write gate · health/metrics/tracing         │
├──────────────────────────────────────────────────────────────────────────┤
│ STATE   SQLite system store (setup mode + boot record)                    │
│         PostgreSQL (commerce + system tables after the switch)            │
│         Data directory (bundles, uploads, master key unless env-supplied) │
└──────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component (repo) | Responsibility | Talks to | Must NOT |
|---|---|---|---|
| `contracts` | Manifest JSON Schema, event envelope and catalog, error model, scope/actor types, slot registry (names and modes), per-domain OpenAPI and service-contract types | Nothing (leaf) | Contain behavior or runtime code |
| `plugin-sdk` | `definePlugin`, capability facade types, the two-transport interface, data, events, routes, settings, jobs, numbers APIs | `contracts` | Import the runtime; hold core-plugin service types (see Risk 5) |
| `runtime` (kernel) | Everything under "Kernel" above | `contracts`; implements the host side of `plugin-sdk` | Name any plugin; import any plugin package (CI-enforced, PLG-11) |
| `core-plugin-postgres` | The commerce DB provider, the Postgres driver (not in core, D-58), migrate-and-swap target, scope-injecting data API | `plugin-sdk` | Be optional; it is the first plugin loaded in every install |
| `core-plugin-*` (domain) | Domain tables, services, routes, policies, events, slot defaults | `plugin-sdk`, other core plugins through declared capabilities | Add columns to another plugin's tables; call the runtime directly |
| `plugin-testkit` | In-memory host for tests, per-slot contract suites, transport-parity runner | `plugin-sdk` | Diverge from the real host (see Risk 7) |
| `cli` | `create/dev/test/validate/publish` plus runtime ops (migrate, export, doctor, demo) | `plugin-testkit`, `runtime` | Be needed to boot an instance |
| `plugin-template` | One folder per plugin type (generic and payment first) | Copied by `cli create` | Carry logic |
| `registry` | Signed index, isolated rebuild CI, automated review gate, key rotation docs | Plugin repos (listing), kernel installer (consumer) | Run on instances |
| `admin`, `sdk` (client), `storefront-starter` | Manifest-driven SPA, generated typed client, reference storefront | Public API only | Reach into the kernel, or have a private API |
| `infra`, `dev-config`, `docs` | Compose, k6, nightly integration, shared lint/TS config, docs site | All, read-only | Block releases of other repos |

### Comparable systems: what they confirm and what they warn about

| System | Structure | What it confirms for this design | What it warns about |
|---|---|---|---|
| **Medusa v2** `[HIGH]` for modules and links, `[MEDIUM]` for plugin install | Isolated modules with no foreign keys across modules, module links plus a Query/Index layer for cross-module reads, workflows (saga) for mutations, swappable infrastructure modules (event bus, cache, locking), loaders at boot, plugins as npm packages that are built and installed into the app | The slot concept is Medusa's "architectural module" and "provider" pattern. Per-domain isolation is the right unit | **Medusa had to add links and a query layer after isolating modules.** Catalog, pricing and inventory are separate plugins here too, so the same read-composition need will appear in Phase 3 (Risk 5). Medusa plugin changes follow build, install, restart. No-restart enabling is this project's own novelty, not a proven pattern |
| **Vendure** `[HIGH]` plugin shape, `[MEDIUM]` queue | A plugin is a NestJS module with metadata. The `configuration` function mutates the config before bootstrap. Lifecycle hooks run in both server and worker contexts | Plugins composed through declared metadata, with a stable lifecycle contract. Vendure's server/worker split shows plugin lifecycle code must know which process context it is in | Composition happens at bootstrap, so a restart is the norm. Vendure's default job queue is database-backed (from general knowledge, not re-verified), which supports D-7 at modest scale |
| **VS Code** `[HIGH]` | Extensions run in a separate extension-host process. Manifest-declared contribution points and lazy activation events. Async API | Manifest-first, async-only, serializable API is the mainstream design. Process separation is for stability and performance | The extension host is **not** a security boundary. Extensions run with the host's privileges, and marketplace review and scanning do the real work. This matches D-42 honesty and shows the review pipeline is the real product |
| **Grafana** `[HIGH]` for process model, `[LOW]` for current signature rules | Backend plugins are separate processes over gRPC (HashiCorp go-plugin). Signature levels. Unsigned plugins are not loaded by default | Tier 1 (child process plus RPC) is a proven pattern. Default-deny for unsigned plugins fits D-43 | In Grafana the out-of-process path is the **primary** path. Here it is a late-built tier 1 for the unreviewed minority, so it will get the least testing |
| **Backstage** `[HIGH]` | Plugins expose typed extension points. Modules extend a plugin only through them. Plugin code, extension-point types and implementations are separate packages (`-node`, `-backend`, `-backend-module-*`). Composition is static in a `backend` package. A new backend system replaced the old one (alpha announced Feb 2023) | Slot equals extension point. "Only through the registered interface" equals "SDK only door". Separate type packages for service contracts are the way to avoid plugin-to-plugin implementation coupling | **A mature project redid its plugin API after years.** Keep the SDK pre-1.0 deliberately and do not freeze it at the end of Phase 1 |

**Convergent pattern.** Every comparable keeps first-party and core plugins in the same repository as the host (Medusa, Vendure, Backstage, VS Code's built-in extensions, Grafana's core plugins) `[MEDIUM]`. The documented design instead splits them into one repo each. See "Polyrepo coordination" in the risks.

---

## Recommended Project Structure

### Repository graph (confirmed from `02-architecture.md` section 11, with dependency corrections)

```
contracts ◄── plugin-sdk ◄── plugin-testkit ◄── cli
    ▲              ▲              ▲             │
    │              │              └─ plugin-template (copied by cli)
    │              └── core-plugin-*  (each: sdk + testkit; may use other plugins' CONTRACT packages only)
    └── runtime (kernel; implements the SDK host side; never imported by plugins)
registry ─lists→ plugin repos        sdk-client ◄─ contracts      admin, storefront-starter ◄─ sdk-client
```

Dependency corrections to the documented graph:
- `core-plugin-X` depends on `core-plugin-Y` at runtime through the manifest `dependsOn`. At build time it must depend on a **contract package** for Y (types only), never on Y's implementation. The documents do not say where these live (Risk 5).
- `cli` depends on `runtime` only for ops commands. Keep that edge optional (a separate entry point), or `cli create/test` drags the kernel into every plugin author's install.

### Suggested internal layout of the `runtime` repo

```
src/
├── boot/            # config schema (Ajv), boot sequence, boot record, setup mode state machine
├── app/             # buildApp(state) -> Hono app; stable handler; swap controller; write gate
├── plugins/         # manifest validation, topo sort, bundle store, installer, facade builder, lifecycle
├── system/          # system-store adapter (SQLite/PG portable SQL), migrations runner, settings, secrets
├── security/        # RBAC engine, route-policy registry, sessions, setup token, MFA
├── data/            # scoped data layer, transaction context, idempotency, number series
├── events/          # outbox writer, dispatcher with per-subscriber cursors, scheduler
├── ops/             # health, metrics, tracing, doctor, maintenance mode
└── host-conformance/ # test suite run against BOTH this host and the testkit's fake host
```

### Structure Rationale

- **`app/` is separate from `plugins/`.** The route table is rebuilt on every swap, while plugin instances live from activation to deactivation. Keeping them apart is what stops `register()` re-running on every swap (Pattern 2).
- **`host-conformance/`** exists because two host implementations exist (the real kernel and the testkit's fake). Without a shared suite they drift (Risk 7).
- **`data/` owns the transaction context.** Number series, outbox and idempotency all need "inside the caller's transaction" (NUM-02, KRN-07), so they sit on one primitive.

---

## Architectural Patterns

### Pattern 1: One `buildApp(state)`, used by boot, swap and restart
**What:** The boot sequence (step 5 of `02` section 4), the hot-activation swap and the supervised-restart fallback all call the same function. It builds the app from persisted state (installed plugins, settings, plugin-set epoch).
**When:** Always. It makes the D-9 bet cheap to lose. If spikes 2 to 4 fail, activation becomes "persist, then exit and let the container restart policy re-boot". Nothing else changes.
**Trade-offs:** `buildApp` must be pure and idempotent. That is a discipline cost, and it is also good design.
```typescript
// kernel: the only place routes are assembled
function buildApp(state: InstanceState, live: LivePlugins): Hono {
  const app = new Hono()
  mountCoreRoutes(app, state)
  for (const p of live.inTopologicalOrder()) p.mountRoutes(app) // pure; no side effects
  return app
}
// swap == boot-in-process:  handler.current = buildApp(state, live)
// fallback == process.exit(0) after persisting state; boot calls the same buildApp
```

### Pattern 2: Plugin instance lifecycle separate from the route table
**What:** `activate(ctx)` runs once per activation. It subscribes to events, registers jobs, opens resources, and returns a `dispose()` bound to an `AbortSignal`. `routes()` is a pure function called on each app build. The documented `register(sdk)` entry point mixes the two.
**When:** Decide in the SDK v0 lifecycle contract, before any core plugin is written.
**Trade-offs:** The SDK surface grows by two hooks. In exchange, a swap cannot duplicate subscribers or timers, and the testkit can assert "after deactivate, zero live handles" (use `process.getActiveResourcesInfo()`).

### Pattern 3: Contract suite extracted from the first implementation
**What:** Name every slot and fix its mode on day one (cheap, already decided in D-57). Write the typed contract and its suite when the first provider and the first consumer exist, by extracting the suite from the working default.
**When:** Per slot, at the point its core plugin is built.
**Trade-offs:** Contracts are frozen later, but they are right. This is the Backstage lesson. Designing about 15 slot interfaces before any implementer exists is speculative, while the SDK is declared pre-1.0 anyway.

### Pattern 4: Transactional outbox with per-subscriber cursors
**What:** Outbox rows are written in the state-change transaction. The dispatcher keeps one cursor per fan-out subscriber, claims rows with `FOR UPDATE SKIP LOCKED`, and treats a slow subscriber as that subscriber's problem only.
**When:** From the first event-emitting plugin.
**Trade-offs:** More tables, but retries, dead-lettering and replay (WHK-05, WHK-06) fall out for free.
**Caveat:** A serial or bigserial outbox id is **not** commit-ordered. A consumer that advances past id N can skip an uncommitted lower id. Use a consumer-side visibility rule such as a short lag window or `pg_snapshot_xmin`, or claim by status rather than by high-water mark `[MEDIUM]`.

### Pattern 5: Plugin-set epoch (generation number for config)
**What:** Reuse the boot-record generation idea (SYS-08) for the installed plugin set. Each process compares its loaded epoch with the persisted one.
**When:** Add the column on day one even though one process is the day-one limit (D-56). It is what makes "several API processes later" a configuration change and not a redesign, because a swap is per process.

### Pattern 6: Always-serialize dev transport
**What:** In the testkit and in dev mode, the in-process transport round-trips every SDK argument and result through `structuredClone` or JSON.
**When:** From SDK v0.
**Trade-offs:** Slower in test only. It is the cheap guard for the "two transports with identical typing" promise (D-37), because the RPC transport will not be built until Phase 4. Without it, official plugins will quietly depend on object identity, shared mutable objects, `Date` or `Map` values, and synchronous callbacks.

### Pattern 7: Walking skeleton before breadth
**What:** One plugin, end to end, through manifest, loader, facade, route, DB and test, before any second plugin. This is spike 1 promoted to production code, and it matches the roadmap's own solo rule in `08` section 5.

---

## Data Flow

### Request flow (read path, confirmed)

```
Browser ─GET─► CDN (allow-listed cache) ─miss─► stable fetch handler ─► current App
   App ─► route policy check (deny by default) ─► plugin route ─► service
   service ─► in-process cache ─miss─► scoped data layer ─► PostgreSQL
   (response carries explicit Cache-Control; private routes send no-store)
```

### Write path with transaction, outbox and idempotency (the flow the documents describe only in pieces)

```
POST /checkout/complete (Idempotency-Key)
 └─► route policy ─► capability facade ─► checkout pipeline (core plugin)
      BEGIN  ◄── transaction context created by the kernel data layer
        ├─ idempotency key claim            (kernel, same tx)
        ├─ inventory.reserve → commit       (inventory plugin service, JOINS the tx)
        ├─ orders.create + order snapshot   (orders plugin service, JOINS the tx)
        ├─ numbers.next("order")            (kernel, same tx, gapless)
        ├─ outbox.write(order.placed)       (kernel, same tx)
        └─ audit.write                      (kernel, same tx)
      COMMIT
 └─► AFTER COMMIT: cache invalidation, then dispatcher delivers outbox rows to subscribers
 External calls (payment capture) sit outside the tx, with idempotency keys and a compensation step (D-17)
```

The sequence only works if plugin-to-plugin service calls can join one transaction. In-process this is easy. Across the RPC transport it is impossible, because a transaction handle is not serializable. The documents do not reconcile these two statements (Risk 4).

### Plugin activation flow (no restart)

```
Operator "enable" ─► installer (verify SHA-256 + signature, store at content-hash path)
  ─► manifest validation (Ajv) + SDK range + dependsOn + slot conflict check
  ─► plugin migrations under migration lock ─► facade built from declared capabilities
  ─► activate(ctx) once ─► buildApp(state, live) ─► gate writes + drain (requests, jobs, timers, outbox dispatch)
  ─► handler.current = newApp ─► lift gate ─► old app released (old module code stays resident)
```

### Setup to PostgreSQL flow (confirmed, with one gap)

Setup mode on SQLite, then token, then superadmin, then attach `core-plugin-postgres`, then connect and test, then migrate (write gate, copy, verify, atomic swap, boot record). The copy is small (system tables only), which makes the cutover easier than its reputation. **Gap:** nothing in the documents says what serves the UI in setup mode (Risk 8).

### Key Data Flows

1. **Install flow:** registry index (signed, versioned, expiring) is verified by the kernel with the embedded root key. The bundle comes from the registry, which rebuilt it from tagged source, and its hash is checked. Then the activation flow above.
2. **Publish flow:** plugin repo `cli validate` and `cli publish`, then a pull request to `registry`. CI runs the isolated rebuild, forbidden-import and global scan, and contract suite. Human review applies on first listing or when capabilities grow. The index is signed in CI with the 90-day key.
3. **Event flow:** state change writes the outbox row in its transaction. The dispatcher delivers it in process to subscribers (fan-out). The webhooks plugin delivers it externally, signed and retried.
4. **Config epoch flow (needed before multi-process):** an admin action bumps the plugin-set epoch. Each process notices it by polling (LISTEN/NOTIFY does not work through a transaction-mode pooler) and swaps.

---

## Suggested Build Order

### Dependency graph (what must exist before what)

```
Spike lab (throwaway) ──► contracts v0 ──► plugin-sdk v0 ──► runtime A (SQLite kernel, loader)
                                                  │                    │
                                                  └──► testkit v0 + template v0 + cli v0 (create/test/validate)
                                                                       │
        hello-world plugin through loader + harness  ◄─────────────────┘   (walking skeleton)
                                                                       │
        DB provider contract ──► core-plugin-postgres ──► runtime B (migrate-and-swap, scoped data layer,
                                                           outbox, idempotency, numbers, scheduler, write gate)
                                                                       │
        hot activation (app swap, or restart fallback) ◄── spikes 2,3,4
                                                                       │
        core wave 1 (checkout skeleton) ──► PUBLIC ALPHA (D-50)
          regions/stores → catalog → pricing → inventory → customers(guest) → cart/checkout
          → payment+shipping+tax defaults → orders
                                                                       │
        core wave 2: promotions, notifications, files, translations, webhooks, bulk APIs, privacy
                                                                       │
        generated sdk-client ──► storefront-starter          admin shell ──► manifest-driven screens
        registry + installer hardening ──► directory (one-click) ──► child-process tier (tier 1)
                                                                       │
        infra: k6, backup/export/import, staging, demo data ──► hardening, pentest, legal, key ceremony
```

### Build order table

| # | Component | Repo(s) | Depends on | Gated by spike | Proof it is done |
|---|---|---|---|---|---|
| 0 | Spike lab | scratch workspace (not a product repo) | none | runs spikes 1 to 5, 9, 10 | Decision notes written back into the decision log |
| 1 | Platform contracts v0: manifest schema, scope/actor types, event envelope, error model, slot registry (names and modes only), database-provider interface | `contracts` | 0 | 1, 5, 9, 10 | Schema validates the hello plugin and the Postgres plugin |
| 2 | SDK v0: lifecycle (`activate`/`routes`/`dispose`), facade types, events, routes, settings, logger, data API, transaction context, in-process transport plus always-serialize mode | `plugin-sdk` | 1 | 1, 9, 10 | Hello plugin compiles and runs against the fake host |
| 3 | Kernel A on SQLite: env config schema, system-store adapter and boot record, setup token and superadmin, deny-by-default RBAC with the route-policy CI check, settings and secrets, audit, manifest validation, topological loader, facade builder, bundle store with hash verify, `buildApp`, health and graceful shutdown | `runtime` | 2 | 1 | Setup works; a plugin loads at boot with one capability enforced |
| 4 | Testkit v0, template v0 (generic), CLI v0 (`create`/`test`/`validate`); host-conformance suite | `plugin-testkit`, `plugin-template`, `cli` | 2, 3 | none | `cli create` to `cli test` passes against both hosts |
| 5 | Postgres plugin plus migrate-and-swap plus rollback; setup-mode UI (minimal, dependency-free) | `core-plugin-postgres`, `runtime` | 1 (db contract), 3, 4 | **5** | Forced verification failure rolls back; boot record generation enforced |
| 6 | Kernel B on Postgres: scoped data layer, transaction context, idempotency, number series, outbox with cursors, scheduler, write gate and maintenance mode, housekeeping | `runtime` | 5 | **9**, **10** | Two-tenant isolation tests; atomic reservation test passes |
| 7 | Hot activation by app swap (or restart-to-activate fallback) | `runtime` | 3, 6 | **2, 3, 4** | Enable and disable under load with no dropped writes; disposal test shows zero live handles |
| 8 | Core wave 1 (checkout skeleton) in this order: regions/stores, catalog, pricing, inventory, customers (guest), cart and checkout, manual payment/shipping/tax, orders. Pick the read-composition approach before catalog, pricing and inventory | one repo each | 4, 6, 7 | 10 (inventory) | One scripted end-to-end checkout on PostgreSQL via API only; **public alpha** |
| 9 | Core wave 2: promotions, notifications outbox, files, translations, webhooks, bulk APIs, privacy export and erasure; slot contract suites extracted per slot | one repo each, `plugin-testkit` | 8 | none | Phase 3 exit criteria in `08` |
| 10 | Generated client, admin shell (public API only), manifest-driven settings, declarative screens, starter storefront | `sdk`, `admin`, `storefront-starter` | 9 and stable domain OpenAPI | 8 (only for plugin UI layer 3) | Starter passes accessibility checks |
| 11 | Registry, installer hardening, signing, isolated rebuild gate, directory, `cli publish`, template types (payment next) | `registry`, `runtime`, `cli` | 7, 9 | **11a** (in-process install) | Plugin goes from `create` to listed and installed with one click |
| 12 | Child-process tier (RPC transport, brokering, supervision, instance setting) | `plugin-sdk`, `runtime` | 11 | **6, 7, 11b** | Unreviewed plugin installs only when the setting is on |
| 13 | k6 reference load test, backup and restore, staging flag, demo data, nightly integration, pentest, legal check, key ceremony | `infra`, `docs`, `registry` | 9 to 12 | none | `08` Phase 5 exit criteria |

### Spike gating (which spike decides which component)

The documented Phase 0 treats the eleven spikes as one block. They gate different things, and four can wait.

| Spike | Gates | Run before | Fallback if it fails |
|---|---|---|---|
| 1 Load a plugin, one capability, harness | Manifest schema, facade shape, SDK lifecycle | Contracts v0 | Rework the facade. Nothing is built yet, so this is cheap |
| 2 Memory per bundle hash | Restart-recommended threshold, upgrade policy | Row 7 | Lower the threshold. Real risk is live handles, not module bytes (see Risk 2) |
| 3 Hono rebuild time at 500 to 5,000 routes | Row 7, D-9 | Row 7 | Restart-to-activate (Pattern 1). Route count at 1.0 is probably far below 5,000 |
| 4 Drain-and-swap under load | Row 7, write-gate design | Row 7 | Same fallback. The write gate is still needed for migration and maintenance mode |
| 5 SQLite to Postgres cutover and rollback | Row 5, database-provider contract, boot record | Freezing the DB-provider contract | "Attach, write boot record, restart." The copy is small and the boot path is the same code |
| 9 Tenant scoping with per-transaction context | SDK data API, migration conventions, scope columns | SDK v0 data surface | Force RLS earlier. Changes the data API, so it must run before SDK v0 freezes |
| 10 Atomic stock reservation | SDK data API (needs conditional update or row lock), inventory | SDK v0 data surface | If the restricted query API cannot express it, widen the API. Do **not** give the inventory plugin a private DB back door |
| 6 IPC latency and spawn | Tier 1 transport only | Row 12 | Tier 1 stays optional or is dropped (it is already off by default) |
| 7 Permission flags actually block access | Tier 1 wording and defaults | Row 12 | Docs already call it a guardrail. Expect "guardrail only" `[HIGH]` (see Risk 1) |
| 8 Shared React under CSP | Plugin UI layer 3 only | Row 10, last | Ship layers 1 and 2 only, which cover settings and screens |
| 11 Install flow end to end | Installer, registry client | Row 11 | Split: 11a in-process install (after row 7), 11b child-process (after 6 and 7) |

### Where the documented phases should change

Five changes are proposed. Each is justified by an inconsistency inside the documents, not by taste.

| # | Documented | Proposed | Evidence |
|---|---|---|---|
| C1 | Phase 4 holds testkit, template and CLI, after Phase 3 core plugins | **Move testkit v0, template v0 and CLI `create/test/validate` ahead of Phase 3** (build order row 4). Keep `publish`, registry, directory and extra template types in Phase 4 | `04` section 5.1: passing the slot contract suite in `plugin-testkit` is "the definition of compatible", and core plugins can be replaced only by plugins that pass it (LAY-02). `02` section 11 diagram: core plugin depends on testkit and is "created from" the template. D-52: each core plugin repo is created from the template. Phase 3 therefore cannot start without them |
| C2 | Phase 0 runs all eleven spikes before Phase 1 | **Run 1, 2, 3, 4, 5, 9, 10 in Phase 0. Defer 6, 7, 8, 11** to the components they gate (see table) | `08` section 5 already sequences the child-process path after the in-process path. Spikes 6 and 7 gate only that tier. Spike 8 gates only plugin UI layer 3. Spike 11 needs the loader and an installer to exist. Spikes 9 and 10 are *more* urgent than documented because they shape the SDK data API |
| C3 | Phase 1 "contracts, plugin-sdk v0, RBAC design" then Phase 2 "runtime kernel", all-at-once | **Split Phase 2 into 2a (SQLite kernel, loader, hello plugin, testkit) and 2b (DB provider, Postgres, migrate-and-swap, data layer, outbox, hot activation).** Treat contracts as *platform* contracts first, with *domain* OpenAPI and service contracts delivered with each core plugin | `08` section 5: "after phase 2, get one plugin working through the loader before widening anything". Doing it after 2a rather than after 2b moves the first real SDK feedback earlier. Backstage rebuilt its plugin API after years, which is evidence against freezing the SDK on paper |
| C4 | Phase 3 is one block, and the public alpha sits between Phase 3 and Phase 4 as a milestone | **Split Phase 3 into 3a (checkout skeleton, row 8, public alpha) and 3b (the remaining core plugins, row 9)** | `08` section 3 and D-50 already put the alpha at the first end-to-end checkout, but the Phase 3 exit criteria require the whole list first. Splitting makes the milestone a phase boundary. It also means promotions, files, translations, webhooks and the reference admin are not needed for the first checkout |
| C5 | Phase 2 exit: setup works with a one-time token and a Postgres switch, with no UI named | **Add "setup-mode UI" explicitly to Phase 2b**, as a tiny dependency-free HTML page served by the kernel, not the admin SPA | The kernel dependency budget is Hono, Ajv and the OTel API (D-58). Core plugins, including the admin, stay dormant until a commerce DB is active (SYS-03). The first flow in the product (token, superadmin, attach Postgres, connect and test, migrate) therefore has no documented UI owner |

**Unchanged:** Phase 5 (hardening), the name gate placement, the deferrals in `08` section 4, and the final order of "contributor experience then storefront".

**Name gate timing (advice, not a change).** The name appears in every import specifier (`@project/plugin-sdk`), every manifest `name`, and every package name. Settle it before the *second* core-plugin repo is created (end of 2b), not at "before Phase 1 publishes". Rename cost grows with each repo. Until then, keep the scope in one config constant and use a workspace-local scope.

---

## Architectural Risks the Documents Under-Weight

Ordered by how much rework they can cause. Each has a recommended action. Risks 4 to 7 are not in the `08` risk register at all.

### Risk 1: In-process trust is weaker than the facade suggests `[HIGH]` for the mechanism, `[MEDIUM]` for severity
- The facade controls only what the SDK object offers. A tier 0 plugin still has the Node globals (`process`, `globalThis.fetch`, `eval`, dynamic `import()`). The CI scan in TRU-01 rejects file, network and child-process **imports**, and imports are not the only door. A plugin can reach `process.env`, the master key file in the data directory, and the SQLite system store (sessions, encrypted secrets) without importing anything the scan looks for.
- The `network.domains` allow-list constrains only the SDK's host `fetch`. Global `fetch` ignores it.
- "Reviewed" bundles inline their dependencies, so a human review of a plugin version is a review of a bundle that includes every transitive dependency. One maintainer cannot do this per release at volume (R-26).
- Node's permission model, which the child-process tier depends on, is stable but its own documentation says it is not a security boundary against malicious code. Known gaps in current docs: access through already-open file descriptors, access through `node:sqlite`, and inspector access to same-user processes `[MEDIUM]`. These come from v26 and v27 docs, so check them against Node 24 when running spike 7. The `node:sqlite` gap is directly relevant, because the system store file is SQLite.
- VS Code and Grafana confirm that process separation alone is not a security story. The marketplace and signing carry it.

**Actions.** (a) Extend the registry gate from "forbidden imports" to "forbidden globals and dynamic code" (`process`, `globalThis`, `eval`, `Function`, `import(`, `require`), as a floor and not a claim. (b) Default the master key to environment-supplied and derive per-plugin secret keys, so a stolen settings blob is not a master key. (c) Do not copy tier 0 into marketing as "trusted". (d) Consider one spike on a hardened-JS approach (SES compartments, as MetaMask Snaps uses) for tier 0 payment plugins. It is a `[LOW]` idea from general knowledge, not verified this session, and it may break npm compatibility. Treat it as a question to answer, not a recommendation.

### Risk 2: App swap hazards go beyond memory growth `[MEDIUM]`
- **Lifecycle conflation.** If swap re-runs `register(sdk)`, event subscribers, timers and pools duplicate. Fix: Pattern 2.
- **Handles, not bytes.** The documented risk (ESM modules cannot be unloaded) is real `[HIGH]`. Query-string re-import keeps every old module alive, and the Node maintainers' stance is that this is intended `[MEDIUM]`. But a few hundred KB of dead code per upgrade is minor next to a deactivated plugin's live `setInterval`, open socket, or pooled connection. Fix: the `dispose()` contract plus a testkit assertion, and make spike 2 measure handles as well as heap.
- **Swap cost.** The Hono router rebuild is unmeasured (spike 3). Long-lived requests (streaming uploads, SSE) pin the old app and delay old-instance release.
- **Multi-process.** A swap is per process. The moment a second API process exists, plugin enablement has to propagate. Add the epoch (Pattern 5) now.
- **Realistic churn.** Operators upgrade rarely. The leak risk sits in dev loops, CI, and "install, try, remove" evaluation sessions, which is what the "restart recommended" threshold already addresses. This risk is manageable if the fallback in Pattern 1 exists.

### Risk 3: Database-backed queue and locks: the limit is hygiene, not throughput `[MEDIUM]`
- Raw throughput is probably not the bottleneck. graphile-worker's own docs report more than 10,000 jobs per second in benchmarks (best case, single machine) `[MEDIUM]`, and the 2000-user target implies tens of checkouts per second. R-14 is right in direction and over-weighted in size.
- Real problems are:
  - **Table churn.** The outbox, idempotency and queue tables are write-then-delete, so dead tuples and index bloat build up. The 7-day pruning default in HKP-01 is generous for a high-churn table. Use short retention for processed rows and set autovacuum parameters explicitly on these tables.
  - **Poolers.** `LISTEN/NOTIFY` and session-level advisory locks do not work behind a transaction-mode pooler `[HIGH]`. The documents plan both a pooler (PRF-07) and "notification-based invalidation" (PRF-05). The scheduler's "once per tick" lock must use a transaction-level lock or a lock row, and the notification path needs a polling fallback.
  - **Commit order.** Serial ids are not commit-ordered, so a cursor-based dispatcher can skip rows (Pattern 4 caveat).
  - **Shared event loop.** Jobs run inside the API process (D-56), so CPU-heavy work (HMAC signing at volume, export streaming, housekeeping deletes, image work from a future plugin) competes with request handling. Cap job concurrency and move CPU-heavy tasks to `worker_threads`. D-56's reason (cache consistency) does not cover latency.
  - **Slow subscribers.** One slow fan-out subscriber must not stall the others (per-subscriber cursors).
- The k6 test in Phase 5 is too late to learn any of this. Run a small outbox soak test as part of kernel B.

### Risk 4: The transaction context is the missing cross-cutting contract `[HIGH]` that it is undefined, `[MEDIUM]` on impact
- The write path needs plugin services to join the caller's transaction (inventory commit, order create, number series and outbox in one transaction). The SDK is "async-only and serializable so every call can cross a process boundary" (D-37). A transaction handle cannot cross a process boundary.
- **Consequences.** Either the child-process transport cannot take part in transactions (acceptable, since the sensitive and transactional plugins are tier 0, but then say so, and "identical typing" is false for those methods), or the SDK models units of work as batched operations. Medusa avoided the problem by giving up cross-module transactions and using workflows with compensation `[MEDIUM]`.
- **Action.** Phase 1 exit criteria must include an explicit transaction-context model: an opaque token valid in-process only, a rule for which SDK methods accept it, and what the RPC transport does instead. Fold the test into spikes 9 and 10.

### Risk 5: Cross-plugin reads and where service contracts live `[MEDIUM]`
- **Reads.** Catalog, pricing and inventory are separate plugins, and a product list or detail response needs all three. `02` section 12 says the link mechanism is "not specified". Medusa isolated its modules and then built links plus a Query/Index module to solve exactly this `[HIGH]`. Without a decision, the options are N+1 service calls on the hottest read path (against the CDN and cache plan) or ad hoc coupling.
- **Action.** Decide before Phase 3a: a storefront read-model owned by one core plugin (catalog, or a thin composition plugin) that is built from events and cached, and invalidated by the same mutations (PRF-03). Keep it a read model, not a general link engine.
- **Service contracts.** The capability example in `02` section 5 calls `sdk.orders.list()`, which implies the SDK carries typed facades for core-plugin services. That would couple every core-plugin API change to an SDK release. Prefer Backstage's split: per-domain contract packages (in `contracts`, versioned independently) and a generic `sdk.services.get(token)` checked against capabilities.
- **OpenAPI.** Plugin routes are not in the static core spec, so the generated storefront client covers core routes only. The runtime should also serve a merged per-instance OpenAPI document built from plugin manifests. The reference app swap must rebuild it.
- **Plugin data API shape.** The documents say "a restricted query API that injects tenant and store scope" and nothing more. Raw SQL cannot be scope-injected safely, and Kysely is excluded from the core dependency list (D-58), though a plugin bundle may inline its own dependencies. This is the hardest SDK design decision. Leading option `[LOW]` as a starting hypothesis only: an SDK-defined small query-builder interface (select, insert, update, delete, `where`, `returning`, `forUpdate`, conditional update, transactions), implemented inside `core-plugin-postgres` with automatic scope predicates, and plain-SQL migrations per plugin. Spikes 9 and 10 must settle it.

### Risk 6: Polyrepo coordination for one developer `[MEDIUM]` (Superseded by D-104, 2026-12-05: core is one monorepo, so this risk no longer applies to core)
- The SDK is explicitly unstable until 1.0 (D-50, R-2). It also sits under every core plugin, the testkit, the CLI and the runtime. One pre-1.0 SDK change means a change in `contracts`, `plugin-sdk`, `runtime`, `plugin-testkit`, and N core plugins, each with its own pull request, CI run and version bump. Probably the worst repo layout for the most volatile interface. Every comparable keeps first-party plugins in the host repo (see the table above).
- The documented mitigations (compatibility ranges, nightly integration job, templates) are R-5. The nightly job is "run by hand at first" (`08` section 5), which is the wrong default when it is the only thing that detects cross-repo breakage.
- The monorepo rejection (D-11) is a locked decision, so this is not a proposal to reverse it. These are ways to keep it workable:
  1. **Do not create core-plugin repos early.** Create them in the order of build rows 8 and 9, and create repos 2 and later only after the name gate.
  2. **A workspace meta-checkout** (one folder, all repos side by side, local `workspace:` or link overrides) so a cross-repo change is one editing session and one test run. Build this in `dev-config` before the second repo exists.
  3. **Promote the integration job to day-one CI** the moment a second repo depends on the SDK. It must check out all repos at their `main` branches and run host-conformance plus every contract suite.
  4. **Release trains for pre-1.0.** Lockstep versions for `contracts`, `plugin-sdk`, `runtime`, `plugin-testkit` and the core plugins until SDK 1.0, using one changeset-style tool and one release command. Independent versioning starts at 1.0.
  5. **Revisit D-11 only if** a measured pre-1.0 change touches more than about five repos routinely. Record that trigger in the decision log now.

### Risk 7: The fake host in the testkit will diverge from the real host `[MEDIUM]`
- The documents give plugins a "fake runtime" in `plugin-testkit` and a real one in `runtime`. Contract suites validate plugins, and nothing validates the two hosts against each other. Core plugins passing in the fake and failing on the real kernel is the most likely cause of early "works on my machine" plugin reports.
- **Action.** Keep a `host-conformance` suite that runs the same SDK-behavior tests against both. Prefer building the testkit host by embedding the real kernel against an in-memory or SQLite provider (the kernel is small, and SQLite is already the system store) rather than reimplementing it.

### Risk 8: Setup-mode UI has no owner `[HIGH]` that it is unspecified
Covered in change C5. Also note the kernel is built on `node:sqlite`, which Node 24 documentation lists as stability 1.2 release candidate (promoted to RC in v24.15.0) `[HIGH]`. This is acceptable because it is used only in setup mode and for the boot record, and it is blocking-synchronous, so it must never touch commerce data. Pin the Node 24 minor version in the image and test on upgrades.

### Risk 9: The "tiny kernel" is mid-sized by feature count `[MEDIUM]`
The kernel list in `02` section 2 includes RBAC, MFA, audit, outbox, idempotency, number series, a scheduler, a write gate, export and import, a doctor command, an installer and a registry client. Each is justified (deny-by-default, atomic transactions). Together they are a mid-sized platform runtime, and R-1 and R-21 already worry about it. Keep a kernel feature ledger (one line per kernel feature, with the requirement that forces it into the kernel and not into a plugin) and review it at each phase boundary. Candidates that could be kernel-adjacent official plugins if size pressure appears: export and import, doctor, MFA, housekeeping.

---

## Anti-Patterns

### Anti-Pattern 1: Designing every slot contract before any implementer exists
**What people do:** Write 15 provider interfaces in the contracts phase.
**Why it's wrong:** `IPaymentProvider` and similar names are already marked provisional. Interfaces without a consumer are guesses, and Backstage's backend-system rewrite shows the shape of extension APIs changes with use.
**Do this instead:** Name slots and fix modes now. Freeze a slot's typings when its first provider and consumer exist (Pattern 3).

### Anti-Pattern 2: Presenting capability checks as isolation
**What people do:** Say "plugins are sandboxed by capabilities".
**Why it's wrong:** In-process plugins share the process, its globals and its files (Risk 1). The docs avoid the claim (D-42), and the marketing and admin UI wording must too.
**Do this instead:** Describe the real controls: review, signing, capability approval, off-by-default unreviewed plugins.

### Anti-Pattern 3: Running `register()` on every app build
**What people do:** Use one entry point for subscriptions, jobs and routes.
**Why it's wrong:** Every swap duplicates handlers and leaks handles.
**Do this instead:** Pattern 2.

### Anti-Pattern 4: Per-row cross-plugin calls on the storefront read path
**What people do:** Compose a product page from three plugin service calls per item.
**Why it's wrong:** N+1 on the hottest path, and it defeats the cache and CDN plan.
**Do this instead:** A cached, event-invalidated read model (Risk 5).

### Anti-Pattern 5: Hand-coordinating atomic changes across a dozen repos
**What people do:** Change the SDK, then chase pull requests.
**Why it's wrong:** The volatile interface sits at the bottom of every repo's dependency tree.
**Do this instead:** Workspace checkout, day-one integration CI, lockstep pre-1.0 releases (Risk 6).

### Anti-Pattern 6: Deferring serialization checks until the RPC transport exists
**What people do:** Build all official plugins on in-process object passing.
**Why it's wrong:** The first RPC integration finds object-identity, mutable-sharing and non-serializable returns everywhere.
**Do this instead:** Always-serialize mode in the testkit from SDK v0 (Pattern 6).

### Anti-Pattern 7: A private back door for an official plugin
**What people do:** Give inventory or orders raw database access because the SDK data API cannot express an atomic update.
**Why it's wrong:** It breaks the "SDK is the only door" rule (LAY-03) that justifies the core-plugin layer as an SDK proof.
**Do this instead:** Widen the SDK data API through spike 10, and keep any `data:raw` capability explicit, declared and reviewed.

---

## Scaling Considerations

The documents' scaling plan (`06` section 11) is sound for this scale class. Restated by the thing that breaks first.

| Scale | Architecture Adjustments |
|---|---|
| Single store, tens of concurrent users | One container, one API process, in-process cache, DB queue. Nothing to tune. Watch plugin-handle leaks and `node:sqlite` only in setup mode |
| About 2000 concurrent users (the stated target) | CDN absorbs browse traffic. First limits are connection count, hot-SKU row contention in inventory, and event-loop contention from in-process jobs. Add the pooler (and the polling fallbacks from Risk 3) when a second process appears |
| Several API processes | Needs a shared cache plugin first (D-56), the plugin-set epoch (Pattern 5), pooler-safe locks, and per-process swap propagation. Then a separate worker role |
| Multi-tenant (after 1.0) | Forced RLS, per-tenant cache and rate-limit keys (already in the 1.0 design), the two-tenant CI run. Per-tenant plugin enablement forces a rethink of the single app swap, because the route table can no longer be global |

### Scaling Priorities

1. **First bottleneck:** hot-SKU stock reservation (atomic conditional update, spike 10), then Postgres connections per process.
2. **Second bottleneck:** in-process jobs competing with requests for the event loop (cap concurrency, or use `worker_threads`).

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---|---|---|
| PostgreSQL | `core-plugin-postgres` only (the driver is not in the kernel) | Transaction-mode pooler breaks `LISTEN/NOTIFY` and session advisory locks. Autovacuum settings for churn tables |
| Payment providers | Multi-slot plugin. Idempotency keys. Calls outside the DB transaction, with compensation | `frontendOrigins` feed the storefront CSP. In-process only when official or reviewed (D-38) |
| Registry and CDN of bundles | Kernel installer fetches the signed index and bundle. Root public key embedded in the image | Builds made before the key ceremony carry a development key. Mark those images non-production |
| Container orchestrator | None required. Compose reference. Restart policy is the activation fallback | The fallback in Pattern 1 depends on the container being restarted on exit, so document `restart: unless-stopped` in the reference compose file |
| CDN and edge | CDN-agnostic cache headers plus purge events. A CDN plugin applies them | Allow-list cache rules. Test `no-store` on every private route |

### Internal Boundaries

| Boundary | Communication | Notes |
|---|---|---|
| Plugin to kernel | SDK facade only (two transports) | Transaction context rule needed (Risk 4) |
| Core plugin to core plugin | Declared capabilities plus contract packages (types only) | Where contract packages live is undecided (Risk 5) |
| Admin or storefront to platform | Public REST API only | Per-instance merged OpenAPI for plugin routes |
| Kernel to Postgres plugin | Database-provider interface (the one slot with a built-in, SQLite, and an official replacement) | Contract must be frozen only after spike 5 |
| Host to host (real kernel to testkit fake) | `host-conformance` suite | Does not exist in the documents (Risk 7) |
| Registry to instance | Signed, versioned, expiring index | Instances reject older versions. Mirrors allowed |

---

## Sources

Project documents (read in full, `[HIGH]`): `.planning/PROJECT.md`, `02-architecture.md`, `04-plugin-system.md`, `06-setup-database-and-deployment.md`, `08-roadmap-risks-and-open-items.md`.

External sources consulted this session:
- Node.js `node:sqlite` documentation, Node 24 line, stability 1.2 release candidate, promoted in v24.15.0 `[HIGH]` (https://nodejs.org/docs/latest-v24.x/api/sqlite.html)
- Node.js permission model documentation (v26 and v27 builds): stable, "not a security boundary", known gaps including `node:sqlite` and file descriptors `[MEDIUM]`, because they are not Node 24 pages (https://nodejs.org/download/release/v26.7.0/docs/api/permissions.json)
- VS Code extension host documentation: separate process, stability and performance, activation events `[HIGH]` for process model, `[MEDIUM]` for the not-a-security-boundary framing (https://code.visualstudio.com/api/advanced-topics/extension-host)
- Medusa v2 overview and release notes (modules without cross-module foreign keys, links, workflows, architectural modules) `[HIGH]` for modules, `[MEDIUM]` for plugin install and restart behavior (https://medusajs.com/v2-overview, https://medusajs.com/blog/v2-release, https://docs.medusajs.com/learn/fundamentals/plugins/create)
- Vendure plugin documentation (NestJS module with metadata, `configuration` before bootstrap, hooks in server and worker contexts) `[HIGH]` for what the page says. It does not state restart behavior or the default queue, so those two points are `[MEDIUM]` from general knowledge (https://docs.vendure.io/guides/developer-guide/plugins/)
- Grafana plugin tools: backend plugins as separate processes over gRPC, signature levels `[HIGH]` for process model, `[LOW]` for current signature rules, which come from old version docs (https://grafana.com/developers/plugin-tools/key-concepts/backend-plugins/)
- Backstage backend system: plugins, modules, extension points, package naming, migration to the new system (https://backstage.io/docs/backend-system/architecture/index, https://backstage.io/docs/backend-system/architecture/extension-points) `[HIGH]`
- graphile-worker performance documentation (above 10,000 jobs per second in best-case benchmarks) `[MEDIUM]` (https://worker.graphile.org/docs/performance)
- Node ESM import cache behavior (query-string re-import keeps old modules alive; accepted workaround): nodejs/modules issue 307 and secondary write-ups `[MEDIUM]` (https://github.com/nodejs/modules/issues/307)
- Statements about the Postgres pooler and `LISTEN/NOTIFY`, serial id commit ordering in outbox consumers, and first-party plugins living in host monorepos are from established engineering knowledge, not re-verified this session `[MEDIUM]`.

Search-provider confidence for this session: plain web search is `LOW` by the project's classifier and `MEDIUM` only when cross-checked. Claims above tagged `[HIGH]` rest on official documentation or on the project's own documents, not on search snippets.

---
*Architecture research for: plugin-first headless commerce platform (Commerce OS, placeholder name)*
*Researched: 2026-11-30*
