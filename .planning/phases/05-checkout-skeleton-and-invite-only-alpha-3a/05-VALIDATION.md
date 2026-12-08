---
phase: "5"
slug: "checkout-skeleton-and-invite-only-alpha-3a"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-06"
---

# Phase 5 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `05-RESEARCH.md` section 10. Hosted CI is unavailable (D-01), so every command below runs locally. `npm run ci:local` exit 2 means NOT RUN and is never counted as a pass.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Node built-in test runner (`node --test`) across workspaces |
| **Config file** | none; root `package.json` `scripts.test` |
| **Quick run command** | `npm test -w <workspace>` for the touched package, plus `npm run lint` and `npm run typecheck` |
| **Full suite command** | `npm test` then `npm run test:contract`, `test:route-policy`, `test:import-boundary`, `test:conformance-sqlite`, `test:conformance-pg`, `test:races` |
| **Done gate** | `npm run ci:local` |
| **Estimated runtime** | quick under 60 seconds; full measured in the first plan and recorded |

---

## Sampling Rate

- **After every task commit:** quick run command for the touched package.
- **After every plan wave:** full suite command.
- **Phase gate:** `npm run ci:local` plus `npm run plan-ids:check`, `npm run brand:check`, `npm run docs:check`, `npm run test:two-tenant` and the named-developer check (`npm run alpha:check`, name set by its plan). Every exit 2 is reported as NOT RUN.
- **Max feedback latency:** quick run must stay under 60 seconds; the first plan records the measured full-suite time.

---

## Per-Task Verification Map

Task ids are filled in by the planner from the plan files. Requirement-to-behavior map from research:

| Requirement | Behavior | Test type | Automated command | File exists |
|-------------|----------|-----------|-------------------|-------------|
| COR-09 | Client price ignored; server computes total | unit + golden vector | `npm test -w <pricing>` | W0 |
| COR-10, SEC-02 | Same key twice: one order, one charge | conformance-pg + route | `npm run test:conformance-pg` | W0 |
| COR-11, CDM-05 | Concurrent checkouts never oversell | conformance-pg race | `npm run test:conformance-pg` | W0 |
| INV-04 | Holds 15 min and 3 days | unit with clock | `npm test -w <inventory>` | W0 |
| TST-02 | Test mode uses sandbox credentials only | unit | `npm test -w <payment-razorpay>` | W0 |
| SEC-03 | Bad signature rejected; replay deduped | contract (payment suite) | `npm run test:contract` | partial |
| PAY-01 | 3-D Secure test-mode flow through the recorded fake | contract + unit | `npm run test:contract` | W0 |
| PLG-06 | Six slot suites pass | contract | `npm run test:contract` | partial |
| API-01, API-02 | Default-deny origin; key resolves the store | route-policy | `npm run test:route-policy` | W0 |
| COR-12 | Public routes expose only declared fields | route-policy | `npm run test:route-policy` | W0 |
| PRF-03 | Read model TTL on every entry; invalidation by mutation | unit + conformance-pg | `npm run test:conformance-pg` | W0 |
| PRF-04, COR-14 | Upload streams; size limit; raster only | unit + integration | `npm test -w <file-local>` | W0 |
| CUS-09 | Wrong factor returns the same response as an unknown order | route-policy + timing | `npm run test:route-policy` | W0 |
| import rules | No core import of plugin names; plugins import only the SDK | import-boundary | `npm run test:import-boundary` | W0 (stage undefined today) |
| docs | Docs build, links, orphans, no plan ids | docs | `npm run docs:check`, `npm run plan-ids:check` | W0 |
| DX-08 | Named developers list holds 1 to 10 | phase-gate script | `npm run alpha:check` | W0 |
| DX-07 | Release workflow linted; publish guarded | workflow lint | `actionlint`, `zizmor` via `ci:local` | exists |

*Status: pending until execution.*

---

## Wave 0 Requirements

- [ ] Stage scripts `test:contract`, `test:route-policy`, `test:import-boundary` defined in owning packages so no stage prints NOT RUN (first plan).
- [ ] `test:races` stage (races plan) and `test:two-tenant` stage (slot suites plan).
- [ ] Recorded fake payment provider and its suite wiring (Razorpay plan).
- [ ] Kill-point harness for checkout, modeled on `packages/runtime/test/cutover/crash.test.mjs` (races plan).
- [ ] Docs workspace, `docs:check` and the orphan check (docs scaffold plan).
- [ ] Named-developers check (alpha pieces plan).

---

## Manual-Only Verifications

| Behavior | Requirement | Why manual | Test instructions |
|----------|-------------|------------|-------------------|
| Live Razorpay test-mode checkout with 3-D Secure | PAY-01 | Needs the owner's test credentials from a file outside the repository | Owner runs the separate local live command with credentials present; otherwise it is reported NOT RUN (D-05a) |
| Hosted release workflow run and npm publish | DX-07 | Hosted runner unavailable (D-01, D-02) | Owner runs the release workflow once capacity returns |
| GitHub Pages publish | docs | Needs the public repository and the owner's push (D-19) | Owner runs the local docs publish script |
| Named developers list filled | DX-08 | Names come from the owner (D-16, amended: minimum one) | Done: the maintainer is listed in `ALPHA-DEVELOPERS.md`; add more rows as developers are invited |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency under 60 seconds for the quick run
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
