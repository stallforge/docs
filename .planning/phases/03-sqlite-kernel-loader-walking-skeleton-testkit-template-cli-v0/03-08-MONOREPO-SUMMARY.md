# 03-08 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `6b6ff2f` (identity/sign-in), `eb83cff` (cookie/authenticator), `cb33e15` (outbox/links), `0ff6282` (service/routes), `2cff2e8` (vectors/changelog). Head after plan: `2cff2e8`. Paths: `packages/runtime`. Git at monorepo root.

## Scaffold assumptions

| Assumption | Result |
|---|---|
| `hashPassword` / `verifyPassword` / `needsRehash` / `parseHash` / `counters` / `argon2Available` | match |
| `randomToken` / `hashToken` | match |
| `createAudit` `record` / `recordNow` | match |
| `prepareSystemStore` → `{ store }` | match |
| `newId` / `nowIso` / `normalizeEmail` | match |
| `defineRoute` / `STAGES` / `HttpError` | match |
| `makeLayer(routes, options)` / `call` | match |
| Closed codes `unauthenticated`, `rate_limited`, `bad_input`, `conflict`, `not_found`, `precondition_failed` | present in contracts |
| Package version | left at 0.1.0 (Changesets); changelog under Unreleased |
| No new npm packages | match |

## Built

- `migrations/core/0020_identity.sql`: identities, credentials, sessions, auth_tokens, outbox_messages
- `src/auth/*`: errors, rate-limit, identities, sessions, signin, cookies, authenticate, outbox, links, service, auth.routes
- Tests: `test/auth/{helpers,signin,sessions,links,routes,vectors}.test.mjs`
- Fixture: `test/fixtures/published-hashes.json` from published sources
- Changelog Unreleased line for identity and sign-in

## Fixture sources (fetched 2026-12-05)

- Argon2id PHC: `https://raw.githubusercontent.com/P-H-C/phc-winner-argon2/f57e61e19229e23c4445b85494dbf7c07de721cb/src/test.c` lines 233–236 (`password` / `somesalt`) and 261–264 (`password` / `diffsalt`)
- Scrypt RFC 7914: `https://www.rfc-editor.org/rfc/rfc7914.txt` section 12 third vector (`pleaseletmein` / `SodiumChloride`, N=16384 → logN 14, r=8, p=1, 64-byte tag)

## Red then green

- Task 1: `ERR_MODULE_NOT_FOUND` (`src/auth/errors.mjs`); green after migration + six modules
- Task 2: missing `authenticate.mjs`; green after cookies + authenticator
- Task 3: missing `links.mjs`; green after outbox + links (plus outbox scrub on consume)
- Task 4: missing `auth.routes.mjs`; green after service + routes
- Task 5: missing `published-hashes.json`; green after fixture

## Mutations (restored after each)

| Mutation | Named test | Result |
|---|---|---|
| Charge only after a failed check | burst | fail (30 wrong_password) |
| Early return when not allowed (no derivation) | equal-cost | fail (0 !== 1) |
| Store raw session token | tracer | fail |
| Ignore epoch alone | masked by revoke; with revoke skipped | epoch test fails |
| Remove `Secure` from cookie | cookie attributes | fail |
| Accept dotted bearer as session (left of `.`) | authenticator | fail |
| Skip `used_at` update | reset single-use | fail |
| Store raw link token | dump assertion | fail |
| Always return body token in cookie mode | cookie-mode route | fail |
| Sign-in `idempotency: 'required'` | policy/idempotency | fail |
| Locked case own message | identical-401 | fail |

## Changes to drafted code / monorepo deltas

- Paths → `packages/runtime`; git at monorepo root; changelog under Unreleased
- `links.mjs`: after successful reset/confirm, scrub matching pending outbox messages (draft left them pending; verification test expects count 0)
- Biome reflow on drafted files; `UNTESTED DRAFT` markers stripped
- Commit subjects lowercase for commitlint

## Final exports (vs Interfaces)

Match Interfaces provided. Also: `prepareCredential` / `importCredential` are top-level exports (and on the identities object). `createIdentities` throws without `beforeDisable`.

## Assembly wiring still required

Pass `beforeDisable` / `afterCreate` into `createAuthService`; register `routes`; compose `authenticate` with RBAC via `chainAuthenticators`; schedule `auth.purge()`.

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | (auth suite covered via npm test) |
| check:deps / check:sqlite-api / check:routes / check:boundaries | pass | — |
| `npm test` (runtime) | 150 pass | 150 pass |
| `check:routes` | 10 routes (3 core + 7 auth) | — |
| `scripts/ci-local.sh` | NOT RUN: actionlint, zizmor, act not installed (biome + sweep:preflight passed; exit would be 2) | — |
| name-gate (`freeze-check`) | BLOCKED: register npm scope or owner waiver | record only |
| money-gate | WARN: provisional; human spot-check open before 1.0 | record only |

## NOT RUN

- `ci-local.sh` full gate: actionlint, zizmor, and act missing on this machine
- name-gate: blocked pending owner waiver or npm scope registration
- money spot-check: still open (provisional)

## Open questions

- None blocking the next plan (assembly still wires auth as listed above).
