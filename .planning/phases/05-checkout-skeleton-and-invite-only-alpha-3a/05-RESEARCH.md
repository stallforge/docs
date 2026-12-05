# Phase 5: Checkout skeleton and invite-only alpha (3a) - Research

**Researched:** 2026-12-06
**Domain:** Headless commerce core plugins on the Stallforge plugin SDK, PostgreSQL 18, a Razorpay reference payment plugin (test mode), alpha release and developer docs
**Confidence:** MEDIUM overall. In-repo facts are HIGH where cited with a quote. Razorpay facts are MEDIUM (official docs fetched; some pages returned 404 and are marked unverified). Owner decisions are open in the Open Questions section.

<user_constraints>
## User Constraints (from CONTEXT.md)

Copied from `.planning/phases/05-checkout-skeleton-and-invite-only-alpha-3a/05-CONTEXT.md` (D-18 and D-19 added by the owner after the first research pass; see the Owner decisions note under Summary).

### Locked Decisions

- **D-01:** The GitHub Actions runner is exhausted, so hosted CI cannot run. Every plan verifies with local commands only: `npm run ci:local` at the monorepo root as the done gate, plus the per-stage scripts (`npm run test:contract`, `test:route-policy`, `test:import-boundary`, `test:conformance-sqlite`, `test:conformance-pg`, `test:soak`, `test:e2e`) and `npm run lint`, `typecheck`, `test`. No plan task says "wait for a workflow run" or "CI is green on GitHub". `ci:local` exit 2 means a step was not run, and the plan summary says so; it never counts as a pass. Workflow files are still written and linted locally, but their hosted result is reported as not run. **Reversibility:** reversible.
- **D-02:** The hosted-only parts of the roadmap (npm OIDC trusted publishing from GitHub-hosted runners, success criterion 5) are built and reviewed locally but cannot be proven here. The phase gate passes with this gap listed as "built and linted locally, not run on a hosted runner" (owner decision, 2026-12-06). The owner runs the release workflow once when runner capacity returns; until then no package is published by this phase. **Reversibility:** costly: publishing to npm cannot be undone.
- **D-03:** Core commerce plugins are built on the same SDK as community plugins, in the monorepo under `plugins/` beside `database-postgres`, one folder per plugin (catalog, inventory, pricing, tax, shipping, cart, orders, payment-manual, and so on). Core code names no plugin and plugins import only the SDK (project rule). The exact folder and package names are Claude's discretion. **Reversibility:** costly: folder and package names are published scope names once released.
- **D-04:** The six alpha slots map to existing slot shapes in `packages/contracts/slot-shapes/`: database, payment, `fulfillment` (this is the shipping slot), tax, notification, `file-storage`. No new slot shape is created for shipping. Each slot gets a contract suite, and the payment suite includes scenarios taken from the real reference plugin (criterion 4). **Reversibility:** costly.
- **D-05:** The reference payment plugin is built from `templates/plugin-template` using `@stallforge/cli create`, as a plugin outside the core runtime image build, to prove the template works for a real provider. It lives in the monorepo under `plugins/`. No card data touches the platform: hosted fields or redirect only (PAY-01). **Reversibility:** costly.
- **D-05a:** The reference payment plugin targets **Razorpay** (owner decision, 2026-12-06), in test mode, using Razorpay's hosted Checkout so card entry and 3-D Secure happen on Razorpay's side. Order confirmation relies on Razorpay's signed webhook and a server-side payment fetch, never on the browser's success callback alone. Test-mode key id and secret come from a file outside the repositories (the vendor-probe pattern from Phase 4) and are never committed or defaulted. Tests use a recorded fake behind the payment slot, checked by the same contract suite as the real plugin (D-105); a live test-mode run is a separate local command and is reported as not run when no credentials are present. Amounts map to integer minor units (paise for INR). **Reversibility:** reversible.
- **D-06:** Money is integer minor units with a currency code and the server computes every total; a client-supplied price is ignored (project rule, criterion 1). The golden money and tax vectors pass in pricing, tax and orders (criterion 3).
- **D-07:** Order state uses the four dimensions and default state sets of D-73, stored as extensible strings with a transition log. The order is created after the payment provider confirms authorization; capture is automatic at placement by default. A pending-payment order holds stock longer (D-76: 15 minutes during checkout, 3 days for pending payment, both store settings). **Reversibility:** costly.
- **D-08:** Stock changes use the Phase 4 `adjust` primitive with an `available` column; checkout never reads then writes. Concurrent checkouts must never oversell (criterion 3). Reservation expiry runs as a scheduled job through the Phase 4 job tick lock. **Reversibility:** costly.
- **D-09:** Orders carry an immutable snapshot of prices, tax and address at purchase and a per-store customer-facing number from the Phase 4 number series. Issued numbers are never updated or deleted. **Reversibility:** one-way: published order data cannot be re-snapshotted.
- **D-10:** Checkout and every mutating route declare `idempotent: true` and use the Phase 4 idempotency layer. Retrying with the same key creates one order and one charge. Events go through the transactional outbox. **Reversibility:** costly.
- **D-11:** Three races each end in exactly one order or an automatic void, each proven by a named test: webhook arrives before the browser returns; the stock hold expires while authorization is in flight; the process is killed after authorization. A reconciliation job finds paid-but-no-order cases and resolves them (create the order if the hold can be re-taken, otherwise void). Inbound payment webhooks dedupe through the Phase 4 `inbound_events` table. **Reversibility:** costly.
- **D-12:** A guest retrieves an order through a rate-limited lookup using the order number plus a second factor (the order's email), reusing the Phase 4 public-route token bucket. The response never reveals whether an order number exists when the second factor is wrong. **Reversibility:** reversible.
- **D-13:** A publishable key with a default-deny origin list resolves the store for public requests. An empty origin list allows no browser origin. Server-to-server calls use normal credentials, not the publishable key. **Reversibility:** costly.
- **D-14:** Public catalog reads support filters on category, collection, tag, price and availability and sorts on price, newest and title (criterion 1). The storefront read model serves catalog, price and stock reads from the in-process cache provider and is invalidated by the mutations that change them, with a TTL on every entry (Phase 4 cache decisions). **Reversibility:** reversible.
- **D-15:** Product image uploads stream to local disk through the file slot's built-in default and are served by the runtime. Cloud storage and CDN stay out of scope (project context). **Reversibility:** reversible.
- **D-16:** `ALPHA.md`, issue templates, a `SECURITY` file and a list of 5 to 10 named developers are repository files; the developer list is a template with empty rows plus a check that fails the phase gate until it holds 5 to 10 entries (owner decision, 2026-12-06). The owner fills in the names; no personal names are written by the agent. **Reversibility:** reversible.
- **D-17:** The phase splits into many plans, each at most 4 tasks, built in numeric order, tracer first (one end-to-end checkout slice on the manual payment provider before any breadth), then breadth per domain, then the reference payment plugin and races, then slot suites and the two-tenant run, then the alpha pieces and the gate. The planner decides the exact split and waves. **Reversibility:** reversible.
- **D-18 (owner, 2026-12-06, added after the first research pass):** Developer documentation for the open-source alpha is part of this phase, folded into DX-05, DX-07, DX-08 and PLG-06 and into every plan's definition of done (no new requirement, so no displacement under the tier freeze). It lives in `stallforge-monorepo/docs/`: start here (install, first run, setup), build a plugin (manifest, slots, SDK, test kit, `create` walkthrough), a payment plugin guide using the Razorpay plugin as the worked example so a developer can write a Stripe or other provider plugin, one reference page per alpha slot, the HTTP API, order, payment and stock states, concepts (money in minor units, idempotency, scoping, deny by default), and contributing (local CI, commit rules, `ALPHA.md`). Each plan that changes behavior updates the matching page in the same change, and one closing docs plan checks the whole set reads end to end for a developer who has never seen the code. Docs carry no plan or requirement numbers, state each fact once and link to it, and every README carries the "About the name" note. A local link check runs in `ci:local` or its own `npm run` script. **Reversibility:** reversible.
- **D-19 (owner, 2026-12-06, added after the first research pass):** The docs publish as a GitBook-style static site on GitHub Pages. Generator: **VitePress**, a private dev-only workspace under `stallforge-monorepo/docs/` with an exact pinned version and the root lockfile; it never enters a runtime package, so the runtime dependency allow-list is untouched. Features required: sidebar navigation, built-in search, light and dark theme, edit links, and a local link check. No custom domain: the site serves from the default project URL, the base path comes from one setting, and no `CNAME` file exists. Deploy: a local npm script builds the site and commits only the static output to a `gh-pages` branch as normal non-force commits, because the hosted runner is exhausted (D-01). A Pages workflow is also written and linted for later and reported as not run. The `gh-pages` branch is an exception to the "no extra branches" line in the project context rule; the plan updates that rule file in the same change. Pushing needs the repository remote and the owner's credentials, so the push step is a checkpoint and is reported as not run until the owner runs it. The site also gets a short landing page (what Stallforge is, install, link to the plugin guide) and the "About the name" note. **Reversibility:** reversible.

### Claude's Discretion
Plugin folder and package names, file names inside plugin folders, table and column names beyond the implicit columns of Phase 4, route paths (kept consistent with the API requirements API-01 to API-05), pagination defaults, error code names, and test file names. Tests are behavior lists; drafted code only for non-trivial logic.

### Deferred Ideas (OUT OF SCOPE)
- Discounts, outbound webhooks, customer accounts, fulfillment and refund flows, translations, privacy tooling, bulk APIs (Phase 6).
- Admin UI, signed registry and one-click install, storefront starter, child-process tier (Phase 7).
- Cloud storage, CDN, search, Redis, subscriptions, GraphQL (out of scope before 1.0).

**Scope conflict to resolve (see Open Questions Q2):** the deferred list above puts "customer accounts and sign-in" in Phase 6, yet CUS-08 (separate customer and admin logins) and API-04 (customer session bearer token) are Phase 5 requirements.
</user_constraints>

<phase_requirements>
## Phase Requirements

The 70 ids from ROADMAP.md Phase 5. Tier tags are from REQUIREMENTS.md. Nine ids carry `[1.0]` but are mapped to this phase (Open Questions Q1). The owner plan that completes each id is in the Plan Split section. Every id is owned exactly once.

| ID | Tier | Research support (section) |
|----|------|----------------------------|
| COR-01 | alpha | Gap G-CAT; plan 02 |
| COR-02 | alpha | Gap G-CUS; plan 08 |
| COR-03 | alpha | Gap G-CART; plan 05 |
| COR-04 | alpha | Race state machine (section 3); plan 01 |
| COR-05 | alpha | Payment slot (section 2); plan 01 |
| COR-06 | alpha | Shipping (section 1.5, shape gaps F1-F4); plan 07 |
| COR-07 | alpha | Tax (section 1.5, shape gaps T1-T3); plan 06 |
| COR-08 | alpha | Gap G-EXT; plan 02 |
| COR-09 | alpha | Money (section 1.1); plan 01 |
| COR-10 | alpha | Idempotency (section 1.1); plan 01 |
| COR-11 | alpha | Inventory (section 1.2); plan 04 |
| COR-12 | alpha | Public surface (section 6); plan 10 |
| COR-14 | alpha | Files (section 6); plan 12 |
| COR-17 | alpha | Inventory (section 1.2); plan 04 |
| PLG-06 | alpha | Slot suites (section 4); plan 16 |
| PRF-03 | 1.0 | Read model (section 5); plan 11 |
| PRF-04 | alpha | Files, streaming gap (section 6, Q3); plan 12 |
| SEC-02 | alpha | Idempotency (section 1.1); plan 01 |
| SEC-03 | 1.0 | Webhooks and replay (section 3); plan 14 |
| TRU-05 | alpha | Payment calls, no automatic retry (section 2); plan 13 |
| MTS-05 | alpha | Store scope (section 1.1); plan 10 |
| MTS-08 | alpha | Store resolution and rate-limit keys (section 6); plan 10 |
| CDM-02 | alpha | Order snapshot (section 1.1); plan 01 |
| CDM-03 | alpha | Pricing (section 1.1); plan 03 |
| CDM-04 | alpha | Tax lines on order lines (section 1.5, T1); plan 06 |
| CDM-05 | alpha | Inventory ledger (section 1.2); plan 04 |
| CDM-06 | alpha | Order dimensions (section 1.3); plan 09 |
| CDM-07 | alpha | Versioned order changes (section 1.3); plan 09 |
| CDM-13 | alpha | Addresses, ISO subdivision (section 1.5, T3); plan 08 |
| CDM-14 | alpha | Guest checkout (section 1.4); plan 08 |
| NUM-05 | alpha | Order numbers and test series (section 1.3); plan 09 |
| API-01 | alpha | Publishable key (section 6); plan 10 |
| API-02 | alpha | Store resolution (section 6); plan 10 |
| API-03 | alpha | Secret keys, api-key actor (section 6); plan 10 |
| API-04 | alpha | Customer session cookie (section 6, Q2); plan 10 |
| API-05 | 1.0 | Rate limits per key and IP (section 6); plan 10 |
| DX-05 | 1.0 | SECURITY file (section 7); plan 17 |
| DX-07 | 1.0 | Release workflow, OIDC (section 7, Q10); plan 18 |
| DX-08 | alpha | ALPHA.md, templates, named list (section 7, D-18); plan 17 |
| MED-04 | 1.0 | Raster-only default (section 6); plan 12 |
| TAX-01 | alpha | Manual rate table (section 1.5); plan 06 |
| TAX-02 | alpha | Zero tax when no rule (section 1.5); plan 06 |
| TAX-03 | alpha | Tax class core field (section 1.5, T2); plan 06 |
| SHP-01 | alpha | Shipping zones, plugin-internal (section 1.5); plan 07 |
| SHP-02 | alpha | Options, pickup location (section 1.5, F1-F2); plan 07 |
| CUS-08 | alpha | Separate actor types (section 1.4, Q2); plan 08 |
| CUS-09 | alpha | Guest order lookup (section 6); plan 08 |
| CAT-01 | alpha | Filters, allow-listed (section 5); plan 02 |
| CAT-02 | alpha | Sorts (section 5); plan 02 |
| CAT-04 | alpha | Collections, tags, types (section 1.1); plan 02 |
| ORD-01 | alpha | Order dimensions (section 1.3); plan 09 |
| ORD-02 | alpha | Manifest states and transitions (section 1.3); plan 09 |
| ORD-03 | alpha | Payment ledger (section 1.3); plan 09 |
| ORD-04 | alpha | Order after authorization (section 3, Q7); plan 01 |
| ORD-05 | alpha | Pending order (section 3, Q7); plan 09 |
| ORD-06 | alpha | Capture timing (section 2); plan 09 |
| ORD-10 | alpha | Staff pre-payment order (section 1.3); plan 09 |
| INV-01 | alpha | Manage-inventory flags (section 1.2); plan 04 |
| INV-02 | alpha | Location priority (section 1.2); plan 04 |
| INV-04 | alpha | Hold durations 15 min and 3 days (section 1.2); plan 04 |
| TST-01 | 1.0 | Test or live mode flag (section 1.3); plan 09 |
| TST-02 | 1.0 | Sandbox credentials in test mode (section 2); plan 15 |
| TST-03 | 1.0 | Test-mode series and purge (section 1.3, Q6); plan 09 |
| PRD-01 | alpha | requires-shipping flag (section 1.1); plan 02 |
| PRD-02 | alpha | Skip shipping when none required (section 1.4); plan 05 |
| PRD-03 | alpha | Grams and millimeters (section 1.1); plan 02 |
| PRD-08 | alpha | Quantity rules (section 1.1); plan 03 |
| PAY-01 | alpha | Razorpay reference plugin (section 2); plan 15 |
| PAY-02 | alpha | Storefront session contract (section 2, gap P1); plan 13 |
| PAY-03 | alpha | Multiple tenders in ledger (section 1.3); plan 13 |
</phase_requirements>

## Summary

Phase 5 must deliver a checkout that works end to end through the API on PostgreSQL, built from core plugins on the same SDK as community plugins, plus one Razorpay reference payment plugin in test mode, plus the alpha release and developer documentation. The repository already holds most of the platform primitives this needs: the transactional outbox, the idempotency store, the number series, the public-route rate limiter, the cache provider with TTL, the job tick lock, the inbound-event dedupe, the data-API `adjust` operation with guards, and the scoped Postgres data layer. Every commerce plugin is new. Only `plugins/database-postgres` exists in `plugins/`.

Five findings change the plan and need owner attention before planning (details in the Open Questions section):

1. **Upload streaming conflicts with the slot shape and the runtime body reader.** The `file-storage` slot takes a whole file as base64 in one call, and the runtime's `readBody` concatenates every chunk into one buffer. PRF-04 says uploads are never buffered in memory. D-15 says uploads stream to local disk through the file slot. These three cannot all hold without a versioned slot change.
2. **The payment slot shape cannot carry Razorpay's flow.** `createSession` returns no client payload for the storefront (PAY-02), `authorize` takes one opaque `token` string where Razorpay needs three values, there is no `pending` status for async payments (ORD-05), and there is no error code for "operation not supported", which a void on a provider without a void API needs.
3. **Razorpay does not document a void for an authorized but uncaptured payment.** The fetched docs give a capture endpoint and an auto-refund window, but I could not verify a refund endpoint or refund semantics on an uncaptured payment (the refund reference returned 404 twice). The race path must use capture then refund, which the docs do support for captured payments, unless the owner accepts waiting for auto-refund.
4. **The tier freeze and the phase map disagree on nine ids**, and two requirements conflict with decisions: TST-03 (purge of test orders) versus D-09 (issued numbers never deleted), and ORD-04 (order only after authorization) versus ORD-05 (pending order for async payments).
5. **Customer sign-in is deferred to Phase 6 by the context, but CUS-08 and API-04 need it in Phase 5.**

Owner decisions D-18 (developer docs in this phase) and D-19 (VitePress site on GitHub Pages) add a docs workstream. The research on those is in section 8. The main findings: VitePress 1.6.4 is the stable npm `latest` tag and declares no `engines` field, and its getting-started page states "version 22 or higher", which the 24.15 floor satisfies. Local search is built in. The `gh-pages` branch conflicts with the project rule "Extra branches beyond `main` and `active-dev`: none", and D-19 already approves the exception, so the rule file must change in the same change. The biggest blocker is that GitHub's organization docs say publishing a Pages site privately requires GitHub Enterprise Cloud, and I could not confirm private-repo Pages on the Free plan.

**Primary recommendation:** Start with a scripted manual-payment checkout on PostgreSQL (plan 01), with the stage scripts defined so no gate reads NOT RUN silently. Put the payment slot revision and the streaming file contract in versioned contract diffs before any reference plugin code, since both are costly to change later.

**Owner decisions (added after the first research pass):** D-18 and D-19 were read from `05-CONTEXT.md` lines 59 and 61 and are covered in section 8 and the Plan Split.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Catalog, price, stock reads and read-model cache | API / Backend (plugin) | Database (Postgres indexes) | Public reads come through the store API; the cache is in-process with TTL |
| Cart and server-computed totals | API / Backend | Database | Client never supplies a price (COR-09) |
| Tax and shipping quotes | API / Backend (tax and fulfillment slots) | — | Slot providers compute; core stores the result as snapshot |
| Stock hold and reservation | Database (adjust with guards) | Backend (job tick for expiry) | Atomic conditional update; no read-then-write |
| Payment session and provider calls | Backend (payment slot plugin) | Browser (Razorpay Checkout) | No card data touches the platform; provider runs 3DS |
| Webhook intake and dedupe | Backend (host webhook route) | Database (dedupe row) | Signature checked over raw body; dedupe atomic |
| Order creation and numbering | Backend (orders plugin) | Database (number series) | One transaction, snapshot, outbox event |
| Guest order lookup | API / Backend | — | Rate-limited, generic failure response |
| Publishable key and origin check | API / Backend (route wrapper) | — | Default deny, enforced per route, not by URL middleware |
| Product image upload and serving | API / Backend (host route plus file slot) | Local disk | Streaming; runtime serves; no cloud or CDN |
| Developer docs site | Static build (VitePress, dev-only) | GitHub Pages | Static output only; no runtime dependency |

## Standard Stack

### Core (in-repo, existing)

| Component | Where | Purpose | Notes |
|-----------|-------|---------|-------|
| Hono | runtime (allow-list) | HTTP | `hono` 4.13.23 in `packages/runtime/dependency-allowlist.json` [ASSUMED: grep-located; Read before quoting] |
| Ajv (Ajv2020) | runtime (allow-list) | Input and manifest validation | `ajv` 8.20.0 in the same file [ASSUMED: grep-located] |
| `@hono/node-server` | runtime (allow-list) | Node adapter | 2.1.11 [ASSUMED: grep-located] |
| `@opentelemetry/api` | runtime (allow-list) | Tracing API | 1.10.0 [ASSUMED: grep-located] |
| Postgres data layer | `plugins/database-postgres` | Scoped data, `adjust` with `FOR UPDATE` | `src/adjust.ts` (doAdjust) [VERIFIED: grep of plugins/database-postgres/src/adjust.ts:28 and :95] |
| Plugin SDK | `packages/plugin-sdk` | Plugin surface (`data`, `numbers`, `events`, `jobs`, `crypto`, `network`) | Capability map in `src/facade.mjs` [VERIFIED: Read of facade capability list via grep, see section 1.1] |
| Money reference | `packages/contracts/src/money/reference.mjs` | Integer minor-unit arithmetic | Exports `EXPONENTS`, `roundDiv`, `allocate`, `calculate`, `refund` [VERIFIED: grep export list] |
| Node built-ins | Node 26.13.0 in this environment | `fetch`, `crypto`, `stream`, `fs` | Razorpay plugin uses these; no SDK |

**Versions:** Node 26.13.0 is installed here [VERIFIED: `node --version` this session]. The root `engines` field declares `>=24.15.0` [ASSUMED: grep/node read of root package.json]. PostgreSQL 18 is the reference; `psql` 18.6 is installed and Docker is reachable (section 9).

### New dependencies

**Runtime:** none. The Phase 5 runtime and every core plugin use only the existing allow-list. The Razorpay plugin uses Node built-in `fetch` and `crypto`, not Razorpay's SDK (Open Question Q5).

**Dev-only, docs workspace (D-19):** `vitepress` 1.6.4 (exact pin). Registry facts: `dist-tags.latest = 1.6.4`, `dist-tags.next = 2.0.0-alpha.21`, `time.modified = 2026-10-25T13:00:11.408Z` [VERIFIED: npm view vitepress, this session]. Its declared dependencies include `vite` `^5.4.14`, `vue` `^3.5.13`, `minisearch` `^7.1.1` [VERIFIED: npm view vitepress@1.6.4 dependencies, this session]. See section 8 for the full docs stack.

### Alternatives considered

| Instead of | Could use | Tradeoff |
|------------|-----------|----------|
| Razorpay SDK | `fetch` + `crypto` (recommended) | No new dependency; we own the request shape. SDK would be a new dependency needing the owner's exception (Q5) |
| VitePress 1.6.4 | VitePress 2.0.0-alpha.21 | 2.0 is alpha on npm `next`; rules pin stable. Recheck at plan time |
| `gh-pages` branch | GitHub Actions Pages artifact | The artifact path needs a hosted runner (exhausted, D-01); the branch path works locally but needs the rule change (section 8.3) |
| Hono `serveStatic` for product images | Own streaming route | Hono `serveStatic` is forbidden for security decisions (SEC-53, project rule) |
| Hono `bodyLimit` for uploads | Own counting reader | Same rule (SEC-53) |

**Installation (for plans that add the docs workspace only):**
```bash
npm install --save-dev --save-exact vitepress@1.6.4 -w <docs workspace name>
```

**Package Legitimacy Audit:** No external packages are recommended for runtime use. The only new external package is `vitepress` (dev-only, docs workspace). Registry existence, publisher and age were checked with `npm view` (above). The `gsd-tools query package-legitimacy check` seam is not available in this session, so `vitepress` is tagged `[ASSUMED]` for legitimacy and the planner must add a `checkpoint:human-verify` before installing it.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| vitepress | npm | [ASSUMED: not checked in this session] | [ASSUMED] | [ASSUMED: vuejs/vitepress] | [ASSUMED] | Flagged: planner adds `checkpoint:human-verify` before install |

## Architecture Patterns

### System Architecture Diagram

```
Developer/storefront request
   │
   ▼
Host route wrapper (defineRoute: policy + schema + idempotency)  ──► 403 by default if no policy
   │   publishable key → origin check (default deny)
   ▼
Core plugin handler (catalog / cart / pricing / tax / shipping / orders)
   │   money: server computes totals (contracts money)
   │   stock: adjust with require gte 1 (data API)
   ▼
Payment slot (manual default | razorpay reference plugin)
   │   provider call with idempotency key (no automatic retry if non-idempotent)
   ▼
Order transaction (one Postgres transaction)
   │   snapshot price/tax/address ──► numbers.allocate (store series)
   │   outbox event order.placed
   ▼
Commit ──► outbox relay ──► cache invalidation (read model)

Webhook path (async, provider → host):
POST /webhooks/<plugin>/<name> (host route, public by design)
   │   raw body + lowercased headers → plugin handleWebhook
   │   HMAC over raw body (crypto.hmac, secret setting)
   │   dedupe: data.batch with precondition on provider event id
   ▼
   finalize(attempt) ◄── also called by completeAction and by the reconciliation job tick
```

### Recommended project structure (new folders only)

```
plugins/
├── database-postgres/      # exists
├── catalog/                # products, variants, options, collections, tags, types, filters, sorts
├── pricing/                # price table, quantity rules, money vectors
├── inventory/              # stock ledger, reservations, hold expiry job
├── cart/                   # cart lines, totals via pricing/tax/shipping slots
├── tax-manual/             # tax slot built-in default (rate table)
├── shipping-manual/        # fulfillment slot built-in default (zones, pickup)
├── customers/              # customers, addresses, guest lookup
├── orders/                 # order state dimensions, transition log, numbers, snapshot
├── payment-manual/         # payment slot built-in default (approves without calling anyone)
├── payment-razorpay/       # reference plugin, from the template, test mode, outside core image
├── notification-local/     # notification slot reference (feed/log), Q8
├── file-local/             # file-storage slot built-in default (local disk)
docs/                       # VitePress workspace (dev-only), D-18 and D-19
```

Names are Claude's discretion (D-03). Folder names above are suggestions.

### Pattern 1: Route declaration with policy and idempotency (in-repo, verified)

**What:** Every route is declared with `defineRoute`. Policy is one of three shapes; idempotency is one of three modes.
**When to use:** Every new route in every plugin and host route.
**Source:** `packages/runtime/src/http/route.mjs` lines 6-7 and 94-96.

Verbatim from the file (grep-located this session; Read before quoting in a plan):
- `const PERMISSION = /^[a-z][a-z0-9_-]{0,63}:[a-z][a-z0-9_-]{0,63}$/;`
- `const PUBLIC_REASON = /^(?:setup|sign-in|health|webhook): .{8,200}$/;`
- `const mode = idempotency ?? (method === 'GET' ? 'none' : 'optional');`
- the error text: `policy must be { permission }, { authenticated: true } or { public: true, reason: 'setup|sign-in|health|webhook: text' }`

**Consequence for Phase 5:** `public: true` only accepts the reasons `setup`, `sign-in`, `health`, `webhook`. Public catalog reads and the guest lookup have no reason in that list (gap G-PUB). A new policy kind (publishable) or a new reason is a change to a security-reviewed regex, and the owner decides the shape (section 6). Mutating checkout routes use `idempotency: 'required'`.

```javascript
// Illustrative, not a drop-in. Route-level policy is declared, never URL middleware (SEC-52).
defineRoute({
  method: 'POST',
  path: '/store/carts/:id/complete',
  policy: { permission: 'checkout:write' },   // one of the allowed policy shapes
  idempotency: 'required',                    // mutating routes, SEC-02 and COR-10
  schema: { body: { /* Ajv2020 strict schema */ } },
});
```

### Pattern 2: Stock reservation with a guarded adjust (in-repo, verified shape)

**What:** A conditional update reserves stock, so checkout never reads then writes.
**Source:** Database slot case `adjust-respects-its-guards` at `packages/contracts/slot-shapes/database.json` (case block near lines 457-574; read via sed this session). The case calls `execute` with `operation: "adjust"` and `input.require` holding `{ "field": "available", "op": "gte", "value": 1 }`. A failed guard returns `precondition_failed`.
**Postgres implementation:** `plugins/database-postgres/src/adjust.ts` line 28 (`doAdjust`) and line 95 (`FOR UPDATE` probe), and line 102 (`precondition_failed` on a failed guard).
**Reference implementation:** `packages/contracts/src/data-api/reference-store.mjs` lines 328-346 (guards: `require` array, `checkValue`, `precondition_failed`).

### Pattern 3: Webhook verify, dedupe, then finalize (in-repo template, with one defect)

**What:** The payment template shows the shape. Its `handleWebhook` computes `ctx.sdk.crypto.hmac({ secret: 'webhook_secret', data_text: input.body_text })`, compares, parses JSON, then calls `ctx.sdk.data.batch` with a precondition.
**Source:** `templates/plugin-template/templates/payment/src/index.ts.tpl` lines 129-161 (read via grep this session; Read before quoting).
**Defect:** the precondition kind used there is `row_absent`. The reference data API defines `row_exists` and `version_is` (`reference-store.mjs` lines 449-452, Read this session). Any other kind falls into the unique-key branch (lines 453-461), which accepts a `key` and checks a declared unique key. So `row_absent` works only through the fallback branch, and a misspelled kind would silently take the same path. Section 2 and gap P6.

### Anti-Patterns to Avoid

- **Trusting the browser callback as confirmation.** D-05a says confirmation relies on the signed webhook and a server-side payment fetch.
- **Parsing the webhook body before the HMAC check.** Razorpay's docs say "Do not parse or cast the webhook request body" (section 2).
- **Reading stock then writing it.** Use the guarded adjust (Pattern 2).
- **Putting policy or validation in URL-path middleware.** SEC-52 requires the route wrapper.
- **Using Hono `serveStatic`, `bodyLimit`, `validator`, `mount`, `except`.** SEC-53 forbids them for security decisions.
- **Helpers under `src/subscribers/`.** Not applicable here, but the same rule as Phase 4 for Medusa-style loaders.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Stock oversell | Read-then-write inventory check | Guarded `adjust` (Pattern 2) | Race-safe in one statement |
| Money arithmetic | Ad hoc number math | `packages/contracts/src/money/reference.mjs` (`calculate`, `allocate`, `roundDiv`) | Golden vectors exist; integer minor units |
| Order numbers | Counter table | `packages/runtime/src/numbers/series.mjs` `createNumbers` and `packages/contracts/src/numbers/reference-series.mjs` | Per-store series with validated name `SERIES_NAME` |
| Idempotency keys | Custom cache | `packages/runtime/src/idempotency/store.mjs` and `packages/contracts/src/idempotency/reference.mjs` | Canonical JSON hash, in-flight state, replay header |
| Webhook dedupe | Custom table | `packages/runtime/src/idempotency/inbound.mjs` `createInboundEvents.once` (host side) | Already a unique-key guarded insert (see below) |
| Rate limiting on public routes | Custom counter | `packages/runtime/src/http/public-limit.mjs` `createPublicLimiter` | Token bucket per key, LRU bounded |
| Cache with TTL | Custom map | `packages/runtime/src/cache/memory-cache.mjs` (bounded, `ttl_seconds`) | Bounded bytes and value size |
| Signature HMAC and constant-time compare | Own crypto | SDK `crypto.hmac` and `crypto.compare` (`facade.mjs` capability `crypto:use`) | Secret read by host, never by plugin |
| Outbound provider HTTP | Own HTTP with direct `fetch` | SDK `network.fetch` with a declared domain | `scan.mjs` rejects direct `fetch`; the manifest must declare the domain |
| Body reading for uploads | `readBody` (buffers) | New streaming reader with a counting limit | `readBody` concatenates all chunks (section 6) |
| Static file serving | Hono `serveStatic` | Own route that streams `fs.createReadStream` | SEC-53 forbids `serveStatic` for security decisions |
| Razorpay client | Razorpay SDK | `fetch` + `crypto` | No new runtime dependency (Q5) |

**Key insight:** The host already owns the hard parts (idempotency, outbox, numbers, limiter, dedupe). Plugins must call them through the SDK, not rebuild them.

## Runtime State Inventory

Not applicable. This is a greenfield phase (new commerce plugins, new routes, new tables). No rename, refactor or migration of existing state. The only pre-existing state touched is the Phase 4 `database-postgres` plugin, read-only.

## Common Pitfalls

### Pitfall 1: Gate stage that prints NOT RUN and looks like success
**What goes wrong:** `npm run test:contract` (and five other stage scripts) print NOT RUN and exit 0 because no workspace defines them.
**Why it happens:** `scripts/stage.mjs` prints `NOT RUN ${stage}: no package defines ${script} yet` and exits 0 (read via grep this session).
**How to avoid:** Plan 01 defines the stage scripts in the owning packages. `ci:local` distinguishes exit 2 (NOT RUN) from exit 0 (pass). Plans report exit 2 as not run.
**Warning signs:** A plan summary that says "contract: pass" with no suites listed.

### Pitfall 2: Upload path buffers the whole file
**What goes wrong:** `readBody` (`packages/runtime/src/http/body.mjs` lines 11-35, read via sed) pushes every chunk into `chunks` and returns `Buffer.concat(chunks, total)`. A 2 MB image is held in memory before any check.
**How to avoid:** New streaming reader that counts bytes, writes to a temp file through `stream.pipeline`, computes SHA-256 with `crypto` in the stream, then renames atomically. Enforce the size limit inside the reader.

### Pitfall 3: Razorpay signature formula mistakes
**What goes wrong:** Using the `razorpay_order_id` returned by Checkout instead of the order id stored on the server.
**Why it happens:** The field is in the callback payload. The docs say: "The docs say to use the `order_id` you stored on your server, not the `razorpay_order_id` returned by Checkout." (CITED: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/build-integration/).
**How to avoid:** Verify `hmac_sha256(stored_order_id + "|" + razorpay_payment_id, key_secret)` (hex) against `razorpay_signature` with a constant-time compare.

### Pitfall 4: Webhook body re-serialized before HMAC
**What goes wrong:** The HMAC fails or passes incorrectly because JSON was re-encoded.
**How to avoid:** Pass the raw body unchanged. The host already does this: `body_text` and `body_base64` are passed unchanged (`packages/contracts/slot-shapes/payment.json` rule text, Read this session). Razorpay's header is `X-Razorpay-Signature` (CITED: https://razorpay.com/docs/webhooks/validate-test/). The host lowercases header names, so the plugin reads `x-razorpay-signature`.

### Pitfall 5: Webhook handler slower than 5 seconds
**What goes wrong:** Razorpay treats a late response as a timeout and resends.
**Source:** "There could be situations where your server accepts the event but fails to respond in 5 seconds." (CITED: https://razorpay.com/docs/webhooks/best-practices.md).
**How to avoid:** The webhook handler verifies, dedupes and records the event, then returns 200. Provider API calls (payment fetch) run in finalize, not inside the webhook response.

### Pitfall 6: Duplicate webhook deliveries
**What goes wrong:** The same event is processed twice.
**Source:** Razorpay is at-least-once; "The value for this header is unique per event" for `x-razorpay-event-id` (CITED: https://razorpay.com/docs/webhooks/best-practices.md).
**How to avoid:** Dedupe on the event id header with the dedupe row created in the same batch as the state change.

### Pitfall 7: Out-of-order webhooks
**What goes wrong:** `payment.captured` arrives before `payment.authorized`, or `payment.failed` before `payment.captured` after a UPI retry.
**Source:** "Ideally, you should receive a webhook in the order in which the webhook events occur. However, you may not always receive the webhooks in order." (CITED: best-practices page, above).
**How to avoid:** Finalize is order-independent: it reads the provider payment status (server-side fetch) and transitions the attempt with a version guard.

### Pitfall 8: Authorized payments auto-refunded after the capture window
**What goes wrong:** An authorized, uncaptured payment is refunded by Razorpay when the window ends. The shopper is charged and refunded, and the order never completes.
**Source:** "Only payments in the `authorized` state can be auto-refunded." and "The payment is not captured within your configured capture timeout (3 days by default)." (CITED: https://razorpay.com/docs/payments/refunds/auto-refunds.md). The API capture setting is described as up to "7200 minutes" (search snippet only, MEDIUM; see Q4).
**How to avoid:** Default to automatic capture at placement (D-07, ORD-06). Any authorized-but-not-finalized payment must be captured or refunded by the reconciliation job before the window ends.

### Pitfall 9: Capture amount must equal the authorized amount
**Source:** "Capture amount must be equal to the amount authorized." (CITED: https://razorpay.com/docs/api/payments/capture.md). "Attempting to capture a payment whose status is not `authorized` will produce an error." (same page, error 400 "Payment is not in authorized state.").
**How to avoid:** The plugin rejects partial capture with `bad_input` (contract allows partial; the plugin documents the narrower behavior, gap P8).

### Pitfall 10: Undeclared precondition kind silently accepted
See Pattern 3. Add `row_absent` to the database shape and the reference data API, or expose the host inbound dedupe to plugins. Do not rely on the fallback branch.

### Pitfall 11: Idempotency window shorter than the reconciliation window
**What goes wrong:** The idempotency store keeps a key for `TTL_MS` (grep: `export const TTL_MS = 86_400_000;`, `packages/runtime/src/idempotency/store.mjs` line 7). A client retry after 24 hours creates a second attempt.
**How to avoid:** The order uniqueness key is the checkout attempt id (a row constraint), not only the idempotency key. Duplicate order creation is blocked by the constraint, not by the cache.

### Pitfall 12: Public read model without TTL
**What goes wrong:** `createMemoryCache` accepts `ttl_seconds` as optional; `expiresAt` is `null` when `ttl` is undefined (`packages/runtime/src/cache/memory-cache.mjs` lines 51-61, read via sed this session).
**How to avoid:** The read-model wrapper always passes `ttl_seconds`. A test asserts that no entry is stored without a TTL (D-14, "a TTL on every entry").

### Pitfall 13: Catalog sort or filter on arbitrary columns
**How to avoid:** Use the allow-list error codes the data API already defines: `filter_not_allowed` and `sort_not_allowed`, plus `bad_cursor` (`packages/contracts/error-codes.json`, read via node this session; Read before quoting in a plan). Keyset pagination follows the cursor pattern in `reference-store.mjs` (`encodeCursor`, line 440).

### Pitfall 14: Backorder flag bypasses the guard
**What goes wrong:** `allow-backorder` turns off the `available >= qty` guard, so the oversell test must cover both flag states.
**How to avoid:** Test matrix: manage-inventory on/off times allow-backorder on/off.

### Pitfall 15: Workspace install pulls VitePress into the runtime image
**What goes wrong:** Adding `docs` to root `workspaces` means `npm ci` installs VitePress into anything that uses the root lockfile, including the runtime image build.
**How to avoid:** The image build installs only the runtime workspace (`npm ci -w @stallforge/runtime --include-workspace-root=false` or an equivalent prune, to be checked at plan time). A test asserts VitePress is absent from the runtime image's `node_modules`.

### Pitfall 16: Release workflow publishes without staged approval
**What goes wrong:** `release.yml` publish job has no `environment:` key (read this session). MONOREPO-OVERRIDE section 6 requires staged publishing with human approval.
**How to avoid:** Add a GitHub Environment with required reviewers, or record the owner waiver. Q10.

## 1. Gap analysis by domain

Status key: **EXISTS** (cited), **PARTIAL** (exists with a stated gap), **NEW** (nothing in repo). Verification tags follow the provenance rules. Discrete values read with the Read tool are tagged VERIFIED; values located by grep or sed are tagged ASSUMED and must be re-read before quoting in a plan.

### 1.1 Catalog, pricing, product (COR-01, COR-09, CDM-02, CDM-03, CAT-04, PRD-01, PRD-03, PRD-08, COR-08, COR-10, SEC-02, MTS-05)

| Req | Status | What exists | What is new |
|-----|--------|-------------|-------------|
| COR-01, PRD-01, PRD-03 | NEW (product/variant tables), PARTIAL (units) | Money and weight are not modeled in repo. No product entity | Product, variant, options, requires-shipping flag, grams and millimeters |
| CAT-01, CAT-02, CAT-04 | PARTIAL | Data-API `list` with cursor and error codes `filter_not_allowed`, `sort_not_allowed`, `bad_cursor` (error-codes.json, node read) | Catalog entities (collections, tags, product type), allow-listed filters and sorts |
| PRD-08 | NEW | None | Min, max, increment on variants; cart and checkout enforce |
| CDM-03 | NEW | Money reference (`contracts/src/money/reference.mjs`, exports `calculate`, `allocate`, `EXPONENTS`) | Price table: variant, currency, store/market, customer group, validity window, minimum quantity |
| COR-09 | PARTIAL | `calculate` and `evaluateCart` exist in `reference.mjs` (line 221, 255) | Plugin wiring: client-supplied price ignored; golden vectors under `packages/contracts/vectors` (folder exists, contents not read) |
| CDM-02 | PARTIAL | Immutable snapshot is a design rule (D-09) | Snapshot columns on order line |
| COR-10, SEC-02 | EXISTS | Idempotency store `packages/runtime/src/idempotency/store.mjs` and contract `packages/contracts/src/idempotency/reference.mjs` | Route wiring for checkout (`idempotency: 'required'`) |
| COR-08 | PARTIAL | Plugin tables via manifest `tables` (payment template, `templates/plugin-template/templates/payment/plugin.json.tpl`, read via grep); manifest validator in `packages/contracts/src/manifest/validate.mjs` | Core tables must not gain columns from plugins; test asserts it |
| CAT-04 | NEW | None | Collections, tags, product type entities |
| MTS-05 | PARTIAL | Tenancy scope exists: `packages/runtime/src/tenancy/scope.mjs`, `default-scope.mjs`; RLS tests `packages/runtime/test/tenancy/rls.test.mjs` | Store-owned catalog and settings; each store picks products |

**Ambiguity:** MTS-05 says "a store has its own domain". The project has no domain (project context). Read it as a store setting used for host resolution (API-02), not a project domain.

### 1.2 Inventory (COR-11, COR-17, CDM-05, INV-01, INV-02, INV-04)

| Req | Status | What exists | What is new |
|-----|--------|-------------|-------------|
| COR-11, CDM-05 | PARTIAL | Guarded `adjust` in contract (database slot case `adjust-respects-its-guards`), SQLite (`packages/runtime/src/data/sqlite-backend.mjs` lines 508-522, grep) and Postgres (`plugins/database-postgres/src/adjust.ts`) | Inventory ledger table, `available` column, reservation rows with expiry |
| COR-17 | NEW | None | Location-level ledger, per-variant flags, location priority, low-stock event |
| INV-01 | NEW | None | `manage_inventory` and `allow_backorder` flags |
| INV-02 | NEW | None | Store-level location priority; first location with enough stock, no split by default |
| INV-04 | NEW | Store settings are a Phase 4 concept (`packages/runtime/src/settings`); defaults 15 minutes and 3 days from D-07 | Setting values and tests |

**Expiry:** the job tick lock exists (`packages/runtime/src/providers/job-ticks.mjs` `createJobTicks`, line 11; lease locks `providers/lock.mjs` `createLeaseLocks`, line 18). Expiry runs as a job registered through `jobs.register` (facade capability `jobs:register`).

### 1.3 Orders, payments, numbers, states (ORD-01 to ORD-06, ORD-10, CDM-06, CDM-07, NUM-05, TST-01, TST-03, PAY-03)

| Req | Status | What exists | What is new |
|-----|--------|-------------|-------------|
| ORD-01, CDM-06 | NEW | Design only (D-73). Extensible strings are a design rule | Four dimensions, default state sets, transition log |
| ORD-02 | NEW | Manifest validator exists (`packages/contracts/src/manifest/validate.mjs`) | Plugin-declared states and allowed transitions; core validates and logs |
| ORD-03, PAY-03 | NEW | Payment slot `multi` mode (`packages/contracts/slot-shapes/payment.json` describes several providers, Read this session) | Ledger table of authorizations, captures, refunds, one row per provider payment |
| ORD-04 | PARTIAL | Design (D-07, COR-04) | Conflicts with ORD-05 for async (Q7) |
| ORD-05 | NEW | None | Pending order with longer hold (3 days, D-07) |
| ORD-06 | NEW | Payment slot has `capture_method` enum (`payment.json` line 14, Read this session) | Per-store capture setting with default automatic |
| ORD-10 | NEW | Draft order is out of scope (D-84, Phase 6) | Pre-payment staff order, no stock reservation, validated conversion |
| CDM-07 | NEW | Design only | Versioned order changes ledger (edits, returns, refunds) |
| NUM-05 | EXISTS | `packages/runtime/src/numbers/series.mjs` `createNumbers` (line 22), `area.mjs` `createNumbersArea` (line 7); contract `packages/contracts/src/numbers/reference-series.mjs` `formatNumber` (line 9), `SERIES_NAME` (line 5) | Per-store series; separate series for test mode (TST-03) |
| TST-01 | NEW | Decision D-77 only | Store mode flag |
| TST-03 | CONFLICT | Number series exist | Purge of test orders conflicts with "Issued numbers are never updated or deleted" (D-09). Q6 |

**Payment slot `refund` rule** (Read this session, `payment.json` line 66): "Refund part or all of a captured payment, once per refund key." Refund on a non-captured session is not a documented contract behavior (the template returns `refund_rejected` for non-captured sessions).

### 1.4 Cart, customers, guest checkout (COR-02, COR-03, CDM-14, CUS-08, CUS-09, PRD-02)

| Req | Status | What exists | What is new |
|-----|--------|-------------|-------------|
| COR-03, PRD-02 | NEW | None | Cart with currency, addresses, shipping option, totals, promotion-adjustment placeholder lines (discounts are Phase 6); skip shipping when no line requires it |
| COR-02, CDM-14 | NEW | None | Customer (guest and registered) and address entities; guest checkout creates no customer row |
| CUS-08 | PARTIAL (conflict) | Actor types exist in `packages/runtime/src/rbac/actors.mjs` (file located, not Read); API key actor in `rbac/api-keys.mjs` (located, not Read) | Separate customer and admin logins. Sign-in is deferred to Phase 6 by CONTEXT (Q2) |
| CUS-09 | NEW (design in D-12) | Public limiter `packages/runtime/src/http/public-limit.mjs` `createPublicLimiter` (line 7) | Order lookup route (section 6) |

### 1.5 Tax and shipping (TAX-01 to TAX-03, SHP-01, SHP-02, CDM-04, CDM-13, COR-06, COR-07)

Shape-level facts were Read this session from `packages/contracts/slot-shapes/tax.json` and `fulfillment.json`.

| Req | Status | What exists | What is new |
|-----|--------|-------------|-------------|
| COR-07, TAX-01, TAX-02 | PARTIAL | Tax slot shape v0.2.0 with `calculate` and `record` (tax.json lines 8-29). Zero-tax rule quoted below | Manual rate table plugin with validity dates and priority |
| TAX-03 | PARTIAL (gap T2) | `tax_class?` on line input (tax.json line 13). No tax class on shipping | Tax class core field; shipping tax class input missing |
| CDM-04 | PARTIAL (gap T1) | Output lines carry `tax`, `rate_bps`, `name` (tax.json line 17) | Jurisdiction and rounding mode per line missing |
| CDM-13 | PARTIAL (gap T3) | `ship_to` carries `country` and `region?` (tax.json line 12) | ISO subdivision codes and postal code missing |
| COR-06, SHP-01 | PARTIAL | Fulfillment shape v0.2.0: `listRates`, `createShipment`, `cancelShipment`, `getTracking` (fulfillment.json lines 7-69) | Manual zones are plugin-internal (no shape change needed for zones) |
| SHP-02 | PARTIAL (gaps F1, F2) | `listRates` returns `rate_id`, `label`, `amount`, `currency`, `estimated_days?` (fulfillment.json lines 16-24) | No pickup location in input; no tax class in rate output |

**Quoted rules (Read this session):**
- tax.json line 34: "A destination the plugin has no rule for returns zero tax with rate_bps 0 for every line; the plugin never fails because it has no rule."
- tax.json line 35: "Rates are integer basis points; rounding happens per line and never produces a negative tax."
- fulfillment.json line 75: "cancelShipment on a shipment that already left fails with conflict; on an unknown shipment it fails with not_found."

**Alpha scope note:** fulfillment `createShipment`, `cancelShipment` and `getTracking` belong to Phase 6 (FUL-01 to FUL-03 are not in this phase). The alpha manual provider implements them as contract-valid stubs only if the suite requires them; the planner must confirm this with the suite rules (gap F4).

### 1.6 Payment slot details: see section 2.

### 1.7 Extensibility (COR-08, PLG-06)

Plugin tables and manifests exist. Core must never gain plugin columns. A test asserts that the manifest validator rejects a plugin table that names a core table. The validator at `packages/contracts/src/manifest/validate.mjs` is the place to check (planner reads it before writing the test).

## 2. Razorpay specifics and the payment slot

### 2.1 Official facts (fetched this session)

| Topic | Fact | Source (tag) |
|-------|------|--------------|
| Create order | Request fields: `amount` (integer, required), `currency` (string, required), `receipt`, `notes`, `cod_fee` (integer). Response `status` values: `created`, `attempted`, `paid` | CITED: https://razorpay.com/docs/api/orders/create.md |
| Amount unit | "Payment amount in the smallest currency sub-unit." ₹299 is `29900` | CITED: same page |
| Receipt as idempotency | "`receipt` is treated as an idempotency key, so a second create call with the same value is rejected." | CITED: same page (errors section) |
| `payment_capture` on create | Not in the Request Parameters table on the fetched page. Capture is set in the dashboard or through capture settings (search snippet names `capture_options`, "default value is 7200 minutes") | UNVERIFIED for the create call; search snippet only for capture settings (MEDIUM). Verify in a live test-mode run (not run) |
| Hosted Checkout signature | `generated_signature = hmac_sha256(order_id + "|" + razorpay_payment_id, secret);` hex digest, key = key secret. Use the server's stored `order_id` | CITED: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/build-integration/ |
| Checkout response | `razorpay_payment_id`, `razorpay_order_id`, `razorpay_signature` | CITED: same page |
| Handler authority | "You must verify the signature on your server before fulfilling the order." Webhooks are "the primary and most efficient method for event notifications." | CITED: same page |
| Webhook signature | Header `X-Razorpay-Signature`; HMAC SHA-256 of the raw body with the webhook secret, hex digest. Webhook secret is separate from key secret | CITED: https://razorpay.com/docs/webhooks/validate-test/ |
| Raw body | "Do not parse or cast the webhook request body." | CITED: same page |
| Payment events | `payment.authorized`, `payment.captured`, `payment.failed`, `payment.pending` (COD, Standard Checkout), `order.paid` | CITED: https://razorpay.com/docs/webhooks/payloads/payments/ |
| Refund webhook events | Not covered on the fetched page | UNVERIFIED |
| Capture | `POST https://api.razorpay.com/v1/payments/{id}/capture`; `amount` integer smallest unit (required), `currency` (required). Not in `authorized` state gives 400 "Payment is not in authorized state." | CITED: https://razorpay.com/docs/api/payments/capture.md |
| Auto-refund | "Only payments in the `authorized` state can be auto-refunded." Default window 3 days (dashboard). "Payments in the `captured` state are never auto-refunded." Auto-refund creates a refund entity and `captured` is `false` | CITED: https://razorpay.com/docs/payments/refunds/auto-refunds.md |
| Refund API | Both candidate URLs returned 404 (`/docs/api/refunds/create.md`, `/docs/api/payments/refund.md`). Refund on an uncaptured payment: not verified. Refund idempotency: not verified | UNVERIFIED |
| Webhook retry | Exponential backoff "for 24 hours after event creation timestamp." Non-2xx is a failure. If failures persist the webhook is disabled | CITED: https://razorpay.com/docs/webhooks/best-practices.md; https://razorpay.com/docs/webhooks/faqs/ (search snippet) |
| Webhook duplicates | At-least-once; use header `x-razorpay-event-id` (unique per event) | CITED: best-practices page |
| Webhook ordering | Not guaranteed | CITED: best-practices page |
| Webhook response timing | Respond within 5 seconds | CITED: best-practices page |
| Polling | "For business-critical, synchronous use cases, you may choose to poll our payment APIs as well." | CITED: best-practices page |
| Test mode | Mock bank page with Success and Failure buttons; OTP of 4 to 10 digits succeeds. Test cards `4386 2894 0766 0153` (not native OTP, uses 3DS) and `4895 1911 1111 1115` (native OTP). Test cards are rejected in live mode | MEDIUM: search snippets from https://razorpay.com/docs/payments/payment-gateway/s2s-integration/test-s2s/one-time/cards and the test-cards pages. One sandbox page says OTP/AFA is not supported in test mode (conflict, noted) |
| Rate limits | A request rate limiter exists; "Too many requests" error; exponential backoff recommended. No numbers found | MEDIUM: https://razorpay.com/docs/api/pagination (search snippet). Numbers UNVERIFIED |
| Idempotency header | Not found in fetched pages | UNVERIFIED |

### 2.2 Mapping onto the payment slot (`packages/contracts/slot-shapes/payment.json`, v0.1.0, Read this session)

| Slot handler | Razorpay mapping | Notes |
|--------------|------------------|-------|
| `createSession` | Create a Razorpay order with `amount` (minor units, paise) and `currency`, `receipt` = our attempt id. Return our `session_id` | Output has no client payload (gap P1) |
| `authorize` | Called by the storefront after Checkout returns. Verify signature with stored order id, GET the payment, require status `authorized` or `captured` | `token` is one string; three values are needed (gap P2) |
| `completeAction` | 3DS happens inside Checkout. The plugin cannot see 3DS; `completeAction` becomes "verify and fetch" | Semantics only; no shape change |
| `capture` | `POST /v1/payments/{id}/capture` with the authorized amount | Partial capture refused (Pitfall 9) |
| `voidPayment` | No verified void endpoint. Options in section 3 | Gap P4 (no error code for unsupported) |
| `refund` | Refund API unverified. Plugin keeps `refund_key` in its own table and returns the first result on repeat | Gap P5 |
| `getStatus` | Stored record; refreshed by finalize | none |
| `handleWebhook` | Verify `x-razorpay-signature` over raw body; dedupe on `x-razorpay-event-id`; map event to status; emit `payment.status_changed` | Gap P6 (dedupe precondition) |

### 2.3 Slot-shape gaps (payment)

| ID | Gap | Evidence (Read this session) | Proposed change | Versioned? |
|----|-----|------------------------------|-----------------|-----------|
| P1 | No client payload from `createSession` (PAY-02) | payment.json lines 16-19: output is only `session_id` and `status` | Add optional `client` object (for Razorpay: `order_id`, key id) | Yes, additive contract change; ARCH-01 diff first |
| P2 | `authorize` input is one `token` string | payment.json lines 23-25 | Add optional `provider_payload` (map) or allow object `token`; keep `token` for the template | Yes |
| P3 | No `pending` status | payment.json line 18 enum: `created,requires_action,authorized,captured,declined,canceled,refunded` | Add `pending` for async (UPI, COD); needed by ORD-05 | Yes, enum change |
| P4 | No error code for "operation not supported" | error-codes.json list (node read) has no such code | Add `not_supported` to the closed list | Yes |
| P5 | Refund idempotency relies on `refund_key` alone | payment.json line 118 rule: same key returns the first result | Plugin persists keys; contract unchanged | No |
| P6 | Dedupe uses precondition kind `row_absent` not declared in the data API | reference-store.mjs lines 449-461 (Read) | Declare `row_absent` in the data API and the database shape, or expose inbound dedupe as a plugin capability | Yes |
| P7 | No capture-timing or capture-window field | payment.json `capture` input has only `session_id` and optional `amount` | Record provider window in plugin settings; no shape change | No |
| P8 | Partial capture allowed by contract; Razorpay refuses it | capture rule not stated; docs quoted in 2.1 | Plugin returns `bad_input` for partial capture; document | No |

**Contract suite gap:** the payment suite has 4 cases (node count this session). Criterion 4 needs scenarios from Razorpay (section 4).

### 2.4 Test-mode 3DS and the recorded fake

- Real flow: Checkout opens, the shopper's 3DS step is on Razorpay's mock bank page in test mode, the success callback returns the signature triple, the server verifies and fetches the payment.
- Local tests (no credentials): a recorded fake behind the same slot (D-05a). Recordings are created by hand from the documented response shapes, never from live traffic. The same suite runs against the fake and the real plugin (D-105).
- Live test-mode run: separate command, needs test key id and secret from a file outside the repos (the Phase 4 vendor-probe pattern). Not run here: NOT RUN.

## 3. The three races and the reconciliation job (D-11)

### 3.1 Recommended state machine (host-owned attempt row)

| State | Meaning | Entered by | Left by |
|-------|---------|------------|---------|
| `held` | Stock reserved (`adjust` with `require gte`), `hold_expires_at` set | checkout start | session created, or hold expired |
| `awaiting_payment` | Provider session created; provider order id stored | `createSession` | authorized, failed, or hold expired |
| `authorized` | Signature verified and provider payment fetched with status `authorized` or `captured` | `authorize`, `completeAction`, webhook, or reconciliation | finalize |
| `order_created` (terminal) | Order committed with snapshot, number, outbox event | finalize, hold still valid or re-taken | none |
| `refund_pending` | Money captured (or authorized) but no order possible | finalize, hold cannot be re-taken | refund confirmed (terminal `refunded`) |
| `expired` (terminal) | Hold expired before authorization, no money moved | expiry job | none |

Transitions use a version guard: `data.update` with `expected_version`, or the precondition `version_is` (`reference-store.mjs` line 451). Only one writer wins.

### 3.2 Single convergence function

`finalize(attemptId)` is idempotent and is the only path that creates an order. Callers: `authorize` and `completeAction` (browser), the webhook handler (after dedupe), and the reconciliation job tick.

1. Load attempt; if `order_created`, return the existing order (replay-safe).
2. Fetch the provider payment (server-side). Require `authorized` or `captured` and amount match.
3. In one transaction: if hold valid, convert the hold; if hold expired, re-take with `adjust` `require gte`; if that fails, move to `refund_pending`.
4. Allocate the order number (`numbers`) keyed by the attempt; insert order with snapshot; emit `order.placed` through the outbox; update the attempt with a version guard.
5. Unique constraint on the attempt id in `orders` blocks any second order even if the idempotency key expired (Pitfall 11).

### 3.3 Three race scenarios and their proofs

| Race (D-11) | Ordering to force | Expected outcome | Primitive that carries it |
|-------------|-------------------|------------------|---------------------------|
| Webhook before browser | Deliver `payment.captured` webhook, then `completeAction` | Exactly one order; second path returns it | dedupe (inbound or batch precondition), finalize replay, unique attempt constraint |
| Hold expires mid-authorization | Injected clock advances past `hold_expires_at` between `createSession` and `authorize`; stock sold out | Either order (hold re-taken) or `refund_pending` then refunded; never both, never stock negative | guarded `adjust`, version guard, job tick |
| Kill after authorization | Child process exits at a named point after provider authorize and before order commit | After restart, reconciliation tick finds `authorized` with no order and finalizes or refunds | attempt row written before provider call, job tick lease, idempotent finalize |

### 3.4 Test technique under local-only CI

- **Fake provider with controllable ordering:** the recorded fake exposes `deliver(event)` and `advance(clock)` so the test chooses delivery order and time. No timers.
- **Clock injection:** outbox, idempotency, numbers, cache and job ticks all accept `clock` (verified option names: `createOutbox({ store, clock, ... })`, `createNumbers({ store, timeZone, clock, newId })`, `createJobTicks({ store, runnerId, clock, log })`, `createIdempotency` and the cache accept `clock`).
- **Kill-point harness:** reuse the existing cutover harness pattern: `packages/runtime/test/cutover/crash.test.mjs` with `crash-child.mjs` and `helpers/crash-writer.mjs` (file names located this session). The child takes a named kill point from an environment variable and calls `process.exit`. Copy the idea, write new code; do not import spike-lab code (MONOREPO-OVERRIDE section 8).
- **Run on PostgreSQL 18:** locks and `FOR UPDATE` semantics matter; SQLite proves only the contract. Use `npm run test:conformance-pg` (Docker-backed; section 9).

### 3.5 Reconciliation job

- Registered through `jobs.register` (plugin capability) and run by the job tick lock, so one runner per tick.
- Finds attempts in `authorized` with no order, and in `awaiting_payment` past `hold_expires_at` with a provider status of `authorized`.
- Resolves through `finalize`. Refund-path money goes through `refund` with a `refund_key` equal to the attempt id.

## 4. Contract suites for the six alpha slots (criterion 4, PLG-06)

Slot suites are generated stubs (`packages/plugin-sdk/slot-suites/<slot>.suite.mjs`, 4 lines each, `defineSuite('<slot>')`, Read this session for payment) that call `packages/plugin-sdk/src/slot-suite.mjs` (280 lines; exports `defineSuite`, `runHostCases`, `runPluginCases`, `runSlotSuite`, located by grep).

| Slot (alpha) | Shape file | Shape version | Shape cases (node count) | Handlers | Gap to criterion 4 | Scenarios to add (sources) |
|--------------|------------|---------------|--------------------------|----------|--------------------|----------------------------|
| database | `database.json` | not Read top-level; handler list verified by grep | 10 | 10 | Needs scenarios for `batch`, precondition kinds, and scope isolation | `row_absent` vs undeclared kind (P6); two-tenant isolation; `adjust` oversell at quantity boundary; migration lock |
| payment | `payment.json` | 0.1.0 | 4 | 8 | Razorpay scenarios missing; `pending` missing (P3) | Signature mismatch rejected; webhook duplicate by event id returns 200 duplicate; webhook before authorize; partial capture refused (P8); declined is result not error; `refund_rejected` over captured amount; `not_configured` without secret |
| fulfillment | `fulfillment.json` | 0.2.0 | 3 | 4 | Pickup (F1), tax class in rates (F2), ISO codes (F5) | Rates for pickup; zero rates; `not_configured` |
| tax | `tax.json` | 0.2.0 | 1 | 2 | Only 1 case; jurisdiction and rounding (T1); shipping tax class (T2); subdivision (T3) | Rate applied; rounding half-up per line; shipping tax; negative guard; golden vectors |
| notification | `notification.json` | 0.2.0 | 3 | 3 | No idempotency key on `send` (N1) | Duplicate send with same key; bounce is `failed` status not error |
| file-storage | `file-storage.json` | 0.2.0 | 2 | 4 | Base64 whole-file put conflicts with PRF-04 (F-FS1) | Streaming put; size limit returns `payload_too_large`; `..` path refused (already in suite) |

**Node counts** were computed this session by parsing each shape file: payment 4 cases, fulfillment 3, tax 1, notification 3, file-storage 2, database 10.

**Gate wiring:** no workspace defines `test:contract`, `test:route-policy`, `test:import-boundary`, `test:soak`, `test:load`, or `test:e2e` (package.json scripts read via node this session). Runtime defines `test:conformance-sqlite` and `test:conformance-pg`; `database-postgres` defines `test:conformance-pg`. Until plan 01 wires them, `npm run test:contract` prints NOT RUN. Plan 16 owns the six-slot suite run and the two-tenant run.

**Two-tenant core run:** runtime tenancy tests exist (`packages/runtime/test/tenancy/attacks.test.mjs`, `rls.test.mjs`, located by find). No two-tenant run covers core commerce plugins yet (new in plan 16).

**Slot-shape gaps that need a contract diff first (ARCH-01):** P1, P2, P3, P4, P6, F-FS1, N1, T1, T2, T3, F1, F2. Each is additive or enum-extending except P2 (input shape) and F-FS1 (streaming handlers); mark each as a versioned change with a changeset, and review the diff before any route code changes.

## 5. Catalog filtering, sorting, and the storefront read model

### 5.1 Query approach

- Keyset pagination with an opaque cursor, the same pattern as `encodeCursor` in `reference-store.mjs` (line 440).
- Allow-listed filter fields: category, collection, tag, price range, availability, option values (CAT-01, D-72). Anything else returns `filter_not_allowed`.
- Allow-listed sorts: price, newest, title (CAT-02). Anything else returns `sort_not_allowed`. Every sort appends `id` as the final key for stable paging.
- Price filter reads a per-store, per-currency effective price row (`price_minor`), precomputed on price write, to keep the read a single indexed scan.

### 5.2 Indexes (Postgres 18)

| Index | Columns | Serves |
|-------|---------|--------|
| products_handle_uq | `(tenant_id, store_id, handle)` unique | handle lookup |
| products_status_idx | `(tenant_id, store_id, status, created_at DESC, id)` | newest sort, status filter |
| products_title_idx | `(tenant_id, store_id, title, id)` | title sort |
| prices_effective_idx | `(tenant_id, store_id, currency, variant_id, price_minor)` | price filter and sort |
| inventory_levels_uq | `(tenant_id, store_id, variant_id, location_id)` unique | stock lookup |
| collection_members_idx / tag_members_idx | `(tenant_id, store_id, collection_id|tag_id, product_id)` | collection and tag filters |

These are a starting point. The planner confirms against the scope column design in the Phase 4 data layer; every table carries tenant and store (project rule).

### 5.3 Read model and invalidation

| Mutation | Invalidates | Mechanism |
|----------|-------------|-----------|
| Product or variant update | catalog list and product detail keys | outbox event `catalog.changed` in the same transaction |
| Price write | price and catalog list keys | same |
| Inventory adjust or reservation | stock and availability keys | same |
| Collection or tag membership change | collection and tag list keys | same |

- Cache: `createMemoryCache` (`packages/runtime/src/cache/memory-cache.mjs`) with `ttl_seconds` on every `set` (Pitfall 12). The shared provider `packages/runtime/src/providers/cache-shared.mjs` has `defaultTtlSeconds = 300` (grep) and polling (`pollMs`) for cross-instance invalidation.
- Invalidation happens after commit through the outbox relay (`packages/runtime/src/outbox/relay.mjs` `createRelay`). The stale window is at most one relay tick plus the TTL. The test asserts both bounds.
- Cache keys include tenant and store (MTS-08).

## 6. Public surface, guest lookup, publishable key, files

### 6.1 Publishable key with default-deny origins (API-01, API-02, D-13, MTS-08)

- Key: a store-scoped `pk_` token, stored hashed, with an allowed-origin list in store settings. Empty list allows no browser origin (D-13).
- Origin check: exact string match on the `Origin` header against the list. No wildcards. Missing `Origin` on a browser route is denied.
- Store resolution: the publishable key first, then the request host (API-02, MTS-08).
- Server-to-server: secret keys (API-03) with an api-key actor and RBAC roles, store-scoped. Not the publishable key (D-13).
- Policy shape: the current `public` policy accepts only `setup|sign-in|health|webhook` reasons (route.mjs line 7). Two options for the owner (Q-PUB): (a) add a `publishable` policy kind checked by the route wrapper, or (b) add a `storefront` reason. Option (a) is cleaner and keeps `public` narrow. Either change is a security-reviewed edit to `route.mjs`, and the route-policy check must list it.
- The origin check lives in the route wrapper, bound to the route, not in URL middleware (SEC-52). Hono CORS helpers are not used for the decision.

### 6.2 Rate limits (API-05, D-12, MTS-08)

- Per key and per IP: `createPublicLimiter` (`packages/runtime/src/http/public-limit.mjs`) with `DEFAULT_LIMIT` `{ capacity: 60, perSecond: 10 }` (grep this session). Stricter limits for login, checkout and password reset routes (API-05, tier 1.0).
- Bucket keys include the tenant and store (MTS-08). `createClientIpResolver({ trustedProxies })` resolves the client IP only through trusted proxies.

### 6.3 Guest order lookup (CUS-09, D-12)

- Route: public, reason from the chosen policy shape (Q-PUB). Input: order number and email.
- Response: identical 404-shaped body whether the order number is unknown or the email is wrong. Timing: fixed minimum latency (a test measures variance, not absolute time).
- Email compare: lowercase and trim both sides, then constant-time compare (`crypto.compare` capability, or Node `crypto.timingSafeEqual` in host code).
- Rate limit: `createPublicLimiter` keyed by IP and by order number.

### 6.4 Product image upload and serving (COR-14, PRF-04, MED-04, D-15)

**Conflict (Q3):** the slot-level contract is base64 whole-file `put` (file-storage.json line 10 input: `{ "path": "key", "content_base64": "b64", "content_type?": "string" }`; rule line 38, Read this session: "Content crosses as base64 and one call carries at most the SDK message size; larger files need the streaming interface of a later version."). PRF-04 says uploads are never buffered. The runtime's `readBody` buffers everything (Pitfall 2).

**Recommended design (requires owner approval of a versioned change):**
1. Add streaming handlers to the file-storage slot as a new contract version: `beginUpload` (returns upload id), `writeChunk` (bytes, offset), `commitUpload` (returns path, size, etag). Old `put`, `get`, `delete`, `list` stay.
2. The host upload route reads `request.body` as a web stream and forwards chunks to `writeChunk` with a counting limit. It never calls `readBody` for uploads.
3. The built-in `file-local` plugin writes to a temp file under the storage root with `stream.pipeline` and computes SHA-256 in-stream. Commit renames atomically.
4. Allowed types (MED-04, tier 1.0 but needed for upload safety): raster only (`image/jpeg`, `image/png`, `image/webp`, `image/gif`) by magic-byte sniff, not the client `Content-Type`. SVG is refused unless the setting opts in.
5. Serving: own route `GET /files/:id` streams `fs.createReadStream`, sets `Content-Type` from the stored type, `X-Content-Type-Options: nosniff`, and a cache header. Paths come from generated ids, never from user input. `..` is refused by the shape rule already tested in the file-storage suite.
6. Policy: upload needs a permission (`media:write`-style, matching `PERMISSION` regex); serving is public through the chosen public policy shape.
7. Do not use `serveStatic` or `bodyLimit` (SEC-53).

**Local-disk default:** D-15 says the built-in default streams to disk. The `file-local` plugin is the default implementation of the slot, so the host can rely on it without a cloud plugin.

## 7. Alpha release pieces (DX-05, DX-07, DX-08, D-16, D-18)

### 7.1 What exists (located this session)

| Item | Status | Path |
|------|--------|------|
| Release workflow | EXISTS, not run | `.github/workflows/release.yml` |
| Reusable CI | EXISTS (`workflow_call` at line 6 of `ci.yml`) | `.github/workflows/ci.yml` |
| Nightly workflow | EXISTS | `.github/workflows/nightly.yml` |
| Pull request template | EXISTS | `.github/pull_request_template.md` |
| CODEOWNERS, dependabot | EXISTS | `.github/CODEOWNERS`, `.github/dependabot.yml` |
| Issue templates | MISSING | `.github/ISSUE_TEMPLATE/` not present |
| SECURITY | MISSING | no `SECURITY*` at the repo root |
| ALPHA.md | MISSING | no `ALPHA*` at the repo root |
| Docs | README only | `docs/README.md` |
| Changesets | EXISTS | `.changeset/` |
| DCO | EXISTS | `DCO` at the root |

### 7.2 Release workflow review (read via grep and sed this session)

- Guard job requires `refs/heads/main`.
- Verify job reuses `./.github/workflows/ci.yml`.
- Publish job: `if: vars.RELEASE_ENABLED == 'true'`, `id-token: write`, `actions/setup-node` pinned SHA, `npm install -g npm@11.6.2`, `npm ci --ignore-scripts`, `npx --no-install changeset publish`.
- Gaps: no `environment:` key (Pitfall 16); no per-package `npm publish --dry-run` step (MONOREPO-OVERRIDE section 6 requires it before the first publish); provenance is not set explicitly; the first publish order (contracts, plugin-sdk, cli) is left to Changesets.
- Local checks: `actionlint` 1.7.7 and `zizmor` 1.5.2 are installed at the pins in `scripts/ci-local.sh` (`ACTIONLINT_PIN="1.7.7"`, `ZIZMOR_PIN="1.5.2"`, grep this session). `act` 0.2.99 is installed (`ACT_PIN="0.2.99"`).

### 7.3 Named developers check (D-16)

- File: `ALPHA-DEVELOPERS.md` (name is a suggestion) with a table of 10 empty rows.
- Check script: counts rows whose name cell is non-empty; passes at 5 to 10 entries.
- Placement (owner choice, Q-ALPHA): add to `ci:local` (blocks every merge until filled) or a separate phase-gate script (blocks only the phase gate). Recommended: separate phase-gate script, so development is not blocked.

### 7.4 ALPHA.md, SECURITY, issue templates (DX-05, DX-08, D-18)

- `SECURITY.md` at the root: reporting channel, disclosure timeline. The timeline is a fact the owner states. Avoid inventing numbers in the file; the owner fills the timeline.
- `.github/ISSUE_TEMPLATE/` with `bug_report.yml`, `feature_request.yml`, `config.yml`. Linted by `actionlint` where applicable and checked by the docs link check.
- `ALPHA.md`: what the alpha is, invite-only, how to request an invite, what is out of scope (section 8 links to the docs).

### 7.5 Publish order and provenance

- MONOREPO-OVERRIDE section 6 names the public npm packages: contracts, plugin-sdk, cli. database-postgres and plugin-template are not published.
- OIDC trusted publishing needs the trusted publisher configured on npm for each package by the owner (MONOREPO-OVERRIDE section 10). Not done here.
- Provenance on a private repository was not verified (Q10).

## 8. Documentation and docs site (D-18, D-19)

### 8.1 Docs set (D-18) and which plan updates each page

Every page is a Markdown file under `stallforge-monorepo/docs/`. Pages carry no plan or requirement numbers (`plan-ids:check`, `scripts/no-plan-ids.mjs`). Each fact is stated once and linked. Every README carries the "About the name" note.

| Page | Content | Updated by plan |
|------|---------|-----------------|
| `docs/index.md` (landing) | What Stallforge is, install, link to the plugin guide, About the name | 19 (scaffold), 20 (final read) |
| `docs/start-here.md` | Install, first run, setup, the scripted checkout | 01 (tracer), 20 |
| `docs/build-a-plugin.md` | Manifest, slots, SDK, test kit, `create` walkthrough | 16, 20 |
| `docs/guides/payment-plugin.md` | Payment plugin guide, Razorpay as worked example | 13 (contract), 15 (plugin), 20 |
| `docs/slots/database.md` | Database slot reference | 16 |
| `docs/slots/payment.md` | Payment slot reference | 13, 15 |
| `docs/slots/fulfillment.md` (shipping) | Shipping slot reference | 07, 16 |
| `docs/slots/tax.md` | Tax slot reference | 06, 16 |
| `docs/slots/notification.md` | Notification slot reference | 16 (and 08 if Q8 chosen) |
| `docs/slots/file-storage.md` | File storage slot reference | 12, 16 |
| `docs/http-api.md` | HTTP API: policies, idempotency header, public routes, error codes | 10, 12, 13, 17 |
| `docs/states.md` | Order, payment, stock states and transitions | 09, 13, 14, 04 |
| `docs/concepts.md` | Money in minor units, idempotency, scoping, deny by default | 01, 10 |
| `docs/contributing.md` | Local CI, commit rules, `ALPHA.md` link | 17, 20 |
| `docs/catalog.md` | Catalog reads, filters, sorts | 02, 11 |
| `docs/alpha.md` or `ALPHA.md` link | Invite-only alpha | 17 |

Plans not in this table with no behavior change update nothing (the rule in D-18 is "each plan that changes behavior").

### 8.2 VitePress facts (checked this session)

| Question | Answer | Source (tag) |
|----------|--------|--------------|
| Current stable version | `1.6.4` is the npm `latest` dist-tag. `2.0.0-alpha.21` is the `next` tag. Pin `1.6.4` exact (rules forbid `^`) | VERIFIED: `npm view vitepress dist-tags` (this session) |
| Node requirement | The getting-started page states, under prerequisites: "version 22 or higher." The page's version selector lists `2.0.0-alpha.21`, so the statement applies to that page version. The 1.6.4 page was not separately read | CITED: https://vitepress.dev/guide/getting-started |
| Node floor fit | Our floor is `>=24.15.0`, above 22, so the docs statement is satisfied. Npm metadata for `vitepress@1.6.4` has no `engines` field, so no Node claim comes from the registry (absent-evidence rule). Plan 19 runs `npm run docs:build` under Node 24.15 to confirm | VERIFIED: `npm view vitepress@1.6.4 engines` returned empty (absence, not a constraint) |
| Vite | `vite` `^5.4.14` is a declared dependency of 1.6.4 | VERIFIED: npm view (this session) |
| Base path | `base` default `/`. "It should always start and end with a slash." The project URL is `https://stallforge.github.io/stallforge-monorepo/`, so `base: '/stallforge-monorepo/'` (repo name from MONOREPO-OVERRIDE section 2) | CITED: https://vitepress.dev/reference/site-config; repo name from `.planning/MONOREPO-OVERRIDE.md` (read this session) |
| Built-in search | Yes: "VitePress supports fuzzy full-text search using an in-browser index thanks to minisearch." Enable with `themeConfig.search.provider: 'local'` | CITED: https://vitepress.dev/reference/default-theme-search |
| Dead links | `ignoreDeadLinks` default `false`; "When set to `true`, VitePress will not fail builds due to dead links." The page does not say whether external links are checked | CITED: https://vitepress.dev/reference/site-config |
| Clean URLs | `cleanUrls` default `false`; if enabled, the server must serve `/foo.html` for `/foo` | CITED: same page |
| Light and dark theme, edit links, sidebar | Not checked on the fetched pages | ASSUMED: verify in plan 19 against the default theme docs |

**Local link check (no extra dependency):**
1. VitePress build fails on dead internal links by default (`ignoreDeadLinks` default `false`), which covers internal links at build time with no extra code.
2. Orphan check (DOC-07): a small `scripts/docs-orphan-check.mjs` using `node:fs` lists Markdown files not linked from any other page. Node built-ins only.
3. External links: a `node:` script using the built-in `fetch` with a timeout, run only in the docs workflow or as a manual `npm run` script (network access needed; reported NOT RUN when offline). Not part of `ci:local` to keep the gate offline-safe.

### 8.3 `gh-pages` branch versus the project rule (D-19)

- Rule text (read this session from `.claude/rules/project-stallforge-context.md` line 31): "Extra branches beyond `main` and `active-dev`: none."
- The common rule (`.claude/rules/common-branches-and-releases.md`) says "The default model has two branches. A project may add a middle branch in the project context rule." A publish-only branch is not a work branch. D-19 approves the exception and says the plan updates the rule file.
- **Change the rule file** to: "Extra branches beyond `main` and `active-dev`: `gh-pages` only. It holds the built static docs site, written only by the local docs deploy script, as normal signed non-force commits with a DCO sign-off. It is never a work branch and never merged to `main`."
- Other rules still apply to `gh-pages`: signed commits (`common-git-commits`), DCO (project rule), no force push (common rule), no plan numbers in commit messages (commitlint in `commitlint.config.cjs`).
- Pages source is the `gh-pages` branch root. The deploy script builds into a temp directory, uses a `git worktree` or a separate clone, and commits only the output. It refuses to run if the output contains a `CNAME` file (D-19: no custom domain).
- The branch is not protected by the `main` ruleset. The owner sets branch protection for `gh-pages` if wanted (owner action, not done here).

### 8.4 GitHub Pages on a private repository (D-19 blocker)

- The repository is private first (MONOREPO-OVERRIDE section 2). D-19 expects a public project URL.
- GitHub docs (CITED: https://docs.github.com/en/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site): "To publish a GitHub Pages site privately, your organization must use GitHub Enterprise Cloud." Also CITED: https://docs.github.com/en/organizations/managing-organization-settings/managing-the-publication-of-github-pages-sites-for-your-organization (same sentence). These pages are about site visibility, not about publishing from a private repository.
- Free-plan publishing from a private repository: NOT CONFIRMED. Search snippets (not official pages) said public repositories on Free, and public and private repositories on Pro, Team, and Enterprise Cloud. The official limits page fetched this session did not contain the plan statement. Treat as unverified.
- **Consequence (owner note, 2026-12-06):** the docs stay in the monorepo and the monorepo becomes public later, so the first Pages publish waits for the repo to be public, unless the owner's plan allows Pages on private repos. Plan 19 builds and checks the site now; the publish step is a checkpoint reported as NOT RUN until then. Q-DOCS1 records the owner's choice.

### 8.5 Docs-site plan contents (plan 19)

- Task 1: add the `docs` workspace (private, `vitepress` exact `1.6.4` devDependency), update root `workspaces` and the lockfile; prove runtime image excludes it (Pitfall 15).
- Task 2: `docs/.vitepress/config.*` with `base: '/stallforge-monorepo/'`, `themeConfig.search.provider: 'local'`, sidebar, edit links, appearance (light and dark), `ignoreDeadLinks: false` (default).
- Task 3: `scripts/docs-orphan-check.mjs` (node built-ins) plus an `npm run docs:check` script; `npm run docs:build` builds; `npm run docs:deploy` is the local deploy (builds then commits output to `gh-pages`, signed, DCO, non-force), with a checkpoint before any push.
- Task 4: `.github/workflows/pages.yml` written, `actionlint` and `zizmor` run locally, reported as not run for the hosted result.

## 9. Environment availability

| Dependency | Required by | Available | Version | Fallback |
|------------|-------------|-----------|---------|----------|
| Node.js | all | Yes | 26.13.0 | n/a (floor 24.15) |
| npm | all | Yes | 12.2.2 | n/a |
| Docker | Postgres 18 conformance, `act` | Yes, daemon reachable | 29.9.3 | none; NOT RUN if missing |
| PostgreSQL 18 server | `test:conformance-pg`, race tests | Client `psql` 18.6 present; server via Docker per test-resources | psql 18.6 | Docker container |
| act | `ci:local` act jobs | Yes | 0.2.99 (matches pin) | NOT RUN if missing |
| actionlint | `ci:local`, workflow lint | Yes | 1.7.7 (matches pin) | — |
| zizmor | `ci:local`, workflow lint | Yes | 1.5.2 (matches pin) | — |
| Razorpay test key id and secret | live test-mode run | Not present in repo (by design) | — | Recorded fake; live run NOT RUN |
| GitHub remote and owner credentials | gh-pages push, release | Not checked here | — | Checkpoint; owner runs push |
| GitHub Pages availability for the private repo | docs publish | Unconfirmed (section 8.4) | — | Owner decision |
| `pg_ctl` | not needed | Missing | — | Docker |

**Missing with no fallback:** live Razorpay test run (credentials), GitHub Pages publish from the private repo (owner plan decision), hosted CI, npm publish (owner, D-02).

## 10. Validation Architecture

### 10.1 Test framework

| Property | Value |
|----------|-------|
| Framework | Node built-in test runner (`node --test`) across workspaces (existing pattern: root `test` script) |
| Config file | none; root `package.json` `scripts.test` |
| Quick run command | `npm test -w <workspace>` for the touched package |
| Full suite command | `npm test` (root: `scripts/lib` and `test` directories, then every workspace `test`) |
| Gate | `npm run ci:local` (exit 0 pass, 1 fail, 2 NOT RUN; never a pass) |

### 10.2 Phase requirement to test map (behavior list, not drafted code)

| Req | Behavior | Test type | Automated command | File exists? |
|-----|----------|-----------|-------------------|--------------|
| COR-09 | Client price ignored; server total | unit + golden vector | `npm test -w <pricing>` | Wave 0 |
| COR-10, SEC-02 | Same key twice: one order, one charge | conformance-pg + route | `npm run test:conformance-pg` | Wave 0 |
| COR-11, CDM-05 | Oversell under concurrency never happens | conformance-pg race | `npm run test:conformance-pg` | Wave 0 |
| INV-04 | Holds 15 min and 3 days | unit with clock | `npm test -w <inventory>` | Wave 0 |
| TST-02 | Test mode uses sandbox credentials only | unit | `npm test -w payment-razorpay` | Wave 0 |
| SEC-03 | Bad signature rejected; replay deduped | contract (payment suite) | `npm run test:contract` | partially (4 cases) |
| PAY-01 | 3DS test-mode flow through the recorded fake | contract + unit | `npm run test:contract` | Wave 0 |
| PLG-06 | Six slot suites pass | contract | `npm run test:contract` | partially |
| API-01, API-02 | Default-deny origin; key resolves store | route-policy | `npm run test:route-policy` | Wave 0 |
| COR-12 | Public routes expose only declared fields | route-policy | `npm run test:route-policy` | Wave 0 |
| PRF-03 | Read model TTL on every entry; invalidation by mutation | unit + conformance-pg | `npm run test:conformance-pg` | Wave 0 |
| PRF-04, COR-14 | Upload streams; size limit; raster only | unit + integration | `npm test -w file-local` | Wave 0 |
| CUS-09 | Wrong factor returns the same response as unknown order | route-policy + timing | `npm run test:route-policy` | Wave 0 |
| ARCH-51, ARCH-57 | No core import of plugin names; plugins import only SDK | import-boundary | `npm run test:import-boundary` | Wave 0 (stage undefined) |
| D-18 | Docs build, links, orphans, no plan ids | docs | `npm run docs:check` and `npm run plan-ids:check` | Wave 0 |
| DX-08 | Named developers 5 to 10 | phase-gate script | `npm run alpha:check` (name TBD) | Wave 0 |
| DX-07 | Release workflow linted; publish guarded | workflow lint | `actionlint` and `zizmor` via `ci:local` | exists (file) |

### 10.3 Stage and sampling

| Stage | Command | Runs when | Defined today |
|-------|---------|-----------|---------------|
| lint | `npm run lint` | every task | yes |
| typecheck | `npm run typecheck` | every task | yes |
| unit | `npm test` | every task (affected package), wave (full) | yes |
| contract | `npm run test:contract` | wave merge | NO (plan 01 defines) |
| route-policy | `npm run test:route-policy` | wave merge | NO (plan 01 defines) |
| import-boundary | `npm run test:import-boundary` | wave merge | NO (plan 01 defines) |
| conformance-sqlite | `npm run test:conformance-sqlite` | wave merge | yes (runtime) |
| conformance-pg | `npm run test:conformance-pg` | wave merge | yes (runtime and database-postgres) |
| race | `npm run test:races` (new name) | wave merge (plans 14, 15) | NO (plan 14 defines) |
| two-tenant | `npm run test:two-tenant` (new name) | phase gate and wave 9 | NO (plan 16 defines) |
| soak, load, e2e | `npm run test:soak`, `test:load`, `test:e2e` | nightly only | NO |
| docs | `npm run docs:check` | docs plans and phase gate | NO (plan 19 defines) |
| done gate | `npm run ci:local` | phase gate | yes (script exists) |

- **Fast (per task):** affected package `npm test`, `npm run lint`, `npm run typecheck`.
- **Full (per wave):** `npm test`, `npm run test:contract`, `npm run test:route-policy`, `npm run test:import-boundary`, `npm run test:conformance-sqlite`, `npm run test:conformance-pg`, `npm run test:races`.
- **Phase gate:** `npm run ci:local` plus `npm run plan-ids:check`, `npm run brand:check`, `npm run docs:check`, `npm run test:two-tenant`, and the alpha list check. Report every exit 2 as NOT RUN.

### 10.4 Wave 0 gaps (created by plan 01 unless noted)

- Stage scripts `test:contract`, `test:route-policy`, `test:import-boundary`, `test:races` (plan 14), `test:two-tenant` (plan 16).
- Recorded fake provider and its suite wiring (plan 15).
- Kill-point harness for checkout (plan 14), modeled on `packages/runtime/test/cutover/crash.test.mjs`.
- Docs workspace, `docs:check`, orphan check (plan 19).
- Alpha developers check (plan 17).

## 11. Security Domain

Security enforcement is enabled (no `security_enforcement: false` found in `.planning/config.json` by this session's read; the planner confirms).

### 11.1 ASVS categories

| ASVS Category | Applies | Standard control in this phase |
|---------------|---------|--------------------------------|
| V2 Authentication | yes (API keys, sign-in deferred) | API keys hashed; customer sign-in gap (Q2) |
| V3 Session Management | yes (customer session, API-04) | Opaque bearer token in HttpOnly cookie; SameSite per API-04 |
| V4 Access Control | yes | Route policy in the wrapper; deny by default (SEC-51); store scope on every table |
| V5 Input Validation | yes | Ajv2020 strict (SEC-54); size limits (SEC-02); file type by magic bytes |
| V6 Cryptography | yes | HMAC via SDK `crypto.hmac` (hex); constant-time compare; never hand-roll |
| V7 Error Handling and Logging | yes | Error codes from the closed list; no stack or SQL in responses (SEC-06) |
| V8 Data Protection | yes (addresses, email) | Guest lookup generic failure; logs redact email and secrets |

### 11.2 Known threat patterns

| Pattern | STRIDE | Standard mitigation |
|---------|--------|---------------------|
| Forged webhook | Spoofing | HMAC over raw body with webhook secret; constant-time compare; reject with 401 |
| Replayed webhook | Repudiation / Tampering | Dedupe on `x-razorpay-event-id` in the same batch as the state change |
| Price tampering | Tampering | Server totals (COR-09) |
| Oversell race | Tampering | Guarded `adjust` (Pattern 2) |
| Order enumeration on guest lookup | Information disclosure | Identical failure response; rate limit per IP and per order number |
| Origin spoofing on publishable key | Spoofing | Exact origin match, default deny |
| Upload of active content | Tampering | Raster only by magic bytes; SVG refused; `nosniff` on serve |
| Path traversal in storage | Tampering | Generated ids; `..` refused |
| Secret leakage | Information disclosure | Secrets as `type: "secret"` settings; read by host; never logged |
| Plugin sandbox overclaim | — | No sandbox claim (ARCH-56, SEC-59) |

## 12. Open Questions

Each question needs an owner answer before the plan it blocks. Under the rule "ask the owner open questions during the discussion", these are the questions to ask, not items to decide in the context file.

1. **Q1 Tier conflict.** Nine ids are tagged `[1.0]` in REQUIREMENTS.md but mapped to Phase 5 in the traceability table and in ROADMAP: PRF-03, SEC-03, API-05, DX-05, DX-07, MED-04, TST-01, TST-02, TST-03. Several are required by the success criteria (webhook signatures for criterion 2, SECURITY and release for criterion 5). **Research assumes they are in scope.** Confirm, or name the phase that owns them.
2. **Q2 Customer sign-in scope.** CUS-08 (separate customer and admin logins) and API-04 (customer session bearer token) need a login. CONTEXT defers "customer accounts and sign-in" to Phase 6. Choose: (a) Phase 5 delivers the data model and actor types only, with no login UI or route, and CUS-08 and API-04 are satisfied at the model level; or (b) move sign-in into Phase 5.
3. **Q3 File upload streaming (blocking for plan 12).** PRF-04 forbids buffering; the file-storage slot is base64 whole-file; `readBody` buffers. Approve a versioned slot change adding streaming handlers (section 6.4), or have the host stream directly to the built-in local-disk provider outside the slot (this bypasses the slot contract and contradicts D-15's intent of using the slot default).
4. **Q4 Razorpay void and refund semantics (blocking for plan 15 race path).** Docs fetched do not confirm a void for uncaptured authorizations or a refund endpoint for uncaptured payments. The capture window reads 3 days on the dashboard and 7200 minutes in the API capture setting (search snippet). Recommended: race path uses capture then refund (refund of a captured payment is documented in the auto-refund page's "refund you initiate" language). Alternative: wait for auto-refund (up to 3 days). Confirm.
5. **Q5 Razorpay SDK.** Recommended: no SDK, `fetch` and `crypto` only, which avoids a new runtime dependency. Confirm no exception is needed.
6. **Q6 Purge of test orders (TST-03) versus "never deleted" (D-09).** Confirm that purge deletes test-mode orders and their rows, while issued numbers are never reused, never reissued and never deleted from the number series.
7. **Q7 Async payment definition (ORD-04 versus ORD-05).** ORD-04 says an order is created only after authorization; ORD-05 creates a pending order for async payments. Define "confirmed" for an async method (the provider accepted the payment as `pending`) and confirm it is an order state, not an authorization.
8. **Q8 Notification reference provider.** Which notification plugin ships in alpha for the notification slot suite (a local feed or log provider is the suggestion), and whether `send` gains an idempotency key (N1) as a versioned change.
9. **Q9 Pickup location and shipping tax class.** Plugin-internal storage (no shape change) or a versioned shape change (F1, F2, T2).
10. **Q10 Release provenance and staged approval.** `release.yml` has no `environment:` key. MONOREPO-OVERRIDE section 6 requires staged publishing with human approval. Confirm the GitHub Environment and reviewer. Also confirm provenance for a private repository: the registry-side behavior was not verified, so do not claim provenance until the repo is public or verified.
11. **Q11 Live Razorpay test-mode run.** No credentials exist in the repo. Confirm the alpha gate passes with the recorded fake and the live run reported NOT RUN.
12. **Q12 Razorpay receipt and idempotency.** Confirm the plugin uses the checkout attempt id as Razorpay `receipt` (documented: a second create with the same receipt is rejected). Idempotency header: not documented on fetched pages; confirm nothing relies on it.
13. **Q13 OpenAPI.** ARCH-53 (project rule) expects an OpenAPI 3.1 document in `packages/contracts` with a Redocly lint. No OpenAPI document exists (grep this session). Is an OpenAPI document in scope for Phase 5? No ID in the 70 owns it.
14. **Q-PUB Public policy shape.** Choose the publishable-key and public-read policy: a new `publishable` policy kind (recommended) or a new `storefront` public reason (section 6.1). Either edits `route.mjs` and needs the route-policy check to list it.
15. **Q-ALPHA Named-developer check placement.** `ci:local` (blocks every merge until filled) or the phase-gate script only (recommended).
16. **Q-DOCS1 GitHub Pages availability.** Pages from the private repository needs a plan that allows it (section 8.4), or the repository becomes public. Owner decides; until then D-19's publish step is blocked.
17. **Q-DOCS2 Rule edit for gh-pages.** D-19 approves the exception and the plan edits `.claude/rules/project-stallforge-context.md` line 31 (section 8.3). Confirm the wording in section 8.3 before plan 19 edits the rule.
18. **Q-DOCS3 Pages source.** Branch-based (`gh-pages`, local deploy, D-19) versus Actions artifact (needs a hosted runner, D-01 says none). Recommended: branch-based as decided; the workflow is written for later.

## 13. Plan Split (ordered, waves, ownership, verify commands)

Each plan is at most 4 tasks. Every task ends with its tests and the docs page update (D-18). Each id is owned by exactly one plan (checked this session: 70 ids, 0 duplicates, 0 missing). Plans with an empty id list own no requirement and are folded into the ids named in D-18.

Package names below are suggestions (D-03). The verify commands use root scripts. Commands that do not exist until a named plan creates them are marked.

| Plan | Wave | Owns (ids) | Depends on | Tasks (max 4) | Local verify |
|------|------|-----------|------------|---------------|--------------|
| **01 Tracer: scripted manual checkout on PostgreSQL** | 1 | COR-04, COR-05, COR-09, COR-10, SEC-02, CDM-02, ORD-04 | none | (1) define `test:contract`, `test:route-policy`, `test:import-boundary` in owning packages so no stage prints NOT RUN; (2) failing end-to-end API script (browse, cart, manual shipping, manual pay, order) on PG18; (3) minimal catalog, cart, tax-zero, shipping-zone stubs behind slots; (4) order transaction with snapshot, idempotency key, outbox event, `start-here.md` | `npm run lint && npm run typecheck && npm test -w <pkg> && npm run test:conformance-pg && npm run test:contract` |
| **02 Catalog core** | 2 | COR-01, PRD-01, PRD-03, CAT-01, CAT-02, CAT-04, COR-08 | 01 | (1) product, variant, options, grams and mm; (2) collections, tags, types; (3) allow-listed filters and sorts with keyset cursor; (4) plugin table isolation test; `catalog.md` | `npm test -w <catalog> && npm run test:conformance-pg` |
| **03 Pricing** | 3 | CDM-03, PRD-08 | 02 | (1) price table with validity and minimum quantity; (2) quantity rules enforced in cart input; (3) golden money vectors under `packages/contracts/vectors` wired to pricing; (4) effective price column and index | `npm test -w <pricing> && npm run test:conformance-pg` |
| **04 Inventory** | 3 | COR-11, COR-17, CDM-05, INV-01, INV-02, INV-04 | 02 | (1) stock ledger and reservations; (2) guarded adjust reserve, release, backorder matrix; (3) location priority; (4) hold settings 15 min and 3 days and expiry job with lease lock | `npm run test:conformance-pg && npm test -w <inventory>` |
| **05 Cart** | 4 | COR-03, PRD-02 | 03, 06, 07 | (1) cart lines and currency; (2) addresses and selected shipping option; (3) shipping skipped when no line requires it; (4) totals from pricing, tax, shipping | `npm test -w <cart> && npm run test:contract` |
| **06 Tax (manual rate table)** | 3 | COR-07, TAX-01, TAX-02, TAX-03, CDM-04 | 02 | (1) rate table by country, region, tax class, validity, priority; (2) zero tax when no rule; (3) per-line rounding and jurisdiction on order lines (T1); (4) tax suite cases (section 4) | `npm run test:contract && npm test -w <tax>` |
| **07 Shipping (manual zones)** | 3 | COR-06, SHP-01, SHP-02 | 02 | (1) zones by country and region lists; (2) flat, free-over-threshold, pickup with location (F1); (3) delivery estimate and tax class (F2); (4) fulfillment suite cases | `npm run test:contract && npm test -w <shipping>` |
| **08 Customers and addresses** | 3 | COR-02, CUS-08, CUS-09, CDM-13, CDM-14 | 01 | (1) customer and address entities; ISO country and subdivision (T3); (2) guest checkout without customer row; (3) actor types separated (model level, Q2); (4) guest lookup helper (generic failure, timing) | `npm test -w <customers> && npm run test:route-policy` |
| **09 Orders core** | 4 | ORD-01, ORD-02, ORD-03, ORD-05, ORD-06, ORD-10, CDM-06, CDM-07, NUM-05, TST-01, TST-03 | 01, 04 | (1) four dimensions, default sets, manifest states, transition log; (2) payment ledger and capture setting; (3) pending order and staff pre-payment order (Q7); (4) test-mode flag, series, purge rule (Q6) | `npm run test:conformance-pg && npm test -w <orders>` |
| **10 Public API and keys** | 4 | API-01, API-02, API-03, API-04, API-05, MTS-05, MTS-08, COR-12 | 01, 08 | (1) publishable key and origin list, default deny; (2) policy shape (Q-PUB) and route-policy list; (3) store resolution and rate-limit keys with tenant and store; (4) secret keys as api-key actors; field allow-list per public route | `npm run test:route-policy && npm run test:import-boundary` |
| **11 Storefront read model** | 5 | PRF-03 | 02, 03, 04 | (1) cache wrapper with TTL on every set; (2) outbox `catalog.changed` events; (3) relay invalidation with stale-window test; (4) catalog, price and stock reads served from cache | `npm run test:conformance-pg && npm test -w <readmodel>` |
| **12 Files** | 3 | COR-14, PRF-04, MED-04 | 10 (route policy) | (1) file-storage streaming contract (Q3, versioned); (2) streaming reader with counting limit; (3) local-disk `file-local` with magic-byte raster check and atomic rename; (4) serving route and `files.md` | `npm test -w <file-local> && npm run test:contract` |
| **13 Payment contract and manual provider** | 5 | PAY-02, PAY-03, TRU-05 | 01, 09 | (1) versioned payment contract diff (P1, P2, P3, P4) reviewed before code; (2) manual provider approves without calling anyone; (3) multi-provider ledger rows (PAY-03); (4) provider calls carry idempotency keys and are not retried if non-idempotent (TRU-05); `payment.md` | `npm run test:contract && npm run test:conformance-pg` |
| **14 Races and reconciliation** | 6 | SEC-03 | 13 | (1) attempt state machine and `finalize`; (2) webhook verify, dedupe (resolve P6), 200 within 5 seconds; (3) kill-point harness and the three named races; (4) reconciliation job tick with lease lock; `states.md` | `npm run test:races && npm run test:conformance-pg` (test:races defined here) |
| **15 Razorpay reference plugin** | 7 | PAY-01, TST-02 | 13, 14, 12 (for hosted assets, none) | (1) from `templates/plugin-template` via `@stallforge/cli create`, `network` domain `api.razorpay.com`; (2) create order, signature verify, capture, refund (Q4); (3) recorded fake behind the slot, same suite; (4) test-mode credentials from file outside repos, NOT RUN without them; `payment-plugin.md` worked example | `npm test -w <payment-razorpay> && npm run test:contract && npm run test:races` |
| **16 Slot suites and two-tenant run** | 8 | PLG-06 | 13, 14, 15, 12 | (1) suites for database, payment, fulfillment, tax, notification, file-storage (section 4 table); (2) `test:two-tenant` stage across core plugins; (3) notification reference (Q8); (4) slot reference pages (six) | `npm run test:contract && npm run test:two-tenant && npm run test:conformance-pg` |
| **17 Alpha pieces** | 9 | DX-05, DX-08 | 16 | (1) `SECURITY.md`; (2) `ALPHA.md`, issue templates; (3) named-developer template and phase-gate check (D-16); (4) `contributing.md` | `npm run docs:check && npm run alpha:check` (alpha:check defined here; reports NOT RUN until owner fills 5 to 10 rows, not passed) |
| **18 Release workflow** | 9 | DX-07 | 17 | (1) add `environment:` with reviewers (Q10); (2) per-package `npm publish --dry-run` step; (3) provenance and OIDC notes; (4) actionlint and zizmor at pins | `npx actionlint` and `npx zizmor .github/workflows` (or via `npm run ci:local`); hosted result NOT RUN |
| **19 Docs site scaffold (D-18, D-19)** | 2 | none (folded into DX-08 and PLG-06 per D-18) | 01 (start-here page exists) | (1) `docs` workspace with exact `vitepress@1.6.4`; root lockfile; runtime image excludes it (Pitfall 15); (2) config with `base: '/stallforge-monorepo/'`, local search, sidebar, edit links, appearance, landing page with About the name; (3) orphan check `scripts/docs-orphan-check.mjs`, `docs:check`, `docs:build` under Node 24.15, local `docs:deploy` with signed non-force commits and checkpoint before push; (4) `pages.yml` written and linted, hosted result NOT RUN; rule file edit (section 8.3, Q-DOCS2) | `npm run docs:build && npm run docs:check` (after Task 1 and 2) |
| **20 Closing docs check and phase gate** | 10 | none (closes D-18) | 17, 18, 19 | (1) read-through of every page end to end for a reader who has never seen the code; (2) remove duplicate facts, link instead (DOC-01); (3) `plan-ids:check`, `brand:check`, `docs:check`; (4) run `npm run ci:local` and list every exit 2 as NOT RUN | `npm run ci:local && npm run plan-ids:check && npm run brand:check && npm run docs:check` |

**Docs page updates per plan (D-18):** each plan's table row and section 8.1 name the pages it updates. Each plan's definition of done includes its page update in the same change.

**Wave order note:** plan 19 is wave 2 (parallel with 02) so later plans can add their pages to a building site. Plan 12 depends on the route policy from plan 10 for its routes, so 12 runs in wave 5 with 10 finished, not wave 3; the planner moves it if the route wrapper is ready earlier.

## Sources

### Primary (HIGH: fetched official or in-repo Read this session)

- Razorpay Create an Order: https://razorpay.com/docs/api/orders/create.md (fetched)
- Razorpay Orders index: https://razorpay.com/docs/api/orders/ (fetched)
- Razorpay build integration (signature): https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/build-integration/ (fetched)
- Razorpay webhook signature validation: https://razorpay.com/docs/webhooks/validate-test/ (fetched)
- Razorpay webhook payload events: https://razorpay.com/docs/webhooks/payloads/payments/ (fetched)
- Razorpay webhook best practices: https://razorpay.com/docs/webhooks/best-practices.md (fetched)
- Razorpay auto-refunds: https://razorpay.com/docs/payments/refunds/auto-refunds.md (fetched)
- Razorpay capture a payment: https://razorpay.com/docs/api/payments/capture.md (fetched)
- VitePress getting started: https://vitepress.dev/guide/getting-started (fetched)
- VitePress site config: https://vitepress.dev/reference/site-config (fetched)
- VitePress default theme search: https://vitepress.dev/reference/default-theme-search (fetched)
- GitHub Pages visibility: https://docs.github.com/en/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site (fetched)
- GitHub org Pages publication: https://docs.github.com/en/organizations/managing-organization-settings/managing-the-publication-of-github-pages-sites-for-your-organization (fetched)
- npm registry: `npm view vitepress` and `npm view vitepress@1.6.4 dependencies` (this session)
- In-repo files read with the Read tool this session: `packages/contracts/slot-shapes/payment.json` (all 203 lines), `packages/contracts/slot-shapes/fulfillment.json` (all), `packages/contracts/slot-shapes/tax.json` (all), `packages/contracts/slot-shapes/notification.json` (all), `packages/contracts/slot-shapes/file-storage.json` (all), `packages/plugin-sdk/slot-suites/payment.suite.mjs`, `packages/contracts/src/data-api/reference-store.mjs` lines 440-471, `.planning/phases/05-*/05-CONTEXT.md`, `.planning/MONOREPO-OVERRIDE.md`, `.planning/ROADMAP.md` lines 100-125, `.planning/STATE.md`, `.planning/REQUIREMENTS.md` (per-id lines)

### Secondary (MEDIUM: search snippets, official domains, not fetched)

- Razorpay test-mode card and OTP rules: https://razorpay.com/docs/payments/payment-gateway/s2s-integration/test-s2s/one-time/cards (search snippet)
- Razorpay capture settings: https://razorpay.com/docs/payments/payments/capture-settings/api/ (search snippet, "7200 minutes")
- Razorpay webhook FAQs (retry and log window): https://razorpay.com/docs/webhooks/faqs/ (search snippet)
- Razorpay pagination and rate limiter: https://razorpay.com/docs/api/pagination (search snippet)
- GitHub Pages plan statements (conflicting search snippets): https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages (fetched; no plan statement), https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits (fetched; no plan statement)

### Tertiary (LOW: ASSUMED, must be verified in a plan)

- Razorpay refund endpoint and semantics on uncaptured payments (both candidate pages 404)
- Razorpay idempotency header (not found)
- Razorpay rate-limit numbers (not found)
- VitePress dark theme, edit links, sidebar behavior in the default theme (not checked)
- GitHub Pages availability for a private repository on the Free plan (unconfirmed)
- Node floor compatibility of `vitepress@1.6.4` beyond the docs statement (verify by running `docs:build` under Node 24.15)

## Metadata

**Confidence breakdown:**
- Standard stack: MEDIUM. In-repo modules exist and were located; allow-list versions were located by grep and need a Read before quoting. VitePress version verified in the registry.
- Architecture: HIGH for the primitives (located, signatures read), MEDIUM for the commerce design (new code).
- Payment mapping: MEDIUM. Signature, webhook and capture facts are official; refund and void are unverified.
- Pitfalls: HIGH for the in-repo gaps (quoted), MEDIUM for Razorpay behavior.
- Docs site: MEDIUM. VitePress facts cited; GitHub Pages private-repo availability unconfirmed.

**Discrete-value provenance:** values from the Read tool are tagged VERIFIED. Values located by grep, sed, or node one-liners (allow-list versions, `PERMISSION` and `PUBLIC_REASON` regexes, `DEFAULT_LIMIT`, `TTL_MS`, `MAX_TTL`, error code names, package.json scripts) are tagged ASSUMED where they are quoted as discrete values. Each plan must Read its source file before quoting these values.

**Not run in this research (reported honestly):** `npm run ci:local`, `npm run test:*`, the Razorpay live test-mode run, `npm run docs:build`, and any hosted workflow. No code was changed.

**Research date:** 2026-12-06
**Valid until:** 2026-01-06 for Razorpay behavior (fast-moving API; reverify at plan time). 2026-03-06 for VitePress and GitHub Pages facts.
