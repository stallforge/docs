# Tech stack and repositories

Purpose: the technology choices with their decision status, the dependency budget rule, why the main API is not written in Rust, the monorepo structure (D-104; the polyrepo it replaces is kept as history), and the licensing approach including what the Medusa license research means for this project.

Status: draft, current as of decision D-92

Related documents:
- 00-README.md
- 01-vision-scope-and-principles.md
- 02-architecture.md
- 03-core-scope-and-data-model.md
- 04-plugin-system.md
- 05-security-rbac-and-auth.md
- 06-setup-database-and-deployment.md
- 08-roadmap-risks-and-open-items.md
- 09-decision-log.md
- 10-requirements-catalog.md
- research/medusa-analysis-and-license.md

Conventions: "Decided" and "Recommended" follow the decision log (09-decision-log.md). Anything numeric about speed is a published figure or a guess, not something measured by this project.

## 1. The stack

| Layer | Choice | Status | Notes |
|---|---|---|---|
| Language | TypeScript, end to end | Recommended (D-2) | One type system across API, admin, storefront, and plugin authors; vendors ship their best SDKs for it |
| Runtime | Node 26 LTS image with Node 24.15 as the floor; Bun is best-effort and unsupported until after 1.0 | Decided (D-5, amended by D-85) | Official LTS support, Node's permission flags for plugin child processes, and Node's built-in SQLite module. Node's built-in SQLite is documented as a release candidate (no flag since 22.13), Bun's is stable, so a fallback may be needed on older Node versions |
| HTTP framework | Hono | Recommended (D-4) | Small and fast, runs on several runtimes, with an OpenAPI route layer available. Fastify is the acceptable alternative. Hono cannot add routes after it starts, which is why plugin activation uses an app swap (see 02-architecture.md) |
| API contract | OpenAPI 3.1 with generated typed SDKs | Recommended (D-14) | Storefronts, mobile, and partners need a public contract. An internal typed layer such as oRPC is a possible addition; tRPC is out for the public API; GraphQL would be a plugin |
| System store | SQLite, through the runtime's built-in module | Decided (D-6) | Setup mode and the system tables only |
| Commerce database | PostgreSQL, through the official Postgres plugin | Decided (D-6) | Commerce modules are PostgreSQL-only and stay dormant until it is connected |
| Query approach | Raw SQL with a thin adapter for the system tables; the SDK data API, which injects tenant and store scope, for everything else | Decided (D-36) | Kysely is revisited only if the helper grows large. Drizzle is not used because its schemas are written per dialect [unverified]. No ORM in the core |
| Connection pooling | A pooler in transaction mode, when needed | Decided (D-56, PRF-07) | The plain compose reference does not include one. The documentation says when to add one (several processes, or a low database connection cap), and the load test decides |
| Cache | Bounded in-process cache behind a provider interface | Decided (D-7, KRN-11) | Redis or Valkey is a later plugin; no Redis on day one |
| Queue and locks | Database-backed, behind provider interfaces | Decided (D-7, KRN-10) | Queue provider and lock provider plugins later |
| Compensation | A small compensation runner on transactions and the outbox | Recommended (D-17) | Only for external calls such as payment. Temporal or Inngest are later options |
| Authentication | Built-in email and password (Argon2id from the platform crypto module, scrypt kept for fallback verification and imports); Better-Auth, Supabase Auth, and others as auth plugins | Decided (D-8, SYS-10, AUT-01) | Authentication is pluggable; authorization stays in the platform |
| Starter storefront | Next.js, App Router | Decided in principle (D-15) | One documented example, not a built-in storefront (D-34) |
| Admin | Vite, React, TanStack Router, shadcn/ui, Tailwind, rendered from manifests | Recommended (D-16) | A logged-in single-page app gains nothing from server rendering. The reference admin is a minimal complete admin (COR-20) |
| Design tokens and component kit | CSS variables on the Tailwind v4 theme, a versioned component package that uses logical CSS properties | Requirement (EXT-08, ADM-09) | Logical properties from day one so right-to-left languages can be added later. Primitives: Base UI (D-85) |
| Admin language | English only at 1.0, every string externalized, a language per admin user, plugin translation files with English fallback | Decided (D-69, ADM-06 to ADM-08) | Dates, numbers, and money use the platform's built-in formatting, so no formatting dependency is added (ADM-10). Community languages are accepted |
| Observability | OpenTelemetry instrumentation built in | Requirement (KRN-09) | Grafana and Datadog exporters are plugins |
| CDN and edge | A plugin type; Cloudflare is the first recommended plugin | Decided (D-20) | The base only sends cache headers and purge events. A free plan existed at last check; verify current terms |
| File storage | Local disk with streamed uploads | Decided (D-21) | R2 or S3 as a later plugin |
| Email | Notification outbox built in; SMTP through nodemailer as a plugin | Decided (D-21, D-22, D-39) | The nodemailer plugin is the reference plugin we maintain |
| Search | A plugin (for example Meilisearch or Typesense) | Not built by us | |
| Schema validation | Ajv, with JSON Schema used everywhere (manifests, settings, API validation) | Decided (D-58) | The OpenAPI contract is the single source for validation and generated types. Zod is not used |
| Package publishing | Public npm under the scope `@stallforge`, with provenance, from the monorepo release workflow (see "Publishing from the monorepo") | Decided (D-53, D-104) | The scope `@stallforge` is registered (D-59) |
| Load testing | k6 in CI | Requirement (PRF-06) | Fails the build on a p95 latency regression beyond a set threshold |
| Packaging | One container image, plain Docker Compose reference | Decided (D-23, D-47) | Configured by environment variables; no cloud or orchestrator dependency (DEP-01 to DEP-10) |
| Documentation | A documentation repository; the API reference is generated from the OpenAPI contract | Decided (D-64, DX-01, DX-02) | Four required release documents: the quickstart and operator guide, the API reference, the plugin authoring guide, and the starter storefront tutorial |

