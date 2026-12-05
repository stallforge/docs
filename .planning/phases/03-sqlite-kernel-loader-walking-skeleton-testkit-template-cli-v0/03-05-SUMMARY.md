# Plan 03-05 Summary

**Completed:** 2026-12-02
**Status:** done (committed and pushed on active-dev)

## Built

Runtime security primitives: Argon2id/scrypt password hashing with limiter, tagged token hashes, HMAC signing, master keyring + AES-256-GCM vault, env secret import, transactional audit writer, versioned settings, migration `0010_secrets_settings_audit.sql`.

## RFC vector comparison

Downloaded RFC 9106 and RFC 7914 into `/tmp/rfc-9106` and `/tmp/rfc-7914` (outside every repository). After stripping non-hex characters from the RFC text:

- Argon2id tag `0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659` matches RFC 9106 and `spike-lab/probe-c-bun-argon2/vector.json`.
- Scrypt vectors `77d65762…18906` and `fdbabe1c…c0640` match RFC 7914 section 12.

`crypto.argon2` returns a Buffer on Node 26.13.0 and 24.15.0. `scrypt` uses `maxmem: 256 * 1024 * 1024` as drafted.

## Red then green

- Task 1: password/tokens tests failed on missing modules; green after crypto modules.
- Task 2: vault tests failed on missing keyring; green after migration + keyring + vault.
- Task 3: audit tests failed on missing module; green after audit writer.
- Task 4: settings tests failed on missing env-import; green after settings + env-import.

## Mutations (restored after each)

| Mutation | Result |
|---|---|
| Remove dummy derivation in `verifyPassword` | cost-count asserted `0 !== 4` |
| Limiter starts every task at once | peak/concurrency assertions fail |
| Drop `setAAD` from encrypt/decrypt | moved-ciphertext / auth fails |
| Allow key file overwrite (`w` + skip exists short-circuit) | `generated` stayed true on second resolve |
| Store plaintext in ciphertext column (get returns column) | NEEDLE found in SELECT JSON |
| `record` via `store.run` / nested `store.transaction` | fails with `store_misuse` (handle required; store forbids nest) |
| Await sink delivery inside `afterCommit` | hanging-sink timed out at 2000ms |
| Remove bufferable whitelist | `assert.throws` for security action missing |
| Settings `audit.recordNow` instead of `audit.record(tx)` | roll-back test fails (nested transaction) |

## Changes to drafted code

- JSDoc typedefs/casts on `password.mjs`, `signing.mjs`, `keyring.mjs`, `vault.mjs`, `audit.mjs`, `settings.mjs`, `env-import.mjs` so TypeScript 7 checkJs passes (no behavior change).
- `verifyPassword`: treat `text === null` with the equal-cost path (same as unreadable hash).
- `resolveKeyring`: require `dataDir` string.
- Audit optional-chain for `tx?.inTransaction`; pruning test drops unused `audit` binding.
- Synced `biome.json` from contracts (slot-spec ignore + formatting) so the byte-for-byte copy check stays green.

## Exported names (final)

- `password.mjs`: `PASSWORD_POLICY`, `counters`, `argon2Available`, `PasswordPolicyError`, `normalizePassword`, `deriveArgon2id`, `deriveScrypt`, `hashPassword`, `parseHash`, `needsRehash`, `verifyPassword`; `limiter.mjs`: `createLimiter`
- `tokens.mjs`: `randomToken`, `hashToken`, `tokenMatches`
- `signing.mjs`: `SigningError`, `createSigner`
- `keyring.mjs`: `VaultError`, `Keyring`, `parseKeyEntry`, `parseKeyList`, `isFirstInstall`, `resolveKeyring`
- `vault.mjs`: `encryptSecret`, `decryptSecret`, `createVault`
- `env-import.mjs`: `importSecretsFromEnv`
- `audit.mjs`: `AuditError`, `ACTOR_TYPES`, `OUTCOMES`, `BUFFERABLE_ACTIONS`, `normalizeEntry`, `createAudit`
- `settings.mjs`: `SettingsError`, `scopeKey`, `createSettings`

## Verification

| Check | Node 26.13.0 | Node 24.15.0 |
|---|---|---|
| lint / typecheck / brand / plan-ids / check:deps / check:sqlite-api | pass | typecheck + test |
| `npm test` | 109 pass | 109 pass |

## NOT RUN

- Nothing on the local Ubuntu machine for this plan's automated gates.

## Open questions

- None blocking the next plan.
