# Plan 03-08 Summary

**Completed:** 2026-12-02
**Status:** done (committed on active-dev)

## Built

Runtime identity and sign-in: migration `0020_identity.sql`; identities/credentials; Argon2id sign-in with scrypt verify+rehash; lockout and per-IP limiter; hashed sessions with absolute/idle life and epoch; `__Host-sid` cookie and bearer mode; notification outbox; one-time reset/verify links; session authenticator; `createAuthService` and `auth.routes.mjs`.

## Assumptions checked

1. Names from earlier plans match (`hashPassword`, `verifyPassword`, `prepareSystemStore` → `{ store }`, `defineRoute`, `makeLayer`/`call`, `createAudit`). No second copies.
2. Closed codes `unauthenticated`, `rate_limited`, `bad_input`, `conflict`, `not_found`, `precondition_failed` are in `contracts/error-codes.json`.
3–7. As planned; assembly still wires `beforeDisable`, `afterCreate`, route registration, authenticator chain and `auth.purge()`.

## Fixture sources (fetched 2026-12-02)

- Argon2id PHC: `https://raw.githubusercontent.com/P-H-C/phc-winner-argon2/f57e61e19229e23c4445b85494dbf7c07de721cb/src/test.c` lines 233–236 and 261–264 (`password` / `somesalt` and `diffsalt`).
- Scrypt RFC 7914: `https://www.rfc-editor.org/rfc/rfc7914.txt` section 12 third vector (`pleaseletmein` / `SodiumChloride`, N=16384 → logN 14, r=8, p=1, 64-byte tag).

## Red then green

- Task 1: missing `src/auth/errors.mjs`; green after migration + six modules.
- Task 2: missing `authenticate.mjs`; green after cookies + authenticator.
- Task 3: missing `links.mjs`; green after outbox + links (plus outbox scrub fix).
- Task 4: missing `auth.routes.mjs`; green after service + routes.
- Task 5: missing `published-hashes.json`; green after fixture.

## Mutations (restored after each)

| Mutation | Result |
|---|---|
| Charge only after failed check | burst test fails |
| Early return when not allowed (no derivation) | cost test fails |
| Store raw session token | tracer fails |
| Ignore epoch alone | masked (bumpEpoch also revokes); with revoke skipped, epoch test fails |
| Remove `Secure` from cookie | cookie test fails |
| Accept dotted bearer | authenticator test fails |
| Skip `used_at` update | single-use assertions fail |
| Store raw link token | dump assertion fails |
| Always return body token in cookie mode | cookie-mode test fails |
| Sign-in without `idempotency: 'none'` | policy/idempotency test fails |
| Locked case own message | identical-401 test fails |

## Changes to drafted code

- JSDoc / casts on `identities.mjs` and `signin.mjs` so TypeScript 7 checkJs passes; `afterCreate` default takes `(tx, identity)`.
- `links.mjs`: after successful reset/confirm, mark matching pending outbox messages sent so a used token does not remain readable and a verified identity leaves no pending verify mail (draft left the message pending; verification test expected count 0).
- `outbox.mjs`: JSDoc for `listPending` reader/`kind`.

## Final exports

Match “Interfaces provided”. Also: `prepareCredential` / `importCredential` are top-level exports (and re-exported from the identities object). `createIdentities` throws without `beforeDisable`.

## Assembly wiring still required

Pass `beforeDisable` / `afterCreate` into `createAuthService`; register `routes`; compose `authenticate` with RBAC `withPermissions` via `chainAuthenticators`; schedule `auth.purge()`.

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids / check:deps / check:sqlite-api / check:routes / check:boundaries | pass | (full test) |
| `npm test` | 157 pass | 157 pass |
| `check:routes` | 10 routes (3 core + 7 auth `*.routes.mjs`) | — |

## NOT RUN

- Nothing for this plan’s automated gates on the Ubuntu machine.

## Open questions

- None blocking the next plan.
