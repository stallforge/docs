# Phase 3 discussion log

**Date:** 2026-12-02
**Mode:** YOLO. The owner delegated all decisions; no questions were asked. This log is an audit trail, not a transcript.

## Evidence used

- Roadmap Phase 3 (goal, 65 requirement ids, five success criteria) and the requirement text of each id.
- Phase 1 verdicts: INDEX, spikes 01 (undeclared call rejected and audited), 02 (about 2 MB per loaded version, restart notice near 10 loads), 04 (dispose must await handles, raw timers need a control, misbehaving plugins disabled), 15 (boot record and crash points), 18 (always-serialize loopback), probes b (Rolldown 1.3.4 byte-identical), c (Argon2 vectors match on Node and Bun).
- Phase 2 as real code: `contracts` (manifest schema, 20-slot registry with only payment having handlers, closed error codes, UUIDv7, data-API reference store, brand module with `slug`), `plugin-sdk` (facade and capability map, loopback transport, fake host, testkit, slot suites that report not run for 19 slots), and the 02-05 to 02-08 summaries (Node 24.15 never ran; owner actions still open).
- Design docs 04, 05, 06, 07 and decision-log entries D-9, D-13, D-23, D-25, D-36, D-42, D-56, D-58, D-95 to D-99; the stack pins in `.claude/CLAUDE.md`.

## Facts found that shaped the decisions

- The roadmap says 66 ids; the list has 65.
- The manifest schema has no `required` flag (needed by LAY-02) and no manifest field that could allow file or network modules (so TRU-01's exception cannot exist yet).
- The fake host and loader live inside the SDK and are not split into reusable pieces; `HOST_LIMITS` and a host contract do not exist.
- The testkit export already exists in `plugin-sdk`; design doc 07 lists a separate testkit repository.
- Type stripping refuses files in `node_modules`, so a published CLI cannot be TypeScript source.
- `contracts` depends only on Ajv (no `ajv-formats`), so the dependency tree stays inside the budget.

## Gray areas decided (see the context file for the text)

| Area | Decision in short |
|---|---|
| Repositories | runtime, cli, plugin-template new; testkit stays in plugin-sdk (D-01) |
| Language | `.mjs` with JSDoc and TypeScript 7 check (D-02) |
| Fake host reuse | kernel host replaces it; SDK gains host contract, conformance, scan, limits (D-06 to D-09) |
| HTTP layer | own route wrapper, policy bound to the route, Ajv strict, own formats (D-10 to D-14) |
| Setup | derived stage, hashed one-time token, single atomic transaction, 404 afterwards (D-15, D-16) |
| Store | node:sqlite adapter with promise API, own migration runner and lock seam, declarative plugin tables (D-17 to D-21) |
| Crypto | Argon2id with scrypt verify, AES-256-GCM vault with key id, no default key, audit in transaction (D-22 to D-25) |
| RBAC | allow-only policies, immutable superuser, last-superuser guard, bounded cache (D-26, D-27) |
| Loader | plugins.json list, ordered pipeline, boot-time only, dormancy gate, approval with echoed capabilities (D-28 to D-32) |
| Containment | stricter scan than TRU-01, guard with timeout and block detection, breaker without half-open, in-process only (D-33 to D-37) |
| CLI and template | two template folders, Rolldown pinned, two-build hash check (D-38 to D-40) |
| Slot shapes | data in contracts, generic suites, one tiny reference plugin per slot, three regression guards (D-41, D-42) |
| Ops and CI | pinned image, SIGTERM drain, doctor checks, Node 24.15 job that runs, allow-list incl. transitive, sqlite API snapshot (D-43 to D-46) |

## Flagged for the owner (can be changed before planning)

1. Plan count is 15 (aim was 9 to 12); plan 03-15 may split in two.
2. Declarative derived migrations are used for "the plugin's own migrations" (D-19).
3. The scan is stricter than TRU-01 and no manifest allowance field exists yet (D-33).
4. New `required` manifest flag and a suite run at approval for replacing required plugins (D-31).
5. Password length rule 12 to 128 and lockout numbers are choices, not requirements (D-22, D-25).
6. Owner checkpoints: repository creation and first push (03-01), npm publish (03-15).
7. The slot-shape work has no requirement id; the gate plan records it as a decision-log entry.

## Deferred

Postgres, hot activation, outbox and idempotency store (Phase 4); RPC transport, child-process plugins, signed registry (Phase 7); MFA, audit hash chain, key rotation command, separate testkit repository, OpenAPI emission, all-slot template folders, Docker Hardened Images, worker role.
