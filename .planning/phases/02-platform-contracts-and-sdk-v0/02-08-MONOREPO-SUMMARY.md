# 02-08 MONOREPO-SUMMARY

Built: 2026-12-05  
Commit: `4b14c1c` on `active-dev` (pushed)

## Built

- Root freeze gate: `scripts/freeze-check.mjs`, `freeze/owner-gates.json`, `freeze/OWNER-ACTIONS.md`
- Unit tests: `test/freeze-check.test.mjs` (12 pass; red first for missing module)
- Root scripts: `freeze:check`; root `test` includes `test/**/*.test.mjs`
- Packages `@stallforge/contracts`, `@stallforge/plugin-sdk`, `@stallforge/cli` set `private: true` until the name gate passes
- Brand allow-list: `freeze/` added so owner-action docs may name the repository

## Final freeze-check output

```
PASS     contract-files-listed
PASS     sdk-surface-current
NOT_RUN  no-breaking-change-since-release: not run: there is no release to compare with
PASS     slot-suites: 20 slots, 20 suite files
PASS     brand-check
PASS     plan-ids
PASS     tests-contracts
PASS     tests-plugin-sdk
PASS     tests-freeze
PASS     lockstep-versions: all at 0.4.0
BLOCKED  name-gate: stop: register the npm scope, or record an owner waiver
PASS     private-packages: every package is private
WARN     money-gate: provisional; human spot-check open
WARN     owner-actions: all six keys still open
PASS     workspace-artifacts
BLOCKED: the freeze stops here until the blocked items are resolved
```

Exit code **2**: freeze blocked on the name gate; nothing published. No FAIL line.

`--skip-tests` also exits 2, prints `tests NOT RUN`, never `READY TO FREEZE`.

## owner-gates.json as found

Unchanged from the drafted text: `npm_scope_registered: false`, `owner_waiver: null`, `money_spot_check.done: false`, every `owner_actions` key false. Assistant did not edit gate values.

## Monorepo adaptations

- Paths at monorepo root (`scripts/`, `freeze/`, `test/`), not a workspace package
- Single-repo checks: packages under `packages/`; brand and plan-id once at root
- Dropped `WORKSPACE_ARTIFACTS` / `polyrepo.code-workspace` (override); empty gap list passes
- `OWNER-ACTIONS.md` rewritten for one private monorepo, trusted publishers, `RELEASE_ENABLED`, archive old repos
- Task 2 human checkpoint: list written and freeze output recorded; gates left blocked (YOLO continues; owner still owns name/waiver and spot-check)

## Record 1: decision-log entry text

| D-\<next number\> | Phase 2 results as of the final freeze check run on 2026-12-05 (exit code 2; tests ran; workspace gaps none — monorepo dropped the old workspace-plan artifacts). Monorepo packages confirmed: `contracts` (manifest v0 schema, slot registry of 20 slots all experimental, money and tax spec with 61 golden vectors marked provisional, idempotency protocol, transaction-context model and plugin lifecycle, plugin data API of seven brokered operations with no raw SQL and no open transaction, closed list of 42 error codes, payment event catalog, public-surface list with hashes and the CI diff tool, RFC process and changelog template), `plugin-sdk` (SDK v0 with an always-serialize loopback transport, capability facade, fake host, loader and lifecycle, test kit with the raw-timer control, a contract suite file per slot, a fake payment plugin) and root freeze gate (surface checks, lockstep, private packages, name and money gates). Money stays provisional until a human spot-check of at least 10 vectors is recorded. Gate state in the final run: name gate blocked; money gate warn; 19 slots whose handler shape is pending. Design choices to review are listed below | Decided with open gates: name gate blocked; money spot-check open; owner actions open | The most volatile interfaces are written and tested against a fake host before a second package depends on them (test status in the final run: passed); the gates stop the freeze on purpose until the name is settled | Freezing the manifest schema and the SDK specifier before the name gate; calling the money spec final without a human check |

## Record 2: requirements-status note

```
PLG-03  Done: the manifest schema validates the hello, Postgres and kitchen-sink manifests and rejects 32 malformed ones with readable errors.
EXT-02  Done: the manifest is static JSON validated by one schema before any plugin code runs.
EXT-09  Done with caveat: public-surface list, CI diff tool, sdk range checked at load, a suite per slot, stability rules; caveat: 19 slots report shape pending.
EXT-10  Done: the registry lists 20 slots with their mode, all experimental, the activation rule is tested for every slot.
TRU-04  Done: async-only serializable SDK on an always-serialize loopback transport, brokered data operations, no raw SQL; the real RPC transport is a later phase.
CDM-01  Done with caveat: the spec, the 61 vectors, the reference function and the second implementation are in place; provisional until a human spot-check (money gate warn).
CDM-15  Done: cursor pagination, allow-listed filters, sort and field selection, error envelope with a closed code list, and the compact spec section with an Api-Version header, Deprecation and Sunset headers and a bulk-operation envelope.
DX-03   Done: RFC process in the contracts package.
DX-04   Done: changelog template with migration notes and deprecation notes; the diff tool checks the migration note.
DX-06   Done: Biome and TypeScript 7 with the TypeScript 6 alias folder.
DX-10   Done: common rules, project rules, commit hook with DCO at the monorepo root.
```

## Design choices to review

- Plugin names have no npm-style scope
- Jobs are declared in the manifest; a plugin can only change their schedule
- No logger area and no number-series area in version 0
- In-flight idempotency older than five minutes counts as abandoned
- Exponent table limited to listed currencies
- A column is filterable only when it is in a declared index
- Plugin cannot choose row ids (host assigns time-ordered uuid)
- `data.update` requires `expected_version`; host owns `version` / timestamps
- Filter/sort only on `id`, unique-key columns, and indexed columns
- Packages stay private until the name gate passes

## Checks

- freeze unit tests: 12 pass
- freeze full run: exit 2, no FAIL
- lint / typecheck / brand / plan-ids: pass
- `scripts/ci-local.sh`: biome PASS; actionlint, zizmor, act, sweep:preflight NOT RUN (exit 2)

## NOT RUN

- actionlint, zizmor, act, Docker/sweep preflight
- surface-diff vs last release (no release tag yet)
- Node 24.15 floor binary
- Human name registration / waiver and money spot-check (owner)

## Owner items (from freeze/OWNER-ACTIONS.md)

- Register npm scope or record waiver in `freeze/owner-gates.json`
- Money spot-check (≥10 vectors)
- Branch protection on `main`, signing key, trusted publishers, `RELEASE_ENABLED`, archive old repos after first publish
