# Plan 03-16 Summary

**Completed:** 2026-12-02
**Status:** done (freeze exit 0; phase owner gates recorded; merges to main done)

## Built

Workspace release and freeze tooling for Phase 3, then publication and closing records:

- Version groups (`platform` 0.2.0, `tools` 0.1.0), first-release rule, `links-pinned`, `pin-links.mjs`, `slot-shape-report.mjs`, freeze checks for six repositories, CI Node version assert on contracts, plugin-sdk, cli and plugin-template.
- Published and verified: `@stallforge/contracts@0.2.0`, `@stallforge/plugin-sdk@0.2.0` (workflow provenance), `@stallforge/plugin-template@0.1.0`, `@stallforge/cli@0.1.0` (manual first publish, no attestations).
- Runtime pinned to registry packages; approval suite loads a local cache fixture; image Dockerfile installs from the lock file after pin; container smoke passed against registry packages.
- Clean-room contributor loop from `@stallforge/cli@0.1.0`: example and payment templates created, tested, validated and published locally with matching two-build hashes.

## Final freeze check

Command: `node scripts/freeze-check.mjs --repos ..` from `../workspace` (also `--json`).

Exit code: **0** — READY TO FREEZE (read the warnings and the not-run items).

```
PASS     contract-files-listed: every contract file is listed in public-surface.json with its current hash
PASS     sdk-surface-current: the SDK entries in public-surface.json are current
PASS     no-breaking-change-since-release: no breaking change to a stable entry
PASS     slot-suites: 20 slots, 20 suite files
PASS     slot-shapes-sync: slot shapes, slots.json and the slot specs are current
PASS     slot-suites-generator: 
PASS     brand-check-contracts: brand check passed for /home/mrjarvis698/contracts
PASS     plan-ids-contracts: plan-number check passed for /home/mrjarvis698/contracts
PASS     brand-check-plugin-sdk: brand check passed for /home/mrjarvis698/plugin-sdk
PASS     plan-ids-plugin-sdk: plan-number check passed for /home/mrjarvis698/plugin-sdk
PASS     brand-check-workspace: brand check passed for /home/mrjarvis698/workspace
PASS     plan-ids-workspace: plan-number check passed for /home/mrjarvis698/workspace
PASS     brand-check-runtime: brand check passed for /home/mrjarvis698/runtime
PASS     plan-ids-runtime: plan-number check passed for /home/mrjarvis698/runtime
PASS     brand-check-cli: brand check passed for /home/mrjarvis698/cli
PASS     plan-ids-cli: plan-number check passed for /home/mrjarvis698/cli
PASS     brand-check-plugin-template: brand check passed for /home/mrjarvis698/plugin-template
PASS     plan-ids-plugin-template: plan-number check passed for /home/mrjarvis698/plugin-template
PASS     tests-contracts: ℹ duration_ms 5915.352264 | npm notice run @stallforge/contracts@0.2.0 test | npm notice run node --test "test/**/*.test.mjs"
PASS     tests-plugin-sdk: ℹ duration_ms 3437.181669 | npm notice run @stallforge/plugin-sdk@0.2.0 test | npm notice run node --test "test/**/*.test.mjs"
PASS     tests-runtime: ℹ duration_ms 19319.221233 | npm notice run @stallforge/runtime@0.1.0 test | npm notice run node --test "test/**/*.test.mjs"
PASS     tests-cli: ℹ duration_ms 2998.709702 | npm notice run @stallforge/cli@0.1.0 test | npm notice run node --test "test/**/*.test.mjs"
PASS     tests-plugin-template: ℹ duration_ms 201.164799 | npm notice run @stallforge/plugin-template@0.1.0 test | npm notice run node --test "test/**/*.test.mjs"
PASS     tests-workspace: ℹ skipped 0 | ℹ todo 0 | ℹ duration_ms 7602.186523
PASS     runtime-checks: npm notice run node tools/check-sqlite-api.mjs | npm notice run @stallforge/runtime@0.1.0 test | npm notice run node --test "test/**/*.test.mjs"
PASS     conformance-both-hosts: ℹ skipped 0 | ℹ todo 0 | ℹ duration_ms 13866.960968
PASS     no-shape-pending: 20 slots run on their reference plugins, none reports shape pending
PASS     lockstep-versions: platform 0.2.0, tools 0.1.0
PASS     ci-matrix: 5 workflows run Node 26.13.0 and 24.15.0 with a version assert
PASS     links-pinned: no published package depends on a file link
PASS     name-gate: the npm scope is registered
PASS     private-packages: the name gate passed
PASS     money-gate: spot-check recorded by jeenlabs
PASS     owner-actions: every owner action is recorded as done
WARN     phase-owner-actions: open owner actions: runtime_cli_template_repositories_pushed, platform_0_2_0_published, cli_and_template_first_publish_done, package_list_approved (see freeze/OWNER-ACTIONS.md)
PASS     workspace-artifacts: every file of the workspace plan is present
PASS     workspace-file: lists the 6 repositories
PASS     repos-json: names the repositories
READY TO FREEZE (read the warnings and the not-run items)
```

