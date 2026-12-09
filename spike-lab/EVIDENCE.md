# Evidence contract for spikes 8 and 11

This lab does not drive a browser or an installer. Producers in other packages write one JSON file each when `EVIDENCE_DIR` is set. The harnesses here validate that file, recompute every locked metric from the raw rows, and refuse any asserted ratio or pass claim.

## When a producer writes

- Write only when the environment variable `EVIDENCE_DIR` is set.
- Write UTF-8 JSON to `$EVIDENCE_DIR/spike-08.json` or `$EVIDENCE_DIR/spike-11.json`.
- A normal test run with the variable unset writes nothing outside its own folders and never fails because of that.

## Shared rules

- Top-level keys must match the lists below. Unknown keys are refused.
- `format` is the number `1`. `spike` is `"08"` or `"11"`.
- `produced_at` is an ISO time that is not in the future.
- `producer` is a short label (at most 80 characters, no `://`).
- No string may be longer than 80 characters or contain `://`.
- The lab recomputes every ratio and count. A producer cannot assert a pass.

## Spike 8 (`spike-08.json`)

Keys: `format`, `spike`, `produced_at`, `producer`, `browser`, `shell`, `tier3`, `kit`, `control`.

- `browser`: short browser label (for example `chromium 1255`).
- `shell`: `{ csp_violations, react_instances, inline_script_bodies_besides_import_map, first_load_kb }` (numbers).
- `tier3`: `{ rendered, module_kb }` (`rendered` boolean).
- `kit.components`: list of `{ name, violations }` — one row per kit component loaded under the production policy.
- `control`: `{ violations, bundled_react_instances }`
  - `violations`: securitypolicyviolation events on a page that deliberately breaks the policy (must be at least 1).
  - `bundled_react_instances`: React copies seen when a tier 3 module bundles its own copy (must be 2).

## Spike 11 (`spike-11.json`)

Keys: `format`, `spike`, `produced_at`, `producer`, `happy`, `refusals`, `writes_before_verify`, `install_scripts_run`, `detach`, `revocation`, `install_ms`, `bundle_kb`.

- `happy`: list of `{ step, passed }` with unique step names (locked section requires seven).
- `refusals`: list of `{ case, refused, files_written, changed_bytes }` with unique case names. A row counts as refused only when `refused` is true and `files_written` is 0. At least three cases should set `changed_bytes` true.
- `writes_before_verify`: files written before the last verification step passed.
- `install_scripts_run`: package install or lifecycle scripts executed.
- `detach.data_kept`: plugin data still present after detach.
- `revocation.critical_auto_disabled`: a revoked critical plugin was disabled without admin action.
- `install_ms`, `bundle_kb`: numbers.

## Controls

If a control did not fire (spike 8: zero deliberate violations or only one React on the bundled-React page; spike 11: fewer than three changed-byte refusal cases), the harness records `INVALID_HARNESS`, not a pass.

## Missing evidence

A missing folder, unset `EVIDENCE_DIR`, or missing file yields not-run entries and exit code 2. A missing file is never a pass. The verdict tool must refuse to build a verdict from that run when `--require-ran` is set.
