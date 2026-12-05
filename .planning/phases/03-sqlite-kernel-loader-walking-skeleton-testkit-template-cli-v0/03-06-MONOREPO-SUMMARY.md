# 03-06 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `04faf4d` (route wrapper), `fdb11d5` (pipeline tests), `e74e1ad` (lifecycle), `12837b8` (health/metrics), `8a35b63` (route/boundary tools). Head after plan: `8a35b63`.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| ES module + `#contracts/*` → `@stallforge/contracts/*` | match |
| hono, `@hono/node-server`, ajv, `@opentelemetry/api`, contracts allow-listed | match (nothing installed) |
| scripts: test/lint/format/typecheck/brand/plan-ids/check:deps/check:routes | match; added `check:boundaries` |
| `tools/check-routes.mjs` stub overwritten | yes |
| `tsconfig` checkJs over src/tools | scaffold has `checkJs: false`; `resolveJsonModule` already true; typecheck passed without new JSDoc |
| Paths | `packages/runtime`; git at monorepo root |

## Built

- `packages/runtime/src/http/{errors,access,route,body,layer,server,lifecycle,core.routes}.mjs`
- `packages/runtime/src/validate/{formats,schema-safety,validator}.mjs`
- `packages/runtime/src/obs/{log,metrics,trace,readiness}.mjs`
- `packages/runtime/tools/{check-routes,check-boundaries}.mjs`, `tools/lib/route-scan.mjs`
- Tests: tracer, layer, route, validate, obs/log, lifecycle, metrics-trace, core-routes, check-tools
- Root CI unit matrix runs `check:boundaries`; package script + README + Unreleased changelog
- Removed stub `test/check-routes.test.mjs` (old registry API)

## Red then green

- Task 1: `ERR_MODULE_NOT_FOUND` (access.mjs); tracer green over real socket
- Task 2: sources already present; appended pipeline tests green
- Task 3: lifecycle module missing; then green
- Task 4: readiness missing; then green (metrics/trace already from Task 1)
- Task 5: check-boundaries missing; then green; live `zz.routes.mjs` without policy → exit 1 naming `GET /zz/tmp`; deleted → exit 0 (3 routes)

## Mutations

| Mutation | Named test | Result |
|---|---|---|
| Skip no-policy superuser check | access decisions | fail (`200 !== 403`); restored |
| Raise body cap by one byte | coercion and body cap | fail (`200 !== 413`); restored |
| Stop setting no-store | stages/headers | fail (`null !== 'no-store'`); restored |
| Temporary route without policy | check:routes | exit 1 naming route; restored → exit 0 |

## Changes to drafted code / monorepo deltas

- Paths → `packages/runtime`; git at monorepo root; package version left at 0.1.0
- Commit subjects shortened for 72-char commitlint
- `schema-safety.mjs`: array walk uses `for…of` (Biome rejected `return forEach`)
- Cap test body: valid JSON of exact byte length (`additionalProperties: false`)
- Lifecycle real-server test: wait for handler entry / in-flight before shutdown (Node 24 race)
- Envelope/shutdown tests use separate layers
- Deleted obsolete stub route-check test; CI + `ci-workflow` test include `check:boundaries`
- Draft markers stripped from this plan’s files; format reflow OK

## Final exports (vs Interfaces)

Match: `defineRoute`/`isRoute`/`STAGES`, `HttpError`/`toHttpError`/`ERROR_STATUS`/`isListedCode`, `grantsAllow`/`defaultAuthorize`, `createRouteLayer`, `canonicalBodyHash`/`readBody`/`parseJsonBody`, `startServer`, `createLifecycle`, `routes` (core), `createLogger`/`silentLogger`/`redact`/`revealed`, `createMetrics`/`registerHttpMetrics`/`loadMetricsToken`, `withSpan`/`finishSpan`, `createReadiness`, `createValidator`, `checkRoutes`, `checkBoundaries`/`RULES`, `listSourceFiles`/`stripComments`/`readStripped`/`parseRoot`. No barrel file.

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | — |
| check:deps | pass (8 packages, no new dep) | — |
| check:routes / check:boundaries | pass | pass |
| npm test -w @stallforge/runtime | 125 pass | 125 pass |
| `scripts/ci-local.sh` | biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN | — |

## NOT RUN

- actionlint, zizmor, act (not installed)
- Docker / sweep:preflight containers

## Owner blockers (known, not stopped)

- Name gate (product name final)
- Money spot-check
