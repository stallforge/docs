# 03-05 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits on `active-dev`: `14c9e67` (password/tokens/signing), `7c2d1b4` (vault/keyring/migration), `6804b99` (audit), `d8236a2` (settings/env-import/changelog). Head after plan: `d8236a2`.

## Built

- `packages/runtime/src/crypto/{limiter,password,tokens,signing}.mjs`
- `packages/runtime/migrations/core/0010_secrets_settings_audit.sql`
- `packages/runtime/src/secrets/{keyring,vault,env-import}.mjs`
- `packages/runtime/src/audit/audit.mjs`
- `packages/runtime/src/settings/settings.mjs`
- Tests: `password`, `tokens-signing`, `vault`, `audit`, `settings`
- Changelog Unreleased line for the security primitives (package version left at 0.1.0)

## RFC vector comparison

Downloaded RFC 9106 and RFC 7914 into empty temp folders outside every repo (`/tmp/rfc9106-*`, `/tmp/rfc7914-*`). Compared every hex in `password.test.mjs` to the RFC text and to `spike-lab/probe-c-bun-argon2/vector.json`. RFC wins.

| Vector | Draft / spike | RFC | Match |
|---|---|---|---|
| Argon2id tag (RFC 9106 §5.3) | `0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659` | same (Tag lines under Argon2id) | yes |
| scrypt empty (RFC 7914 §12, N=16,r=1,p=1) | `77d65762…d18906` | same | yes |
| scrypt password/NaCl (N=1024,r=8,p=16) | `fdbabe1c…cc0640` | same | yes |

No draft hex was changed. Confirmed on Node 26.13.0: `crypto.argon2` returns a Buffer; `scrypt` with N=2^17 needs `maxmem` (256 MiB as drafted) or it throws `ERR_CRYPTO_INVALID_SCRYPT_PARAMS`.

## Red then green

- Task 1: `ERR_MODULE_NOT_FOUND` for crypto modules; then 9 tests green
- Task 2: `ERR_MODULE_NOT_FOUND` for keyring; then 6 tests green (portable SQL problems: none)
- Task 3: `ERR_MODULE_NOT_FOUND` for audit; then 5 tests green
- Task 4: `ERR_MODULE_NOT_FOUND` for settings/env-import; then 4 tests green; full suite 106 green on Node 26.13.0 and 24.15.0

## Mutations

| Mutation | Named test | Result |
|---|---|---|
| Remove dummy derivation in `verifyPassword` | cost-count | fail (`0 !== 4`); restored |
| `createLimiter` starts every task at once | limiter | fail (peak/status); restored |
| Drop AAD from encrypt/decrypt | moved-ciphertext | fail (auth); restored |
| Change `wx` to `w` alone | never-overwritten | did **not** fail (`existsSync` short-circuits); strengthened: also skip early file return → fail (`generated` true); restored; noted |
| Store plaintext in `updated_at` | at-rest | fail (needle in DB JSON); restored. Storing plaintext as ciphertext alone fails earlier on `parseSealed` |
| `record` uses `store.run` not handle | commit-or-vanish | fail (`store_misuse`); restored |
| Await sinks inside `afterCommit` | hanging-sink | fail (sink errors not counted / isolation broken; store already awaits hooks); restored |
| Remove buffer whitelist | not-bufferable | fail (missing throw); restored |
| `audit.recordNow` instead of `audit.record(tx)` in settings | rollback | fail (nested transaction / not abort); restored |

## Changes to drafted code / monorepo deltas

- Paths mapped to `packages/runtime`; git at monorepo root
- Package version left at `0.1.0` (Changesets); changelog under Unreleased only
- `audit.record`: `tx?.inTransaction !== true` (Biome optional-chain warning)
- `audit.test` prune setup: unused `audit` binding dropped (Biome)
- Stripped `UNTESTED DRAFT` after green; Biome format reflow OK
- Migration SQL unchanged (BIGINT allowed; portable check empty)
- wx-only mutation insufficient; recorded strengthened mutation for overwrite proof

## Final exports (per file)

- `password.mjs`: `hashPassword`, `verifyPassword`, `needsRehash`, `parseHash`, `normalizePassword`, `PasswordPolicyError`, `PASSWORD_POLICY`, `argon2Available`, `deriveArgon2id`, `deriveScrypt`, `counters`
- `tokens.mjs`: `randomToken`, `hashToken`, `tokenMatches`
- `signing.mjs`: `createSigner`, `SigningError`
- `limiter.mjs`: `createLimiter`
- `keyring.mjs`: `Keyring`, `isFirstInstall`, `resolveKeyring`, `parseKeyEntry`, `parseKeyList`, `VaultError`
- `vault.mjs`: `createVault`, `encryptSecret`, `decryptSecret`, `parseSealed`
- `env-import.mjs`: `importSecretsFromEnv`
- `audit.mjs`: `createAudit`, `normalizeEntry`, `AuditError`, `ACTOR_TYPES`, `OUTCOMES`, `BUFFERABLE_ACTIONS`
- `settings.mjs`: `createSettings`, `scopeKey`, `SettingsError`

## Checks

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids | pass | (suite) |
| check:deps | pass (8 packages, no new dep) | — |
| check:sqlite-api | pass | — |
| npm test -w @stallforge/runtime | 106 pass | 106 pass |
| `scripts/ci-local.sh` | biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN | — |

## NOT RUN

- actionlint, zizmor, act (not installed)
- Docker / sweep:preflight containers
- Windows-only key-file mode path (skipped on Linux with reason in test)

## Owner blockers (known, not stopped)

- Name gate (product name final)
- Money spot-check
