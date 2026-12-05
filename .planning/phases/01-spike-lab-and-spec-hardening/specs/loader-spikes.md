# Spec: plugin loading, loopback transport, slot reality check, tooling probes

Read `00-common.md` first. Thresholds are in `thresholds.json` (sections `01`, `17`, `18`, `probe-a`, `probe-b`, `probe-c`). Shared SDK code for the first three lives in `$LAB/lib-sdk/` (neutral names only).

## Shared SDK stand-in: `$LAB/lib-sdk/`

A minimal stand-in for the future SDK, only large enough to test the design questions. Files:

- `manifest.schema.json`: JSON Schema 2020-12. Required: `name` (string), `version` (semver string), `sdk` (semver range string), `type` (string), `entry` (relative path string). Optional: `capabilities` (array of unique enum strings: `events:emit`, `events:subscribe`, `data:own`, `settings:read`, `numbers:allocate`, `jobs:register`, `network:fetch`), `network` (object with `domains`: array of host strings; allowed only when `capabilities` contains `network:fetch`), `settings` (array of `{key, type, default}`), `jobs` (array of `{id, cron}`). `additionalProperties: false` at the top level.
- `loader.mjs`: `loadPlugin({dir, host, auditStore})`. Reads `manifest.json`, validates with Ajv2020 (`strict: true`, `allErrors: false`, `$data` off, `ajv` pinned in the lab), refuses an incompatible `sdk` range, builds the facade, imports `entry` with a dynamic import of a `file:` URL, calls `register(sdk)` (and `dispose()` later through `unloadPlugin`). Returns `{state: 'active'|'refused', plugin, errors}`.
- `facade.mjs`: builds a `Proxy`-wrapped object containing only the areas the manifest declares: `events` (`emit`, `on`), `data` (`insert`, `get`, `list`, `update`, `delete` on the plugin's own tables, scope injected by the host), `settings.get`, `numbers.next`, `logger.info`, `jobs.register`, `network.fetch`. Touching an undeclared area, or calling an undeclared method, writes a denial to the audit store (plugin name, capability, timestamp) and throws `CapabilityDenied` (a plain `Error` subclass with a `code` field `capability_denied`).
- `audit.mjs`: a `node:sqlite` `DatabaseSync` in memory with a `STRICT` table `audit_entries (id INTEGER PRIMARY KEY, at TEXT NOT NULL, plugin TEXT NOT NULL, capability TEXT NOT NULL, outcome TEXT NOT NULL)` and foreign keys on.
- `host-fake.mjs`: an in-memory fake host (event bus, own-table fake store keyed by table name with scope fields injected, settings map, number series, logger capture, job registry by handler name).
- `plain.mjs`: `assertPlain(value)` (see spike 18). `transport-direct.mjs` and `transport-loopback.mjs` (see spike 18).

## Spike 01: load one plugin, one capability check, harness test

Hypothesis: a plugin described only by a manifest can be loaded by a small loader that gives it a facade holding only its declared capabilities; a call outside the declaration is rejected and audited; the plugin's own tests run unchanged in a test harness.

Method:

1. Folder `spike-01-plugin-load/` holds `plugin-hello/` (`manifest.json` declaring `events:emit` and `events:subscribe` only; `index.mjs` exporting a default object with `register(sdk)` that subscribes to `ping` and emits `pong`, plus an exported `tryUndeclared(sdk)` that calls `sdk.network.fetch('https://example.invalid')`; and `hello.test.mjs`).
2. `harness.mjs` exports `runPluginTest(pluginDir)`: loads the plugin against `host-fake`, then runs the plugin's own `*.test.mjs` with the `node:test` runner in a child process (`node --test`), passing the host fixture through an environment-free module path, and returns the child's exit code.
3. `run.mjs` measures: hello loaded (state `active`); `tryUndeclared` throws `CapabilityDenied` (rejected); exactly one denial row in the audit table with the right plugin and capability (audited); the harness exit code; and five malformed manifests (missing `name`, bad semver version, unknown capability, extra top-level property, `network` without `network:fetch`) all rejected by the schema. Metric ids are in `thresholds.json` section `01`.
4. Write `README.md`, `results.json`, `VERDICT.md`.

Negative control (a test file, not part of the verdict): remove the capability check from the facade in a copy and show the audit test fails.

## Spike 18: loopback transport

Hypothesis: the SDK can be async-only and serializable, so a core-plugin-style contract suite passes unchanged when every call, result and error is forced through a structured-clone round trip that rejects functions and non-plain objects.

Method (folder `spike-18-loopback/`):

1. `core-stand-in/` is a catalog-like plugin ("notes") with at least 15 suite cases written once against an abstract `sdk`: own-table insert, get, list with a filter, update, delete, a scope-injection check (the plugin never passes a tenant id and still reads only its own rows), settings read, number series allocation, event emit and subscribe, a job registered by handler name (the plugin exports named handlers and the host invokes them by name; this is the redesign of any callback API), a logger call, error propagation (a not-found error reaches the plugin as a plain `{code, message}` error object), and a pagination cursor round trip.
2. Two transports implement the same async interface: `direct` passes JavaScript values untouched; `loopback` runs `assertPlain` on every argument, then `structuredClone`, then the host call, then `assertPlain` and `structuredClone` on the result, and converts thrown errors to plain `{code, message, details}` objects. `assertPlain` accepts only `null`, booleans, finite numbers, strings, arrays of plain values, and objects whose prototype is `Object.prototype` or `null` and whose values are plain with no accessor properties. It rejects functions, class instances, `Date`, `Map`, `Set`, typed arrays and `Buffer`, `bigint`, `symbol`, `undefined` values, `Promise`, `Error` instances, and circular references. Money amounts cross as strings.
3. `run.mjs` runs the suite against both transports and compares results case by case (deep equality), then runs at least 10 adversarial calls (one per rejected kind above) and counts how many are rejected. Metrics: loopback suite pass ratio, rejection ratio, direct-versus-loopback differences, counts of suite and rejection cases, and `s18.callback_apis_redesigned` (how many SDK methods originally took a callback and became handler-name registrations).
4. In `VERDICT.md` under Notes, list every place the plain-data rule forced an SDK change (callbacks, streams, dates, binary), one line each, because the SDK v0 plan imports this list.

## Spike 17: slot reality check

Hypothesis: a payment plugin of Stripe-like shape (requires-action redirects, asynchronous capture, webhooks arriving before the browser returns, partial refunds, disputes) can be written using only the SDK documentation, with zero private database paths, and the list of SDK changes it forces is the main output.

Method (folder `spike-17-slot-reality/`), strictly in this order:

1. Write `SDK-DOCS.md` (two pages at most) from `lib-sdk` and `core-stand-in`: only the public facade surface a plugin author may use, the manifest fields, the handler-name model, the plain-data rule, plus a description of the payment slot contract as the documents define it: `IPaymentProvider`, slot mode multi, a manual built-in default. Do not describe anything the real facade does not offer.
2. Write `FAKEPAY-API.md` and `fake-pay/server.mjs`, a small Stripe-style HTTP server (Node `http`, no framework): create payment intent with an `Idempotency-Key` header and `capture_method` of `automatic` or `manual`; confirm (token `tok_ok` succeeds, `tok_decline` declines, `tok_3ds` returns `requires_action` with a redirect URL); complete action (stands in for the browser return); capture; cancel; refund (partial amounts, cumulative cap); signed webhook delivery (`fakepay-signature: t=<unix>,v1=<hex hmac sha256 of "t.body">`, secret passed in at start) of `intent.succeeded`, `intent.requires_action`, `charge.refunded`, `dispute.created`, with options to deliver the webhook before the browser return and to duplicate it.
3. In `plugin-fake-pay/`, write the plugin using only `SDK-DOCS.md` and `FAKEPAY-API.md` (do not open facade or loader source; if something is missing in the docs, that is a finding, not something to look up). It implements the payment contract: create session, authorize (returning `requires_action` when needed), capture, void, partial refund, webhook handler with signature verification and de-duplication by event id, status lookup.
4. Every time the docs lacked something or were wrong, add a row to `forced-changes.md` with columns: id, area, what was missing or ambiguous, what the plugin needed, proposed SDK v0 change, severity (`blocks` or `friction`). A plugin that needed nothing is suspicious: say so explicitly with evidence.
5. `scenarios.test.mjs` runs at least nine scenarios through the loopback transport against the fake provider: automatic capture success, manual capture later, 3-D Secure requires-action then completion, declined card, webhook before browser return, duplicate webhook, two partial refunds up to the cap, over-refund rejected, dispute event recorded.
6. `scan-imports.mjs` statically scans `plugin-fake-pay/` and fails on any import other than the SDK entry point, any use of `node:sqlite`, `pg`, `node:fs`, `node:child_process`, `process.env`, or any raw SQL string. Metrics: `s17.private_db_access_paths` (violations found), `s17.plugin_imports_only_sdk`, `s17.scenario_pass_ratio`, `s17.scenarios_total`, `s17.forced_changes_documented` (the file exists, has the columns, and every row is complete), `s17.forced_changes_count`.

## Probe a: openapi-typescript under a TypeScript 6 alias

Hypothesis: openapi-typescript 7.13.0 (needs the TypeScript compiler API) runs when the generator package directory pins `typescript` to the TypeScript 6 alias `@typescript/typescript6@6.0.2`, while the repository default `tsc` is TypeScript 7.0.2, and the generated types type-check under TypeScript 7.

Method (folder `probe-a-ts6-alias/`): root `package.json` pins `typescript` 7.0.2; `generator/package.json` pins `openapi-typescript` 7.13.0 and `typescript` as the npm alias to `@typescript/typescript6@6.0.2`. Write a small OpenAPI 3.1 document (`openapi.json`: three paths, schemas with `type: ["string","null"]`, a money amount as a string-encoded integer, a `oneOf`). Generate types from the `generator/` directory, type-check a `usage.ts` (strict, `erasableSyntaxOnly`, `verbatimModuleSyntax`) with the root TypeScript 7, and confirm `tsc --version` at the root reports 7. Then try an OpenAPI 3.2 document (`openapi: 3.2.0`) and record the result string. If the separate-directory layout fails, try an npm `overrides` layout and record which one worked in `pa.working_layout`.

## Probe b: Rolldown reproducibility

Hypothesis: Rolldown 1.3.4 produces byte-identical single-file ESM output from the same source across clean rebuilds, including a different absolute checkout path.

Method (folder `probe-b-rolldown/`): a sample plugin with six small TypeScript source files and one vendored local module, built to a single minified `index.mjs` with source maps off. Do three clean rebuilds: in directory A; in a fresh copy at a different, longer absolute path; and in directory A again after deleting `node_modules` and reinstalling with `npm ci --ignore-scripts`, with `TZ` and `LC_ALL` changed and file modification times reset. Compare SHA-256 of the output. Also record, informationally, the same comparison with source maps on. Metrics: `pb.rebuild_hash_identical`, `pb.clean_rebuilds`, `pb.different_absolute_path_included`, `pb.differing_bytes`.

## Probe c: crypto.argon2 on Bun

Hypothesis: Bun 1.4.x exposes `crypto.argon2` or `argon2Sync` through `node:crypto` and returns the correct tag for the RFC 9106 Argon2id test vector; Node does too.

Method (folder `probe-c-bun-argon2/`): fetch the RFC 9106 text (`https://www.rfc-editor.org/rfc/rfc9106.txt`) and copy the Argon2id test vector of its test-vector section into `vector.json` (as described there: password of 32 bytes `0x01`, salt of 16 bytes `0x02`, secret of 8 bytes `0x03`, associated data of 12 bytes `0x04`, parallelism 4, tag length 32, memory 32 KiB, passes 3; if the RFC text differs from this description, the RFC wins). A script runs `argon2Sync('argon2id', ...)` under Node and compares with the vector (`pc.node_vector_match`). For Bun: download the pinned release zip (`bun-linux-x64.zip` or the arm64 equivalent for version 1.4.5) and the `SHASUMS256.txt` from the same release page into a new, empty temporary directory, verify the checksum with `sha256sum -c`, unzip into `$LAB/.local/bun/`, and run the same script with that binary. If Bun cannot be downloaded or verified, record `not_run` with the reason; never mark the Bun checks as passed. Record the Bun version in `pc.bun_version`.