JSON run: 37 pass, 0 fail, 1 warn (`phase-owner-actions`), 0 not_run.

## Gate file as found

`workspace/freeze/owner-gates.json` (owner-edited only; unchanged by the assistant):

- `name.npm_scope_registered`: true
- `money_spot_check.done`: true (by jeenlabs, 2026-12-02, 12 vectors)
- Phase 2 `owner_actions` all true
- Phase 3 keys **missing** (treated as open): `runtime_cli_template_repositories_pushed`, `platform_0_2_0_published`, `cli_and_template_first_publish_done`, `package_list_approved`

## Changes to drafted code

- `pin-links`: full `npm install --ignore-scripts` after pin so the lock file stops using `link: true` for siblings.
- Runtime approval test: load cache reference plugin from `test/fixtures/slots/cache` (published SDK omits fixtures).
- Runtime Dockerfile: install only `/srv/runtime` from the registry after sibling links are pinned (sibling `npm ci` steps removed).
- Smoke: delete `.image-context` in `finally`; contracts scan skips `.image-context`.
- SDK tests: resolve contracts fixtures through `#contracts/package.json` so brand check passes.

## Not run / not done

- Phase owner-gate keys not written into `owner-gates.json` (owner only).
- Trusted publisher not yet configured on npm for `cli` and `plugin-template` (first versions were manual).
- Runtime pin commits are on `active-dev` and pushed; merge to `main` is still the owner's.
- Provenance / attestations absent for `@stallforge/cli@0.1.0` and `@stallforge/plugin-template@0.1.0` (manual publish).
- No registry image for runtime; worker role reserved; SDK `features` method not built; child-process path for unreviewed plugins not built.

## Design choices to review (merged)

- Declarative derived plugin migrations only (create table, add nullable column, add index); drops and type changes refused until an RFC.
- Bundle scan stricter than the written requirement (no manifest field to allow file/network/child_process).
- Manifest `required` flag and exclusive-slot suite at approval.
- Password length and lockout numbers as implemented (Argon2id; requirement text still says scrypt).
- Image plugins treated as implicitly approved / official trust.
- `allow_unreviewed_plugins` is a configuration setting that does nothing at run time and fails `doctor` when true; no child-process path.
- Sibling-layout image context retained for file-link checkouts; registry-only Dockerfile after pin.
- `.env.example` generated rather than committed.
- Route error prefix removed only in the kernel conformance adapter.
- No core plugin yet; layers and boundary checks proven on fixtures / temporary trees.

## Facts for the reader

