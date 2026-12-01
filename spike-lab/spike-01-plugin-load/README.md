<!-- UNTESTED DRAFT -->
# spike-01-plugin-load

## Hypothesis

A plugin described only by a manifest can be loaded by a small loader that gives it a facade holding only its declared capabilities. A call outside the declaration is rejected and audited, and the plugin's own tests run unchanged in a test harness.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `s01.hello_plugin_loaded`
- `s01.undeclared_call_rejected`
- `s01.undeclared_call_audited`
- `s01.harness_test_exit_code`
- `s01.malformed_manifests_rejected` (validity)

## Method

1. `../lib-sdk/` holds the stand-in SDK: manifest schema (Ajv2020, strict), loader, capability facade, audit store on `node:sqlite` (STRICT table, foreign keys on), fake host, and the direct and loopback transports.
2. `plugin-hello/` declares only `events:emit` and `events:subscribe`. It subscribes to `ping` by handler name and emits `pong`. An exported `tryUndeclared(sdk)` calls `sdk.network.fetch`, which is not declared.
3. `harness.mjs` loads the plugin against the fake host and runs the plugin's own `*.test.mjs` with `node --test` in a child process, returning that exit code.
4. `run.mjs` measures: hello active, the undeclared call rejected, exactly one audit row naming the plugin and capability, the harness exit code, and five malformed manifests (missing name, bad semver version, unknown capability, extra top-level property, `network` without `network:fetch`) all rejected.
5. `negative-control.test.mjs` copies the SDK stand-in, removes the capability check from the facade copy, and shows the audit check then fails. It is a harness proof and not part of the verdict.

## How to run

```bash
cd "$LAB"
node tools/lock-thresholds.mjs --sync 01
node --test "lib-sdk/*.test.mjs" "spike-01-plugin-load/*.test.mjs"
node spike-01-plugin-load/run.mjs
node tools/write-verdict.mjs --spike 01
```

## Fallback

Rework the facade shape in the SDK v0 plan. Nothing is built yet.