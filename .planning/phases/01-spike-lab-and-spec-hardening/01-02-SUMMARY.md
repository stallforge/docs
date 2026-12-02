# Plan 01-02 summary

## Done

### Task 1 (lab tools)

- `spike-lab/tools/`: lock, verify, brand scan, write-verdict, decisions-map, tests
- `spike-lab/THRESHOLDS.json` + `THRESHOLDS.lock.json` (17 sections)
- Tools tests: 20/20; `verify-verdicts --all` exit 3 (all NOT RUN); brand scan clean

### Task 2 (consistency script)

- `.planning/tools/consistency/`: check-consistency, config, tests
- Consistency tests: 26/26

### Task 3 (baseline)

- Design docs placed at documents root (from former `.baseline/`); gitignored via `/[0-9][0-9]-*.md`
- Added to `live_documents`: `01-vision-scope-and-principles.md`, `02-architecture.md`, `05-security-rbac-and-auth.md`, `11-discussion-history.md`
- Real run exit 0: `no findings`
- `BASELINE.md` written with tier summary; no exemptions added
- No design/planning document outside `.planning/tools/` edited for this run

## Owner follow-ups (unchanged)

- Confirm threshold numbers in `THRESHOLDS.json` before spike runs
- npm org + `stallforge.dev` still deferred for DX-09

## Changes to drafted code

none (config `live_documents` list extended for on-disk numbered docs — scope fix per Task 3 action)
