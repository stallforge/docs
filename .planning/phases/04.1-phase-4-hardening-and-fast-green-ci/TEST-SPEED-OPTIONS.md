# Making PostgreSQL tests finish in minutes — options for decision

**Audience:** planning / review (Claude or owner)  
**Author context:** Stallforge phase 4.1 hardening; runtime + database-postgres on `active-dev`  
**Date:** 2026-12-03  
**Status:** proposal — no code change implied by this document alone

---

## 1. Problem in one paragraph

Local `npm run test:pg` and each GitHub Actions Postgres job take on the order of **30 minutes**. A large share of that is not “asserting product behaviour”; it is **repeatedly bringing up a fresh Postgres-backed commerce kernel** (cutover / migrate / activate) and tearing it down. That makes every push expensive, slows the feedback loop, and multiplies cost when CI runs the same suite on several Postgres/Node combinations. The product’s **steady-state request path does not pay this cost** — customers hit an already-active store. The tax is almost entirely in **how the tests isolate themselves**.

---

## 2. Measured facts (do not re-argue these)

### 2.1 Local full suite (already recorded)

| Metric | Value |
|--------|--------|
| Command | `npm run test:pg` (PG required, concurrency 1) |
| Result | 167 tests, 166 pass, 1 skipped, exit 0 |
| Wall time | **~32.1 min** (`duration_ms` ≈ 1 927 805) |
| Date | 2026-12-03 (same machine family as current work) |

### 2.2 Where the minutes go inside `conformance-pg.test.mjs`

From `conformance-timing` lines in that run (Postgres side dominates; SQLite side of each parity group is ~0.2–1.3 s):

| Step | Wall |
|------|------|
| tracer/load-and-refuse | ~202 s |
| parity/load-and-refuse | ~202 s |
| parity/slots | ~137 s |
| parity/capabilities | ~135 s |
| parity/plain-data | ~68 s |
| parity/lifecycle | ~203 s |
| parity/webhooks | ~101 s |
| parity/routes | ~68 s |
| parity/events-and-jobs | ~102 s |
| parity/data | ~102 s |
| parity/guard | ~204 s |
| negative-control/capabilities | ~135 s |
| **Sum of above** | **~27.6 min** |

So **~86% of `test:pg` wall time is this one file.** The other ~38 files share the remaining ~4–5 minutes.

### 2.3 Root cause in code (not a guess)

Host conformance (`plugin-sdk` `runHostConformance`) does this **per case**:

1. `adapter.create(...)` — new host  
2. run the case  
3. `host.close()`  

The Postgres kernel adapter (`runtime/test/conformance/pg-kernel-adapter.mjs`) documents that **each `create()` builds a commerce instance through the cutover helper and drops it on close**. Per-case timings in the log are typically **~3–4 s**. Groups with many cases therefore spend most of their time in **create/close**, not in the business assertion.

SQLite kernel path for the same cases is cheap; the parity test runs **both** SQLite and Postgres for every group.

### 2.4 CI shape (why money burns)

On a green push (`8922454`, run ~29 m wall for the whole workflow):

- Several jobs run in parallel, but **Postgres is duplicated**: e.g. PG 16 + PG 18 + PG 18 on Node 24, each re-doing install/build + a long `test:pg`-class suite.  
- Worker, soak, crash, n1, checks are smaller.  
- Superseded pushes historically multiplied incomplete expensive runs.

**Important:** speeding the suite without changing CI matrix still leaves “N × long Postgres jobs”. Speeding CI without speeding the suite only shards the same waste.

### 2.5 What customers buy

Cutover / fresh kernel bring-up is a **rare admin migration** (SQLite → Postgres), not the checkout path. Day-to-day traffic uses an already-active store. Slow tests do **not** by themselves mean the product is slow in production — but they do mean **we cannot afford to verify the product often**, which is a real adoption risk for a developer-first platform.

---

## 3. Goals under discussion

Clarify which bar is being decided (pick one primary):

| Label | Definition | Stretch |
|-------|------------|---------|
| **A. Local 5–10** | `npm run test:pg` wall ≤ 10 min (goal 5) on a laptop with Docker Postgres | Same coverage count (± explained) |
| **B. Push CI ≤ 20** | GitHub push workflow wall ≤ 20 min, green, diagnosable | Nightly keeps long matrix |
| **C. Aggressive ~5 everywhere** | Local `test:pg` ≈ 5 min **and** push CI wall ≈ 5–10 min | Requires conformance isolation change + CI reshape |

Current phase plans already aim at **A then B**. **C** needs an explicit extra decision (shared kernel / amortised cutover for host conformance).

---

## 4. Option set

### Option 0 — Status quo

Keep per-case Postgres cutover; keep serial `test:pg`; keep multi-PG matrix on every push.

