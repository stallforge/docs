# Phase 1: Spike lab and spec hardening - Context

**Gathered:** 2026-11-30
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 1 proves or revises the load-bearing assumptions of the design with small, throwaway experiments (spikes) that each end in a measured number and a verdict file, and it freezes the scope and process decisions before any product code exists. It delivers: a verdict file per spike (1, 2, 3, 4, 5, 9, 10, 12, 13, 14, 15, 16, 17, 18), the project name (DX-09), frozen requirement tiers with a displacement rule, the dependency-budget exception process (DEPB-04), the polyrepo and runtime policy records, and a consistency script. It does not build any product code, create any repository, or design the SDK (that is Phase 2).

Requirements in this phase: DX-09, DEPB-04 (see ROADMAP.md, Phase 1).

**Execution model.** The user runs the spikes on a separate Ubuntu machine where Cursor writes the code. Claude does not have access to that machine. Claude produces portable specs and plans here; results come back as verdict files, and Claude judges them. All planning files must therefore be portable (relative paths, no Windows-only steps), because the whole folder is transferred to the Ubuntu machine.

</domain>

<decisions>
## Implementation Decisions

### Project name
- **D-01:** Claude generates about 15 name candidates against the D-59 criteria (short, pronounceable, npm scope and GitHub organization and a domain free, basic software and e-commerce trademark search clean, no implied link to Medusa), runs the availability checks, cuts to 5, and the user picks the final name. — **Reversibility:** one-way — the name appears in the npm scope, every plugin import specifier, the manifest schema, the registry signing context, and the domain; renaming after Phase 2 touches every plugin ever written.
- **D-02:** Name style is an invented or short brand word. A .com is not required; another TLD (.dev, .io, .org) is acceptable if .com is taken. — **Reversibility:** one-way — same as D-01.
- **D-15:** Proposed final name chosen by the user on 2026-12-01: Stallforge (brand), with the GitHub organization, npm scope `@stallforge`, CLI and package base all `stallforge`, domain `stallforge.dev`, no JS suffix. It stays proposed until a trademark search for software and e-commerce passes and the domain, organization and scope are registered the same day; every README carries an "About the name" note. See the decision log (D-92). — **Reversibility:** one-way — same as D-01.
- **D-03:** The name is decided in this phase, before Phase 2 freezes the manifest schema and the SDK specifier (DX-09). Brand strings are still routed through one module so a late rename stays cheap. — **Reversibility:** costly — a missed brand literal needs a repository-wide search and a release.

### Spike home and shape
- **D-04:** Spike code lives in a scratch workspace (`spike-lab/`) outside this documents folder, with no brand strings in it. Only the verdict files are copied back into `.planning/phases/01-spike-lab-and-spec-hardening/verdicts/`. No repository is created in this phase. — **Reversibility:** reversible — it is throwaway code.
- **D-05:** Each spike is one folder containing `README.md` (hypothesis, threshold, method, fallback), the script or harness, raw `results.json`, and `VERDICT.md` (hypothesis, threshold, method, measured result, verdict of pass, fail or revised, and the decisions it changes). — **Reversibility:** reversible.
- **D-06:** Timing and load spikes run on the user's Ubuntu machine with Node 26 in a Linux container (or native Linux with the same Node version). Windows numbers from the research are not used as evidence. The machine's specification (CPU, memory, disk, container limits) is recorded in each verdict file. — **Reversibility:** reversible.
- **D-07:** Cursor writes the spike code from Claude's precise specs (hypothesis, harness description, threshold, output format). The user runs the spikes and returns the folders; Claude judges the results. — **Reversibility:** reversible.

### Spike thresholds and inputs
- **D-08:** The seven proposed thresholds are accepted as pass/fail numbers: container memory limit 512 MB (spike 2); swap pause at most 250 ms at 2,000 routes and at most 1 s at 5,000 (spike 3); test load of 200 requests per second during a swap (spike 4); tenant-scoping overhead at most 10% p95 versus an unscoped baseline (spike 9); a hot SKU sustains 50 reservations per second (spike 10); a paid cart with no order is resolved within 15 minutes (spike 13); a seeded audit table of 1 million rows for the cutover copy (spike 15). The other thresholds stay as written in ROADMAP.md Appendix A. — **Reversibility:** reversible — a threshold can be re-set before a spike runs, but it must not be changed after seeing the result.
- **D-09:** Spike 16 uses two real managed PostgreSQL free-tier accounts. The user creates them from instructions Claude provides and keeps credentials out of this folder. — **Reversibility:** reversible.
- **D-10:** Spike 12 vectors (40 to 100 carts, including zero-decimal and three-decimal currencies, tax-inclusive and exclusive, per-line rounding, discounts reducing the taxable amount, partial refunds) are drafted by Claude from the platform's own rules, with each vector's arithmetic worked and independently checked two ways (BigInt integer arithmetic and a decimal reference). The user spot-checks a sample. No accountant or external tax guide is required, because tax is a manual rate table the admin edits (TAX-01), like the rate tables in Medusa. — **Reversibility:** reversible — vectors can be corrected; wrong vectors found later would force rework of Phase 5 tests.

