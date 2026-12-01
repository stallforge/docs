<!-- UNTESTED DRAFT -->
# spike-03-app-rebuild

## Hypothesis

When a plugin is enabled, building a new Hono app with N routes, warming it with one request and swapping the reference costs at most 250 ms at 2,000 routes and 1 s at 5,000 (both as wall time and as the longest event-loop stall), because compiled Ajv validators are cached by schema hash across swaps. Ajv cannot compile schemas where code generation from strings is disallowed, so plugin schema validation stays on the server.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `s03.rebuild_p95_ms_at_2000`, `s03.rebuild_p95_ms_at_5000`
- `s03.loop_stall_p95_ms_at_2000`, `s03.loop_stall_p95_ms_at_5000`
- `s03.ajv_recompiles_on_second_swap`
- `s03.ajv_codegen_blocked_under_disallow_flag`
- `s03.server_side_validation_ok`
- `s03.swaps_measured_per_size` (validity)
- `s03.rebuild_p95_ms_at_500`, `s03.cold_rebuild_ms_at_2000`, `s03.cold_rebuild_ms_at_5000`, `s03.ajv_cold_compile_ms_per_schema` (informational)

## Method

1. `routes.mjs` builds n route definitions, a mix of `GET /<tag>/items/:id` and `POST /<tag>/items`, each with its own JSON schema of six properties (string, integer, enum, nested object, array, boolean) whose names and enum values differ per route, so every schema hash is distinct.
2. `validators.mjs` keys a map by the SHA-256 of the canonical JSON of the schema, compiles with `Ajv2020` (`strict: true`, `allErrors: false`, `$data: false`) on a miss, and counts compiles.
3. `build-app.mjs`: `buildApp(state)` creates a Hono app with the default router, registers the core routes and every enabled plugin's routes. `rebuildAndWarm(state)` builds and then sends one request through `app.fetch` so the router compiles; this compile is synchronous and is the stall being measured.
4. For N of 500, 2,000 and 5,000: build the base set of N minus 20 routes, then do three warm-up swaps and at least 30 measured swaps, each enabling a different plugin of 20 routes with 20 new schemas and dropping the previous one. Per swap record wall time and the longest event-loop stall (the 1 ms sampler from `lib/lagmon.mjs`). Report p95 per N.
5. Cache check at N = 2,000: enable plugin X, disable it, enable it again with the same schemas; the compile counter must not move during the last step.
6. Cold figures (informational): the first build with an empty cache at 2,000 and 5,000 routes, and the per-schema cold compile time.
7. Content-security premise: `csp-check.mjs` run with `--disallow-code-generation-from-strings` must show that an Ajv compile throws, and must fail when run without the flag; `server-validation-check.mjs` run normally must show that an invalid settings body is rejected with a readable error list and a valid body is accepted. No real browser is involved.
8. Validity: at least 30 measured swaps per size. Run on an otherwise idle machine; the load average is noted.

## How to run

```bash
cd "$LAB"
node tools/lock-thresholds.mjs --sync 03
node --test "spike-03-app-rebuild/*.test.mjs"
node --disallow-code-generation-from-strings spike-03-app-rebuild/csp-check.mjs
node spike-03-app-rebuild/run.mjs
node tools/write-verdict.mjs --spike 03
```

## Fallback

Restart-to-activate: persist state, exit, let the container restart policy boot through the same `buildApp(state)`.