- **Pros:** Maximum isolation; no design debate.  
- **Cons:** ~30 min local; ~30 min × several CI Postgres legs; high bill; agents re-push burn money.  
- **Verdict:** Unacceptable as steady state for an open-source / CI-heavy project.

---

### Option 1 — Measure + harness speed only (templates, parallel, durability, polls)

**What:**  
- Per-file timing + budgets (baseline).  
- One **template database** per process; tests **clone** instead of migrate.  
- Shared runtime role; prefer plain `DROP DATABASE`.  
- Parallel group then serial group.  
- Test-only Postgres: tmpfs / `fsync=off` etc.  
- Replace fixed sleeps with short polling waits.

**Does not change:** per-case `adapter.create()` cutover inside conformance.

**Expected effect:**

| Area | Likely gain |
|------|-------------|
| Non-conformance `test:pg` files (~4–5 min today) | Meaningful (clone + parallel + durability) → maybe ~1–3 min |
| `conformance-pg` (~27 min) | **Modest only** — clones help some harnesses, but each case still boots a kernel via cutover |
| Full local `test:pg` | Perhaps **~20–25 min**, not 5 |
| CI | Helps each job; matrix still multiplies |

**Pros:** Aligns with already-written phase work; low risk to what “isolation” means; no coverage removed.  
**Cons:** **Does not hit a 5-minute bar** while conformance still cutovers per case.  
**Fits:** Good mandatory substrate; insufficient alone for goal C.

---

### Option 2 — Amortise Postgres kernel for host conformance (the big lever)

**What:** Change the Postgres host adapter (and/or how `conformance-pg.test.mjs` drives it) so that:

- **One** Postgres-backed commerce kernel is created per process (or per file / per describe block).  
- Cases reuse that kernel.  
- Between cases: reset **tenant/store data** (truncate scoped tables, or delete by scope), not full cutover.  
- Keep **dedicated** tests that still prove full cutover / fresh activate (small number, serial).

**Variants:**

| Variant | Isolation | Speed | Risk |
|---------|-----------|-------|------|
| **2a** One kernel per **file** | Cases can interfere if cleanup is wrong | Huge | Medium |
| **2b** One kernel per **group** | Group boundary clean | Large (still ~10 bring-ups) | Lower |
| **2c** One kernel per **process**, all groups | Fastest | Cleanup discipline critical | Higher |

**Expected effect (order of magnitude):**

- If bring-up drops from “once per case (~3–4 s × dozens)” to “once per file (~1–3 min) + cheap resets (~tens of ms)”:  
  **`conformance-pg` → on the order of a few minutes**, not ~27.  
- Combined with Option 1: **local `test:pg` in the 5–10 min band becomes plausible.**

**What must still be proven (do not drop silently):**

1. Full cutover path (at least one dedicated suite — already have cutover tests).  
2. Cross-plugin / cross-tenant isolation (explicit cases; cleanup must not lie).  
3. Parity with SQLite outcomes (same case ids/status).  
4. Guard/breaker behaviour that depends on process-local state (may need careful reset or stay on fresh host).

**Pros:** Only way to make “5 minutes” honest without deleting cases.  
**Cons:** Changes the meaning of isolation for host conformance; needs a written cleanup contract; some cases may need to opt into `fresh: true`.  
**Fits:** Required for goal C; optional add-on for goal A if A’s “5” is soft.

---

### Option 3 — CI reshape (shards, pin siblings, nightly matrix)

**What:**  
- Push: fast verify on Node 24+26; **one** PG 18 job split into shards; worker/crash/n1 parallel; single gate job.  
- Nightly: PG 16, second Node×PG leg, long soak.  
- Pin sibling repo SHAs; timeouts; cancel superseded; short soak on push; typecheck → 0.

**Expected effect:**

- Push **wall clock** can fall to ~15–20 min even if each shard still runs a heavy suite.  
- With Option 1+2, push wall **~5–10 min** becomes realistic.  
- Without Option 2, sharding alone turns “one 30 min job” into “several 30 min jobs in parallel” → wall improves, **CPU-minutes / bill stay high**.

**Pros:** Stops paying for redundant matrix on every push; diagnosability.  
**Cons:** Does not fix local loop by itself; owner must accept “not every PG version on every push.”

---

### Option 4 — Reduce coverage on push (not recommended as primary)

Examples: skip `conformance-pg` on push; mock Postgres; run only SQLite host conformance in CI.

**Pros:** Instantly cheap.  
**Cons:** Violates the project’s “real Postgres, no coverage removed to gain speed” stance; highest chance of shipping a broken data plane.  
**Verdict:** Reject as the main strategy; at most a temporary break-glass, not a design.

---

## 5. Recommended package (for Claude / owner to confirm or amend)

### Recommended: **Option 1 + Option 2a/2c + Option 3**

