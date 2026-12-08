---
phase: 06-remaining-core-plugins-3b
plan: 05
subsystem: plugins-i18n-currency
tags: [exchange-rate, translations, locale-chain, vary, pricing-guard, decimal-rates]

requires:
  - phase: 06-remaining-core-plugins-3b
    provides: Vary header merge on publishable routes so Accept-Language survives Origin
provides:
  - exchange-rate-manual plugin filling the exclusive exchange-rate slot with dated decimal rates
  - translations plugin with admin CRUD, locale fallback chain, and Vary Accept-Language
  - regression that a stored rate does not invent a missing variant price
affects: [checkout, storefront, pricing, docs]

actuals:
  tokens: 16012
  tasks: 3
  commits: 3
  plan_head_before: b70a788ca13a467a44415ef09df9e2b7135c6efa
  plan_head_after: b04322e7151cb6da8e7311399978632598e00e06

tech-stack:
  added: []
  patterns:
    - dated UTC calendar-day rates with exact-day lookup when date is set
    - locale chain requested → language → store default → default language → en, field by field
    - route answer headers.vary for Accept-Language without declaring cache

key-files:
  created:
    - stallforge-monorepo/plugins/exchange-rate-manual/plugin.json
    - stallforge-monorepo/plugins/exchange-rate-manual/src/index.ts
    - stallforge-monorepo/plugins/exchange-rate-manual/test/exchange-rate-manual.test.ts
    - stallforge-monorepo/plugins/exchange-rate-manual/test/no-implicit-conversion.test.ts
    - stallforge-monorepo/plugins/translations/plugin.json
    - stallforge-monorepo/plugins/translations/src/index.ts
    - stallforge-monorepo/plugins/translations/src/chain.ts
    - stallforge-monorepo/plugins/translations/public-fields.json
    - stallforge-monorepo/plugins/translations/test/translations.test.ts
    - stallforge-monorepo/plugins/translations/test/chain.test.ts
    - stallforge-monorepo/docs/plugins/exchange-rate-manual.md
    - stallforge-monorepo/docs/plugins/translations.md
  modified:
    - stallforge-monorepo/package-lock.json
    - stallforge-monorepo/docs/index.md
    - stallforge-monorepo/plugins/exchange-rate-manual/README.md
    - stallforge-monorepo/plugins/translations/README.md

key-decisions:
  - "No new checkout currency guard; pricing.priceLines not_found plus regression test covers CUR-02"
  - "Both plugins required: true"
  - "Dated getRate uses exact calendar-day match; undated uses latest as_of on or before today UTC"
  - "Locale chain includes language steps for requested and store default before en"
  - "Orphan translations remain until an operator deletes them"

patterns-established:
  - "Slot-filling leaf plugins use knownCurrency only on writes; reads shape AAA/BBB as not_found"
  - "Publishable translation reads declare no cache and set Vary Accept-Language in the handler answer"

requirements-completed: [COR-18, CDM-12, CUR-01, CUR-02]

coverage:
  - id: D1
    description: exchange-rate-manual fills the exclusive exchange-rate slot with getRate and listRates
    requirement: CUR-01
    verification:
      - kind: unit
        ref: plugins/exchange-rate-manual/test/exchange-rate-manual.test.ts#the exchange-rate slot suite passes against this plugin
        status: pass
    human_judgment: false
  - id: D2
    description: Dated rate reads (latest on or before today, exact day, scheduled rates, no inverse)
    requirement: CUR-01
    verification:
      - kind: unit
        ref: plugins/exchange-rate-manual/test/exchange-rate-manual.test.ts#a rate dated tomorrow is not returned by getRate or listRates
        status: pass
    human_judgment: false
  - id: D3
    description: translations store route resolves per field through the locale chain with Vary Accept-Language
    requirement: COR-18
    verification:
      - kind: unit
        ref: plugins/translations/test/translations.test.ts#store route resolves per field, carries vary Accept-Language
        status: pass
    human_judgment: false
  - id: D4
    description: Stored exchange rate does not invent a missing currency price
    requirement: CUR-02
    verification:
      - kind: unit
        ref: plugins/exchange-rate-manual/test/no-implicit-conversion.test.ts#a stored exchange rate does not make pricing invent a missing currency price
        status: pass
    human_judgment: false

