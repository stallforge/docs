# spike-08-shared-react-csp

## Hypothesis

The admin shell and one tier 3 module load under the strict content security policy with no violation, React exists once on the page, every kit component renders without a violation, and the build adds no inline script besides the import map.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `s08.csp_violations`
- `s08.react_instances`
- `s08.tier3_module_renders`
- `s08.kit_components_without_violation_ratio`
- `s08.inline_script_bodies_besides_import_map`
- `s08.control_violation_detected` (validity)
- `s08.control_bundled_react_instances` (validity)
- `s08.kit_components_loaded` (validity)
- `s08.shell_first_load_kb` (informational)
- `s08.tier3_module_kb` (informational)

## Method

1. A producer outside this lab loads the production admin build and one tier 3 module under the production policy in a headless browser, loads every kit component, and runs two controls: a page that deliberately breaks the policy, and a tier 3 module that bundles its own React.
2. When `EVIDENCE_DIR` is set, the producer writes `spike-08.json` in the format in [EVIDENCE.md](../EVIDENCE.md). This harness never drives a browser.
3. `run.mjs` validates the file, recomputes every locked metric from the raw rows (ratios and counts are never trusted from the producer), and writes `results.json`. A missing file is NOT_RUN with exit 2. A control that did not fire is INVALID_HARNESS.
4. The deliberate-violation control proves the harness can see securitypolicyviolation events. The bundled-React control proves two React copies are detectable when a module fails to mark React external.

## How to run

```bash
cd "$LAB"
export EVIDENCE_DIR=<folder with spike-08.json>
node spike-08-shared-react-csp/run.mjs
node tools/write-verdict.mjs --spike 08
```

## Fallback

If a kit component violates the policy, wrap or replace it and record which. If two React instances appear on the shell page, the shared import map is wrong and the tier 3 build must mark React external before any plugin module is accepted.
