# Plan 01-04 summary

## Mechanical verdicts

| Folder | Mechanical verdict | Notes |
|---|---|---|
| spike-01-plugin-load | PASS | |
| spike-18-loopback | PASS | Plain-data notes copied into VERDICT Notes |
| spike-17-slot-reality | PASS | 8 forced-change rows (FC-1..FC-8) |
| probe-a-ts6-alias | PASS | Generator install used `--legacy-peer-deps` (peer `typescript ^5`) |
| probe-b-rolldown | PASS | |
| probe-c-bun-argon2 | PASS | Bun 1.4.5 fetched with checksum; Node+Bun argon2 matched |

## Checks

- lib-sdk tests: 52/52; spike 01/18 tests: 11/11; spike 17 tests: 19/19; tools tests: 20/20
- Verdict copies under `$PHASE/verdicts/` validated with `--require-ran` (probe-c without require-ran constraint beyond presence)
- Brand scan: clean

## Changes to drafted code

1. `lib-sdk/manifest.schema.json` — added `properties: { network: true }` under the `if` schema so Ajv strictRequired accepts `required: ["network"]`.
2. `probe-c-bun-argon2/compare-rfc.mjs` — Tag field in RFC 9106 is `Tag:` without `[n]`; regex now allows optional length brackets.
3. `tools/verify-verdicts.mjs` — skip `node_modules` and `.local` when secret-scanning spike folders (probe-a otherwise false-positives on dependency sources).
4. Probe-a generator install: `npm install --ignore-scripts --save-exact --legacy-peer-deps` because openapi-typescript peers `typescript ^5` while the alias is 6.0.2.
