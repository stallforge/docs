# Phase 6 Fix List

Findings from the goal-backward verification of the implemented plugins. Every item names the file, the wrong behavior, the fix and the test that proves it. Work in the order listed, one commit per item. Follow the repository's commit rules: signed, DCO sign-off, conventional commits, and no plan, phase or requirement numbers in commit messages, branch names or code comments.

Paths are relative to `stallforge-monorepo/`. Line numbers are from the verification run and may have moved; search for the named function.

## 1. Cancel must not restock shipped units (orders)

- **Where:** `plugins/orders/src/services.ts`, the `cancel_order` guard near line 766 and `returnStock` near line 714.
- **Wrong:** `cancel_order` accepts `fulfillment_state === 'partially_fulfilled'` and `returnStock` restocks every committed hold line, so units already shipped can go back on the shelf.
- **Fix:** allow cancel only when `fulfillment_state` is `unfulfilled`. For any other state answer `conflict` with reason `order_fulfilled`. Do not change the restock ref format.
- **Test:** in `plugins/orders/test/services.test.ts` add (a) cancel on a partially fulfilled order answers `conflict` and calls neither `release` nor `restock`, (b) cancel on an unfulfilled paid order still restocks once with ref `cancel:<order_id>:<line_id>` and reason `cancel`.
- **Also fix in the same file (low):** the swallowed payments update near line 661 (`.catch(() => null)`) must log through the audit or logger area and keep the existing `void_failed` conflict.

## 2. Erasure default must wait for every erasing plugin (privacy-retention)

- **Where:** `plugins/privacy-retention/plugin.json` setting `expected_erasure_plugins` (default near line 19) and its docs page.
- **Wrong:** the default is `customers,orders,customer-accounts,notification-templates,fulfillment-records`. `invoicing` and `returns` also subscribe to `privacy.erasure_requested` and emit `privacy.erasure_completed`, so a request can complete before they finish.
- **Fix:** add `invoicing` and `returns` to the default. Update the docs page that lists the default. Leave the setting an operator-edited string.
- **Test:** in `plugins/privacy-retention/test/` add a test that a request with all seven plugins but `returns` reported stays pending and `viewOf` lists `returns` as missing, and completes after `returns` reports.
- **Also fix (low):** `reconcile()` in `src/erasure.ts` lists `received` and `blocked` requests with limit 100 and no cursor. Loop with the cursor until exhausted, in pages of 100. Test with 150 blocked requests plus one new request and assert the new one is dispatched.

## 3. Guest orders must be erased too (fulfillment-records)

- **Where:** `plugins/fulfillment-records/src/erasure.ts` near lines 49 to 69.
- **Wrong:** it finds orders only through `orders.list_by_customer`, so notes and refund data on guest orders (no `customer_id`) are never redacted.
- **Fix:** also match orders by the event's `email_hash` through an orders service that takes the hash. Use the existing orders hash-matching path (the one the orders erasure subscriber uses in `plugins/orders/src/privacy.ts`). If no service exposes it, add `list_by_email_hash({ email_hash, cursor?, limit? })` to the orders plugin as an additive service (customer-safe fields, no route) and declare it in the orders manifest. Redact the same fields as for customer orders. Keep emitting `privacy.erasure_completed`.
- **Test:** seed one customer order and one guest order with the same normalized email, send `privacy.erasure_requested` with `customer_id` and `email_hash`, and assert notes and refund data are redacted on both.

## 4. Return state must not drift from the order (returns)

- **Where:** `plugins/returns/src/links.ts`, `mirrorReturnState` near lines 89 to 112.
- **Wrong:** a failed `orders.set_return_state` writes only a `return_mirror_failed` audit row. Nothing retries, so the order and the return can disagree.
- **Fix:** store `mirror_pending: true` on the return row when the mirror call fails, clear it on success, and add a job (daily, registered like the other jobs in the plugin) that retries every row with `mirror_pending` in pages of 100. The mirror call is already idempotent per return state.
- **Test:** make `orders.set_return_state` fail once, assert the return row has `mirror_pending`, run the job, assert the order's return state matches and the flag is cleared.

## 5. Delivery cleanup must catch up (email-resend)

- **Where:** `plugins/email-resend/src/index.ts`, `pruneDeliveriesJob` near lines 46 to 65.
- **Wrong:** it deletes at most 5 pages of 200 rows per daily run. A shop sending more than 1,000 mails a day never catches up.
- **Fix:** keep deleting in pages of 200 until a page comes back short, with a safety cap of 100 pages per run, and record in the job result whether the cap was hit. Document the cap in the plugin docs.
- **Test:** seed 1,500 expired rows, run the job once, assert all are gone; seed 25,000 and assert exactly 20,000 are deleted and the result reports `capped: true`.

## 6. Track narrowed roles (runtime)

- **Where:** `packages/runtime/test/` (narrowing tests) and the runtime docs on role narrowing.
- **Wrong:** no route declares `scope: { narrow }`, so a narrowed assignment is denied on every plugin route, and no test exercises it through `ctx.can`.
- **Fix:** add a test through `ctx.can` for a narrowed assignment (allowed inside its scope, denied outside it). Add a sentence to the role-narrowing docs saying that plugin routes must declare a narrowing scope before a narrowed role can use them, and that none does yet. Do not add narrowing scopes to plugin routes in this change.
- **Test:** the new `ctx.can` test above.

## 7. Required suites that did not run

These two required suites passed with zero tests because the Postgres plugin bundle was not set:

- `npm run test:two-tenant`
- `npm run test:races`

Set up the environment the way `scripts/stage.mjs` and the `ci:local` script expect, run both, and paste the pass counts into the commit body or the pull request. Also run the webhook egress end-to-end test in `packages/runtime/test/e2e/outbound-webhooks-egress.e2e.test.mjs` with `PG_PLUGIN_BUNDLE` set. If any of these cannot run on your machine, say so plainly instead of reporting a pass.

## Low priority, take them if time allows

- `plugins/media/src/content.ts` near line 122: check the signature before loading the asset, so an unknown id and a bad signature both answer 403.
- `plugins/cart/src/index.ts` near lines 1391 to 1413: the anonymous cart pruning reads at most 10 pages of 100 and filters afterwards. Filter in the query or loop until exhausted.
- `plugins/notification-templates/src/redact.ts` near lines 42 to 46: the redaction job handles 200 rows per run. Loop until a page comes back short, with a safety cap.
- `plugins/outbound-webhooks/src/pipeline.ts` near lines 88 to 89: `nextSequence` runs before `insert_if_absent`, so a concurrent loser can leave a gap in the sequence numbers. Either accept and document gaps, or allocate after the insert.
- `plugins/customer-accounts`: four `unused-capability` scanner warnings in `npm run validate`. Make the scanner see the `sdkOf(ctx)` alias or suppress with a written reason.

## Done check

Run the full gate once at the end: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:two-tenant`, `npm run test:races`, `npm run freeze:check`. Report any command you did not run or that was skipped.
