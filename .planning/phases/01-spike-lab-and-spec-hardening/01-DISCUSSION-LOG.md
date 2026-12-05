# Phase 1: Spike lab and spec hardening - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-11-30
**Phase:** 1-Spike lab and spec hardening
**Areas discussed:** Project name, Spike home and shape, Your spike inputs, Failure and freeze rules

---

## Project name

| Option | Description | Selected |
|--------|-------------|----------|
| I shortlist, you pick | About 15 candidates, availability checks, cut to 5; user chooses | ✓ |
| You bring candidates | User has names; Claude only runs checks | |
| Both | User gives directions; Claude expands and checks | |

**User's choice:** Claude shortlists, user picks. Style: invented or short brand word (over descriptive-with-a-twist and no-preference). Availability: other TLDs acceptable (the .com, pronounceable, and regional-clash checks were not selected).
**Notes:** D-59 criteria still apply (npm scope, GitHub organization, a domain, trademark search, no Medusa link).

---

## Spike home and shape

| Option | Description | Selected |
|--------|-------------|----------|
| Scratch workspace outside this folder | Throwaway spike-lab, verdicts copied back | ✓ |
| Inside this docs folder | A spikes/ folder here | |
| First real repository | Conflicts with the name gate | |

**User's choice:** Scratch workspace outside this folder. Layout: one folder per spike (user asked Claude to suggest). Run where: Linux container. Writer: Cursor from Claude's specs.
**Notes:** The user first asked what spikes are; Claude explained all 14 in plain terms with the cost of a "no" answer, then re-asked. The user runs everything on a separate Ubuntu machine where Cursor runs; the folder is transferred there after documentation.

---

## Your spike inputs

| Option | Description | Selected |
|--------|-------------|----------|
| Accept all (seven thresholds) | 512 MB, 250 ms/1 s, 200 req/s, 10%, 50/s, 15 min, 1M rows | ✓ |
| Stricter | Tighter limits | |
| Looser | Easier limits | |

**User's choice:** Accept all seven thresholds. Managed Postgres: the user creates two free-tier accounts. Tax vectors: the user asked for Claude's suggestion and said tax should be manual rates entered by the admin, like Medusa, with no external guides. Hardware: the user's Ubuntu machine (separate compute from the Windows machine).
**Notes:** Claude proposed drafting vectors from the platform's own rules, double-checked two ways, with a user spot-check; this follows from the manual rate table (TAX-01).

---

## Failure and freeze rules

| Option | Description | Selected |
|--------|-------------|----------|
| Pre-agreed fallback, user confirms | Fallback named up front; one-line confirmation; one retry if harness at fault | ✓ |
| Automatic fallback | No confirmation | |
| Case by case | Nothing pre-agreed | |

**User's choice:** Pre-agreed fallback with user confirmation. Flip "Recommended" decisions: one batch at the end (D-91). Freeze rule: a new core requirement must displace another. Consistency script: IDs, coverage, and stale facts.
**Notes:** Alternatives rejected: flip after each spike; record-and-justify-only; IDs-only script; manual checklist.

---

## Claude's Discretion

Order and grouping of the spikes into plans, harness design, results.json format, the 15 candidate names and the availability-check method, tax vector structure.

## Deferred Ideas

- Research Medusa's default payment provider and tax region/rate model when planning the payment, shipping and tax phases.
- Optional Windows cross-check of timing spikes.
- Spikes 6, 7, 8, 11 are in Phase 7.
