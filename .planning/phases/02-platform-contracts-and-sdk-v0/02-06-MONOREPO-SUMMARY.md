# 02-06 MONOREPO-SUMMARY

Built: 2026-12-05  
Commits: `f974097` (biome tools console), `3de1aab` (surface + suites) on `active-dev` (pushed)

## Built

- contracts: `public-surface.json` (generated), surface-files/diff tools, `tools/lib/scan.mjs` + `surface.mjs`, stability spec
- plugin-sdk: surface list sync, sdk range tests, 20 generated slot suites, fake payment plugin

## Surface list

- version `0.4.0`, 60 entries (18 contract files + 42 sdk), 32 stable
- list content hash (sha256 of JSON): `cb304dc409a4c1b36c091d9764402220c6b98334fd01d2f335202a283e8f7785`

## Provider → contract mapping (fake payment)

| Provider | Contract |
|---|---|
| succeeded | captured |
| requires_capture | authorized |
| 402 card_declined | declined / card_declined |
| refund_exceeds_captured | refund_rejected |
| 3DS token | requires_action + `/fake-payment/return/<session_id>` |

Not imitated: refund idempotency by key, partial refunds, disputes.

## Shape-pending slots

All non-payment slots with null handler lists report **not run** (shape pending).

## Monorepo adaptations

- Skipped per-repo `surface.yml` (wire into root CI later)
- `surface-diff` resolves `public-surface.json` relative to git toplevel for monorepo paths
- Biome: `**/tools/**` allowed console (CLI tools)
- fake-payment `sdk: "^0.4.0"`

## Checks

- contracts: 235 pass; plugin-sdk: 136 pass
- surface:check / slot-suites:check / lint / typecheck / brand / plan-ids pass
- `scripts/ci-local.sh`: biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN

## NOT RUN

- actionlint, zizmor, act, Docker/sweep preflight
- Node 24.15 floor binary
- root CI surface job (deferred; no per-repo workflow)
