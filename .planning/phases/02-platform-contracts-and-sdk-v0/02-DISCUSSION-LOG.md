# Phase 2: Platform contracts and SDK v0 - Discussion Log

> Audit trail only. Decisions are in 02-CONTEXT.md.

**Date:** 2026-12-02
**Mode:** Owner chose YOLO. Gray areas offered: plugin data API shape, manifest v0 contents, SDK stability rules, polyrepo day-one tooling. Owner answer: "go with YOLO, you do research, discuss yourself, decide the best, spikes are done, see by yourself". Claude decided all four from the Phase 1 evidence.

## Evidence used
- Spike 17: 8 forced SDK changes (FC-1 to FC-8), all folded into D-04, D-05, D-06, D-08, D-12, D-13.
- Spike 18: plain-data rules (callbacks by name, ISO dates, base64 binary, no undefined, plain errors, string money).
- Spike 9: no raw SQL; batched context 16% vs 212% per statement; application-layer injection plus RLS backup.
- Spikes 2 and 4: per-version memory growth (restart notice after about 10 versions); raw-timer control; dispose must await handles.
- Spike 12: money rules and 61 vectors, marked provisional (no human spot-check).
- Spike 1 and probes a, b, c: loader, TS 6 alias, Rolldown determinism, Bun argon2.

## Owner answers carried in (earlier this session)
- Money check: accept Cursor's check (recorded as a provisional-spec gate).
- Name: plan with the placeholder `stallforge` and a rename step; freeze gate waits for npm scope and domain or an explicit waiver.
- Spike 16: accept as is (one vendor, certificate error logged, caveat recorded).

## Deferred
Real RPC transport, loader and setup mode, Postgres plugin, decimal-string rates, hot-load optimisation, second Postgres vendor.
