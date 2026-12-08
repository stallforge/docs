---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 23
subsystem: docs-and-verification
tags: [docs, vitepress, phase-gate, ci-local, act, postgres, alpha]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: commerce plugins, slot suites, two-tenant run, races, alpha docs, release workflow, and VitePress docs site (05-19, 05-20, 05-21, 05-22)
provides:
  - Deduplicated, code-verified developer documentation site passing hard docs:check and docs:build
  - scripts/phase-gate.mjs and scripts/lib/phase-gate.mjs (`npm run phase:gate`) composing ci:local and all phase checks with PASS / FAIL / NOT RUN reporting
  - scripts/lib/phase-gate.test.mjs covering classification, step order, continue-after-FAIL, exit codes (0/1/3), summary table, and safety invariants
  - Recorded gate run on HEAD 5244f41 with FAIL 0 and exact owner steps for Task 4 (NOT RUN)
affects: [owner hosted release, GitHub Pages deploy, live Razorpay run, SECURITY.md channel decision]

actuals:
  tasks: 3 of 4 complete (Task 4 is blocking-human checkpoint, NOT RUN)
  commits: 6 authored during plan execution (plus 2 concurrent runtime/ci serialization commits on active-dev)

plan_head_before: 9bc04b2
plan_head_after: 5244f41

tech-stack:
  added: []
  patterns:
    - "Injected child-process runner in scripts/lib/phase-gate.mjs so classification, ordering, and exit code 3 vs 1 semantics are unit-tested without executing real gates"
    - "PgBouncer test harness copies generated config via docker cp and targets the Postgres container bridge IP on native Linux Docker daemons inside act"

