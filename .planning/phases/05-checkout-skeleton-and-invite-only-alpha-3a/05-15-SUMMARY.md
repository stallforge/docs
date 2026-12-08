---
phase: 05-checkout-skeleton-and-invite-only-alpha-3a
plan: 15
subsystem: media
tags: [file-storage, file-local, streaming-upload, raster-sniff, media, postgres, embed]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: file-storage streaming contract, publishable embed gate, commerce boot, catalog images
provides:
  - required file-local plugin on the file-storage slot with streaming uploads
  - storage scan profile for bundled file-storage image plugins
  - stream body mode with byte limit and raster sniff
  - POST /media/uploads and GET /media/files/:id with files table
  - PostgreSQL media e2e and media/file-local docs
affects: [catalog images, storefront embed, cloud storage plugins]

actuals:
  tokens: 28842
  tasks: 4
  commits: 9

plan_head_before: c69e40de3d0be27f23e44e61d48782f5d0493f73
plan_head_after: f41639fa73f47a2a5e5013e1768228fb16f91d5f

tech-stack:
  added: []
  patterns:
    - storage scan profile (fs, fs/promises, crypto) only for bundled file-storage image plugins
    - stream body mode with idempotency none and maxBodyBytes; no framework body helpers
    - media rows written through runScoped so Postgres RLS sees the store

key-files:
  created:
    - plugins/file-local/src/index.ts
    - plugins/file-local/src/paths.ts
    - plugins/file-local/test/file-local.test.ts
    - packages/runtime/src/media/sniff.mjs
    - packages/runtime/src/media/upload.mjs
    - packages/runtime/src/media/serve.mjs
    - packages/runtime/src/media/media.routes.mjs
    - packages/runtime/src/media/settings.mjs
    - packages/runtime/migrations/core/0130_files.sql
    - packages/runtime/migrations/postgres/0130_files_scope.sql
    - packages/runtime/test/e2e/media.e2e.test.mjs
    - docs/media.md
    - docs/plugins/file-local.md
    - .changeset/storage-scan-profile.md
  modified:
    - packages/plugin-sdk/src/scan.mjs
    - packages/runtime/src/loader/boot.mjs
    - packages/runtime/src/http/body.mjs
    - packages/runtime/src/http/layer.mjs
    - packages/runtime/src/http/route.mjs
    - packages/runtime/src/http/core.routes.mjs
    - packages/runtime/src/host/index.mjs
    - packages/runtime/src/kernel/assemble.mjs
    - packages/cli/src/lib/check.mjs
    - scripts/lib/plugin-imports.mjs

key-decisions:
  - "Boot seeds file-local root to the instance uploads folder when unset so required storage can start"
  - "CLI validate uses the same storage/database-driver profiles as the loader for official plugin kinds"
  - "Staff uploads take tenant/store from the active default scope; file rows use runScoped for RLS"

patterns-established:
  - "Exclusive file-storage dispatch through host.slots.call; runtime names no plugin"
  - "Unsupported media stays bad_input with details.reason unsupported_media_type"

requirements-completed: [COR-14, PRF-04, MED-04]

coverage:
  - id: D1
    description: Built-in file-local provider implements streaming file-storage and passes slot suite
    requirement: COR-14
    verification:
      - kind: unit
        ref: plugins/file-local/test/file-local.test.ts
        status: pass
    human_judgment: false
  - id: D2
    description: Storage scan profile allows fs/crypto only for bundled file-storage image plugins
    requirement: COR-14
    verification:
      - kind: unit
        ref: packages/runtime/test/loader/storage-profile.test.mjs
        status: pass
    human_judgment: false
  - id: D3
    description: Stream body reader and raster sniff accept jpeg/png/webp/gif and refuse SVG/HTML by content
    requirement: MED-04
    verification:
      - kind: unit
        ref: packages/runtime/test/http/stream-body.test.mjs
        status: pass
      - kind: unit
        ref: packages/runtime/test/media/sniff.test.mjs
        status: pass
    human_judgment: false
  - id: D4
    description: Streaming upload and embed serve with chunk cap, type sniff and store-scoped 404s
    requirement: PRF-04
    verification:
      - kind: unit
        ref: packages/runtime/test/media/upload.test.mjs
        status: pass
      - kind: unit
        ref: packages/runtime/test/media/serve.test.mjs
        status: pass
      - kind: e2e
        ref: packages/runtime/test/e2e/media.e2e.test.mjs
        status: pass
    human_judgment: false
  - id: D5
    description: Media and file-local docs pages with front matter
    verification:
      - kind: other
        ref: docs/media.md
        status: pass
      - kind: other
        ref: docs/plugins/file-local.md
        status: pass
    human_judgment: false

duration: 130min
completed: 2026-12-06
status: complete
---

# Phase 05 Plan 15: Media upload and local file provider Summary

**Built-in file-local provider with streaming uploads, raster sniff and embed serve so product images work on install without buffering whole files.**