## 2. The dependency budget

- The core runtime has a short, fixed allow-list of dependencies, and CI fails when a runtime dependency is added without a recorded decision. Everything outside the allow-list is a plugin (D-28, DEPB-01, DEPB-02).
- **The allow-list is Hono, Ajv, and the OpenTelemetry API (D-58).** In practice this is three direct dependencies plus `@hono/node-server`; CI checks the full lockfile tree, Ajv string formats are our own small checks, and an exception needs a decision-log entry (D-85, D-88). Hono is the HTTP framework. Ajv is the single validator: JSON Schema is used everywhere (plugin manifests, settings, and API validation from the OpenAPI contract, which is the single source for validation and generated types). The OpenTelemetry API provides tracing instrumentation (KRN-09).
- **Everything else comes from Node built-ins:** password hashing and stored-secret encryption (SYS-10, AUT-01), sessions, ids, JSON logs written to standard output, and SQLite through the runtime's built-in module (DEPB-01).
- The PostgreSQL driver lives inside the official Postgres plugin, not in the core. Zod is not used, and no logging library is added.
- Plugins ship as bundles with their own dependencies inlined, so plugin dependencies do not count against the core budget (see 04-plugin-system.md).

## 3. Speed, and why not Rust

- Published raw-throughput benchmarks (hello-world HTTP) show Rust several times faster than Bun, and Bun several times faster than Node. Those figures are published by others; this project has not measured them and does not reproduce them here.
- A commerce API is database-bound. At the target load, most traffic is browsing served from a CDN or cache, so the HTTP framework is not the bottleneck; effort belongs in indexes, caching, and pooling (D-3, PRF-02, PRF-03). The target of about 2000 concurrent users and the expectation of a few hundred requests per second after caching are guesses to validate with the load test (PRF-01, PRF-06).
- Rust would cost ecosystem (payment SDKs, auth libraries, and most commerce tooling are TypeScript-first), hiring, and development speed, which matters most for a one-person project (D-3).
- Rust or Go remain possible later for isolated hot paths such as search or webhook delivery. This is not planned.
- Node 26 LTS (Node 24.15 floor) is the supported runtime; Bun is best-effort and unsupported until after 1.0 (D-5, D-85).

## 4. Repositories

Stallforge core is ONE git monorepo (D-104, 2026-12-05; supersedes the polyrepo of D-11, D-52, D-90 and D-97): GitHub organization `stallforge`, repository `stallforge`, private first. Layout:

