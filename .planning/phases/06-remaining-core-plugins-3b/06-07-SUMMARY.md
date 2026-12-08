---
phase: 06-remaining-core-plugins-3b
plan: 07
subsystem: media
tags: [media, file-storage, signed-urls, hmac, variants, media-transform, plugins]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: file-local provider and workspace lockfile patterns from prior plans
provides:
  - Optional media plugin with private managed uploads through file-storage
  - HMAC signed expiring content links and JSON base64 content chunks
  - Asset CRUD, file_meta for core file ids, and media-transform variants
  - Guard test that keeps image libraries out of core packages
affects: [storefront-starter, admin, media-transform providers]

actuals:
  tokens: 22504
  tasks: 3
  commits: 4

plan_head_before: 84e0cfa0bb9586cbc15d84361e33f3f960329bb5
plan_head_after: 33f88fbbfa0c952806979af1604214a85d91a089

tech-stack:
  added: []
  patterns:
    - Plugin-owned managed assets beside core /media routes
    - Secret setting named into crypto.hmac without reading the value
    - Publishable content answers as JSON base64 chunks until the loader can stream

key-files:
  created:
    - stallforge-monorepo/plugins/media/plugin.json
    - stallforge-monorepo/plugins/media/src/uploads.ts
    - stallforge-monorepo/plugins/media/src/content.ts
    - stallforge-monorepo/plugins/media/src/signing.ts
    - stallforge-monorepo/plugins/media/src/assets.ts
    - stallforge-monorepo/plugins/media/test/uploads.test.ts
    - stallforge-monorepo/plugins/media/test/content.test.ts
    - stallforge-monorepo/plugins/media/test/variants.test.ts
    - stallforge-monorepo/plugins/media/test/no-image-library.test.ts
    - stallforge-monorepo/docs/plugins/media.md
  modified:
    - stallforge-monorepo/packages/runtime/tools/check-boundaries.mjs
    - stallforge-monorepo/docs/media.md
    - stallforge-monorepo/docs/index.md
    - stallforge-monorepo/package-lock.json

key-decisions:
  - "Plugin owns managed assets and file_meta; core files schema unchanged"
  - "GET /content/:id returns base64 JSON chunks of at most 262144 bytes"
  - "Private separation is by flag, not storage path"
  - "Publishable content route declares content-fields.json because the manifest requires public_fields"
  - "Import-boundary checker matches quoted plugin names and /plugins/<name>, not /media/ feature paths"

patterns-established:
  - "Load file-local in plugin tests with scanProfile storage"
  - "Mint private links with crypto.hmac({ secret: setting name }) and verify with crypto.compare"

requirements-completed: [SEC-10, MED-01, MED-02, MED-03, MED-05]

coverage:
  - id: D1
    description: Private managed upload through file-storage with signed content read-back
    requirement: MED-05
    verification:
      - kind: unit
        ref: plugins/media/test/uploads.test.ts#private upload completes, signed link returns the same bytes
        status: pass
      - kind: unit
        ref: plugins/media/test/content.test.ts#private asset rejects missing, malformed, expired, flipped and cross-asset signatures
        status: pass
    human_judgment: false
  - id: D2
    description: Type and size validation on managed uploads, SVG refused, no client type keys
    requirement: SEC-10
    verification:
      - kind: unit
        ref: plugins/media/test/uploads.test.ts#SVG is refused even when allowed_types lists image/svg+xml
        status: pass
      - kind: unit
        ref: plugins/media/test/uploads.test.ts#chunk over max_bytes aborts and further chunks conflict
        status: pass
    human_judgment: false
  - id: D3
    description: Asset metadata and file_meta for core file ids without exposing storage_path
    requirement: MED-01
    verification:
      - kind: unit
        ref: plugins/media/test/uploads.test.ts#GET /assets lists managed assets without storage_path
        status: pass
      - kind: unit
        ref: plugins/media/test/uploads.test.ts#PUT /files/:file_id/meta upserts one row per file id
        status: pass
    human_judgment: false
  - id: D4
    description: Image variants through media-transform with skip reasons
    requirement: MED-02
    verification:
      - kind: unit
        ref: plugins/media/test/variants.test.ts#POST /assets/:id/variants writes one row per configured width
        status: pass
      - kind: unit
        ref: plugins/media/test/variants.test.ts#without a media-transform provider the route skips cleanly
        status: pass
    human_judgment: false
  - id: D5
    description: Guard that keeps image processing libraries out of core packages
    requirement: MED-03
    verification:
      - kind: unit
        ref: plugins/media/test/no-image-library.test.ts#core packages and the media plugin list no image processing libraries
        status: pass
    human_judgment: false

