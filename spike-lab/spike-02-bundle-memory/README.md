<!-- UNTESTED DRAFT -->
# spike-02-bundle-memory

## Hypothesis

Loading 50 distinct versions of a typical plugin bundle (each activated, disposed and dropped) grows resident memory by less than 5% of a 512 MB container limit, and a disposed plugin leaves zero live handles.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `s02.rss_growth_pct_of_limit`
- `s02.live_handles_after_dispose_max`
- `s02.container_memory_limit_mb` (validity)
- `s02.distinct_versions_loaded` (validity)
- `s02.leaky_control_handles_detected` (validity)
- `s02.typical_bundle_size_kb` (validity)
- `s02.growth_per_version_kb`, `s02.restart_recommended_after_versions`, `s02.rss_growth_pct_large_bundle` (informational)

## Method

1. `make-bundle.mjs` generates a single-file ES module bundle of a chosen size (typical 250 KB, large 1 MB) from many distinct functions, constant tables and strings, each version with its own embedded label so its SHA-256 differs. Bundles are written to `plugins/<name>/<sha256>.mjs` in a temporary folder and loaded with a dynamic import of the file URL. A path is never imported twice.
2. Each bundle exports `activate(ctx)`, which creates a repeating timer, a long one-shot timer, a `net` server on port 0 on loopback, an emitter listener on a shared host emitter and an `AbortSignal` listener, and returns `{ dispose }`. `dispose()` releases all five. A leaky variant has a `dispose()` that does nothing and is only a negative control.
3. The run happens in the container from `infra/node-container.sh 512m` (hard memory limit, lab mounted read-only, output folder writable, `--expose-gc`). The harness reads the cgroup limit and refuses to produce evidence unless it is 512 MB.
4. Measurement: warm up with three versions, dispose them, force garbage collection three times and record baseline RSS. For each of 50 distinct versions: activate, dispose, drop all references and compare `process.getActiveResourcesInfo()` plus the host listeners with the baseline. After all 50: force collection three times and record the final RSS. Growth percentage is (final minus baseline) over the limit times 100. The run repeats once with the 1 MB bundle for the informational figure. The restart-recommended number is the count of versions after which growth would reach 5% of the limit.

## How to run

```bash
cd "$LAB"
node tools/lock-thresholds.mjs --sync 02
node --test "spike-02-bundle-memory/*.test.mjs"
bash infra/node-container.sh 512m spike-02-bundle-memory/run.mjs
cp .local/out/spike-02-bundle-memory/results.json spike-02-bundle-memory/results.json
node tools/write-verdict.mjs --spike 02
```

The container run writes `results.json` to `.local/out/spike-02-bundle-memory/`; copy it into the spike folder as shown. If Docker is not available the run exits 2 and the task is blocked, not passed.

## Fallback

Lower the restart-recommended threshold; the real risk is live handles, not module bytes.