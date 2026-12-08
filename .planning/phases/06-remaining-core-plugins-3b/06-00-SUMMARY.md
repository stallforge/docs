---
phase: 06-remaining-core-plugins-3b
plan: 00
subsystem: commerce-plugins
tags: [cart, promotions, catalog, discounts, dst, concurrency, housekeeping]
provides:
  - Cart rule-based adjustments evaluated on every snapshot, reducing the taxable base pre-tax (largest-remainder line shares; inclusive-tax split)
  - Cart discount_total and adjustments[] {kind,label,amount} in the storefront view; discount_code passed to orders only
  - Cart services authorize_cart and merge_cart (guest-to-customer merge, idempotent via merged_into, quantity cap, 100-line cap, currency conflict)
  - Cart last_touched_at plus housekeeping.run pruning of anonymous carts older than anonymous_cart_days (default 30)
  - Catalog match_products service (direct product/category/collection membership)
  - New @stallforge/promotions plugin (percentage, fixed, free_shipping codes; targets; UTC windows from local time with DST rules; usage_limit and max_per_customer that hold under concurrency; staff CRUD and storefront apply/remove)
affects: [cart, orders, shipping-manual, catalog, promotions, customer-accounts, housekeeping]
actuals:
  tasks: 3
  commits: 4
tech-stack:
  added: []
  patterns:
    - "One-code-per-cart claim as a single all-or-nothing batch: release previous claim + restore its use, insert new claim, decrement uses with gt-0 guard"
    - "Per-customer limit as numbered slots under unique (code_id, customer_id, slot)"
    - "Promotion windows stored as UTC instants resolved once at save time from wall-clock text in the time_zone setting"
key-files:
  created:
    - stallforge-monorepo/plugins/cart/src/discounts.ts
    - stallforge-monorepo/plugins/cart/test/discounts.test.ts
    - stallforge-monorepo/plugins/cart/test/services.test.ts
    - stallforge-monorepo/plugins/cart/test/housekeeping.test.ts
    - stallforge-monorepo/plugins/cart/test/support/commerce.ts
    - stallforge-monorepo/plugins/catalog/src/membership.ts
    - stallforge-monorepo/plugins/catalog/test/membership.test.ts
    - stallforge-monorepo/plugins/promotions/ (manifest, src/window.ts, src/apply.ts, src/admin.ts, src/index.ts, tests)
    - stallforge-monorepo/docs/plugins/promotions.md
  modified:
    - stallforge-monorepo/plugins/cart/src/index.ts
    - stallforge-monorepo/plugins/cart/plugin.json (0.2.0)
    - stallforge-monorepo/plugins/catalog/plugin.json (0.1.1)
    - stallforge-monorepo/plugins/orders/plugin.json and plugins/shipping-manual/plugin.json (cart range ^0.2.0)
    - stallforge-monorepo/docs/plugins/cart.md, docs/plugins/catalog.md, docs/index.md, docs/api.md
    - stallforge-monorepo/package-lock.json
key-decisions:
  - "Concurrency races at 20-way and 10-way run against the reference data store with stub cart and catalog services, because the testkit's global nested-call depth limit of 8 caps concurrent cart-calling applies at about 4"
  - "Promotions tests import #contracts/* (dev-only @stallforge/contracts dependency, same as orders); plugin src still imports only the SDK"
duration: 47min
completed: 2026-12-07
status: complete
---

# Plan 06-00: Cart Discounts, Merge and Pruning, Catalog Membership, Promotions Summary

**Cart now evaluates rule-based discounts before tax on every snapshot, merges guest carts and prunes stale anonymous carts; a new promotions plugin applies discount codes as cart rules with DST-safe windows and usage caps that hold under concurrency.**

## Performance
- **Duration:** about 47 min in the resumed session (09:43Z to 10:31Z), plus a full `ci:local` run of about 18 min
- **Tasks:** 3 of 3
- **Files modified:** 39 (3,774 insertions, 40 deletions)

## Accomplishments
- Cart rule adjustments (`percentage` in bps, `fixed`, `free_shipping`) with optional `product_ids`, `min_subtotal` and `valid_until`; the discount lowers what the tax slot sees, with largest-remainder shares and an inclusive-tax split
- Storefront cart view gains `discount_total` and `adjustments[]`; `discount_code` goes to orders only
- Cart `authorize_cart` and `merge_cart` services; `last_touched_at` on every cart write; `housekeeping.run` subscriber pruning anonymous carts with cursor paging and versioned deletes
- Catalog `match_products` service for direct membership
- Promotions plugin with staff CRUD (`/codes`), storefront `POST`/`DELETE /store/carts/:id/promotion`, and `apply_code` / `remove_code` services