- `packages/`: contracts, plugin-sdk, runtime, cli.
- `plugins/`: database-postgres and later core plugins.
- `templates/plugin-template`: a folder the CLI copies out.
- Shared root config: one Biome config, one tsconfig base, one CI, one lockfile, hooks, rules.

Community plugins stay in their own repositories, created from the template. The seven built repositories (runtime, plugin-sdk, contracts, cli, database-postgres, plugin-template, workspace) are reference only: not merged, no history carried. Planning documents and rule sources live in a separate private docs repository; the monorepo contains no plan, phase, requirement or decision numbers. The boundaries below stay the same; read "repository" as "workspace folder" for core pieces. Owner placement of the pieces D-104 does not place (D-106): the registry is its own separate repository (it holds signing keys); `apps/admin` and `templates/storefront-starter` come later in the monorepo; `docs/` and `infra/` are in the monorepo; the placement of the generated sdk client is still open.

| Piece (former repository name) | Contents |
|---|---|
| contracts | OpenAPI specs, event schemas, the plugin manifest JSON Schema, generated types. Everything depends on it. The RFC process for changes to the SDK, the manifest, and the public API lives here (D-64, DX-03) |
| plugin-sdk | The versioned extension API that plugins import |
| runtime | The Hono server, the kernel, the plugin loader, and the migrations runner. It holds only the kernel; the required core plugins are separate repositories (D-52) |
| core-plugin-* | One repository per required core plugin, created from the plugin template and added as each phase needs it, for example core-plugin-catalog, core-plugin-pricing, core-plugin-inventory, and core-plugin-orders (D-52) |
| plugin-testkit | An in-memory fake runtime and the contract test suites per plugin type. Decided (D-106): not a separate package, it is the plugin-sdk subpath export `@stallforge/plugin-sdk/testkit` |
| cli | `create`, `dev`, `test`, `validate`, `publish`, plus runtime commands such as migrate, export and import, and loading demo data (the first superadmin comes from the setup token flow, SYS-02) |
| plugin-template | One folder per plugin type, copied by `cli create` |
| registry | A signed index of published plugins with a pinned bundle hash and the reviewed label; contributors open a pull request with one entry. Its CI rebuilds each bundle from the tagged source, and the registry serves that bundle (D-54) |
| admin | The manifest-driven React app |
| sdk | The generated typed storefront client |
| storefront-starter | The documented Next.js starter storefront, using the sdk |
| infra | Docker Compose recipes, k6 load tests, the nightly integration job |
| docs | The documentation site and the four required release documents: the quickstart and operator guide, the API reference generated from the OpenAPI contract, the plugin authoring guide, and the starter storefront tutorial (D-64, DX-01, DX-02) |
| dev-config | Shared TypeScript, lint, and Prettier configuration |

Every plugin is built from the template (D-39). Since D-104 the required core plugins and the Postgres plugin live in `plugins/` of the monorepo, and community plugins in their own repositories (the old wording, one repository per plugin, is superseded for core, D-52). Core plugins use only the public SDK (LAY-03), so they stand on the same footing as community plugins and version independently.

A plugin never depends on the runtime, which is what lets runtime releases ship without breaking plugins. The dependency graph is in 02-architecture.md.

### 4.1 Compatibility and cross-boundary changes (written for the polyrepo; the monorepo removes the cross-repository cost for core, D-104)

- **Compatibility ranges.** Each plugin declares the SDK range it supports (`"sdk": "^1.0.0"`); the runtime refuses incompatible plugins with a clear message, and after an upgrade it disables them with a visible warning (D-33, UPG-02).
- **Support window.** The current and previous SDK major are both supported for 12 months after a new major ships, with a thin compatibility layer for mechanical differences; a new major ships at most once a year; the no-breaking-changes promise for minor versions starts at SDK 1.0 (D-45, UPG-03, UPG-05).
- **Nightly job.** A job in infra installs the latest runtime and every registry plugin and runs their contract suites, so cross-repository breakage shows up within a day. It is run by hand at first (a deferral for the solo developer).
- **Only maintainers face cross-repository changes.** A contributor's change is one repository.
- **Generate, do not hand-write.** Types and the client SDK come from the OpenAPI contract; admin settings forms come from schemas; boilerplate comes from templates.

