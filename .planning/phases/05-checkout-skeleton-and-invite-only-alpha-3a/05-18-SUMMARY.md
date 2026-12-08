---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 18
subsystem: payments
tags: [razorpay, payment-plugin, host-network, webhooks, postgres-e2e, checkpoint]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: payment contract, multi-tender ledger, automatic undo (capture then refund), provider events, race tests
provides:
  - network.integer_amount_host manifest option (contract, RFC, runtime host, SDK fake host)
  - plugins/payment-razorpay (all eight payment contract handlers, signed webhook, refund idempotency header)
  - SDK network option for slot suites and the testkit adapter (fake provider fetch)
  - PostgreSQL end-to-end test of the Razorpay flow through checkout start, complete and webhook
  - owner-run live test-mode tools (live-run, encode-credentials, loopback Checkout page)
  - docs/payment-plugin-guide.md and the finished docs/plugins/payment-razorpay.md
affects: [host network money rule, plugin-sdk testkit, database-postgres image pin, docs]

actuals:
  tasks: 3 of 4 complete (Task 4 is the owner's live run, NOT RUN)
  commits: 12 by this plan (plus one re-pin commit made by someone else during the run)

plan_head_before: 3ad881016f31fb9a68ba1e00fed25bc3b00be32c
plan_head_after: ee58be8 (this plan's last commit); origin/active-dev is now b865e75

tech-stack:
  added: []
  patterns:
    - "Fake provider as a fetchImpl handed to the real host network area, so host rules apply in unit and e2e tests"
    - "Plugin refused at boot until required secrets exist, then activated through loader.activate"

key-files:
  created:
    - packages/contracts/rfc/0009-integer-amount-host.md
    - plugins/payment-razorpay/ (plugin.json, src/index.ts, src/razorpay.ts, src/status.ts, src/webhook.ts, tests, fixtures, tools)
    - packages/plugin-sdk/src/network-option.mjs
    - packages/runtime/test/e2e/razorpay.e2e.test.mjs
    - packages/runtime/test/support/razorpay-checkout.mjs
    - docs/payment-plugin-guide.md
  modified:
    - packages/runtime/src/host/network.mjs, packages/runtime/src/host/shape.mjs
    - packages/plugin-sdk (fake host money rule, slot-suite and testkit network option, types)
    - packages/runtime/test/setup/commerce.mjs (test-only fetchImpl), packages/runtime/test/races/helpers.mjs (storePost exported)
    - docs/plugins/payment-razorpay.md, docs/slots/payment.md

key-decisions:
  - "Owner decision 1 (option A): a narrow, declared host exception, contract first. A manifest may name one of its network.domains as network.integer_amount_host; only JSON request bodies to that host may carry a non-negative safe integer in a field named exactly amount. Every other host, field, float, negative value and every answer stays refused, proven by tests."
  - "Owner decision 2 (yes): every Razorpay refund call sends X-Refund-Idempotency, a UUID-shaped SHA-256 derivation of the contract refund_key, next to the plugin's own refund ledger; tested with the fake provider and in the PostgreSQL undo case."
  - "Stopped at Task 4: the live Razorpay test-mode run needs the owner's credentials. NOT RUN."

requirements-completed: []

duration: about 4h across both runs
completed: 2026-12-06
status: checkpoint
---

# Phase 05 Plan 18: Razorpay Reference Payment Plugin Summary (stopped at the live-run checkpoint)

**The Razorpay plugin is built, tested and documented. The host has a narrow, declared integer-amount exception for `api.razorpay.com`. Refunds carry `X-Refund-Idempotency`. A PostgreSQL end-to-end test proves the browser-first, webhook-first, forged-signature and undo flows. Task 4, the owner's live test-mode run, is NOT RUN and waits for the owner.**

## Owner decisions applied

1. **Integer amounts, option A (narrow host exception, contract first).** Order of work: RFC `packages/contracts/rfc/0009-integer-amount-host.md`, contract diff with the regenerated public surface, runtime implementation in `packages/runtime/src/host/network.mjs` and `shape.mjs` with tests in the same commit, then the SDK fake host so both hosts answer the same. The plugin declares `"network": {"domains": ["api.razorpay.com"], "integer_amount_host": "api.razorpay.com"}`. Tests prove the default refusal is unchanged for plugins without the declaration, for other hosts, for other money fields, for floats and negative numbers, and for answers.
2. **Refund idempotency header, yes.** `refundPayment` sends `X-Refund-Idempotency`, the first 32 hex characters of SHA-256 of the refund key, formatted 8-4-4-4-12. The fake provider checks the format, refuses a repeated key with a different body, and answers a repeat with the first refund. Plugin tests prove a lost answer is confirmed from the payment, and that a refund that never reached Razorpay is re-sent with the same header and body. The PostgreSQL undo case checks the header equals the derivation of `undo-refund:<attempt>:0`.

## Task Commits

All signed (good SSH signature, `%G? = G`), DCO signed off, pushed to `origin/active-dev`.

| Commit | Subject |
|---|---|
| `da8b8b9` | docs: record the verified razorpay api facts (first run) |
| `a50bd5c` | docs(contracts): propose integer amounts for one declared host |
| `11c4a24` | feat(contracts): declare one host that may receive integer amounts |
| `420b04d` | feat(runtime): let one declared host receive integer amounts |
| `8d1f0b5` | feat(plugin-sdk): answer integer amount hosts the same in the fake host |
| `17f1510` | feat(payment-razorpay): scaffold the razorpay plugin from the template |
| `8f4a983` | feat(plugin-sdk): let slot suites and the testkit take a fake network |
| `728218c` | feat(payment-razorpay): implement payments with signature checks |
| `fc5b43c` | feat(payment-razorpay): verify signed webhooks and drop duplicates |
| `80c2992` | test(runtime): prove the razorpay flow on postgres |
| `a09ca38` | feat(payment-razorpay): add the owner-run live checkout tool |
| `ee58be8` | docs: add the payment plugin guide |

**Not made by this run:** `b865e75 fix(runtime): re-pin the database-postgres bundle again`. It appeared on `active-dev` (local and pushed) at 10:08Z while the verification suites were running. It is signed with the owner's key and changes only the database-postgres pin in `packages/runtime/image-plugins.json`. It is correct: the bundle embeds the SDK, and the SDK fake-host change in `8d1f0b5` changes the bundle hash. `npm test` rebuilt the bundle at 10:16Z, and `node plugins/database-postgres/tools/print-hash.mjs` now prints `2b92459b…e077`, which equals the new pin. Before that commit, an image boot with pins enforced would have refused the bundle (412) from `8d1f0b5` onward. The PostgreSQL tests here were not affected: they install `PG_PLUGIN_BUNDLE` with `imagePins: null`.

**Plan metadata:** not committed (the outer repository is not committed in this workflow).

## RED evidence (all `RED_EVIDENCE_OK`)

`.gsd/tdd-evidence/05-18/`: `red-host.json`, `red-fake-host.json`, `suite-network-red.json`, `adapter-network-red.json`, `razorpay-handlers-red.json`, `webhook-red.json`. The PostgreSQL e2e proves behavior already built, and the tools are owner-run scripts, so neither has RED evidence.

## Deviations from Plan

1. **Unit test harness.** The tests use the SDK testkit adapter with a fake Razorpay `fetchImpl` (`test/support/fake-razorpay.ts`) instead of the draft's `stub-ctx.ts`, so the real host network, money and secret rules apply.
2. **New SDK network option** (`8f4a983`). `runPluginCases`, `withPlugin` and the testkit adapter take `network: { fetchImpl?, allowLoopback? }`, checked by `checkNetworkOption`. The shared slot suite's inputs are translated through the existing `afterLoad` callHandler wrapping (INR, `test_mode`, a valid Checkout triple), not a new per-step option.
3. **`voidPayment`** cancels locally while no money is held, so the shared suite case passes, and answers `not_supported` once a payment exists. The plan said it always answers `not_supported`.
4. **Token-only `authorize`** returns the stored status with a null code and no network call (required by a shared case).
5. **Decline codes.** An unfinished payment is declined with `verification_failed`, which keeps the attempt open; a `failed` payment is declined with `card_declined`, which fails the attempt.
6. **Automatic capture inside `authorize`** for automatic-capture sessions, unless the amount or currency differs.
7. **Receipt** is the contract `order_id` unchanged (`<attempt>:<tender>`). Whether Razorpay accepts the colon is still unverified; only the live run can show it.
8. **A failed `createOrder` deletes the claim row**, so a retry can create the order.
9. **Pending refund check** compares Razorpay's `amount_refunded` with the total of finished ledger refunds, not `refunded_before`.
10. **Commit subject shortened** to `feat(payment-razorpay): implement payments with signature checks` (the plan's subject was 76 characters).
11. **E2e harness.** `bootCommerce` gained a test-only `fetchImpl` option threaded into the loader's network area. Production code is unchanged. The plugin is refused at boot until its required settings exist, so the helper stores them and calls `loader.activate`. `key_id` must be stored install-wide (no scope) for the activation check to see it.
12. **Shared helper.** The boot, INR cart seeding and checkout calls live in `packages/runtime/test/support/razorpay-checkout.mjs`, used by both the e2e test and `live-run.mjs`, and `storePost` (retry on 429) is exported from the races helpers. Without it, rate limiting broke the later e2e cases.
13. **Extra tool file** `tools/credentials.mjs` (env-file reading, refusals, redaction) shared by both tools. `live-run.mjs` adds `--webhook-wait <seconds>` and `--pay-timeout <seconds>`, and redacts every stdout and stderr write, including the kernel's log lines.
14. **No operator surface for plugin secrets exists yet** (no admin route or CLI command). The docs say so and point to the host `setSetting`/`setSecret` calls the live tool uses.
15. **VitePress placeholder.** The literal `{{secret.<key>}}` in the guide is wrapped in `<span v-pre>`, because VitePress parsed it as a Vue expression and the docs build failed until then.

## Verification (exit codes)

Task 3 verify, run with `PG_TEST_URL` and `PG_PLUGIN_BUNDLE` set and PostgreSQL e2e run serially:

| Command | Exit | Result |
|---|---|---|
| `npm test -w @stallforge/payment-razorpay` | 0 | 36/36 pass |
| `cd packages/runtime && node --test --test-concurrency=1 --test-force-exit test/kernel/process.test.mjs "test/e2e/*.e2e.test.mjs"` (the files of the runtime `test:e2e` script, serially) | 0 | 24/24 pass, 0 skipped |
| `npm run test:races` (first run) | 1 | 12/14; the void-supported case of `hold-expires-during-authorization` saw `voidPayment` called twice. See Issues |
| `npm run test:races` (second run) | 0 | 14/14 pass |
| `node plugins/payment-razorpay/tools/live-run.mjs` (no `--env-file`) | 2 | refuses; `grep -c "env-file"` = 2 |
| `npm run lint` / `npm run plan-ids:check` / `npm run brand:check` | 0 / 0 / 0 | pass |
| `node --test --test-force-exit --test-concurrency=1 packages/runtime/test/e2e/razorpay.e2e.test.mjs` | 0 | 5/5 (browser first, webhook first, forged signature with the hold released after the sweep, undo by not_supported then capture then refund) |

Plan-level verification:

| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | pass |
| `npm run typecheck` | 0 | pass |
| `npm test` (PostgreSQL variables unset) | 0 | 2002 pass, 0 fail, 157 skipped (PostgreSQL-only tests) |
| `npm test` (PostgreSQL variables set) | none | NOT a pass: hung in `packages/runtime/test/conformance-pg.test.mjs` (the known hang on exit) and was stopped |
| `node --test --test-force-exit --test-concurrency=1 test/conformance-pg.test.mjs test/database/provider-contract.test.mjs` (runtime) | 0 | 6/6 |
| database-postgres conformance files with `--test-force-exit` (build step skipped) | 0 | 47/47 |
| `npm run test:e2e` / `npm run test:races` | see Task 3 table | e2e 24/24; races 14/14 on the second run |
| `npm run test:import-boundary` | 0 | pass |
| `npm run test:route-policy` | 0 | pass |
| `npm run plan-ids:check` / `npm run brand:check` | 0 / 0 | pass |
| `npm run docs:build` | 0 | builds; the guide renders the placeholder literally |
| `npm run docs:check` | 1 | Only existing findings (six links that leave the docs folder, `media.md` orphan). It also fails on `3ad8810`. The new and changed pages add no finding |
| Tool refusals with fake env files in `/tmp` | 2 (9 for a missing file) | live key, missing variable, file inside a git tree, no database variables: each refused with exit 2. A missing path is refused by Node itself with exit 9. `encode-credentials` printed exactly the base64 of the fake pair |
| `live-run.mjs` main path (boot to `result: PASS`) | none | NOT RUN: needs real test-mode credentials (Task 4) |
| Task 4 live Razorpay test-mode 3-D Secure run | none | NOT RUN: owner step |
| Hosted CI | none | NOT RUN |

Push results: `fc5b43c..80c2992`, `80c2992..a09ca38` and `a09ca38..ee58be8` were each pushed to `origin/active-dev` without errors. `git rev-parse HEAD origin/active-dev` both print `b865e75` (see the note above), and the working tree is clean.

## Issues Encountered

- **Flaky race test, existing before this plan.** `packages/runtime/test/races/hold-expires-during-authorization.test.mjs` failed in 3 of 10 runs on the current code. Two failures were at the `voidPayment` call count (2 instead of 1), and the third was in the first full races run. On `3ad8810` (before this plan, in a temporary worktree) it failed 1 of 14 times, at the attempt-state assertion. The likely cause is the browser path and the provider-events consumer both reaching the undo after the hold is lost. The fixture makes no network call, so the host network change cannot reach it. Not fixed here: it is orders behavior and test timing, outside this plan, and the test was not weakened.
- **Known PostgreSQL conformance hang.** `npm test` with the PostgreSQL variables set hangs in `conformance-pg.test.mjs`, as the environment notes say. The same files pass with `--test-force-exit`.
- **Changesets mangled by Biome (existing).** `.changeset/route-response-cache.md` and `.changeset/storage-scan-profile.md` have single-key front matter that Biome rewrote into `## '...': minor`, which Changesets ignores. This plan's changeset uses a comment-line workaround. The two older files are not fixed.
- **Duplicate verification run.** The plan-level command was started twice by mistake. Both copies shared the output files and the database, so both were stopped and the suites were re-run one at a time. The results above come only from the clean re-runs.

## CHECKPOINT: Task 4, live Razorpay test-mode run (human action, blocking)

**Status:** NOT RUN. Everything before it is built, linted and pushed.

**What the owner must provide and do:**

1. Create an env file **outside every repository** (not under `/home/mrjarvis698/Projects/stallforge`), for example `~/secrets/razorpay-test.env`:
   ```
   RAZORPAY_KEY_ID=rzp_test_...        (from the Razorpay dashboard in test mode)
   RAZORPAY_KEY_SECRET=...
   RAZORPAY_WEBHOOK_SECRET=...         (the secret you set when adding a webhook; any value if you skip the webhook)
   ```
2. In the monorepo root, export `PG_TEST_URL='postgres://stallforge:stallforge_test@127.0.0.1:55432/stallforge'` and `PG_PLUGIN_BUNDLE="$PWD/plugins/database-postgres/dist/database-postgres-0.1.0/index.mjs"`.
3. Run `node plugins/payment-razorpay/tools/live-run.mjs --env-file ~/secrets/razorpay-test.env`. Open the printed `http://127.0.0.1:<port>/` page, press Pay, use a Razorpay test card that triggers 3-D Secure, and choose Success on the mock bank page. Expected: an order number, ledger lines (`authorization`, `capture` succeeded), plugin session `captured`, `result: PASS`, exit 0.
4. Optional webhook path: expose the printed kernel webhook URL through a tunnel you control, register `<tunnel>/webhooks/payment-razorpay/razorpay` in the Razorpay test dashboard with the same webhook secret (events `payment.authorized`, `payment.captured`, `payment.failed`, `payment.pending`, `order.paid`), and add `--webhook-wait 120`.
5. Negative run: change `RAZORPAY_KEY_SECRET` to a wrong value and run again. Expected: `checkout start failed with HTTP … (not_configured)`, `result: FAIL`, exit 1, and no secret in the output.
6. Report the output (it is redacted) or just PASS/FAIL. The live run also answers the open question of whether Razorpay accepts the colon in `receipt` (`<attempt>:<tender>`).

**Resume signal:** the owner reports both runs. Then mark Task 4 done and close the plan.

## Next Phase Readiness

- The plugin, the docs and the tests are ready. Promotion still needs the live run, hosted CI, and a look at the flaky hold-expiry race test.
- If Razorpay refuses the colon in `receipt`, the plugin needs a receipt mapping (for example a hash of the order reference) before live use.

## Self-Check: PASSED (for the scope before the checkpoint)

- All twelve commits exist on `active-dev` and `origin/active-dev`, signed and DCO signed off. Subjects are 72 characters or fewer. No `--no-verify`.
- `plan-ids:check` passes; the monorepo holds no plan, phase, requirement or decision numbers. No runtime dependency was added; pins are exact.
- No credentials were committed, defaulted or logged; tests use only obviously fake values. Plugin source imports only the SDK (import-boundary check passes).
- STATE.md, ROADMAP.md and REQUIREMENTS.md were not edited, and the outer repository was not committed.

---
*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Stopped: 2026-12-06 (at the Task 4 live-run checkpoint)*
