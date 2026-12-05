# Technology Stack

**Project:** Commerce OS (placeholder name), headless plugin-first commerce platform
**Researched:** 2026-11-30
**Mode:** Ecosystem, verify-and-challenge of documented choices (not a redo of existing research)
**Overall confidence:** HIGH on versions and release status, MEDIUM on forward-looking tooling choices

## How to read this file

- Versions come from the npm registry `latest` tag, official docs fetched this session, or the Node/Postgres/GitHub release pages. All are dated 2026-11-30.
- Confidence tags: **HIGH** = official docs or registry metadata, and/or reproduced locally. **MEDIUM** = official source plus inference, or a single secondary source. **LOW** = background knowledge not re-checked this session. The gsd `classify-confidence` seam returns LOW for raw WebFetch and MEDIUM for cross-checked WebSearch. I raised an item to HIGH only where a second independent source (registry metadata or a local run) agreed.
- "Local run" means I executed it on Node v26.13.1 (Windows 11 dev machine) in the scratchpad. Timings are indicative, not benchmarks.

## Headline findings (read these first)

1. **D-5 is OUTDATED.** Node 26 "Lithium" has been Active LTS since 2026-10-28 (EOL 2029-04-30). Node 24 "Krypton" is now Maintenance LTS (EOL 2028-04-30). Node 25 is already EOL. The documented "Node 24 LTS" is still supported, but it is no longer the LTS you start a greenfield project on.
2. **D-42's permission-flag design only has network denial on Node 25 or later.** `--allow-net` was added in v25.0.0 (stability 1.1, active development) and is absent from the v24 docs. On Node 24 an unreviewed-plugin child process cannot be network-isolated by flags. Verified locally on Node 26: filesystem, network, child process and worker access are all denied by default, and IPC through `fork()` still works.
3. **The dependency budget (Hono, Ajv, OpenTelemetry API) is smaller on paper than in practice.** (a) Hono on Node needs `@hono/node-server`, which D-58 does not name. (b) Ajv has no built-in formats and strict mode rejects OpenAPI keywords. (c) Ajv brings 4 transitive packages. (d) OpenTelemetry JS SDK 3.x requires `@opentelemetry/api` >= 1.10. Section "Dependency budget audit" gives a resolution for each. Items (a) and (c) need an explicit owner decision, not a silent addition.
4. **Hono's route-after-start limit is real and the app swap works** (local run on Hono 4.13.23). But Hono and Fastify both have a heavy 2026 advisory cadence, including `validator()` and path-scoped middleware bypasses. The kernel must not rely on Hono's `validator()`, `mount()`, `except()`, `bodyLimit()` or `serveStatic()` for security properties.
5. **TypeScript is now 7.0 (native, Go), and it ships no compiler API.** Tools that import the compiler (typescript-eslint, probably openapi-typescript) need a TypeScript 6 alias. This changes the lint and codegen toolchain choice (Biome or oxlint, not ESLint plus typescript-eslint).
6. **OpenAPI 3.2.1 was published 2026-09-10.** Stay on 3.1 for 1.0 because the generator tooling (openapi-typescript) still documents only 3.0 and 3.1, but plan the migration.
7. **Password hashing can move from scrypt to Argon2id with no dependency.** `crypto.argon2()` exists since Node v24.7.0 (Node's crypto module is Stable). OWASP ranks Argon2id first, and its scrypt minimum needs 128 MiB per hash against 19 MiB for Argon2id.
8. **PostgreSQL 19 shipped 2026-11-19.** Use PostgreSQL 18 for the reference compose and nightly job. PG 18 has native `uuidv7()`. PG 14 went EOL 2026-11-12.

## Decision verification matrix

Verdicts: **Confirmed** (evidence supports it), **Confirmed, with risk** (keep it, but act on the note), **Outdated** (the facts the decision rests on changed), **Gap** (the decision is silent on something it needs).

| Decision | Documented choice | Verdict | Evidence | Action |
|---|---|---|---|---|
| D-2 | TypeScript end to end | **Confirmed, with risk** (HIGH) | TS 7.0.2 GA 2026-07-08 (Go port, about 10x faster). 7.0 ships no API; a new one is expected in 7.1 (7.1 beta 2026-10-20). TS 6.0 (2026-03-23) was the last JS-based release. | Use `typescript@7` for `tsc` type-checking. Keep `@typescript/typescript6` aliased as `typescript` only for API-dependent tools. Set `erasableSyntaxOnly` and `verbatimModuleSyntax` so source also runs under Node type stripping. |
| D-3 | No Rust for the API | Not re-researched | Unchanged. No new evidence either way. | None. |
| D-4 | Hono | **Confirmed, with risk** (HIGH) | Hono 4.13.23 (2026-11-26). Late `app.get()` after first request throws "Can not add a route since the matcher is already built" (local run). About 10 advisories in Nov 2026 alone, including `validator()` skipping validation (GHSA-92p4, GHSA-4m76), `mount()` scoped-middleware bypass, and TrieRouter `__proto__` pollution. Fastify has 10+ in 2026, including schema-validation and auth bypasses, so switching does not escape this. | Keep Hono. Enforce policy and validation inside your own route wrapper, bound to the route and not to the URL path. Pin a minimum patch version and have CI fail below it. Track Hono advisories as a standing maintenance task. |
| D-5 | Node 24 LTS primary, Bun secondary | **Outdated** (HIGH) | nodejs/Release: v26 Active LTS from 2026-10-28, v24 Maintenance from 2026-10-20, v25 EOL 2026-06-01. Node 27 moves to one LTS line per year. | Make Node 26 the image runtime and primary CI target. Support Node 24 (>= 24.15) as a floor through its EOL. Require Node >= 25 for the child-process plugin path. See "Runtime policy". |
| D-5 (Bun) | Bun tested as secondary | **Confirmed, with risk** (MEDIUM) | Bun 1.4.5 (2026-11-19). Its 1.4 post says `node:sqlite` passes 100% of Node's tests, so one SQLite adapter works on both runtimes. I found no Bun permission model. A secondary report says Bun 1.4.2 can retain WAL handles after `DatabaseSync.close()`. | Run the runtime repo's test suite on Bun in CI. Do not claim Bun support for unreviewed plugins. A Bun core can host Node children. |
| D-6 / D-36 | Built-in `node:sqlite` for the system store | **Confirmed, with risk** (HIGH) | Docs say "Stability: 1.2 - Release candidate" in both v24.22.3 and v26.13.1 (RC since 24.15.0 and 25.7.0). No flag needed. All APIs are synchronous except `backup()`. No transaction helper (use `BEGIN`/`COMMIT`). SQLite 3.54.1 in Node 26. Local run: `BEGIN`/`ROLLBACK` works. | Keep it. The adapter (about 60 lines) is the right size. No `better-sqlite3` fallback: it is a native addon, and npm 12 now blocks install scripts by default. Add a CI job that fails on a `node:sqlite` API change in each new Node patch. |
| D-6 | PostgreSQL commerce database | **Confirmed** (HIGH) | PG 19 released 2026-11-19. PG 18.7 supported to 2030-11-14. PG 17 to 2029-11-08. PG 14 EOL 2026-11-12. | Reference compose and nightly job on PG 18. Support 16 and later. Add PG 19 to the nightly matrix, and make it a default after a few 19.x minors. |
| D-36 | Raw SQL plus thin adapter, no Kysely/Drizzle in core | **Confirmed** (HIGH) | Kysely 0.29.9 has zero dependencies, still 0.x, and has a 0.30 beta. Drizzle `latest` is still 0.45.4 while v1.0 is at `rc.6`. Drizzle v1 adds `node:sqlite`, but schemas are still built with dialect-specific `sqlite-core` and `pg-core`, so the old "[unverified]" is accurate in principle. Kysely 0.28.18 moved migrations to session-level advisory locks, which conflict with PgBouncer transaction pooling (D-56). | Keep raw SQL in the kernel. Write your own SQL-file migration runner (using `pg_advisory_xact_lock`) and do not use Kysely's `Migrator`. Kysely is acceptable inside the Postgres plugin and core plugins (bundled, zero-dep) if the SDK data layer grows. |
| D-9 | No-restart enable by app swap | **Confirmed, mechanism proven locally** (HIGH on mechanism, MEDIUM on production load) | Local run: swap behind a stable `fetch` handler turns `/new-plugin` from 404 to 200. Compile cost on first request: 500 routes about 19 ms, 2000 about 285 ms, 5000 about 1.2 s. That compile is synchronous and blocks the event loop. | Rebuild the app, warm it with one request, then swap. Expect a hundreds-of-ms stall at around 2000 routes. Drain-under-load and timer coverage remain spike items. |
| D-14 | OpenAPI 3.1 | **Confirmed, with watch** (HIGH) | OpenAPI 3.2.1 published 2026-09-10 (QUERY method, streaming/SSE sections). openapi-typescript 7.13.0 describes 3.0 and 3.1 only. | Author the contract as 3.1. Avoid features that do not exist in 3.1. Revisit 3.2 after the generators support it. |
| D-15 | Next.js App Router starter | **Confirmed, with risk** (HIGH) | Next 16.4.6. Monthly formal security releases (Jul to Nov 2026) plus out-of-band fixes, and Next says advisory volume is rising. Critical RSC protocol CVE in Dec 2025. Adapter API is stable since 16.2, which helps D-23. | Keep Next as the one documented starter. Pin exact versions, use Renovate, and keep the starter thin (server components calling the SDK, minimal Server Actions). State in the docs that storefront patching is the merchant's job. |
| D-16 | Vite, React, TanStack Router, shadcn/ui, Tailwind | **Confirmed** (HIGH) | Vite 8.4.0 (Rolldown default; Node 20.19+ or 22.12+). React 19.3.1. TanStack Router 1.170.x. Tailwind 4.3.5. shadcn CLI 4.x made Base UI the default in July 2026 and has RTL support. Base UI 1.0 stable 2025-12-11, 1.9.0 on 2026-10-09. | Resolve the open item "Radix or Base UI": choose **Base UI**. |
| D-42 | Node permission flags for child-process plugins | **Confirmed, with constraint** (HIGH) | Permission model is Stable (2) since v22.13/v23.5. Docs call it a seat belt, not a security boundary. `--allow-net` only from v25.0.0, stability 1.1. Local run on 26.13.1: fs, net, child_process, worker all `ERR_ACCESS_DENIED`; `fork()` IPC works; spawn to ready about 165 ms; JSON IPC round trip about 0.04 ms (small payload, single machine). | Require Node >= 25 (in practice 26) to enable the unreviewed-plugin setting, and have `doctor` check it. Scrub env through the `env` spawn option. Use `--permission-audit` in the plugin test harness to log denials. |
| D-53 | npm with provenance | **Confirmed, mechanism changed** (HIGH) | Trusted publishing (OIDC) on GitHub Actions, GitLab and CircleCI cloud runners needs npm >= 11.5.1 and Node >= 22.14. Provenance is automatic for public repo plus public package. Classic tokens are revoked. Bypass-2FA tokens lose publishing around Jan 2027. npm 12 is GA with lifecycle scripts off by default. | Publish only through trusted publishing. Prefer staged publishing (`npm stage publish`, human 2FA approval) for SDK and contracts. See "Supply chain". |
| D-58 | Ajv only, JSON Schema everywhere | **Confirmed, with gaps** (HIGH) | Ajv 8.20.0 (2026-04). `Ajv2020` is required for 2020-12. No built-in formats (needs `ajv-formats` 3.0.1). Local run: strict mode throws on the unknown keyword `discriminator`. OpenAPI 3.1 nullable is a `type` array (works). Fixed advisories: ReDoS (CVE-2025-69873, 8.18.0) and prototype pollution via `format` with `$data` (8.19.0). | Use `Ajv2020`, `$data` off, pinned >= 8.20.0. Add OpenAPI vocabulary keywords. Decide formats policy (see audit). |
| D-58 | OpenTelemetry API in core | **Confirmed, with gap** (HIGH) | `@opentelemetry/api` 1.10.0 (zero deps). Traces and Metrics are Stable, Logs are in Development. JS SDK 3.1.1 raises the minimum API peer to 1.10.0 (1.9.x fails at runtime). | Declare API `^1.10.0`. Keep logs as JSON on stdout. Exporters and SDK are plugins. |
| D-58 | Zod not used | **Confirmed, with consequence** (HIGH) | `hono-openapi` 1.6.0 supports only Standard Schema libraries and says it is "still in development". `@hono/zod-openapi` 1.6.3 needs Zod. `@hono/standard-validator` 0.4.1 is Standard Schema only. Hono's docs give no Ajv guidance. | Build a small contract-first route layer yourself (pattern below). Do not adopt `hono-openapi` or `@hono/zod-openapi`. |
| SYS-10 / AUT-01 | scrypt for passwords | **Outdated** (HIGH) | `crypto.argon2` and `argon2Sync` added in v24.7.0, present in v24 and v26. OWASP: Argon2id first, minimum 19 MiB, t=2, p=1. scrypt only as fallback at N=2^17, r=8, p=1 (128 MiB). | Default to Argon2id. Keep scrypt verification for imported or fallback hashes, tagged by a self-describing prefix (AUT-04). |
| PRF-06 | k6 in CI | **Confirmed, with risk** (MEDIUM) | k6 v2.4.0 (2026-11-12), v1.8.3 patch line. TypeScript scripts run directly but are only transpiled (esbuild), not type-checked. v2.0 removed several commands. | Keep k6, pinned to a major. The "fail on a p95 regression" requirement needs a stored baseline comparison, because k6 thresholds are absolute. |
| Section 5.1 | Redis license "[unverified]" | **Verified** (MEDIUM) | Redis 8 is offered under RSALv2, SSPLv1 or AGPLv3 (operator's choice). Valkey stays BSD-3-Clause. | No action now. Keep Valkey as the default recommendation for the later cache plugin. |
| dev-config | Prettier plus lint | **Risky** (HIGH) | typescript-eslint's peer range excludes TS 7, and installs fail with ERESOLVE. oxlint's tsgolint reached stable v7 (59 of 61 type-aware rules). Biome v2 synthesizes its own types, with roughly 75% coverage of `noFloatingPromises` per one analysis. | See "Tooling". |
| D-78 | Own webhook envelope, HMAC-SHA256 | **Confirmed, improvable** (MEDIUM) | Standard Webhooks is a community-governed spec (Zapier, Twilio, Svix, Supabase and others) with reference libraries in 9 languages. The page I fetched did not show header and signature details. | Keep your envelope. Align the signing headers and signed-content format with Standard Webhooks so receivers can reuse existing verify libraries. Verify the spec text before the contract freezes. |

## Recommended Stack

### Runtime and language

| Technology | Version | Purpose | Why | Confidence |
|---|---|---|---|---|
| Node.js | **26.13.x LTS** (image); floor 24.15 | Server runtime | Active LTS to 2029-04-30. Type stripping stable (24.12+, 25.2+). `crypto.argon2` (24.7+). `node:sqlite` RC. `--allow-net` (25+). Temporal on by default (26 only, so do not rely on it while the floor is 24). | HIGH |
| TypeScript | 7.0.2 (typecheck); `@typescript/typescript6` 6.0.2 alias for API tools | Types | Native compiler, 8x to 12x faster builds. No API in 7.0. | HIGH |
| `@types/node` | 26.6.x for Node 26 | Node typings | Match the image major. | HIGH |
| Bun | 1.4.5 | Secondary runtime in CI only | `node:sqlite` fully compatible. No permission flags found. | MEDIUM |

### Core runtime dependencies (the budget)

| Library | Version | Purpose | Notes | Confidence |
|---|---|---|---|---|
| hono | 4.13.23 or later | HTTP routing | Zero dependencies, npm provenance on. Pin a minimum patch. | HIGH |
| ajv | 8.20.0 or later (`Ajv2020`) | Validation of manifests, settings, API input | Four transitive deps: fast-uri, fast-deep-equal, require-from-string, json-schema-traverse. No provenance attestation on the package. | HIGH |
| @opentelemetry/api | ^1.10.0 | Tracing and metrics instrumentation | Zero deps, provenance on. No-op without an SDK. | HIGH |
| @hono/node-server | 2.1.11 or later | Node `http` to Fetch bridge | **Not named in D-58.** Zero deps, same org, provenance on, peer `hono ^4 or ^5`, Node >= 20. Needed only on Node, not on Bun. Requires an owner decision (see audit). | HIGH |

### Kernel capabilities from Node built-ins (no dependency)

| Capability | Built-in | Notes |
|---|---|---|
| System store | `node:sqlite` `DatabaseSync` | WAL and `busy_timeout` through `exec`. `backup()` is async. Sessions and changesets exist if the copy step wants them. |
| Password hashing | `crypto.argon2('argon2id', ...)` | OWASP floor m=19456 KiB, t=2, p=1. Runs on the libuv pool, so size `UV_THREADPOOL_SIZE` and rate-limit login. Feature-detect and fall back to `crypto.scrypt` on runtimes without it (check Bun). |
| TOTP and recovery codes | `crypto.createHmac`, `randomBytes`, `timingSafeEqual` | RFC 6238. Constant-time comparison. |
| Registry and bundle signatures | `crypto.sign(null, ...)` / `verify` with `ed25519` | Documented. Raw key formats are stability 1.1, so use PEM or DER for the embedded root key. |
| Hashing | `crypto.hash()` (stable since 24.13.1), `createHash` | SHA-256 bundle pins. |
| Webhook signing | `createHmac('sha256')` | |
| IDs | App-generated UUIDv7 using `crypto.getRandomValues` (about 10 lines) | Recommended over ULID. Same value in SQLite (TEXT) and PostgreSQL (`uuid`), so the copy needs no re-keying and no sequences. PG 18 also has `uuidv7()` for plugin-side defaults. MEDIUM. |
| Child-process plugin host | `child_process.fork` with `execArgv: ['--permission', '--allow-fs-read=<dir>']`, `serialization: 'json'`, scrubbed `env` | Verified locally. |
| Logs | `process.stdout.write(JSON.stringify(...))` | OTel Logs API is still in development. |

### Database

| Technology | Version | Purpose | Why | Confidence |
|---|---|---|---|---|
| PostgreSQL | **18.x** (reference); 16+ supported; 19 in nightly | Commerce database | 18.7 supported to 2030. Native `uuidv7()`. PG 19 is 11 days old. PG 18 also changed `jsonb` null to scalar casts to return NULL, so review any code that relied on the old error. | HIGH |
| pg (node-postgres) | 8.23.1 | Driver inside the official Postgres plugin | Pure JS, ubiquitous, transaction-pooler friendly when you avoid named prepared statements. `postgres` (porsager) 4.2.0 is a fair alternative. Bundled in the plugin, so it is outside the budget. | MEDIUM |
| Kysely | 0.29.9 (optional) | Typed queries inside Postgres and core plugins only | Zero deps. Use only if the SDK data layer gets large. Never its `Migrator`. | MEDIUM |

### Contracts, SDK, and API reference

| Technology | Version | Purpose | Why | Confidence |
|---|---|---|---|---|
| OpenAPI | 3.1.x | Single contract | 3.2.1 exists but generator support lags. | HIGH |
| openapi-typescript | 7.13.0 (dev) | Types from the contract | Peer is `typescript ^5.x` and it is a compiler-API user, so run it under the TS 6 alias. Test on first use. | MEDIUM |
| openapi-fetch | 0.17.0 | Runtime of the generated storefront client | One dependency. Types flow from the generated `paths`. Alternative: Hey API `@hey-api/openapi-ts` 0.99.0 (pre-1.0, more generators). | MEDIUM |
| Scalar | `@scalar/api-reference` 1.85.0 (docs repo only) | API reference rendering | Renders a supplied OpenAPI document and can be self-hosted. Not a core dependency. | MEDIUM |
| Redocly CLI | 2.84.0 (dev) | Contract lint in CI | Catches 3.1 mistakes before Ajv sees them. | MEDIUM |

### Admin and storefront starter

| Technology | Version | Purpose | Why | Confidence |
|---|---|---|---|---|
| Vite | 8.4.0 | Admin build | Rolldown bundler. Needs Node 20.19+ or 22.12+. `@vitejs/plugin-react` v6 drops Babel. | HIGH |
| React | 19.3.1 | UI | Current stable. | HIGH |
| TanStack Router | 1.170.x | Typed SPA routing | Type-safe routes, typed search params, file-based routing via the Vite plugin. | HIGH |
| Tailwind CSS | 4.3.5 | Tokens as CSS variables on the v4 theme | Matches EXT-08. | HIGH |
| Base UI | `@base-ui/react` 1.9.x | Unstyled primitives | Stable 1.0 since 2025-12-11. shadcn default since July 2026. Has a Direction Provider for RTL. Note the old `@base-ui-components/react` package name is a stale release candidate, so use `@base-ui/react`. | HIGH |
| shadcn CLI | 4.23.x | Generator and starting point only | EXT-08 wants a **versioned component package**. shadcn is copy-in, so use it to scaffold, then own the package. | MEDIUM |
| Next.js | 16.4.6 | Starter storefront | See D-15 note. | HIGH |

### Build, test, lint (all dev dependencies, outside the budget)

| Tool | Version | Purpose | Notes | Confidence |
|---|---|---|---|---|
| Rolldown | 1.3.4 | Plugin bundler in the template | Stable 1.x, no install script, same engine as Vite 8. Registry rebuilds need byte-identical output, so pin the exact version in the template and record it in the manifest. Reproducibility is untested (spike). | MEDIUM |
| tsdown | 0.23.7 | Library bundling with `.d.ts` | Pre-1.0, minor versions break. Use for SDK and contracts packages only if declaration emit is needed. | MEDIUM |
| Vitest | 5.1.2 | Tests for admin, SDK, plugins | Plugin authors expect it. The plugin-testkit must stay runner-agnostic. | MEDIUM |
| Biome | 2.6.9 | Format and lint | One tool, no compiler-API dependency. Replaces Prettier plus ESLint. | MEDIUM |
| oxlint plus tsgolint | oxlint 1.95.0 | Type-aware lint if Biome's coverage proves too thin | Stable v7 tracks TypeScript 7.0.x. | MEDIUM |
| Playwright | 1.65.1 | Admin and storefront end-to-end, accessibility checks | Pair with `axe-core` for D-46. | MEDIUM |
| k6 | 2.4.0 | Load test | Baseline comparison in a wrapper step. | MEDIUM |

### Infrastructure and supply chain

| Technology | Version | Purpose | Why | Confidence |
|---|---|---|---|---|
| Container base | Official `node:26-slim` pinned to an exact patch (>= 26.13.0), or Docker Hardened Images `dhi.io/node` | One image | DHI is Apache-2.0, non-root, distroless with SBOMs. Moving from a normal image needs workflow changes (no shell). Confirm the `node:26` tag on Docker Hub before pinning. Official Linux binaries have linked libatomic since Node 25, which matters for custom bases. | MEDIUM |
| npm | 12.2.x | Package manager and publisher | Scripts, git and remote dependencies are off by default. Approve with `npm approve-scripts`. | HIGH |
| GitHub Actions | cloud-hosted runners | CI and trusted publishing | Self-hosted runners are not supported for trusted publishing. | HIGH |
| Docker Compose | current | Reference deployment | PostgreSQL 18 image. | HIGH |

## Patterns to apply (short and load-bearing)

### Contract-first route layer without Zod

```typescript
// kernel: one wrapper binds contract, validation, and policy to the route.
// Do not use hono/validator, mount(), or except() for any security property.
export function route<Op extends keyof paths>(op: OperationRef<Op>, policy: Policy, handler: Handler<Op>) {
  const check = validators.for(op);               // Ajv2020, compiled from the OpenAPI document
  registry.add({ op, policy });                   // CI fails if any registered route lacks a policy
  return async (c: Context) => {
    if (!(await rbac.allows(c, policy))) return c.json(problem(403), 403);
    const input = check(await readInput(c));      // our parsing, our limits
    if (!input.ok) return c.json(problem(400, input.errors), 400);
    return handler(c, input.value);
  };
}
```

Validators for the core contract can be compiled at build time with Ajv standalone code. Plugin manifest schemas are compiled at activation.

### Ajv configuration

- `new Ajv2020({ strict: true, allErrors: false, $data: false })`.
- Register the OpenAPI vocabulary (`discriminator`, `xml`, `externalDocs`, `example`) with `addKeyword`, so strict mode stays on.
- Treat query-parameter coercion as a per-route decision, not a global `coerceTypes`. Fastify's 2026 advisories include a primitive-coercion mismatch bypass.
- Never pass plugin-supplied schemas with `$data` or unbounded `pattern`.

### Runtime policy

| Environment | Node | Unreviewed-plugin child path |
|---|---|---|
| Official image | 26.13.x | Available (network denied by default under `--permission`) |
| Self-hosted on Node 24.15+ | Supported | Refused at startup. `doctor` reports why, because `--allow-net` is absent. |
| Bun | CI only | Not supported |

## Dependency budget audit

| Item | Finding | Recommendation | Needs owner decision |
|---|---|---|---|
| `@hono/node-server` | A hidden fourth package on Node. Its 2.x line shows how much edge-case code a Node to Fetch bridge carries (socket exhaustion, ECONNRESET crashes, backslash paths, body recovery after disconnect, `serveStatic` double decode). | Record it as part of the Hono entry in D-58 (same org, zero deps, provenance on). Hand-rolling this bridge is the worst place to save a dependency. | **Yes** |
| Ajv transitive deps (4) | "Three dependencies" really means 3 direct plus 4 transitive. | Reword D-58 as "three direct dependencies" and have the CI allow-list check the full lockfile tree, not just the top level. | **Yes** (wording) |
| `ajv-formats` | Without it, `format: date-time` and similar throw in strict mode. | Implement the small set the contract uses from built-ins: `net.isIP`, `URL.canParse`, a strict RFC 3339 check, UUID regex, and a conservative email check. The fallback is to add `ajv-formats` (MIT, one dependency, no provenance), which would be a D-58 amendment. | Only if you prefer the package |
| `@opentelemetry/api` range | SDK 3.1 needs API >= 1.10.0. | Declare `^1.10.0`. | No |
| `@hono/otel` 1.4.1 | Adds `@opentelemetry/semantic-conventions`. | Do not use it. Write the roughly 40-line span wrapper in the route layer, using low-cardinality route templates. | No |
| Plugin-bundled OTel | A plugin that imports its own OTel API copy relies on the global singleton. | Expose tracers through the SDK host API and ban direct OTel imports in plugins. | No |

## Alternatives considered

| Category | Recommended | Alternative | Why not now |
|---|---|---|---|
| HTTP framework | Hono | Fastify 5.12.8 | Built-in Ajv is attractive, but it has many dependencies (breaks the budget), the same lock-after-ready limit, and 10+ advisories in 2026 including validation and auth bypasses. |
| HTTP framework | Hono | Elysia 1.4.32 | Bun-first and a larger surface. Does not fit "Node primary". |
| Validation | Ajv | TypeBox 1.4.7 | Zero-dependency and emits JSON Schema, a credible simplification later. It would replace D-58, so it is not a reason to reopen it now. |
| Lint | Biome | ESLint 10.16 plus typescript-eslint | Blocked on TS 7 unless aliased to TS 6. |
| Plugin bundler | Rolldown | esbuild 0.28.2 | Deterministic and stable, but still 0.x and carries a postinstall script that npm 12 blocks by default. Acceptable fallback. |
| Package manager | npm 12 | pnpm 12.23.0 | Fine for maintainers. Plugin authors already have npm. Do not require pnpm. |
| Admin primitives | Base UI | Radix | Still maintained (unified package), but shadcn moved its default. |
| Storefront starter | Next.js 16 | React Router 8.5.3 or TanStack Start 1.170 | Valid second starters later. Keep one for now (D-34). |
| System store fallback | `node:sqlite` | better-sqlite3 13.2.0 | Native addon plus install-script friction. |
| Password hash | Argon2id (built-in) | scrypt (built-in) | Keep as fallback and for imports. |
| Cache plugin later | Valkey | Redis 8 | Redis 8 is RSALv2, SSPLv1 or AGPLv3. Valkey is BSD-3-Clause. |

## What NOT to use

| Avoid | Why | Use instead |
|---|---|---|
| `hono/validator`, `@hono/standard-validator`, `hono-openapi`, `@hono/zod-openapi` | Validator bypass advisories, Standard-Schema-only, Zod dependency, "still in development" | Your own Ajv route wrapper |
| Hono `mount()`, `except()`, `bodyLimit()`, `serveStatic()` for security | Each has a 2026 advisory (path-scoped bypass, memory exhaustion, double decode) | Policy per route, your own body cap, a static file handler in a plugin |
| `@hono/otel` | Extra dependency for about 40 lines | In-house span wrapper |
| Kysely `Migrator` | Session advisory locks conflict with transaction poolers | Own migration runner |
| `better-sqlite3` | Native addon, blocked install scripts | `node:sqlite` |
| typescript-eslint with TS 7 | Peer range excludes it, forced installs crash | Biome, or oxlint plus tsgolint |
| npm classic or bypass-2FA tokens for publishing | Revoked, and bypass tokens lose publishing around Jan 2027 | Trusted publishing, staged publishing |
| Self-hosted runners for the publish job | Not supported by trusted publishing | GitHub-hosted runners |
| `@base-ui-components/react` | Stale release candidate name | `@base-ui/react` |
| `scrypt` as the default hash | 128 MiB per hash at the OWASP minimum | Argon2id |
| `$data` and `coerceTypes: true` globally in Ajv | Past CVEs and 2026 coercion bypasses elsewhere | Per-route coercion |

## Stack patterns by variant

- **Operator on Node 24.15+ instead of the image:** everything works except the unreviewed-plugin setting. `doctor` reports it.
- **Operator on Bun:** supported for the kernel and reviewed plugins only. Verify `crypto.argon2` presence and fall back to scrypt.
- **Large catalogs (several thousand routes):** build the new app, warm it, then swap. Budget a stall of about 1 s at 5000 routes, or reduce routes by registering declarative resource routes instead of per-item routes.
- **Behind PgBouncer in transaction mode:** use unnamed prepared statements, transaction-scoped advisory locks, and your own migration runner.

## Installation

```bash
# Core runtime (the budget; see audit for the two open decisions)
npm install hono@^4.13.23 ajv@^8.20.0 @opentelemetry/api@^1.10.0 @hono/node-server@^2.1.11

# Dev, runtime repo
npm install -D typescript@^7.0.2 @types/node@^26 vitest@^5 @biomejs/biome@^2.6 \
  "@typescript/typescript6@npm:@typescript/typescript6@^6.0.2"

# Contracts and SDK repos
npm install -D openapi-typescript@^7.13 @redocly/cli@^2.84
npm install openapi-fetch@^0.17          # sdk repo runtime

# Postgres plugin repo (bundled into the plugin, not core)
npm install pg@^8.23

# Admin repo
npm install react@^19.3 @tanstack/react-router @base-ui/react tailwindcss@^4.3
npm install -D vite@^8.4
```

The TS 6 alias line is illustrative. Follow the TypeScript 7 announcement for the exact aliasing scheme, because tools that need the API must resolve `typescript` to the 6.x package while `tsc` stays on 7.

## Version compatibility

| Package | Compatible with | Notes |
|---|---|---|
| `@hono/node-server` 2.1.x | `hono ^4 or ^5.0.0-0`, Node >= 20 | No Hono 5 release exists yet. |
| `@opentelemetry/sdk-*` 3.1.x | `@opentelemetry/api >= 1.10.0` | 1.9.x fails at runtime. |
| `@hono/otel` 1.4.1 | `@opentelemetry/api ^1.9.0` | Not recommended. |
| Vite 8.4 | Node 20.19+ or 22.12+ | Fine on 24 and 26. |
| openapi-typescript 7.13 | `typescript ^5.x` peer | Run under the TS 6 alias. |
| typescript-eslint 8.66 | `typescript >=4.8.4 <6.1.0` | Excludes TS 7. |
| Node type stripping | Node >= 24.12 (stable) | No enums, no parameter properties, no runtime namespaces, `.ts` import extensions, ignores tsconfig, refuses files under `node_modules`. |
| npm trusted publishing | npm >= 11.5.1, Node >= 22.14 | Dist-tag management needs npm >= 11.21.0 or >= 12.2.0. |
| tsdown 0.23 | Node >= 22.18 to run | Pre-1.0. |
| PostgreSQL 19 | Just released | Wait for a few minors before making it a default. |

## Local verification log

Run on Node v26.13.1 with hono 4.13.23, ajv 8.20.0, `@hono/node-server` 2.1.11:

| Check | Result |
|---|---|
| `app.get()` after first request | Throws "Can not add a route since the matcher is already built." |
| Swap behind a stable `fetch` handler | `/new-plugin` 404 before, 200 after |
| First-request compile, 500 / 2000 / 5000 parameterized routes | about 19 ms / about 285 ms / about 1204 ms (registration about 1 ms) |
| `node:sqlite` `BEGIN` then `ROLLBACK` | Row count 0 after rollback |
| Ajv2020 strict, `format: 'date-time'` without ajv-formats | Throws on the unknown format |
| Ajv2020 strict, `discriminator` keyword | Throws on the unknown keyword |
| Ajv2020, `type: ['string','null']` accepts null | true |
| `--permission --allow-fs-read=<dir>` child | fs outside, net, child_process, worker all `ERR_ACCESS_DENIED` |
| Same plus `--allow-net` | net allowed, with an ExperimentalWarning |
| `fork()` with `--permission` and scrubbed env | IPC works. Spawn to ready about 165 ms. JSON round trip about 0.04 ms over 2000 sequential small messages. |

These do not replace Phase 0 spikes. They show the mechanisms exist and give order-of-magnitude numbers. Payload size, load, Linux container behavior and memory growth are untested.

## Open items for Phase 0 spikes

- Re-run the app-swap timing on Linux in the target container, with real plugin route counts, and check drain behavior under load.
- Confirm openapi-typescript runs under a TS 6 alias with TS 7 installed, and test a 3.2 document.
- Confirm Rolldown output is byte-identical across two clean rebuilds (needed for D-49's hash match).
- Check whether `crypto.argon2` exists in Bun 1.4.x.
- Verify the Standard Webhooks signature and header format against its spec text.
- Confirm how a brand-new package gets its first trusted-publisher configuration under the name gate (D-59), since changes need an interactive 2FA challenge.



## Results of the open items

- 2026-12-02: Linux app-swap timing in the target container: rebuild p95 74.13 ms at 2000 routes and 142.67 ms at 5000; loop stall p95 74.3 ms / 150.92 ms; Ajv recompiles on second swap 0. Drain/hot-swap still fails live-handle cleanup (spike 04), so activation falls back to restart-to-activate. Source: [spike 03 verdict](../phases/01-spike-lab-and-spec-hardening/verdicts/spike-03-app-rebuild/VERDICT.md), [spike 04 verdict](../phases/01-spike-lab-and-spec-hardening/verdicts/spike-04-drain-swap/VERDICT.md).
- 2026-12-02: openapi-typescript under a TypeScript 6 alias with TypeScript 7 installed, and a 3.2 document: works (generation exit 0, zero typecheck errors); working layout was a separate package directory. Source: [probe a verdict](../phases/01-spike-lab-and-spec-hardening/verdicts/probe-a-ts6-alias/VERDICT.md).
- 2026-12-02: Rolldown output byte-identical across clean rebuilds: yes (3 clean rebuilds, 0 differing bytes, including a different absolute path). Source: [probe b verdict](../phases/01-spike-lab-and-spec-hardening/verdicts/probe-b-rolldown/VERDICT.md).
- 2026-12-02: `crypto.argon2` in Bun 1.4.x: present (Bun 1.4.5); vectors match Node. Source: [probe c verdict](../phases/01-spike-lab-and-spec-hardening/verdicts/probe-c-bun-argon2/VERDICT.md).
- 2026-12-02: Standard Webhooks signature and header format. Source: https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/spec/standard-webhooks.md (fetched 2026-12-02). Header names: `webhook-id`, `webhook-timestamp`, `webhook-signature`. Signed content (symmetric): `msg_id.timestamp.payload` joined with dots. Algorithm: HMAC-SHA256 (`v1` prefix); asymmetric `v2a` ed25519 also defined. Key encoding: base64 with `whsec_` prefix for symmetric secrets. Replay-window guidance: reject timestamps outside a short tolerance of now; use `webhook-id` as an idempotency key (example retention about five minutes). Can the project's own webhook envelope adopt it: yes for the symmetric path.
- 2026-12-02: trusted-publisher bootstrap under the name gate. Source: https://docs.npmjs.com/trusted-publishers (fetched 2026-12-02). Documented first-configuration sequence for a brand-new package: create the package on npmjs.com (or publish once so the package exists), open package Settings → Trusted Publisher, add GitHub Actions / GitLab / CircleCI with org, repo, and workflow filename, then configure the CI workflow with `id-token: write` (GitHub) and run `npm publish` from that workflow. First manual publish required: unresolved for a never-published package name (docs configure trusted publishers on an existing package's settings); test to run in the contracts phase: configure a trusted publisher on a throwaway package under the registered scope and record which steps prompt. Steps needing an interactive two-factor prompt: restricting token access ("Require two-factor authentication and disallow tokens") and staged-publish approval flows; OIDC publish itself is non-interactive once configured. Nothing is published now.

## Sources

- nodejs/Release schedule, https://github.com/nodejs/Release (HIGH, official)
- Node previous releases, https://nodejs.org/en/about/previous-releases (HIGH)
- Node v24.x sqlite, permissions, crypto, typescript docs under https://nodejs.org/docs/latest-v24.x/api/ (HIGH)
- Node v26.x sqlite, permissions, cli, typescript docs under https://nodejs.org/docs/latest-v26.x/api/ (HIGH)
- Node 26.0.0 release notes, https://nodejs.org/en/blog/release/v26.0.0 (HIGH)
- Hono releases and advisories, https://github.com/honojs/hono/releases, https://github.com/honojs/hono/security/advisories (HIGH); issue 3026, https://github.com/honojs/hono/issues/3026 (HIGH)
- `@hono/node-server` releases, https://github.com/honojs/node-server/releases (HIGH)
- Fastify advisories, https://github.com/fastify/fastify/security/advisories (HIGH)
- Hono validation and routers docs, https://hono.dev/docs/guides/validation, https://hono.dev/docs/concepts/routers (MEDIUM, silent on Ajv)
- Ajv releases and JSON Schema docs, https://github.com/ajv-validator/ajv/releases, https://ajv.js.org/json-schema.html (HIGH)
- OpenAPI 3.2.1, https://spec.openapis.org/oas/latest.html (HIGH on version and date, partial read)
- TypeScript 7.0 announcement, https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/ (HIGH); typescript-eslint status via WebSearch (MEDIUM)
- tsgolint and oxlint, https://infoq.com/news/2026/09/tsgolint-oxlint-typescript (MEDIUM)
- npm trusted publishing, https://docs.npmjs.com/trusted-publishers (HIGH); GitHub changelogs 2026-07-08 and 2026-07-31 on npm 12 and bypass-2FA tokens (HIGH)
- OpenTelemetry JS, https://opentelemetry.io/docs/languages/js/, https://github.com/open-telemetry/opentelemetry-js/releases (HIGH)
- Kysely releases, https://github.com/kysely-org/kysely/releases; Drizzle SQLite docs, https://orm.drizzle.team/docs/get-started-sqlite (MEDIUM)
- Vite 8 announcement, https://vite.dev/blog/announcing-vite8 (HIGH); shadcn changelog, https://ui.shadcn.com/docs/changelog (MEDIUM, titles only); Base UI releases, https://base-ui.com/react/overview/releases (HIGH)
- Next.js blog, https://nextjs.org/blog (HIGH)
- k6 releases, https://github.com/grafana/k6/releases (HIGH); k6 TypeScript support via WebSearch (MEDIUM)
- PostgreSQL versioning, https://www.postgresql.org/support/versioning/; PG 18 release notes, https://www.postgresql.org/docs/18/release-18.html (HIGH)
- Bun releases and v1.4 post, https://github.com/oven-sh/bun/releases, https://bun.com/blog/bun-v1.4 (MEDIUM, truncated)
- OWASP Password Storage Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html (HIGH)
- Redis 8 licensing via WebSearch (MEDIUM); Docker Hardened Images via WebSearch (MEDIUM)
- Standard Webhooks, https://www.standardwebhooks.com/ (MEDIUM, spec details not shown)
- npm registry `latest` metadata for every package version listed (HIGH)
- Local runs on Node v26.13.1 (HIGH for mechanism, indicative for timings)

---
*Stack research for: headless plugin-first commerce platform (Commerce OS)*
*Researched: 2026-11-30*