### 4.2 Publishing and the name gate

- **Public npm.** The SDK and contract packages (and the CLI) are published on public npm under the scope `@stallforge`, with provenance (D-53, D-104). Plugin authors install `@stallforge/plugin-sdk` and `@stallforge/contracts` from npm; inside the monorepo packages are reached through workspace links. The flow is in "Publishing from the monorepo" below.
- **Bundles are not published on npm.** Plugin bundles are served by the registry from its own CI rebuild, pinned by hash, and instances never run a package manager (D-54, 04-plugin-system.md).
- **The name gate (D-59; done: the GitHub organization `stallforge` and the npm scope `@stallforge` are registered; there is no domain, D-98).** The final name is decided before the first public repository, GitHub organization, npm scope, or registry domain is created, because all four embed it. Criteria: short and pronounceable; the npm scope, the GitHub organization, and a domain are free; a basic trademark search for software and e-commerce is clean; the name does not imply any link to Medusa. A shortlist is brainstormed at the gate. "Commerce OS" remains the placeholder until then.

### 4.3 Publishing from the monorepo (D-104, 2026-12-05; steps marked [unverified] are planned, not yet checked)

The scope `@stallforge` is registered and four packages are already published from the old repositories. The monorepo is one repository publishing several packages.

- **(a) What is published.** Public on npm: `contracts`, `plugin-sdk` and `cli`. `database-postgres` is not on npm: it is private and bundled in the runtime image (D-106). The runtime ships as a container image on GHCR, not on npm. `templates/plugin-template` is a folder the CLI copies out and is NOT published separately; the already-published `plugin-template` 0.1.0 on npm is superseded, and it is deprecated after the CLI carries the template (owner decision).
- **(b) Versioning.** Changesets, with independent versions per package. Existing on npm (2026-12-05): contracts 0.3.0, plugin-sdk 0.3.0, cli 0.1.0, plugin-template 0.1.0; a published version is never reused. First monorepo versions: contracts 0.4.0, plugin-sdk 0.4.0, cli 0.2.0 (D-106). Verify with `npm view <package> version` before the first publish [unverified].
- **(c) Release flow.** Change files in pull requests, a version pull request, merge, then a publish job. The publish job is the only job with `id-token: write` and runs only after the full merge gate passes. GitHub-hosted runners only; provenance on; no long-lived npm token in any workflow.
- **(d) Trusted publishers must be re-pointed.** An npm trusted publisher is bound to a repository and a workflow file name, so the trusted publisher of each published package must be re-pointed to `stallforge/stallforge` and the monorepo release workflow before the first monorepo publish. This needs the owner's interactive 2FA; it is an owner action and cannot be automated [unverified: exact npm settings flow].
- **(e) Staged publishing.** Staged publishing with human approval stays for `plugin-sdk` and `contracts`.
- **(f) First publish.** Only after the monorepo's first fully green merge gate and an `npm publish --dry-run` for each package.
- **(g) Old repositories.** Archived (not deleted) after the first monorepo publish succeeds.
- **(h) Open items for the owner.** Re-point the trusted publishers (2FA); deprecate (pointing to the CLI) or remove `plugin-template` and the other old packages on npm. Decided by the owner (D-106): `database-postgres` is not on npm (bundled in the runtime image) and the starting versions are contracts 0.4.0, plugin-sdk 0.4.0, cli 0.2.0.

## 5. Licensing

### 5.1 The project's licenses (decided, D-18)

- Apache-2.0 for every repository, including the runtime, plugin SDK, contracts, CLI, test harness, admin, sdk client, starter storefront, registry, infra, dev-config, docs, and the core plugin repositories (D-52).
- MIT-0 for the plugin template, so authors can license their plugins freely without attribution.
- The documentation and the registry data use the same license as the repositories (D-52).
- Plugin authors choose their own license, declared in the manifest `license` field and shown in the plugin directory.
- Contributions use DCO sign-off. DCO keeps contribution overhead low for one maintainer, and contributors keep their copyright, so a later license change would need their consent. The maintainer holds the project copyright for now.
- The project is purely open source with no monetization plans.
- A dependency license check runs in CI to avoid copyleft surprises. Redis changed its license in 2024 (source-available terms, with an AGPL option added later) [unverified]; since Redis is not required on day one this only matters for a later Redis plugin, and Valkey is a compatible, permissively licensed alternative to evaluate (verify current terms when relevant).

