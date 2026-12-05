<!-- UNTESTED DRAFT -->
# probe-b-rolldown

## Hypothesis

Rolldown 1.3.4 produces byte-identical single-file ESM output from the same source across clean rebuilds, including a different absolute checkout path.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `pb.rebuild_hash_identical`
- `pb.clean_rebuilds` (validity)
- `pb.different_absolute_path_included` (validity)
- `pb.differing_bytes` (informational)

## Method

A sample plugin has six small TypeScript source files and one vendored local module, built by `build.mjs` to a single minified `index.mjs` with source maps off. `run.mjs` does three clean rebuilds: in this folder; in a fresh copy at a different, longer absolute path; and in this folder again after deleting `node_modules` and reinstalling with `npm ci --ignore-scripts`, with `TZ` and `LC_ALL` changed and file modification times reset. It compares the SHA-256 of the three outputs. It also records, informationally, the same comparison with source maps on.

## How to run

```bash
cd "$LAB/probe-b-rolldown"
npm install --ignore-scripts --save-exact
cd "$LAB"
node tools/lock-thresholds.mjs --sync probe-b
node probe-b-rolldown/run.mjs
node tools/write-verdict.mjs --spike probe-b
```

The run deletes and reinstalls `node_modules` in this folder as part of the third rebuild, so it needs the registry and a lockfile (created by the install above).

## Fallback

Pin esbuild 0.28.2 exactly and re-test; if neither is byte-identical, record that the registry verifies a rebuilt hash only with the pinned toolchain and path.