key-files:
  created:
    - scripts/phase-gate.mjs
    - scripts/lib/phase-gate.mjs
    - scripts/lib/phase-gate.test.mjs
  modified:
    - package.json
    - README.md
    - docs/README.md
    - docs/index.md
    - docs/start-here.md
    - docs/concepts.md
    - docs/alpha.md
    - docs/api.md
    - docs/caching.md
    - docs/media.md
    - docs/checkout-races.md
    - docs/payment-ledger.md
    - docs/payment-plugin-guide.md
    - docs/testing.md
    - docs/releasing.md
    - docs/plugins/*.md
    - docs/slots/*.md
    - infra/README.md
    - packages/runtime/README.md
    - plugins/shipping-manual/README.md
    - plugins/tax-manual/README.md
    - scripts/lib/alpha.test.mjs
    - plugins/database-postgres/test/support/pg-server.mjs
    - plugins/database-postgres/test/support/pgbouncer.mjs
    - plugins/database-postgres/test/test-connection.test.ts
    - plugins/database-postgres/test/transaction.test.ts
    - .github/workflows/ci.yml

key-decisions:
  - "Task 4 remains a blocking human checkpoint: docs:deploy, gh-pages push, npm release workflow, live Razorpay test-mode run, and docs-repo rule update were NOT RUN by the agent."
  - "SECURITY.md reporting channel left untouched as a pending owner decision (public repository private reporting vs email)."
  - "scripts/ci-local.sh and scripts/stage.mjs were never modified; phase:gate stays out of ci:local."

requirements-completed: []

coverage:
  - id: D1
    description: All docs pages verified against code, duplicates collapsed into canonical pages with links, and docs:check plus docs:build pass hard
    verification:
      - kind: other
        ref: "npm run docs:check && npm run docs:build (both exit 0)"
        status: pass
    human_judgment: false
  - id: D2
    description: Phase gate command runs ci:local and all required checks in order, continues after FAIL, maps exit 2 and ENOENT and hosted-only items to NOT RUN (exit 3), and never pushes or publishes
    verification:
      - kind: unit
        ref: "node --test scripts/lib/phase-gate.test.mjs (6/6 pass)"
        status: pass
      - kind: other
        ref: "npm run phase:gate (exit 3: PASS 10, FAIL 0, NOT RUN 3)"
        status: pass
    human_judgment: false
  - id: D3
    description: Local CI wrapper (actionlint, zizmor, biome, sweep, and all 8 act jobs including Node 26 and Node 24 PgBouncer unit legs) plus two-tenant and race suites pass with FAIL 0
    verification:
      - kind: integration
        ref: "npm run phase:gate on 5244f41 with PG_TEST_URL and PG_PLUGIN_BUNDLE (PASS 10, FAIL 0, NOT RUN 3)"
        status: pass
    human_judgment: false
  - id: D4
    description: Owner publishes GitHub Pages, runs first npm release, runs live Razorpay check, updates alpha developers if inviting more, applies gh-pages rule in docs repo, and settles SECURITY.md channel
    verification: []
    human_judgment: true
    rationale: "Requires owner credentials, repository visibility decision, GitHub security settings, and external Razorpay test keys; NOT RUN by the agent."

duration: ~3h
completed: 2026-12-06
status: checkpoint
---

# Phase 05 Plan 23: Close docs site, add phase gate, and record final verification Summary (stopped at Task 4 checkpoint)

**Unified developer docs passing hard checks (`docs:check` and `docs:build` exit `0`), `npm run phase:gate` (`PASS 10, FAIL 0, NOT RUN 3`, exit `3`) with all 8 local `act` CI jobs and PostgreSQL suites green on `5244f41`, and exact owner steps preserved unrun for Task 4.**

## Accomplishments

- **Task 1 (`5acd689`):** Read every page in `docs/` and every workspace `README.md` against the codebase, fixed factual discrepancies against actual routes/limits/schemas, collapsed duplicate concept explanations into single canonical pages with cross-links, verified `About the name` notes across READMEs, linked every page from `docs/index.md` and section guides so zero orphan pages remain, and made `npm run docs:check` pass hard (`0`).
- **Task 2 (`f9f6d9a`):** Implemented `scripts/lib/phase-gate.mjs` and `scripts/phase-gate.mjs` (plus root script `phase:gate` in `package.json`, without touching `scripts/ci-local.sh` or `scripts/stage.mjs`) and 6 unit tests in `scripts/lib/phase-gate.test.mjs` using stubbed step runners to prove exit-status classification (`0` -> `PASS`, `2`/`ENOENT`/hosted-only -> `NOT RUN`, errors/signals -> `FAIL`), execution order, continue-after-FAIL behavior, exit codes (`0`, `1`, `3`), summary formatting, and absence of `push`/`--no-verify`/`publish`/`docs:deploy` outside allowed literals.
- **Task 3 (`cc12c0d`..`5244f41`):** Ran `npm run phase:gate` repeatedly with PostgreSQL 18 (`PG_TEST_URL` and `PG_PLUGIN_BUNDLE`), fixed each failing local/CI integration issue in its owning test or CI config, verified `git status --short` clean with no `.env`/credential/key files, verified commit messages via `npm run plan-ids:check` and `git log --format=%B origin/main..HEAD` contain zero plan/phase/task/requirement/decision identifiers, verified `plugins/database-postgres` bundle hash matches `packages/runtime/image-plugins.json`, and captured the full verbatim gate output.
- **Task 4 (checkpoint:human-action — NOT RUN):** Stopped cleanly without running `docs:deploy`, pushing `gh-pages`, publishing to npm, running live Razorpay checkout, or editing `/home/mrjarvis698/Projects/stallforge/.claude/rules/project-stallforge-context.md`.

## Task 1 Factual Corrections and Concept Consolidations

### Factual Corrections Applied (`5acd689`)
- `README.md`: Added `npm run docs:dev`, `npm run docs:build`, and `npm run docs:check`, and linked `docs/index.md` and `docs/README.md`.
- `docs/README.md`: Replaced outdated manual concept/slot links with VitePress commands (`docs:dev`, `docs:check`, `docs:build`) and added `## About the name`.
- `docs/api.md`: Corrected the cart public allow-list summary (`addresses` -> `shipping_address`, `billing_address`), noted `X-Cart-Token` issuance because cart ids hold under 80 random bits and requirement on cart sub-routes, noted `stallforge validate` allow-list checks, and named the `sf_sid` session cookie in `buildSessionCookie`.
- `docs/media.md`: Clarified the runtime provider size ceiling (`104857600` bytes) alongside `media.max_bytes` (`10485760`) and noted opaque `storage_ref` passing without user-derived paths.
- `docs/plugins/file-local.md`: Corrected chunk size facts (`writeChunk` accepts up to 1 MiB / `MAX_MESSAGE_BYTES`, `readChunk` up to 256 KiB, runtime uploader streams 256 KiB chunks) and removed the duplicate `About the name` block (retained in `docs/README.md` and package READMEs).
- `docs/plugins/inventory.md`: Added `extend_hold` to the documented service list (`reserve`, `release`, `commit`, `extend_hold`, `sweep_expired`) and clarified that `main` at priority `0` is seeded on first use.
- `docs/plugins/catalog.md`: Documented `default_status` on product creation, exact `POST`/`GET`/`DELETE` route shapes for categories, collections, tags, and product types, and default `title` sorting.
- `docs/plugins/pricing.md`: Added `DELETE /prices/:id` and `GET /quantity-rules/:variant_id`.
- `docs/plugins/orders.md` and `docs/payment-ledger.md`: Aligned staff payment routes (`POST /orders/:id/capture`, `POST /orders/:id/refund`, `GET /orders/:id/payments`), `undo-refund:<attempt id>:<tender number>` / `attempt_id` number allocation, and `payment-manual` tokens (`fail`/`tok_fail`, `pending`/`tok_pending`, or `provider_payload`).
- `docs/testing.md` and `docs/start-here.md`: Fixed the `runSlotSuite('payment', dir, { allowRelative: true })` example signature, added `npm run build -w @stallforge/database-postgres`, and documented `npm run docs:check`.
- `infra/README.md`: Noted that `infra/` currently holds only the README while container build context lives under `packages/runtime/`, and added `## About the name`.
- `packages/runtime/README.md`: Separated root checks from workspace `-w @stallforge/runtime` checks and added `check:scope`, `check:writers`, and `check:n1` alongside `## About the name`.
- `plugins/shipping-manual/README.md` and `plugins/tax-manual/README.md`: Replaced early stub descriptions with actual implemented capabilities (`flat`/`free_over`/`pickup`/zones/`/store/regions` and admin rate tables/`tax_classes`/`shipping_tax_class`/`half_up`), retaining `## About the name`.

### Concepts Consolidated Into One Canonical Home
- **Publishable routes, exact Origin CORS, allow-lists, per-key/IP rate limits, and `sf_sid` cookie helper:** Consolidated in `docs/api.md`; `docs/start-here.md`, `docs/caching.md`, `docs/plugins/cart.md`, and `docs/plugins/customers.md` link there.
- **Manual payment tokens, multi-tender split rules, authorize-all-or-void-all, and ledger invariants:** Consolidated in `docs/payment-ledger.md`; `docs/start-here.md`, `docs/plugins/orders.md`, `docs/checkout-races.md`, and `docs/payment-plugin-guide.md` link there.
- **Two-phase checkout (`start`/`complete`), authorization recording, automatic undo, reconciliation, webhook verification, and `sdk.inbound.once`:** Consolidated in `docs/checkout-races.md`; `docs/plugins/orders.md`, `docs/payment-plugin-guide.md`, `docs/slots/payment.md`, and `docs/start-here.md` link there.
- **Razorpay API facts, `integer_amount_host` rule, and live test-mode runner:** Consolidated in `docs/plugins/payment-razorpay.md`; `docs/payment-plugin-guide.md` and `docs/start-here.md` summarize and link there.
- **Streaming image upload/serve routes, content sniffing, and `storage_ref` safety:** Consolidated in `docs/media.md`; `docs/plugins/file-local.md` and `docs/plugins/catalog.md` link there.
- **Site index and cross-linking:** `docs/index.md` links every guide, plugin doc, and slot doc; prose normalized across all 34 touched files with zero orphan pages.

## Task Commits

All commits are on `active-dev`, SSH-signed (`Good "git" signature`), DCO signed off (`git commit -s`), clean of plan/phase/task/requirement/decision numbers, and pushed to `origin active-dev` (`HEAD` == `origin/active-dev` at `5244f41`):

| Commit | Subject | Notes |
|---|---|---|
| `5acd689` | `docs: remove duplicate explanations and fix links across the guides` | Task 1 (34 files) |
| `f9f6d9a` | `build: add phase gate command reporting passed, failed, not run` | Task 2 (`phase:gate` + 6 unit tests) |
| `cc12c0d` | `test(alpha): verify shipped developer list meets alpha check` | Task 3 fix: align `alpha.test.mjs` with shipped minimum-1 `ALPHA-DEVELOPERS.md` (`b66611b`, `22bd7e5`) |
| `0dc2433` | `test(database-postgres): copy pgbouncer config into container` | Task 3 fix: use `docker create` + `docker cp` instead of bind mount so `act` sibling containers resolve config |
| `dff4677` | `ci: serialize unit matrix jobs across node versions` | Task 3 fix: `max-parallel: 1` on `.github/workflows/ci.yml` `unit.strategy` to prevent concurrent Docker sweep/timer collisions |
| `78e3046` | `build(runtime): run the unit suite one file at a time` | Concurrent commit on `active-dev` during verification: `--test-concurrency=1` for shared PostgreSQL unit tests |
| `a1ad407` | `ci: allow the serial unit run enough time` | Concurrent commit on `active-dev` during verification: increase `unit` job timeout for serial runtime files |
| `5244f41` | `test(database-postgres): connect pgbouncer directly over docker bridge` | Task 3 fix: connect PgBouncer to container bridge IP on native Linux Docker daemons inside `act` |

## Verbatim Final `npm run phase:gate` Output (run on `5244f41`)

Environment:
- `PG_TEST_URL='postgres://stallforge:stallforge_test@127.0.0.1:55432/stallforge'`
- `PG_PLUGIN_BUNDLE="$PWD/plugins/database-postgres/dist/database-postgres-0.1.0/index.mjs"`

```text
npm notice run phase:gate
npm notice run node scripts/phase-gate.mjs
running ci:local...
running test:two-tenant...
running test:races...
running slot-coverage:check...
running publish:check...
running workflows:lint...
running docs:check...
running plan-ids:check...
running brand:check...
running alpha:check...
ci:local              PASS     802.9s
test:two-tenant       PASS      25.6s
test:races            PASS      59.3s
slot-coverage:check   PASS       0.2s
publish:check         PASS       1.3s
workflows:lint        PASS       0.2s
docs:check            PASS       0.2s
plan-ids:check        PASS       0.2s
brand:check           PASS       0.2s
alpha:check           PASS       0.2s
release workflow run  NOT RUN    0.0s  hosted-only; owner runs the release workflow on GitHub after repository is public
Pages publish         NOT RUN    0.0s  hosted-only; owner builds gh-pages and updates remote once repository is public
live Razorpay run     NOT RUN    0.0s  hosted-only; requires owner test credentials file outside the repository
PASS 10, FAIL 0, NOT RUN 3
```

Exit code: `3` (`FAIL 0`, 3 hosted-only `NOT RUN`).

Inside `ci:local` (`.test-logs/ci-local/`), `actionlint`, `zizmor`, `biome`, `sweep:preflight`, `sweep:leak-check`, and all 8 `act` jobs succeeded:
- `act:lint` (`act-lint.log`: `🏁 Job succeeded`)
- `act:typecheck` (`act-typecheck.log`: `🏁 Job succeeded`)
- `act:unit` (`act-unit.log`: `[ci/unit-1]` Node 26.13.0 and `[ci/unit-2]` Node 24.15.0 serialized, `🏁 Job succeeded`)
- `act:contract` (`act-contract.log`: `🏁 Job succeeded`)
- `act:route-policy` (`act-route-policy.log`: `🏁 Job succeeded`)
- `act:import-boundary` (`act-import-boundary.log`: `🏁 Job succeeded`)
- `act:conformance-sqlite` (`act-conformance-sqlite.log`: `🏁 Job succeeded`)
- `act:conformance-pg18` (`act-conformance-pg18.log`: `🏁 Job succeeded`)

## Standalone Verification Commands and Exit Codes (run on `5244f41`)

| Command | Exit Code | Notes |
|---|---:|---|
| `npm run phase:gate` | `3` | `PASS 10, FAIL 0, NOT RUN 3` (only hosted-only steps not run) |
| `npm run lint` | `0` | `check-pins.mjs` + Biome across 1098 files |
| `npm run typecheck` | `0` | All workspaces passed |
| `npm run plan-ids:check` | `0` | Zero forbidden identifiers in monorepo |
| `npm run brand:check` | `0` | Brand isolation check passed |
| `npm run test:route-policy` | `0` | 125 routes checked; 12/12 tests passed |
| `npm run docs:check` | `0` | Zero orphan pages, dead links, dead anchors, or missing frontmatter |
| `npm run docs:build` | `0` | VitePress `1.6.4` built cleanly in `2.50s` |
| `node --test scripts/lib/phase-gate.test.mjs` | `0` | 6/6 unit tests passed |

Additional invariants verified on `5244f41`:
- `git status --short`: clean working tree (zero untracked or staged credential/env/key files).
- `git log --format=%B origin/main..HEAD`: clean of plan, phase, task, requirement, and decision identifiers.
- `git diff --name-only 5acd689^..HEAD`: neither `scripts/ci-local.sh` nor `scripts/stage.mjs` was modified.
- `node plugins/database-postgres/tools/print-hash.mjs`: `2b92459bdc624ddd173d280e545420d247fd3940aba071054db04c891383e077` matches `packages/runtime/image-plugins.json`.

## Items Explicitly NOT RUN

1. **`release workflow run`** — Hosted-only; `.github/workflows/release.yml` is built and linted locally (`actionlint` and `zizmor` clean), not triggered, tagged, or published to npm.
2. **`Pages publish`** — Hosted-only; VitePress site builds (`docs:build`) and deploy script/workflow are tested and linted locally, while `npm run docs:deploy` and `git push origin gh-pages` remain owner steps once repository visibility is settled.
3. **`live Razorpay run`** — Hosted-only; requires the owner's Razorpay test-mode credentials env file outside every repository (`plugins/payment-razorpay/tools/live-run.mjs`).

## Deviations and Issues Encountered

- **`alpha.test.mjs` vs shipped `ALPHA-DEVELOPERS.md`:** Earlier commits `b66611b` and `22bd7e5` lowered the alpha minimum to 1 and listed `jeenlabs`, leaving `scripts/lib/alpha.test.mjs` asserting an empty list. Updated that test assertion in `cc12c0d` to verify the shipped list passes `checkAlpha`.
- **`act` container incompatibilities in PgBouncer tests and parallel unit legs:** Running `act` locally uncovered bind-mount path mismatch inside sibling containers (`0dc2433`), concurrent Node 26/24 `unit` matrix interference (`dff4677`), parallel runtime test contention (`78e3046`, `a1ad407`), and `host.docker.internal` unreachability to `-p 127.0.0.1::5432` Postgres containers on native Linux Docker (`5244f41`). All resolved cleanly without weakening any assertion or modifying `scripts/ci-local.sh` / `scripts/stage.mjs`.
- **Host Docker Desktop crash during intermediate gate run:** During an earlier `phase:gate` run (`17:06:47Z`), `docker-desktop.service` returned HTTP 500 errors after `act-conformance-pg18` finished, causing `sweep:leak-check` to report `NOT RUN` and dropping `sft-pg18-mono` on `127.0.0.1:55432` during `test:two-tenant` and `test:races`. Restarted `docker-desktop` via `systemctl --user restart docker-desktop`, restarted `sft-pg18-mono`, verified clean sweeps on both daemons, and re-ran `npm run phase:gate` cleanly to `FAIL 0`.

## Pending Owner Decisions and Task 4 Checkpoint Actions

**Pending owner decision (left untouched):**
- `SECURITY.md` vulnerability reporting channel (keep GitHub private vulnerability reporting and enable **Private vulnerability reporting** in repository Security settings, or switch to an email contact).

**Owner steps required when ready (Task 4 — NOT RUN by agent):**
1. **Publish GitHub Pages (once repository visibility/Pages is ready):**
   - On `active-dev` with a clean work tree, run `npm run docs:deploy` (creates a signed commit on `gh-pages` without pushing).
   - Verify with `git log --show-signature -1 gh-pages`, then push `git push origin gh-pages`.
   - Under repository Settings -> Pages, set source to `gh-pages` (or dispatch `.github/workflows/pages.yml` manually).
2. **First npm release (see `docs/releasing.md`):**
   - Create GitHub deployment environment `release` with yourself as required reviewer, configure trusted publishers for `@stallforge/contracts`, `@stallforge/plugin-sdk`, and `@stallforge/cli` (doing initial manual `npm publish --access public` with 2FA if needed), set `PUBLISH_PROVENANCE` only after the repo is public, set `RELEASE_ENABLED` to `true`, promote `active-dev` to `main` via signed PR, and dispatch `.github/workflows/release.yml` on `main`.
3. **Live Razorpay test-mode verification (see `docs/plugins/payment-razorpay.md`):**
   - Run `node plugins/payment-razorpay/tools/live-run.mjs --env-file ~/secrets/razorpay-test.env` with `PG_TEST_URL` and `PG_PLUGIN_BUNDLE` set.
4. **Alpha developer invites:**
   - Add additional invited GitHub handles to `ALPHA-DEVELOPERS.md` (`jeenlabs` is already listed; minimum 1, max 10) and run `npm run alpha:check`.
5. **Outer docs-repo rule update:**
   - Apply the `gh-pages` extra-branch rule wording to `/home/mrjarvis698/Projects/stallforge/.claude/rules/project-stallforge-context.md` (not edited by the agent).

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Completed: 2026-12-06*