### 5.2 What the Medusa license research means (research, not legal advice)

Sources read: the license files in the Medusa GitHub repository (https://github.com/medusajs/medusa) and Medusa's published Terms of Service. Details are in research/medusa-analysis-and-license.md.

- The repository is MIT, except Enterprise Edition materials that need a commercial agreement: the RBAC package, the OIDC single sign-on provider, and the audit package (and compiled or transformed versions of them). The code that integrates with those features is MIT; that grant does not extend to the packages themselves.
- The license notice says disabling or removing license validation or feature gating creates no license and is itself a violation. Forking those packages and stripping the gate is not an option.
- The Medusa Cloud Terms of Service bind Cloud customers only and say the open-source framework is governed by its own license. Section 1.9 restricts customers from reproducing, mirroring, commercially exploiting, or reverse engineering the Cloud Services. The date metadata on the page was inconsistent, so recheck it before relying on it.

Rules for this project (D-19):
1. MIT-licensed Medusa code may be reused with its copyright and permission notice kept. Because this is a rebuild, very little is expected to be reused. Any copied file keeps its header, and a NOTICE file lists what was copied and from where.
2. Do not copy, translate, or closely transcribe anything from the three Enterprise packages, including their documentation. RBAC, the audit log, and SSO/OIDC are written independently from this project's requirements and standard references such as the NIST RBAC model, and the repository records that they were independently designed (a short design log).
3. Copyright protects code and text, not ideas or functionality (a general principle, not legal advice). Whether independent re-implementation is fine is a question for the one-time lawyer check in the pre-launch checklist.
4. The project is not a Medusa Cloud customer, so its Terms of Service do not bind it. Do not sign up for Cloud to study or copy its closed features, because that would make section 1.9 apply.
5. Do not use the Medusa name, logo, or branding, and do not claim compatibility with Medusa plugins.

### 5.3 Before launch

A lawyer's one-time check covers the independent-design approach for RBAC, audit, and SSO, retention and erasure, and the storefront obligations. CONTRIBUTING (DCO), NOTICE, SECURITY, a code of conduct, license headers, and the registry key ceremony are on the pre-launch checklist in 08-roadmap-risks-and-open-items.md, and the name gate (section 4.2) comes before any public repository or package.

## 6. Research-pass refinements (D-85)

Verified in the 2026-11-30 research pass (`.planning/research/STACK.md`); each is also a requirement (RT, DEPB, SEC, ADM, DX, DEP, PRF, KRN groups).

- **Language and tooling.** TypeScript 7 for type checking with a TypeScript 6 alias for tools that need the compiler API (typescript-eslint is not supported on TypeScript 7), Biome for lint and format (oxlint with tsgolint as the fallback), Vitest, Playwright, Rolldown for plugin bundles (byte-identical rebuilds still to be verified in Phase 0).
- **Runtime.** Node 26 LTS in the image, Node 24.15 as the floor, the Node minor pinned and CI failing if `node:sqlite` changes; the unreviewed-plugin child path needs Node 25 or later.
- **Web layer.** Route policy and request validation live in the platform's own wrapper; Hono validators, path-scoped middleware and OpenAPI helper packages are not relied on for security. Plugin schemas are validated on the server only.
- **Data.** PostgreSQL 18 as the reference (19 in the nightly job), native `uuidv7()`, an own migration runner with transaction-level locks, OpenAPI 3.1 (not 3.2 yet) with openapi-typescript and openapi-fetch.
- **Security primitives.** Argon2id from `crypto.argon2`, AES-256-GCM for stored secrets, and no Hono-provided security features.
- **Release.** npm OIDC trusted publishing with provenance and staged publishing, from the monorepo release workflow (D-104); the k6 test compares p95 against a stored baseline file.
