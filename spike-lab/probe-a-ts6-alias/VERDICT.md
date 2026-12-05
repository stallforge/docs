# Verdict: spike probe-a openapi-typescript under a TypeScript 6 alias with TypeScript 7 installed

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

## Environment
- cpu_model: 12th Gen Intel(R) Core(TM) i7-1255U
- cpu_cores: 12
- memory_total_mb: 15218
- os_name: Ubuntu 26.04.1 LTS
- os_release: 7.0.0-44-generic
- kernel: Linux 7.0.0-44-generic
- arch: x64
- node_version: v26.13.0
- in_container: false
- cgroup_memory_limit_mb: null
- cgroup_cpu_max: null
- cgroup_cpu_quota_cores: null
- fs_type: ext2/ext3
- fs_free_mb: 23997
- docker_version: Docker version 29.9.3, build 5457199
- git_commit: c9618ad918087b981e16c56bf0853e54b2735915

## Measured result
| check id | kind | op | expected | observed | unit | pass |
|---|---|---|---|---|---|---|
| pa.generation_exit_code | threshold | eq | 0 | 0 | exit code | true |
| pa.generated_types_typecheck_errors_ts7 | threshold | eq | 0 | 0 | errors | true |
| pa.ts7_is_default_tsc | validity | eq | true | true | bool | true |
| pa.openapi_32_document_result | informational | record | null | ok | ok or error text | true |
| pa.working_layout | informational | record | null | separate_package_dir | separate_package_dir or overrides | true |

## Verdict
Mechanical verdict: PASS
Judged verdict: pass - mechanical PASS; thresholds and validity checks held
Retry: none

## Decisions this changes
Decisions and items this spike informs (the final status is set by the judge):

- D-2
- D-14

## Fallback
Run openapi-typescript from a separate package directory that pins the TypeScript 6 alias; document it.

Fallback triggered: no

## Notes
