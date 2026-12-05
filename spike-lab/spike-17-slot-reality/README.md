<!-- UNTESTED DRAFT -->
# spike-17-slot-reality

## Hypothesis

A payment plugin of Stripe-like shape (requires-action redirects, asynchronous capture, webhooks arriving before the browser returns, partial refunds, disputes) can be written using only the SDK documentation, with zero private database paths. The list of SDK changes it forces is the main output.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `s17.private_db_access_paths`
- `s17.scenario_pass_ratio`
- `s17.forced_changes_documented`
- `s17.scenarios_total` (validity)
- `s17.plugin_imports_only_sdk` (validity)
- `s17.forced_changes_count` (informational)

## Method

Strictly in this order:

1. `SDK-DOCS.md` (two pages at most) describes only the public surface the stand-in SDK really offers, plus the payment slot contract.
2. `FAKEPAY-API.md` and `fake-pay/server.mjs`: a small Stripe-style HTTP server with idempotent intents, automatic and manual capture, a three-step redirect token, partial refunds with a cumulative cap, and signed webhooks that can be queued before the browser return or twice.
3. `plugin-fake-pay/` is written from those two documents only. A missing detail is a finding, not something to look up in the facade or loader source.
4. Every gap becomes a row in `forced-changes.md` (id, area, what was missing, what the plugin needed, proposed change, severity).
5. `scenarios.mjs` runs at least nine scenarios through the loopback transport against the fake provider: automatic capture, manual capture later, redirect then completion, declined card, webhook before browser return, duplicate webhook, two partial refunds to the cap, over-refund rejected, dispute recorded (plus idempotent session creation and a tampered webhook).
6. `scan-imports.mjs` scans `plugin-fake-pay/` and fails on any import other than the SDK entry point, `node:sqlite`, the PostgreSQL driver, `node:fs`, `node:child_process`, `process.env` or a raw SQL string. A deliberately bad copy must fail the scan (see `scan-imports.test.mjs`).

## How to run

```bash
cd "$LAB"
node tools/lock-thresholds.mjs --sync 17
node --test "spike-17-slot-reality/*.test.mjs"
node spike-17-slot-reality/scan-imports.mjs
node spike-17-slot-reality/run.mjs
node tools/write-verdict.mjs --spike 17
```

## Fallback

Fold every forced change into the SDK v0 plan. A private database path is the only true failure.