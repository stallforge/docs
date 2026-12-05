# Plan 02-08 summary

**Status:** complete  
**Date:** 2026-12-02

## Final freeze check

Command: `node scripts/freeze-check.mjs --repos ..` (workspace)  
**Exit code: 0** — no failures, nothing blocked, tests ran. Meaning: freeze is ready; read warnings and not-run items before treating interfaces as frozen in practice.

```
PASS     contract-files-listed: every contract file is listed in public-surface.json with its current hash
PASS     sdk-surface-current: the SDK entries in public-surface.json are current
NOT_RUN  no-breaking-change-since-release: not run: there is no release to compare with
PASS     slot-suites: 20 slots, 20 suite files
PASS     brand-check-contracts / plan-ids-contracts
PASS     brand-check-plugin-sdk / plan-ids-plugin-sdk
PASS     brand-check-workspace / plan-ids-workspace
PASS     tests-contracts / tests-plugin-sdk / tests-workspace
PASS     lockstep-versions: all at 0.1.0
PASS     name-gate: the npm scope is registered
PASS     private-packages: the name gate passed
PASS     money-gate: spot-check recorded by jeenlabs; the spec may now drop its provisional marker
WARN     owner-actions: open owner actions: main_protected, trusted_publishing_configured
PASS     workspace-artifacts / workspace-file / repos-json
READY TO FREEZE (read the warnings and the not-run items)
```

## Gate file as found

`workspace/freeze/owner-gates.json` after owner steps:

- `name.npm_scope_registered`: **true** (npm org `stallforge`, user `jeenlabs` owner)
- `name.owner_waiver`: null
- `money_spot_check`: done by **jeenlabs** on **2026-12-02**; vectors `v01,v03,v06,v09,v11,v17,v21,v26,v40,v45,v47,v56` (12)
- Owner actions: github repos + first push + signing key + cross-repo token **true**; `main_protected` **false** (GitHub Free private cannot enable protection); `trusted_publishing_configured` **true** (GitHub Actions trusted publisher on both packages)

## What was built

- `workspace/scripts/freeze-check.mjs`, `workspace/test/freeze-check.test.mjs`
- `workspace/freeze/owner-gates.json`, `workspace/freeze/OWNER-ACTIONS.md`
- Commits on workspace `active-dev` (pushed): freeze check `cd6c3de`, npm scope `c4200b2`, owner flags `b5cb33f`, money spot-check `b812b08`

## Changes to drafted code

None beyond deleting the UNTESTED DRAFT marker after tests passed.

## Not run

- `no-breaking-change-since-release` — no release tag to compare against yet
- Node **24.15** matrix — not run on this machine (primary Node 26.13.0 only)
- Nineteen slot suites still report **shape pending** at runtime for non-payment slots (suite files exist; handlers not shaped)
- Branch protection on private repos — unavailable on GitHub Free
- Trusted publishing on npm — blocked until first package publish exists
- `money.md` still carries the **provisional** status line in the file; freeze says the marker may now be dropped — that edit is an owner/docs follow-up, not done in this plan

## Design choices to review

- Plugin names have no npm-style scope
- Jobs are declared in the manifest; a plugin can only change their schedule
- No logger area and no number-series area in version 0
- In-flight idempotency older than five minutes counts as abandoned
- Exponent table limited to listed currencies
- A column is filterable only when it is in a declared index
- First npm publish must be manual before trusted publishing can be configured
- Private `main` protection needs GitHub Pro (or public repos)

## Record 1: decision-log entry text

| D-99 | Phase 2 results as of the final freeze check run on 2026-12-02 (exit code 0; tests ran; workspace gaps none). Repositories the run found next to the planning repository: contracts, plugin-sdk and workspace. `contracts` (manifest v0 schema, slot registry of 20 slots all experimental, money and tax spec with 61 golden vectors, human spot-check recorded so the provisional marker may be dropped, idempotency protocol, transaction-context model and plugin lifecycle, plugin data API of seven brokered operations with no raw SQL and no open transaction, closed list of 42 error codes, payment event catalog, public-surface list with hashes and the CI diff tool, RFC process and changelog template), `plugin-sdk` (SDK v0 with an always-serialize loopback transport, capability facade, fake host, loader and lifecycle, test kit with the raw-timer control, a contract suite file per slot, a fake payment plugin) and `workspace` (checkout, cross-repository integration check, lockstep release script with dry run, scripted brand rename, freeze gate). Gate state in the final run: name gate passed; money gate pass; 19 slots whose handler shape is pending. Design choices to review are listed in the plan summaries | Decided | The most volatile interfaces are written and tested against a fake host before a second repository depends on them (test status in the final run: passed); the gates stop the freeze on purpose until the name is settled | Freezing the manifest schema and the SDK specifier before the name gate; calling the money spec final without a human check |

## Record 2: requirements-status note

```
PLG-03  Done: the manifest schema validates the hello, Postgres and kitchen-sink manifests and rejects 32 malformed ones with readable errors (plan 02-02).
EXT-02  Done: the manifest is static JSON validated by one schema before any plugin code runs (plans 02-02 and 02-05).
EXT-09  Done with caveat: public-surface list, CI diff tool, sdk range checked at load, a suite per slot, stability rules (plan 02-06); caveat: 19 slots report shape pending.
EXT-10  Done: the registry lists 20 slots with their mode, all experimental, the activation rule is tested for every slot (plans 02-02 and 02-06).
TRU-04  Done: async-only serializable SDK on an always-serialize loopback transport, brokered data operations, no raw SQL (plans 02-04 and 02-05); the real RPC transport is a later phase.
CDM-01  Done with caveat: the spec, the 61 vectors, the reference function and the second implementation are in place; human spot-check recorded by jeenlabs on 2026-12-02 (12 vectors); money.md file still says provisional until that marker is edited.
CDM-15  Done: cursor pagination, allow-listed filters, sort and field selection, error envelope with a closed code list, and the compact spec section with an Api-Version header, Deprecation and Sunset headers and a bulk-operation envelope (plan 02-04).
DX-03   Done: RFC process in the contracts repository (plan 02-01).
DX-04   Done: changelog template with migration notes and deprecation notes; the diff tool checks the migration note (plans 02-01 and 02-06).
DX-06   Done: Biome and TypeScript 7 with the TypeScript 6 alias folder (plan 02-01).
DX-10   Done: common rules, project rules, commit hook with DCO and id patterns in every repository (plans 02-01, 02-05 and the workspace plan).
DX-11   Done with caveat: two-branch rules are installed and the branches exist; protection of main on GitHub is still open (GitHub Free private).
DX-12   Done: tests first against real dependencies, not-run reporting, untracked test-data file.
```