### Failure and freeze rules
- **D-11:** Each spike's plan names its fallback up front (for example restart-to-activate through the same `buildApp(state)` if spikes 3 or 4 fail). On a miss, Claude recommends adopting the fallback and the user confirms in one line; one retry is allowed only if the harness, not the design, was at fault. — **Reversibility:** costly — adopting a fallback changes later phases' plans.
- **D-12:** The "Recommended" decisions (D-2, D-3, D-4, D-9, D-14, D-16, D-17, D-25) are flipped to confirmed or revised in one batch at the end of the phase, as a new decision-log entry (D-93) that links each verdict file. No decision is cited as settled while still marked Recommended. — **Reversibility:** reversible.
- **D-13:** After tiers are frozen, a new core requirement, or a promotion into the core, must name the existing requirement it displaces and give a retrofit-cost argument. — **Reversibility:** reversible — it is a process rule.
- **D-14:** The consistency script checks that every requirement id exists exactly once in the catalog, in `.planning/REQUIREMENTS.md`, and in the roadmap traceability; that no id is unmapped or duplicated; and that known-stale phrases are absent (Node 24 as primary, scrypt as default, old phase numbering). It runs on the Ubuntu machine and later in CI. — **Reversibility:** reversible.

### Already decided (carried forward, not re-asked)
- Each spike has a numeric threshold and a verdict file (D-86, P-2); the spike list and numbering are fixed; spikes 6, 7, 8 and 11 move to Phase 7; Node 26 is the target runtime and Bun is best-effort (D-85); the polyrepo stands with mitigations (D-90); the name must be decided in this phase (D-88).

### Claude's Discretion
- The order in which the spikes are run and grouped into plans, the exact harness design, the format of results.json, the 15 candidate names and how availability is checked, and how the tax vectors are structured.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Plan and scope
- `.planning/ROADMAP.md` — Phase 1 goal, success criteria, Appendix A (spike schedule with thresholds), Appendix B (polyrepo mitigations), Appendix C (pitfall prevention by phase)
- `.planning/REQUIREMENTS.md` — DX-09, DEPB-04, tiers, and the freeze rule context
- `.planning/PROJECT.md` — project context, key decisions
- `.planning/research/SUMMARY.md` — proposed changes and the research flags per phase
- `.planning/research/PITFALLS.md` — spike extensions (P-3, P-7, P-9, P-20, P-23), new spikes 12 to 18, the "looks done but isn't" checklist
- `.planning/research/ARCHITECTURE.md` — spike gates and fallbacks, build order
- `.planning/research/STACK.md` — Node 26 local verification log, open items for Phase 1 spikes (Linux app-swap timing, TS 6 alias with openapi-typescript, Rolldown reproducibility, `crypto.argon2` on Bun, Standard Webhooks spec text, trusted-publisher bootstrap)

### Design decisions and rules
- `09-decision-log.md` — D-1 to D-90; D-9, D-25 and the other Recommended decisions to be flipped; D-59 and D-88 for the name
- `10-requirements-catalog.md` — the 355 requirements with stable ids
- `08-roadmap-risks-and-open-items.md` — the 11 original spikes (section 6), risks R-1 to R-27
- `06-setup-database-and-deployment.md` — migrate-and-swap, hot activation, boot record (spikes 3, 4, 5, 15)
- `03-core-scope-and-data-model.md` — money, snapshots, inventory ledger (spikes 10, 12, 13)
- `04-plugin-system.md` — manifest, SDK, slot modes (spikes 1, 17, 18)
- `07-tech-stack-and-repositories.md` — stack and name gate (section 4.2)

### Reference platform
- https://github.com/medusajs/medusa — Medusa, referenced for the behavior of its default/manual payment provider and its manually entered tax rates (see Specific Ideas)

</canonical_refs>

<code_context>
## Existing Code Insights

No code exists in this project. The spike lab is greenfield, outside this folder. Reusable assets are the local verification scripts described in `.planning/research/STACK.md` (Hono route swap, Ajv strict-mode checks, permission-flag child process), whose method can seed spikes 3 and 4.

</code_context>

<specifics>
## Specific Ideas

- The user expects payment and shipping to be plugins, with an initial built-in provider that behaves like Medusa's default: a manual, "approve without calling anyone" payment provider. This matches COR-05 (built-in manual provider) and does not remove PAY-01 (the first-party reference payment plugin approved earlier).
- Tax should be manual: the admin enters tax rates in the back end, like Medusa's tax regions and rates (TAX-01 to TAX-03). No external tax guides are needed for spike 12.
- The user runs everything on a separate Ubuntu machine that also runs Cursor. After the documentation is complete, the whole folder is transferred there, and coding starts there. Plans must not depend on this Windows machine.
- The user is planning to use Claude for planning and documentation because Cursor is less capable at planning and spends more credits; Cursor is for coding from finished plans.

</specifics>

<deferred>
## Deferred Ideas

- Research Medusa's default payment provider and tax region and rate model in detail when planning the payment, shipping and tax phases (Phases 5 and 6); it is not needed for the spikes.
- A Windows cross-check run of the timing spikes: optional, not part of the pass criteria.
- Spikes 6, 7, 8 and 11 (child-process tier, permission flags, shared React, install flow): Phase 7.

</deferred>

---

*Phase: 01-spike-lab-and-spec-hardening*
*Context gathered: 2026-11-30*