## Task Commits
1. **Task 1: cart rule-based discounts** - `e3b3793` (also carries the orders and shipping-manual cart range bump)
2. **Task 2: catalog membership + cart services and pruning** - `b0a01b2` (catalog), `38732a9` (cart)
3. **Task 3: promotions plugin** - `98fabde`

All four commits are SSH-signed (good signature verified), DCO signed off, passed the commit hooks (Biome, commitlint), and were pushed to `origin/active-dev`.

## Verification Results
| Check | Result |
| --- | --- |
| `npm test -w @stallforge/promotions` | 34 of 34 pass |
| `npm test -w @stallforge/cart` | 64 of 64 pass |
| `npm test -w @stallforge/catalog` | 17 of 17 pass |
| `npm test -w @stallforge/orders` | 221 of 221 pass |
| `npm test -w @stallforge/shipping-manual` | 14 of 14 pass |
| promotions typecheck, lint (zero warnings), plan-ids, brand | pass |
| `npm run test:import-boundary` | pass (boundary, dependency and plugin import checks) |
| `npm run docs:check` | pass |
| `npm run ci:local` | exit 0. PASS: actionlint, zizmor, biome, sweep:preflight, act:lint, act:typecheck, act:unit, act:contract, act:route-policy, act:import-boundary, act:conformance-sqlite, act:conformance-pg18, sweep:leak-check. No stage NOT RUN |
| Acceptance greps | `"capabilities"` once in promotions manifest; no `store_id`/`tenant_id`; promotions link once in docs/index.md |

## Decisions & Deviations
1. The orders and shipping-manual `cart` range edits (`^0.2.0`) landed in the Task 1 commit rather than with the later cart work, so each commit installs on its own.
2. Task 2 was split into two commits (catalog, then cart) for one logical change per commit.
3. The window and race tests were written alongside the implementation instead of being seen failing first.
4. **Race test strategy:** the testkit fake host has a single global nested-call depth counter (limit 8, not configurable), so more than about 4 concurrent applies that call cart fail with `unavailable`. The 20-way usage-limit race and the 10-way per-customer race run on the reference data store (`#contracts/src/data-api/reference-store.mjs`) with stub cart and catalog services; the testkit races were reduced to 4 concurrent applies. Promotions gained a dev-only `@stallforge/contracts` dependency (orders precedent); this is not a runtime dependency. Promotions `tsconfig.json` adds `allowJs` with `checkJs: false`, as orders does, to import the reference store.
5. The `storeCartView` fallback (snapshot failure) also returns `discount_total` and `adjustments` so the view keys stay stable.
6. A constraint comment mentioning `discount_code` was added in cart to keep it off the storefront view (also satisfies the plan grep).
7. `plugins/cart/README.md` is listed in the plan's files but no task asked for a change; it was left unchanged.
8. No changeset was added for cart 0.2.0, catalog 0.1.1 or promotions 0.1.0.
9. One edit to `apply.ts` used a python shell edit rather than the editor tools.

## Issues Encountered
- Testkit nested-call depth limit (see deviation 4).
- Typecheck fixes during Task 3: list input built as a typed `ListInput`, rule built as a `Record<string, Plain>`, and `allowJs` for the reference-store import.

## Known Risks
- `touchCart` uses `data.adjust`, which bumps the cart version; a concurrent versioned cart update can now hit `version_conflict` more often.
- `housekeeping.run` is not yet in the event catalog (subscriptions are not validated against it); the housekeeping plan owns adding it.
- A use is consumed at apply time, so abandoned carts hold uses until the code is removed or the cart is pruned (pruning deletes the cart rows but does not give back the promotion use).
- Promotions cannot read the store's own time zone; the `time_zone` setting must be set to match.

## Owner Items
- Accepted limitations recorded in the plan (direct membership only, customer-group targets refused, uses consumed at apply, plugin-level `time_zone` setting) are implemented as written.
- The customer-accounts plan must pass `guest_cart_token` to cart `merge_cart` for the guest-to-customer merge to run.

## Next Phase Readiness
Cart 0.2.0 (`authorize_cart`, `merge_cart`, rule adjustments, `housekeeping.run` subscriber), catalog `match_products`, and the promotions plugin are ready for the customer-accounts, housekeeping and storefront plans.
