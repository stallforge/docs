<!-- UNTESTED DRAFT -->
# probe-a-ts6-alias

## Hypothesis

openapi-typescript 7.13.0 (which needs the TypeScript compiler API) runs when the generator package folder pins `typescript` to the TypeScript 6 alias `@typescript/typescript6@6.0.2`, while the repository default `tsc` is TypeScript 7.0.2, and the generated types type-check under TypeScript 7.

## Threshold

Check ids from `thresholds.json` (values are never restated here):

- `pa.generation_exit_code`
- `pa.generated_types_typecheck_errors_ts7`
- `pa.ts7_is_default_tsc` (validity)
- `pa.openapi_32_document_result` (informational)
- `pa.working_layout` (informational)

## Method

1. The probe root `package.json` pins `typescript` 7.0.2. `generator/package.json` pins `openapi-typescript` 7.13.0 and `typescript` as the npm alias to `@typescript/typescript6@6.0.2`.
2. `openapi.json` is a small OpenAPI 3.1 document: three paths, schemas with `type: ["string","null"]`, a money amount as a string of digits, and a `oneOf`.
3. `run.mjs` generates types from the `generator/` folder, type-checks `usage.ts` with the root TypeScript 7 (strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `skipLibCheck` off so the generated file is checked), and confirms `tsc --version` at the root reports 7.
4. It then tries `openapi-32.json` (`openapi: 3.2.0`) and records the result text.
5. If the separate-folder layout fails, it tries `overrides-layout/` (npm `overrides`) and records which layout worked in `pa.working_layout`. If npm refuses the install because of a peer range, write the exact message in the notes; do not hide it.

## How to run

```bash
cd "$LAB/probe-a-ts6-alias"
npm install --ignore-scripts --save-exact
(cd generator && npm install --ignore-scripts --save-exact)
# only if the generator folder layout fails: (cd overrides-layout && npm install --ignore-scripts --save-exact)
cd "$LAB"
node tools/lock-thresholds.mjs --sync probe-a
node probe-a-ts6-alias/run.mjs
node tools/write-verdict.mjs --spike probe-a
```

## Fallback

Run openapi-typescript from a separate package directory that pins the TypeScript 6 alias; document it.