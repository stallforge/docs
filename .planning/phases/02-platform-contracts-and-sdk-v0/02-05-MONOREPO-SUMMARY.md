# 02-05 MONOREPO-SUMMARY

Built: 2026-12-05  
Commit: `26ada40` on `active-dev` (pushed)

## Built

SDK v0 in `packages/plugin-sdk`: plain-data check, loopback transport, facade, fake host, loader, testkit (`./testkit`), types, hello TypeScript plugin. Proven: data + other areas, money/date boundary, 1 MiB stream cap, exclusive slots, dispose timeout, raw-timer control.

## Monorepo adaptations

- Kept package version `0.4.0` (override first-publish version); workspace dep on `@stallforge/contracts@0.4.0`
- `baseManifest` and hello fixtures use `sdk: "^0.4.0"` so the caret range matches the host SDK
- Updated matching contracts hello fixture (equality test)
- Skipped `polyrepo.code-workspace`; no per-repo git/husky/bootstrap

## Checks

- plugin-sdk: 90 pass
- contracts: 222 pass
- lint / typecheck / brand:check / plan-ids:check pass
- `scripts/ci-local.sh`: biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN

## Changes to drafted code

- Biome: optional chaining in `host-fake.mjs`; sparse-array fixture without a literal hole
- Removed `UNTESTED DRAFT` markers after tests passed

## NOT RUN

- actionlint, zizmor, act, Docker/sweep preflight
- Node 24.15 floor binary
- Formal mutation runs for transport/slot/dispose (behaviour covered by green tests; hello loads active)
