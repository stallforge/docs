---
gsd_state_version: "1.0"
current_phase: "4"
current_phase_name: Postgres data layer, outbox, hot activation
current_plan: 12
status: phase_complete
stopped_at: Phase 5 context gathered; ready to plan
last_updated: "2026-12-05T18:25:00.000Z"
last_activity: Reverted hardening audit and adjust-delta commits; discarded uncommitted test-speed WIP
progress:
  total_phases: 9
  completed_phases: 4
  total_plans: 52
  completed_plans: 46
  percent: 50
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-11-30)

Monorepo: read .planning/MONOREPO-OVERRIDE.md first; it overrides repository, path, publishing and testing mechanics for Phases 2 to 4.1 (D-104, D-105, D-106).

**Core value:** A store works on install and everything else is a plugin: contributors extend the platform from their own repository through one versioned SDK, never by editing, patching, or testing base code.
**Current focus:** Phase 4 complete; next is Phase 5 (checkout skeleton). Phase 4.1 removed from the roadmap.

## Current Position

Phase: 4 (complete)
Current Plan: 12 of 12
Status: phase_complete — ready for Phase 5 when the owner starts it
Last activity: Owner rejected Phase 4.1; plans deleted; code reverted (`29f13be`)
Stopped at: End of Phase 4

Progress: [████░░░░░░] ~50% (Phase 4 done; Phase 5 not started)


## Performance Metrics

**Velocity:**
- Total plans completed: 35
- Average duration: n/a
- Total execution time: n/a (no time estimates by design)

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1 | 7/11 (01-07 spike 16 blocked) | n/a | n/a |

**Recent Trend:**
- Last 5 plans: 01-04, 01-05, 01-06, 01-07 (partial), next 01-08
- Trend: n/a

*Updated after each plan completion*
**Per-Plan Metrics:**

| Plan | Duration | Tasks | Files |
|------|----------|-------|-------|
| Phase 04-postgres-data-layer-outbox-hot-activation P03 | 90min | 4 tasks | 32 files |
| Phase 04 P04 | 19min | 4 tasks | 36 files |
| Phase 04-postgres-data-layer-outbox-hot-activation P05 | 95min | 4 tasks | 38 files |
| Phase 04-postgres-data-layer-outbox-hot-activation P06 | 40min | 4 tasks | 32 files |
| Phase 04-postgres-data-layer-outbox-hot-activation P07 | 35min | 4 tasks | 30 files |
| Phase 04 P08 | 11min | 4 tasks | 45 files |
| Phase 4 P09 | 180min | 4 tasks | 30 files |
| Phase 04-postgres-data-layer-outbox-hot-activation P10 | 180min | 3 tasks | 40 files |
| Phase 04 P11 | 180min | 4 tasks | 30 files |
| Phase 04 P12 | 120min | 4 tasks | 10 files |

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table and `09-decision-log.md`.
Recent decisions affecting current work:

- [Roadmap]: GSD phases 1 to 8 map to research labels 0, 1, 2a, 2b, 3a, 3b, 4, 5 (GSD reserves phase 0 as a backlog sentinel); the alpha boundary is the end of Phase 5 (3a)
- [Roadmap]: Execution happens in Cursor, not GSD; this project holds the plan only
- [Roadmap]: Polyrepo (D-11, D-52) stands; mitigations are workspace meta-checkout, day-one cross-repo CI, lockstep pre-1.0 releases (Roadmap Appendix B). Superseded by D-104 (2026-12-05).
- [2026-12-05]: D-104 (Stallforge core is one monorepo; npm kept, scope `@stallforge`, published from the monorepo release workflow; no domain) and D-105 (testing model and root Biome config) recorded; D-102 and D-103 unused. Phase plans get an override preamble in Task B (later).
- [Roadmap]: Name decided in Phase 1 (DX-09) before Phase 2 freezes the manifest schema
- [Roadmap]: Spikes 6, 7, 8, 11 deferred to Phase 7; spikes 12 to 18 added to Phase 1 (spike 15 may share a verdict file with spike 5)
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Provider store adapts slot handlers; active store retargets by newer generation only
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Migration lock strategy is chosen by store kind; postgres namespace skipped on SQLite
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Image pin check refuses mismatched official image database plugins before import
- [Phase 04]: Drain timeout is an environment setting (gateDrainMs) because the gate exists before the store opens
- [Phase 04]: gateExempt passes only a maintenance hold; swap and cutover refuse every write including sign-in
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Relinked contracts and plugin-sdk with file: siblings at 0.3.0 for adjust and eight operations
- [Phase 04-postgres-data-layer-outbox-hot-activation]: SQLite adjust uses one guarded UPDATE; failed guards re-read to report index and field
- [Phase 04-postgres-data-layer-outbox-hot-activation]: applyTables records declarations on postgres but leaves physical table creation to backend.declare
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Attack suite counted 30 cases with zero foreign rows returned or changed
- [Phase 04-postgres-data-layer-outbox-hot-activation]: SDK areas without a handler fail unavailable instead of falling through to i18n
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Soak drains with explicit relay ticks until pending is zero before counting skips
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Numbers match contracts: number is formatted, value is the sequence
- [Phase 04]: Cutover hold refuses at gated store; swap/maintenance stay route-level
- [Phase 04]: Host outbox armed after commerce cutover; SQLite keeps sync event fan-out
- [Phase 4]: Postgres boot uses provider store as initial active store; no same-generation retarget
- [Phase 4]: Second-vendor probe waived under Phase 4 YOLO; local scratch PASS
- [Phase 04-postgres-data-layer-outbox-hot-activation]: Worker allowRun and tickLock claim wiring so jobs=worker keeps the API idle and once-per-tick works
- [Phase 04]: Commerce boot retargets the data backend to postgres after late-bind
- [Phase 04]: Host-conformance adapter clears outbox for sync fan-out parity with SQLite
- [Phase 04]: RLS backup left on by default after re-measure (~8% p95)
- [Phase 04]: Second vendor waived for autonomous close; owner must record waiver in gates
- [Phase 04]: Publish and private-flag clear left Blocked for the owner

### Pending Todos

None yet.

### Blockers/Concerns

- [Phase 1 / DX-09]: Trademark skipped; npm scope `@stallforge` registered (2026-12-02). Trademark still skipped; no domain (D-98). Freeze check exit 0; owner actions complete (main protected on public repos; trusted publishing configured).
- [Phase 1 / spike 16]: Evidence is single-vendor (Supabase; B reused same project). Optional: add a second distinct provider later for cross-vendor confirmation.
- Outbox soak SC5 failed: skipped>0
- Owner ship/freeze open: publish 0.3.0, database-postgres, second-vendor waiver, RLS decision, runtime 0.2.0/image pin

### Quick Tasks Completed

| # | Description | Date | Commit | Directory |
|---|-------------|------|--------|-----------|
| 261204-md6 | Adapt ECC rules into agent-rules and .cursor/rules (UPSTREAM.md manifest) | 2026-12-04 | — | [261204-md6-create-rulebook-adapted-from-ecc-main-ru](./quick/261204-md6-create-rulebook-adapted-from-ecc-main-ru/) |

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| v2 | RBC-13, MTS-04, MTS-09, MTS-14, MTS-15, RET-07, PLD-15, CUR-03, PRD-05, PRD-06 (post-1.0, not mapped) | Deferred by D-51 / D-55 / research trims | 2026-11-30 | v1 |

## Session Continuity

Last session: 2026-12-03T03:25:14.473Z
Stopped at: Verification complete — gaps_found (outbox soak skips); owner ship/freeze open — see 04-VERIFICATION.md
Resume file: None