duration: 23min
completed: 2026-12-07
status: complete
---

# Phase 6 Plan 05: Translations and manual exchange rates Summary

**Two required core plugins: a dated manual exchange-rate table behind the exclusive slot, and entity/locale/field translations with a locale fallback chain and Vary Accept-Language.**

## Performance

- **Duration:** 23 min
- **Started:** 2026-12-07T20:01:56Z
- **Completed:** 2026-12-07T20:25:44Z
- **Tasks:** 3/3
- **Files modified:** 20

## Accomplishments

- `exchange-rate-manual` fills the exclusive `exchange-rate` slot; slot suite passes; put/list/delete admin routes audited
- `translations` resolves store content field-by-field through requested → language → `default_locale` → its language → `en`, with `Vary: Accept-Language` and no cache
- Regression proves a stored USD→EUR rate leaves `pricing.priceLines` failing `not_found` for EUR when only a USD price exists

## Task Commits

1. **Task 1: exchange-rate-manual end to end** - `0239367` (feat)
2. **Task 2: translations plugin** - `5c0e88c` (feat)
3. **Task 3: admin routes, regression, docs** - `b04322e` (feat)

**Plan metadata:** skipped (`commit_docs: false`)

## Files Created/Modified

- `plugins/exchange-rate-manual/*` - dated rate table, slot handlers, admin routes, regression test
- `plugins/translations/*` - translation table, locale chain, admin and store routes
- `docs/plugins/exchange-rate-manual.md`, `docs/plugins/translations.md`, `docs/index.md` - docs and index links
- `package-lock.json` - workspace entries only for the two new packages

## Decisions Made

Followed the six owner answers recorded for this plan: no new checkout currency guard; both plugins required; exact-day dated lookups; UTC day boundary; five-step locale chain; orphan translations left until deleted.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Typed list `where` as `Record<string, string>`**
- **Found during:** Task 2 (typecheck)
- **Issue:** `Record<string, Plain>` is not assignable to the SDK `Filter` map for `data.list`
- **Fix:** Use `Record<string, string>` for admin list filters (same pattern as notification-templates)
- **Files modified:** `plugins/translations/src/index.ts` (and the same shape for exchange-rate list in Task 3)
- **Verification:** `npm run typecheck -w @stallforge/translations` exits 0
- **Committed in:** `5c0e88c` / `b04322e`

---

**Total deviations:** 1 auto-fixed (blocking type)
**Impact on plan:** No behavior change; required for typecheck.

## Issues Encountered

None beyond the type fix above.

## Verification Results

| Check | Result |
|-------|--------|
| `npm test -w @stallforge/exchange-rate-manual` | pass (12 tests) |
| `npm test -w @stallforge/translations` | pass (11 tests) |
| `npm run typecheck` (both workspaces) | pass |
| `npm run lint` | pass |
| `npm run test:route-policy` | pass |
| `npm run test:import-boundary` | pass |
| `npm run plan-ids:check` | pass |
| `npm run brand:check` | pass |
| `npm run docs:check` | pass |
| `npm run ci:local` | pass (13/13, not-run=0) |

## Self-Check: PASSED

- `plugins/exchange-rate-manual/src/index.ts` FOUND
- `plugins/translations/src/chain.ts` FOUND
- `docs/plugins/translations.md` FOUND
- commits `0239367`, `5c0e88c`, `b04322e` are ancestors of HEAD

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

Both plugins are ready for required-plugin boot and storefront/admin consumers. No database-postgres bundle hash change (no image plugin rebuild).

---
*Phase: 06-remaining-core-plugins-3b*
*Completed: 2026-12-07*
