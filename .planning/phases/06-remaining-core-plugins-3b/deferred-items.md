# Deferred Items — Phase 06 (Remaining Core Plugins 3b)

Items discovered during execution that are out of scope for the active plan (`files_modified` boundary).

## Out-of-Scope Issues

- **`database-postgres` bundle hash differs from `packages/runtime/image-plugins.json` pin** (discovered during Plan `06-20` verification via `npm run freeze:check` and hosted CI run `47816350070` on `2026-12-07`):
  - **Symptom:** Built bundle `plugins/database-postgres/dist/database-postgres-0.1.0` produces sha256 `10fbe78050a569c9e7570cc10e257431a4443789f92d8268315a3dae1f98795a`, while `packages/runtime/image-plugins.json` pins `2b92459bdc624ddd173d280e545420d247fd3940aba071054db04c891383e077`.
  - **Impact:** Causes `bundle_hash_mismatch` (`HTTP 412`) in `postgres-worker` and `postgres` shard tests (`bootWithDatabase` / `activate` / cutover), and fails `plugin-pin` in `npm run freeze:check`.
  - **Origin:** Pre-existing prior to `06-20` (observed identically on parent runs `47806751105` / `e341919` and `47804226432` / `3424e10`, after `06-10` updated `@stallforge/contracts` and `@stallforge/plugin-sdk`).
  - **Resolution owner:** Needs a dedicated follow-up / pin refresh once `database-postgres` and `image-plugins.json` are in scope (outside `06-20` `files_modified`).

- **PostgreSQL e2e test fixtures (`race-probe` and `pending-payment`) pin `orders` at `^0.1.0`** (discovered during Plan `06-21` pre-flight check on `2026-12-07`):
  - **Symptom:** `packages/runtime/test/fixtures/race-probe/plugin.json` and `packages/runtime/test/fixtures/pending-payment/plugin.json` declare dependency `{ "plugin": "orders", "range": "^0.1.0" }`, whereas `orders` bumped to `0.2.0` (`sdkSatisfies` rejects `0.2.0` against `^0.1.0`).
  - **Impact:** PostgreSQL e2e / race suites (`test:e2e`, `test:races`) that load `race-probe` or `pending-payment` alongside `orders` `0.2.0` will fail dependency resolution until their fixture ranges are updated to `^0.2.0` (or `>=0.1.0 <0.3.0`).
  - **Resolution owner:** Outside `06-21` `files_modified` boundary; left untouched and noted for follow-up before running `test:e2e` / `test:races`.