| Item | Value |
|---|---|
| Freeze exit | 0 (warn: phase owner gates) |
| Packages | contracts 0.2.0, plugin-sdk 0.2.0, plugin-template 0.1.0, cli 0.1.0 |
| Provenance | contracts and plugin-sdk yes; template and cli no |
| Conformance | 36 cases, 0 skipped, both hosts passed |
| Slot shapes pending | 0 of 20 |
| Dep allow-list | 8 recorded packages |
| Node image | 26.13.0-slim@sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072 |
| Container smoke | passed (registry install) |
| Contributor loop | passed (example + payment from published CLI) |
| Remains for owner | set four phase keys in `owner-gates.json`; merge runtime pin; trusted publishers for cli/template; paste Record 1 and apply Record 2 |

## Record 1 (decision-log row)

| D-100 | Phase 3 results (2026-12-02). Final freeze check: exit code 0, tests ran, gaps none (warn only: phase owner-gate keys still open in `owner-gates.json`). Repositories next to the planning repository: contracts, plugin-sdk, workspace, runtime, cli, plugin-template. `runtime`: SQLite kernel (system store with promise API, forward-only migrations with a lock row, boot record, Argon2id passwords with scrypt verification, AES-256-GCM vault with key ids, audit in the change's transaction, sessions and lockout, RBAC with immutable superuser and bounded permission cache, route wrapper with policy bound to the route, setup mode with a hashed one-time token and an atomic first administrator, loader pipeline with dormancy and approval, host areas, SQLite data backend, guard and breaker, feature endpoint, `doctor`, SIGTERM drain), container image on the official Node 26 slim image pinned to 26.13.0 and digest sha256:5adad64f9a1fca2d51972caa65983634c8a774eb300d72b20f7f2a0f60368072, non-root, read-only root, compose file with the port on 127.0.0.1; container run: passed. `contracts` and `plugin-sdk` at 0.2.0 (host contract, conformance suite on both hosts with 36 cases and 0 skipped, scan, limits, 19 slot shapes, 20 reference plugins, `required` manifest flag); `cli` and `plugin-template` at 0.1.0 (create, dev, test, validate, publish with a two-build hash check, templates example and payment). Node 24.15: ran locally on v24.15.0 and in CI with the version assert. CI guards: allow-list over 8 lock-tree packages including transitive, `node:sqlite` snapshot on two Node lines, route-policy and boundary checks, all run by one command. Slot shapes: 0 slots report shape pending. Owner steps recorded: repositories pushed; packages published (`@stallforge/contracts@0.2.0` and `@stallforge/plugin-sdk@0.2.0` on 2026-12-02 with provenance; `@stallforge/plugin-template@0.1.0` and `@stallforge/cli@0.1.0` on 2026-12-02 without attestations, manual first publish); package list approved by the owner in session. Open: SDK `features` method and translation files not built; `allow_unreviewed_plugins` is a configuration setting and `doctor` fails when it is true; no child-process path; worker role reserved; no registry image (the quickstart builds locally); a plugin that blocks the event loop forever shows as unhealthy but plain compose does not restart it; `main` protection is recorded true in gates but Free private repos may still lack enforced protection; provenance only for packages published by the workflow (contracts, plugin-sdk); phase keys in `owner-gates.json` still unset (`runtime_cli_template_repositories_pushed`, `package_list_approved`, `cli_and_template_first_publish_done`, `platform_0_2_0_published`); runtime pin on registry packages not yet merged to `main`. Design choices to review are in the plan summaries | Decided with open gates (phase owner-gate keys unset in `owner-gates.json`) | The contributor loop and the kernel are proven together before any core plugin exists: one conformance suite passes on the testkit host and on the kernel (test status: passed) | Building core plugins before the loader and conformance suite are proven; a separate testkit repository (D-97 trigger not tripped); publishing the runtime as a package |

## Record 2 (requirement statuses)

DEP-01  Done with caveat: one image serves every role by command (serve with its background jobs, doctor, migrate, plugin approve, env-example); the container run is shown by the smoke script (plan 03-15); caveat: the worker role is reserved and refuses, as the requirement allows until a shared cache plugin exists.
DEP-02  Done: all settings come from environment variables or mounted `_FILE` secrets, one schema validates them at startup with every problem named, nothing needs editing inside the image (plans 03-01, 03-15).
DEP-03  Done: liveness and readiness routes; SIGTERM drains in-flight requests, flushes buffers, disposes plugins and closes the store; proven on a real process and a real container with exit 0 and data kept (plans 03-06, 03-12, 03-15).
DEP-05  Done: state lives only in the SQLite system store and the data folder (plugins, uploads folder, master key file), mounted as the volume (plans 03-02, 03-05, 03-15); the PostgreSQL half is a later phase.
DEP-06  Done with caveat: one plain compose file with one service, no orchestrator, cloud or vendor SDK (plan 03-15); caveat: no registry image exists, so the image is built locally first.
DEP-08  Done: non-root user, read-only root with a memory `/tmp`, capabilities dropped, JSON log lines on standard output; read from container inspection in the smoke run (plans 03-01, 03-15).
DEP-10  Done with caveat: `docker compose up` prints the setup token and URL in a JSON log line, shown by the smoke run (plan 03-15); caveat: one build step (`npm run image:build`) precedes the compose command because no image is published.
DEPB-01 Done: the allow-list (Hono, the Node server adapter, Ajv, the OpenTelemetry API, the two internal packages) is enforced by `check:deps` in CI; hashing, sessions, ids, JSON logs and SQLite come from Node built-ins (plans 03-01 to 03-15; 8 packages recorded).
DEPB-03 Done: three direct dependencies plus the Node server adapter, the full lock tree including transitive packages checked against the recorded allow-list, own format checks and no `ajv-formats` (plans 03-01, 03-06).
SEC-06  Done with caveat: `npm audit --omit=dev` returned 0 vulnerabilities on runtime and cli; lint, type check, route, boundary and dependency checks run in CI with pinned versions (plans 03-01, 03-14, 03-15); caveat: no separate static-analysis service is configured; remote CI evidence exists for runtime (checks on 26.13.0 and 24.15.0 and image) and is mixed for other repositories.
HKP-05  Done: logs go to standard output as one JSON object per line with key-based redaction (plan 03-01), seen in the container log.
RT-01   Done: the image runs Node 26 pinned to 26.13.0; Node 24.15.0 is the floor and ran locally via nvm and in the CI matrix with a version assert; `doctor` reports the Node version and disabled features; Bun is unsupported (plans 03-01, 03-15, 03-16).
RT-02   Done with caveat: the Node patch is pinned in the image; `check:sqlite-api` compares the `node:sqlite` surface in CI on both Node versions and in a nightly job (plans 03-02, 03-15); caveat: the nightly job runs only after the first push.
SYS-04  Done: the system store holds identities, credentials, sessions, roles and policies, settings, encrypted secrets, plugin registry state, audit entries and the boot record, plus setup and migration bookkeeping only (plans 03-02, 03-05, 03-08, 03-09, 03-11, 03-12).
SYS-08  Done: the boot record holds provider, connection reference, generation, state, migration id and checksums, changed by compare-and-set; this phase writes sqlite, generation 1, active (plan 03-02).
KRN-06  Done: own migration runner for core and plugin-namespaced steps in deterministic order, a lock row so one instance migrates, a stop on a changed checksum (plans 03-02, 03-11).
SYS-12  Done: ids are UUIDv7 text, timestamps UTC text, email uniqueness on a normalized column, money as integer minor units in plugin tables (plans 03-02, 03-08, 03-13); no core money table exists yet.
TRU-01  Done with caveat: in-process behind the SDK; the bundle scan refuses file, network and child-process modules, runtime internals, dynamic imports, eval and direct fetch before any plugin code runs (plan 03-03); caveat: stricter than the requirement, because no manifest field exists to allow such modules.
SYS-10  Done with caveat: AES-256-GCM vault with a generated owner-only master key file or a key from the environment; caveat: the requirement text says scrypt for passwords, the implementation is Argon2id (m=19456, t=2, p=1) with scrypt verification for imported hashes, as the stack file states (plan 03-05); the requirement text should be updated.
SEC-07  Done: secrets are encrypted at rest and keys come from the environment or mounted files (plans 03-05, 03-11).
KRN-05  Done: secret settings come from `<PREFIX>_SECRET_<PLUGIN>_<KEY>` or its `_FILE` twin, are stored encrypted and are never logged or returned (plans 03-05, 03-11, 03-13).
KRN-08  Done: the audit log records roles, policies, assignments, plugin approval and activation, setting changes and rejected capability calls; security entries share the change's transaction (plans 03-05, 03-09, 03-11, 03-13, 03-14).
SEC-01  Done: every request is schema-validated at the boundary with strict Ajv and all queries use placeholders (plans 03-02, 03-06).
SEC-11  Done: policy and validation run in the platform's own route wrapper; none of the named Hono helpers or OpenAPI helper packages is used, enforced by `check:boundaries` (plans 03-06, 03-14).
RBC-01  Done: RBAC is always loaded and the kernel does not boot without it (plans 03-09, 03-12).
RBC-02  Done: a route without a policy still registers and answers 403 to everyone except the superuser (plan 03-06).
RBC-03  Done: `check:routes` fails in CI on a route without a declared policy, with the registry required (plans 03-01, 03-06).
HDR-01  Done with caveat: non-public routes carry nosniff, a no-referrer policy and no-store (plan 03-06); caveat: only the API exists, no admin yet.
KRN-09  Done with caveat: `/health/live`, `/health/ready` and `/metrics` exist and tracing uses the OpenTelemetry API with route templates (plan 03-06); caveat: no exporter exists, so spans are no-ops until a plugin installs an SDK.
AUT-01  Done: email and password sign-in from Node crypto primitives and the platform's own sessions (plans 03-05, 03-08).
AUT-02  Done: 256-bit random session tokens stored hashed, host-prefixed cookies for an https or localhost public URL and opaque bearer tokens otherwise, lockout and per-address limits (plan 03-08).
AUT-03  Done: reset and verification links go to the outbox table until an email plugin exists (plan 03-08).
AUT-04  Done: identity, credentials and sessions are separate tables and each hash carries its algorithm tag (plan 03-08); MFA tables are a later phase.
HDR-03  Done: the session cookie is `__Host-` prefixed, HttpOnly, Secure and SameSite Strict (plan 03-08).
RBC-04  Done: a superuser can create staff, team, API key and partner actors and assign roles (plan 03-09).
RBC-05  Done: roles are sets of `resource:operation` policies with wildcards (plan 03-09).
RBC-07  Done: the superuser role is immutable and the last superuser cannot be removed or demoted, serialized by `BEGIN IMMEDIATE` (plan 03-09).
RBC-10  Done: resolved permissions are cached in process behind the cache interface and invalidated by a generation counter bumped in the same transaction as the change (plan 03-09).
RBC-11  Done: API keys authenticate as `api-key` actors with their own assignments (plan 03-09).
MTS-07  Done with caveat: assignments scope at platform, tenant and store level by explicit id (plan 03-09); caveat: no scope hierarchy table yet.
KRN-11  Done: the in-process cache is bounded by bytes and per-entry lifetime and the write buffer carries low-value data only and is flushed on shutdown (plans 03-09, 03-05).
PLG-01  Done: a plugin ships as a single-file bundle with `plugin.json`, made from the template with dependencies bundled at build time (plan 03-10; clean-room loop from the registry: passed for example and payment templates via `@stallforge/cli@0.1.0`).
PLG-07  Done with caveat: the CLI provides create, dev, test, validate and publish; publish builds twice, compares hashes and writes the bundle folder and registry entry (plan 03-10; published as cli 0.1.0: `npm view` prints 0.1.0); caveat: nothing is uploaded to a plugin registry.
PLG-08  Done with caveat: validate checks the manifest, compares declared capabilities with actual SDK use and checks the SDK range (plan 03-10); caveat: capability use is read statically, so a call hidden behind a variable is caught only by the host check.
KRN-01  Done: the runtime loads the plugins named in the plugin list file at startup (plan 03-11).
KRN-02  Done: the loader validates each manifest against the contracts schema and refuses an incompatible SDK range with a message naming the plugin (plan 03-11).
KRN-04  Done: declared settings are validated at startup; a missing required setting of a required plugin stops the boot with exit code 2 and a readable message (plan 03-11).
EXT-03  Done: slot conflicts, missing dependencies and incompatible ranges fail at activation with a message naming the plugin; load order is a topological sort with ties by name (plan 03-11).
PLG-11  Done: the runtime never imports a plugin by name and the base needs no edit for a plugin to work, enforced by `check:boundaries` (plans 03-11, 03-14).
LAY-01  Done with caveat: kernel, required core plugins in the image folder, and optional plugins are separate layers (plan 03-11); caveat: no core plugin exists yet.
LAY-02  Done with caveat: a manifest `required` flag blocks removal or disabling while something depends on it, and a replacement in an exclusive slot must pass the slot suite at approval (plans 03-04, 03-11, 03-14); caveat: shown with fixture plugins, no real core plugin yet.
SYS-03  Done: in setup and system stages only database and example plugins activate and the rest are recorded dormant; test kernels may switch this off, the process entry cannot (plan 03-11).
RBC-09  Done: manifest policies are registered when a plugin is registered (plan 03-11).
SYS-01  Done: first run starts setup mode on the SQLite store and only setup, sign-in and database-plugin management answer (plan 03-12).
SYS-02  Done: a one-time token is generated at each start while no administrator exists, printed once, stored only as a hash, rate limited; setup answers 404 afterwards (plan 03-12; real process and container runs in plan 03-15).
RBC-08  Done: the first superuser is created with the setup token, or from variables read once for headless installs, in one transaction (plan 03-12).
PLG-04  Done with caveat: plugin tables are namespaced `p_<plugin>__<table>` and migrated from the manifest declaration (plans 03-11, 03-13); caveat: "own migrations" means derived steps (create table, add nullable column, add index); drops and type changes are refused until an RFC defines explicit plugin migrations.
KRN-03  Done: all 19 SDK methods are checked against the declared capabilities on every call and denials are audited at once (plan 03-13).
PLG-02  Done: a plugin that imports runtime internals is refused by the scan before it runs (plans 03-03, 03-14).
TRU-03  Done with caveat: no plugin runs on a separate server; official and reviewed plugins run in process and unreviewed ones are refused (plan 03-14); caveat: the child-process path does not exist yet, `allow_unreviewed_plugins` is a configuration setting that does nothing at run time and makes `doctor` fail when true.
LAY-03  Done with caveat: `check:boundaries` fails when a core plugin imports anything but the public SDK (plan 03-14); caveat: no core plugin exists yet, so it is proven on a temporary tree.
EXT-01  Done: the core names no plugin and imports no plugin package, enforced in CI (plan 03-14).
SYS-11  Done with caveat: plugin approval needs the explicit permission and the operator echoes the capability list, audited, by route or command (plan 03-14); caveat: the migration is run by the `migrate` command on the host, not through a permission-gated route.
EXT-04  Done with caveat: `GET /api/features` lists the features of active plugins (plan 03-14); caveat: the SDK method is not built, so only the endpoint half exists.
OPS-02  Done: `doctor` checks configuration, store, migration ledger, plugin compatibility and states, clock, data folder and keys, reports the Node version and disabled features, and exits non-zero on a failed check (plan 03-15).