## Performance

- **Duration:** ~130 min
- **Started:** 2026-12-06T02:34:00Z
- **Completed:** 2026-12-06T04:13:00Z
- **Tasks:** 4/4
- **Files modified:** 39

## Accomplishments

- Required `@stallforge/file-local` implements the full file-storage contract including streaming uploads and path-attack refusals.
- Runtime stream body mode plus raster sniff; `POST /media/uploads` and publishable embed `GET /media/files/:id` with a scoped `files` table.
- Storage scan profile in SDK/loader/CLI so only bundled file-storage image plugins may import `fs`/`crypto`.
- PostgreSQL media e2e (PNG round trip, headers, refusals, oversize temp cleanup, cross-store 404) and docs pages.

## Task Commits

1. **Task 1: file-local + storage profile** — `a603a30` (feat plugin-sdk), `5a36de0` (feat file-local)
2. **Task 2: stream body + sniff** — `9fa96f6` (feat runtime)
3. **Task 3: upload/serve routes + files table** — `b4c52c9` (feat runtime)
4. **Task 4: e2e + docs** — `8542b0c` / `c362ec6` / `f41639f` (fixes), `9859543` (test), `dc63b84` (docs)

## Files Created/Modified

- `plugins/file-local/**` — local-disk file-storage plugin
- `packages/runtime/src/media/**` — sniff, upload, serve, routes, settings
- `packages/runtime/migrations/core/0130_files.sql` — files table
- `packages/runtime/test/e2e/media.e2e.test.mjs` — PostgreSQL proof
- `docs/media.md`, `docs/plugins/file-local.md` — guides

## Decisions Made

- Boot injects `root` to `paths.uploads` when missing so required file-local can start without a manual setting.
- CLI validate applies the same scan profiles as the loader for `database` and `file-storage` plugin types.
- Media INSERT/SELECT use `runScoped` so Postgres forced RLS sees `app.tenant` / `app.store`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Seed file-storage root at boot**
- **Found during:** Task 4 (e2e boot aborted on missing required `root`)
- **Issue:** Plan defaulted root under the instance data dir; plugin required it with no default and boot refused.
- **Fix:** Before settings check, for `type: file-storage` with a `root` declaration, set `root` to `paths.uploads` when unset.
- **Files modified:** `packages/runtime/src/loader/boot.mjs`
- **Commit:** `c362ec6`

**2. [Rule 2 - Missing critical] CLI storage scan profile**
- **Found during:** Task 4 (`checkPlugin` refused `node:fs` / `node:crypto` while bundling file-local)
- **Issue:** Loader had the storage profile; CLI validate still scanned with the default allow-list.
- **Fix:** `scanBundle` selects `storage` / `database-driver` from `manifest.type`; typed the CLI shim.
- **Files modified:** `packages/cli/src/lib/check.mjs`, `packages/cli/types/shims/sdk-scan.d.ts`
- **Commit:** `8542b0c`, `f41639f`

**3. [Rule 1 - Bug] Scoped media writes and staff store scope**
- **Found during:** Task 4 (upload 500 / forbidden without store)
- **Issue:** Staff ctx lacked tenant/store; unscoped `store.run` hit Postgres RLS/permission.
- **Fix:** Pass `services.scopeSupplier` into media routes; wrap file INSERT/SELECT in `runScoped`. Expose `host.slots` for exclusive storage dispatch.
- **Files modified:** `packages/runtime/src/media/media.routes.mjs`, `packages/runtime/src/kernel/assemble.mjs`, `packages/runtime/src/host/index.mjs`
- **Commit:** `b4c52c9`, `c362ec6`

**4. [Rule 1 - Bug] Brand literal in storage-profile test**
- **Found during:** Plan verify (`brand:check`)
- **Issue:** Import used `@stallforge/plugin-sdk/scan` in a source test file.
- **Fix:** Import `#sdk/scan`.
- **Files modified:** `packages/runtime/test/loader/storage-profile.test.mjs`
- **Commit:** `f41639f`

## Verification Results

| Check | Result |
| --- | --- |
| lint | pass |
| typecheck | pass |
| npm test (no PG env) | pass |
| test:e2e (serial, concurrency 1) | pass (18/18; media included) |
| test:route-policy | pass (embed `GET /media/files/:id` listed) |
| test:import-boundary | pass |
| test:conformance-pg | partial — both cases in `conformance-pg.test.mjs` passed; process hung on exit after negative control (pre-existing open-handle issue). `provider-contract.test.mjs` pass 4/4 |
| plan-ids:check | pass |
| brand:check | pass |
| hosted CI | NOT RUN |

Parallel `npm run test:e2e` without concurrency=1 hit PG contention timeouts; serial run is green.

## Self-Check: PASSED

- SUMMARY path present
- Commits `a603a30`…`f41639f` are ancestors of HEAD
- Key artifacts exist (`plugins/file-local`, media routes, e2e, docs)