duration: 23min
completed: 2026-12-08
status: complete
---

# Phase 06 Plan 07: Media Plugin Summary

**Optional media plugin with private file-storage uploads, HMAC signed content links, asset metadata, media-transform variants, and an image-library guard**

## Performance

- **Duration:** 23 min
- **Started:** 2026-12-07T23:04:08Z
- **Completed:** 2026-12-07T23:27:52Z
- **Tasks:** 3
- **Files modified:** 24

## Accomplishments

- Managed private uploads store every chunk through the file-storage slot; type comes from sniffed bytes; paths never leave the plugin
- Private assets open only with a valid HMAC signature over `assetId:expires` using secret setting `signing_key`
- Asset list/get/update/delete and `file_meta` for core file ids; variants via `media-transform` with skip reasons `no_media_transform_provider` and `too_large`
- Docs for the plugin plus a short pointer from core media; `npm run ci:local` passed (13/13)

## Task Commits

Each task was committed atomically:

1. **Task 1: One private upload end to end** - `ef2e71d` (feat)
2. **Task 2: Asset records and file metadata (RED)** - `4b1c164` (test)
3. **Task 2: Asset records and file metadata (GREEN)** - `916c6e6` (feat)
4. **Task 3: Variants, guard, docs** - `33f88fb` (feat)

**Plan metadata:** skipped (commit_docs disabled)

## Files Created/Modified

- `plugins/media/**` - New workspace plugin package, routes, tests
- `packages/runtime/tools/check-boundaries.mjs` - Avoid false positives on core `/media/` paths
- `docs/plugins/media.md`, `docs/media.md`, `docs/index.md` - Plugin docs and index link
- `package-lock.json` - Workspace entry only

## Decisions Made

- Followed owner YOLO defaults: plugin-owned assets/`file_meta`, JSON content chunks, private-by-flag, `/plugins/media/content/...` links, no metadata-stripping claim, 700000 transform limit, `required: false`, `assets:read`/`assets:write`, unsupported type as `bad_input` + `unsupported_media_type`
- Added `content-fields.json` on the embed content route because the manifest schema requires `public_fields` on every publishable route

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Publishable content route needed public_fields**
- **Found during:** Task 1
- **Issue:** Manifest validation requires `public_fields` on publishable routes; the plan said the embed route had no field filter
- **Fix:** Added `content-fields.json` and referenced it from `GET /content/:id`
- **Files modified:** `plugins/media/content-fields.json`, `plugins/media/plugin.json`
- **Verification:** Plugin loads; content tests pass
- **Committed in:** `ef2e71d`

**2. [Rule 3 - Blocking] Import-boundary false positive on `/media/`**
- **Found during:** Task 1
- **Issue:** Creating `plugins/media` made core `/media/uploads` and `../media/media.routes.mjs` look like plugin-name literals
- **Fix:** Checker now matches quoted plugin names and `/plugins/<name>`, not generic path segments
- **Files modified:** `packages/runtime/tools/check-boundaries.mjs`
- **Verification:** `npm run test:import-boundary` exits 0
- **Committed in:** `ef2e71d`

**3. [Rule 3 - Blocking] file-local load needs storage scan profile**
- **Found during:** Task 1
- **Issue:** Testkit load of file-local failed the default bundle scan (`node:fs`, `node:crypto`)
- **Fix:** Test host loads file-local with `scanProfile: 'storage'` via `loadPlugin`
- **Files modified:** `plugins/media/test/support/host.ts`
- **Verification:** Upload and content tests pass against real file-local
- **Committed in:** `ef2e71d`

---

**Total deviations:** 3 auto-fixed (3 blocking)
**Impact on plan:** Required for load, CI boundary, and schema validity; no scope creep

## Issues Encountered

None beyond the auto-fixed blockers above.

## User Setup Required

None - no external service configuration required. Operators set plugin secret `signing_key` before minting private links.

## Next Phase Readiness

- Media plugin 0.1.0 is ready for installs that need private files or variants
- A media-transform provider plugin is still needed for real image resizing; without it variants skip cleanly

## Self-Check: PASSED

- FOUND: `plugins/media/plugin.json`
- FOUND: `plugins/media/src/uploads.ts`
- FOUND: `plugins/media/src/content.ts`
- FOUND: `plugins/media/src/signing.ts`
- FOUND: `plugins/media/test/content.test.ts`
- FOUND: `plugins/media/test/no-image-library.test.ts`
- FOUND: `docs/plugins/media.md`
- FOUND: commits `ef2e71d`, `4b1c164`, `916c6e6`, `33f88fb` ancestors of HEAD

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-08*