| Phase | Work | Outcome |
|-------|------|---------|
| **Now** | Finish or abbreviate timing baseline; implement Option 1 harness (templates, parallel, durability, polls) | Faster non-conformance files; measured before/after |
| **Same milestone** | Option 2: shared Postgres kernel for host conformance with explicit cleanup + `fresh` opt-in for rare cases; keep dedicated cutover tests | Local `test:pg` aimed at **≤ 10 min, stretch 5** |
| **Immediately after** | Option 3: CI shards + nightly matrix + pins + short soak | Push wall aimed at **≤ 20 min, stretch 5–10** |

### Explicit non-goals unless owner overrides

- Do not mock Postgres for the data / host conformance path.  
- Do not delete conformance cases to hit a clock.  
- Do not apply production durability-off settings outside test compose/CI service.

---

## 6. Decision questions (answer these)

1. **Primary bar:** Is the north star **local 5–10**, **push CI ≤ 20**, or **aggressive ~5 everywhere**?  
2. **Conformance isolation:** Approve **shared Postgres kernel + scoped reset** (Option 2)? If yes, prefer **per file (2a)** or **per process (2c)**?  
3. **Fresh cutover:** How many dedicated “full cutover” proofs must remain on every push (suggestion: keep existing cutover suite; do **not** require per-case cutover inside host conformance)?  
4. **CI matrix on push:** Confirm PG 16 + Node 24×PG move to **nightly**?  
5. **Baseline:** Accept using the **already recorded ~32 min local run + conformance breakdown** as the Before table if the live per-file timing run is still stuck on `conformance-pg` (>50 min), so implementation is not blocked on a duplicate sample?

---

## 7. Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Case A pollutes case B on a shared kernel | Mandatory cleanup helper; fail test if row counts leak; spot checks with `fresh: true` |
| Guard/breaker tests need process-local dirty state | Those cases request fresh host; or run guard group serial with reset rules |
| Template clone hides migrate bugs | Keep migrate/cutover suites; templates built once from real migrate path |
| Parallel tests fight over one server | Separate DBs via clone; serial group for global boot/cutover |
| CI looks green but nightly fails on PG 16 | Nightly required; optional “PG 16 failed last night” badge / branch protection later |
| Agents keep re-pushing | Budgets + cancel superseded + fewer matrix legs |

---

## 8. Success criteria (machine-checkable)

1. **Before** numbers recorded (file or suite totals) from a real run.  
2. **After** local `time npm run test:pg` ≤ chosen bar; test count ≥ before (or each drop explained).  
3. Every remaining file under a **budget**; budget check in CI.  
4. Push workflow wall ≤ chosen CI bar on a clean run; artifacts upload timing + failure logs always.  
5. Cutover / migrate still have **RUN** evidence on push or nightly as decided in Q3/Q4.  
6. SUMMARY lists every command as RUN or NOT RUN — no claiming CI green from local alone.

---

## 9. What is already in flight (so Claude does not double-count)

| Item | State |
|------|--------|
| Phase hardening (cutover/outbox/cache) | Done locally; **GitHub CI green** on `8922454` |
| Data-layer harden (deltas, min, tx binding, packaging, scan audit) | Done; SUMMARY written |
| Timing tool (`tools/pg-timing.mjs`), counters, budget stub, draft `docs/test-speed.md` | Started |
| Live per-file baseline | Was stuck a long time on `conformance-pg` (same structural cost as §2); may still be running or overran a 50 min poller |
| Templates / parallel / durability / wait helpers / CI shards | **Not applied yet** — waiting on measure-first ordering unless this document’s Q5 allows skipping a second full sample |

---

## 10. Suggested reply format for Claude

Please return:

1. **Chosen bar** (A / B / C or custom numbers).  
2. **Approve or reject Option 2** (shared kernel), and which variant.  
3. **CI matrix** decision (what stays on push vs nightly).  
4. **Baseline** decision (reuse existing 32 min evidence vs wait for fresh per-file JSON).  
5. **Ordered work list** for the executor (Cursor), with anything **out of scope**.  
6. **Any hard constraints** (e.g. “guard group must keep per-case fresh host”).

---

## 11. Appendix — mental model

```text
TODAY (host conformance on Postgres)
  for each group:
    for each case:
      cutover/migrate/activate   ← ~3–4+ s
      assert
      drop kernel
  → tens of minutes

OPTION 2 (amortised)
  cutover/migrate/activate      ← once (or once per group)
  for each case:
    reset scope / truncate
    assert
  drop kernel
  + separate cutover suite still proves full path
  → minutes
```

```text
OPTION 1 alone
  faster DB create for harness tests
  conformance still per-case cutover
  → still tens of minutes overall
```

```text
OPTION 3 alone
  wall clock down (parallel shards / less matrix)
  CPU-minutes still high if suite unchanged
```

---

*End of report. No secrets. No product brand literals beyond existing project naming in paths.*
