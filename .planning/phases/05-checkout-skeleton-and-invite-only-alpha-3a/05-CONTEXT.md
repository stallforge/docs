# Phase 5: Checkout skeleton and invite-only alpha (3a) - Context

Monorepo: read .planning/MONOREPO-OVERRIDE.md first; it overrides repository, path, publishing and testing mechanics (D-104, D-105, D-106).

**Gathered:** 2026-12-06
**Status:** Ready for planning
**Mode:** YOLO: Claude decided each gray area from the roadmap success criteria, the decision log (D-39, D-50, D-73, D-76, D-104 to D-106), the Phase 4 context and the real monorepo layout. The owner can revise any decision. The three choices the documents did not settle (payment processor, alpha developer list, npm release gate) were put to the owner on 2026-12-06 and are decided below (D-05, D-16, D-02).

<domain>
## Phase Boundary

A shopper completes a real checkout end to end through the API on PostgreSQL, on core plugins plus one first-party reference payment plugin, and the invited developers (1 to 10, the maintainer first) can try the alpha.

In this phase: catalog, pricing, tax, shipping, cart, inventory, orders and customer-facing order numbers, guest order lookup, the manual payment provider, the reference payment plugin with 3-D Secure in test mode, payment race handling and reconciliation, the six alpha slot contract suites (database, payment, shipping, tax, notification, file), the two-tenant core run, local image upload and serving, publishable keys with a default-deny origin list, the storefront read model with cache invalidation, and the alpha release pieces (`ALPHA.md`, issue templates, `SECURITY`, named developer list, npm OIDC publishing).

Not in this phase (Phase 6 or later): discounts, outbound webhooks, customer accounts and sign-in, fulfillment and refund workflows, translations, privacy tooling, bulk APIs, admin UI, signed registry, storefront starter, child-process plugins, search, Redis.

Requirements: 70 ids, listed in ROADMAP.md under Phase 5. Each is owned once.
</domain>

<decisions>
## Implementation Decisions

### Verification model (owner instruction, 2026-12-06)
- **D-01:** The GitHub Actions runner is exhausted, so hosted CI cannot run. Every plan verifies with local commands only: `npm run ci:local` at the monorepo root as the done gate, plus the per-stage scripts (`npm run test:contract`, `test:route-policy`, `test:import-boundary`, `test:conformance-sqlite`, `test:conformance-pg`, `test:soak`, `test:e2e`) and `npm run lint`, `typecheck`, `test`. No plan task says "wait for a workflow run" or "CI is green on GitHub". `ci:local` exit 2 means a step was not run, and the plan summary says so; it never counts as a pass. Workflow files are still written and linted locally, but their hosted result is reported as not run. **Reversibility:** reversible.
- **D-02:** The hosted-only parts of the roadmap (npm OIDC trusted publishing from GitHub-hosted runners, success criterion 5) are built and reviewed locally but cannot be proven here. The phase gate passes with this gap listed as "built and linted locally, not run on a hosted runner" (owner decision, 2026-12-06). The owner runs the release workflow once when runner capacity returns; until then no package is published by this phase. **Reversibility:** costly: publishing to npm cannot be undone.

### Where the work lives
- **D-03:** Core commerce plugins are built on the same SDK as community plugins, in the monorepo under `plugins/` beside `database-postgres`, one folder per plugin (catalog, inventory, pricing, tax, shipping, cart, orders, payment-manual, and so on). Core code names no plugin and plugins import only the SDK (project rule). The exact folder and package names are Claude's discretion. **Reversibility:** costly: folder and package names are published scope names once released.
- **D-04:** The six alpha slots map to existing slot shapes in `packages/contracts/slot-shapes/`: database, payment, `fulfillment` (this is the shipping slot), tax, notification, `file-storage`. No new slot shape is created for shipping. Each slot gets a contract suite, and the payment suite includes scenarios taken from the real reference plugin (criterion 4). **Reversibility:** costly.
- **D-05:** The reference payment plugin is built from `templates/plugin-template` using `@stallforge/cli create`, as a plugin outside the core runtime image build, to prove the template works for a real provider. It lives in the monorepo under `plugins/`. No card data touches the platform: hosted fields or redirect only (PAY-01).
- **D-05a:** The reference payment plugin targets **Razorpay** (owner decision, 2026-12-06), in test mode, using Razorpay's hosted Checkout so card entry and 3-D Secure happen on Razorpay's side. Order confirmation relies on Razorpay's signed webhook and a server-side payment fetch, never on the browser's success callback alone. Test-mode key id and secret come from a file outside the repositories (the vendor-probe pattern from Phase 4) and are never committed or defaulted. Tests use a recorded fake behind the payment slot, checked by the same contract suite as the real plugin (D-105); a live test-mode run is a separate local command and is reported as not run when no credentials are present. Amounts map to integer minor units (paise for INR). **Reversibility:** reversible.

### Money, orders and state (carried forward, not reopened)
- **D-06:** Money is integer minor units with a currency code and the server computes every total; a client-supplied price is ignored (project rule, criterion 1). The golden money and tax vectors pass in pricing, tax and orders (criterion 3).
- **D-07:** Order state uses the four dimensions and default state sets of D-73, stored as extensible strings with a transition log. The order is created after the payment provider confirms authorization; capture is automatic at placement by default. A pending-payment order holds stock longer (D-76: 15 minutes during checkout, 3 days for pending payment, both store settings). **Reversibility:** costly.
- **D-08:** Stock changes use the Phase 4 `adjust` primitive with an `available` column; checkout never reads then writes. Concurrent checkouts must never oversell (criterion 3). Reservation expiry runs as a scheduled job through the Phase 4 job tick lock. **Reversibility:** costly.
- **D-09:** Orders carry an immutable snapshot of prices, tax and address at purchase and a per-store customer-facing number from the Phase 4 number series. Issued numbers are never updated or deleted. **Reversibility:** one-way: published order data cannot be re-snapshotted.
- **D-10:** Checkout and every mutating route declare `idempotent: true` and use the Phase 4 idempotency layer. Retrying with the same key creates one order and one charge. Events go through the transactional outbox. **Reversibility:** costly.

### Payment races and reconciliation
- **D-11:** Three races each end in exactly one order or an automatic void, each proven by a named test: webhook arrives before the browser returns; the stock hold expires while authorization is in flight; the process is killed after authorization. A reconciliation job finds paid-but-no-order cases and resolves them (create the order if the hold can be re-taken, otherwise void). Inbound payment webhooks dedupe through the Phase 4 `inbound_events` table. **Reversibility:** costly.

### Guest access and public surface
- **D-12:** A guest retrieves an order through a rate-limited lookup using the order number plus a second factor (the order's email), reusing the Phase 4 public-route token bucket. The response never reveals whether an order number exists when the second factor is wrong. **Reversibility:** reversible.
- **D-13:** A publishable key with a default-deny origin list resolves the store for public requests. An empty origin list allows no browser origin. Server-to-server calls use normal credentials, not the publishable key. **Reversibility:** costly.
- **D-14:** Public catalog reads support filters on category, collection, tag, price and availability and sorts on price, newest and title (criterion 1). The storefront read model serves catalog, price and stock reads from the in-process cache provider and is invalidated by the mutations that change them, with a TTL on every entry (Phase 4 cache decisions). **Reversibility:** reversible.

### Files
- **D-15:** Product image uploads stream to local disk through the file slot's built-in default and are served by the runtime. Cloud storage and CDN stay out of scope (project context). **Reversibility:** reversible.

### Alpha release
- **D-16:** `ALPHA.md`, issue templates, a `SECURITY` file and a list of 1 to 10 named developers are repository files; the developer list is a table of GitHub handles plus a check that fails the phase gate until it holds 1 to 10 entries (owner decision, 2026-12-06; amended 2026-12-06: the minimum is one developer, the maintainer `jeenlabs` taken from the git config user name, no email addresses). **Reversibility:** reversible.

### Plan shape
- **D-17:** The phase splits into many plans, each at most 4 tasks, built in numeric order, tracer first (one end-to-end checkout slice on the manual payment provider before any breadth), then breadth per domain, then the reference payment plugin and races, then slot suites and the two-tenant run, then the alpha pieces and the gate. The planner decides the exact split and waves. **Reversibility:** reversible.

### Developer documentation
- **D-18:** Developer documentation for the open-source alpha is part of this phase, folded into DX-05, DX-07, DX-08 and PLG-06 and into every plan's definition of done (owner decision, 2026-12-06; no new requirement, so no displacement under the tier freeze). It lives in `stallforge-monorepo/docs/`: start here (install, first run, setup), build a plugin (manifest, slots, SDK, test kit, `create` walkthrough), a payment plugin guide using the Razorpay plugin as the worked example so a developer can write a Stripe or other provider plugin, one reference page per alpha slot, the HTTP API, order, payment and stock states, concepts (money in minor units, idempotency, scoping, deny by default), and contributing (local CI, commit rules, `ALPHA.md`). Each plan that changes behavior updates the matching page in the same change, and one closing docs plan checks the whole set reads end to end for a developer who has never seen the code. Docs carry no plan or requirement numbers, state each fact once and link to it, and every README carries the "About the name" note. A local link check runs in `ci:local` or its own `npm run` script. **Reversibility:** reversible.

- **D-19:** The docs publish as a GitBook-style static site on GitHub Pages (owner decision, 2026-12-06). Generator: **VitePress**, a private dev-only workspace under `stallforge-monorepo/docs/` with an exact pinned version and the root lockfile; it never enters a runtime package, so the runtime dependency allow-list is untouched (the plan states the reason, per the working agreement). Features required: sidebar navigation, built-in search, light and dark theme, edit links, and a local link check. No custom domain and no domain requirement: the site serves from the default project URL (organization `github.io` plus the repository name), the site base path comes from one setting, and no `CNAME` file exists. Deploy: a local npm script builds the site and commits only the static output to a `gh-pages` branch, as normal non-force commits, because the hosted runner is exhausted (D-01). A Pages workflow is also written and linted for later and reported as not run. The `gh-pages` branch is an exception to the "no extra branches" line in the project context rule; the plan updates that rule file in the same change and the owner approves it by this decision. Pushing needs the repository remote and the owner's credentials, so the push step is a checkpoint and is reported as not run until the owner runs it. The docs stay in the monorepo, and the monorepo becomes public later (owner, 2026-12-06), so the docs are written as public text from the start: no secrets, no personal names, no internal planning references. The first publish to GitHub Pages waits until the repository is public unless the owner's plan supports Pages on a private repository; the plan reports the publish as not run until then. The site also gets a short landing page (what Stallforge is, install, link to the plugin guide) and the "About the name" note. **Reversibility:** reversible.

### Owner answers after research (2026-12-06)
- **D-20:** The nine ids tagged `[1.0]` but mapped to this phase (PRF-03, SEC-03, API-05, DX-05, DX-07, MED-04, TST-01, TST-02, TST-03) stay in this phase. The roadmap mapping stands and no tier changes. **Reversibility:** reversible.
- **D-21:** Customer sign-in stays in Phase 6. This phase delivers the customer actor type (separate from admin) and the customer session token shape, tested at model level, with no login route or UI. CUS-08 and API-04 are met at model level. **Reversibility:** reversible.
- **D-22:** File uploads stream through a versioned change to the `file-storage` slot shape that adds streaming handlers, so any storage plugin can stream. The HTTP layer stops buffering whole upload bodies for that route. The local-disk provider implements the new handlers. **Reversibility:** costly: a slot shape version bump that plugins build against.
- **D-23:** The automatic undo in the hold-expiry and process-kill races, and in reconciliation, captures the authorized Razorpay payment and then refunds it. The plan verifies this path against Razorpay's refund documentation (the researcher could not fetch the refund endpoint page) before building it, and stops at a checkpoint if the docs contradict it. **Reversibility:** reversible.
- **D-24:** An async payment method (the provider accepts the payment as pending) creates the order in a pending order state with the longer stock hold. Pending is an order state, not an authorization; payment state stays not-paid until funds are confirmed. ORD-04 (order after authorization) applies to synchronous methods. **Reversibility:** costly.
- **D-25:** An OpenAPI 3.1 document and its lint are deferred to a later phase. The alpha docs describe the HTTP API by hand. **Reversibility:** reversible.
- **D-26:** Public storefront access is a new first-class `publishable` policy kind in the route policy system, listed by the route-policy check, so every storefront route states that it needs a publishable key and an allowed origin. **Reversibility:** costly: it changes the route policy contract.
- **D-27:** `release.yml` publishes through a protected GitHub Environment that needs the owner's approval, as MONOREPO-OVERRIDE requires. Provenance is not claimed until the repository is public. The workflow is built and linted locally and not run (D-01, D-02). **Reversibility:** reversible.
- **D-28:** Purging test-mode orders deletes the test orders and their rows. Issued numbers stay in the number series, are marked voided, and are never reissued or deleted (consistent with D-09). **Reversibility:** costly.
- **D-29:** The alpha ships a local feed or log notification provider for the notification slot suite. The nodemailer email plugin comes in Phase 6. **Reversibility:** reversible.
- **D-30:** Pickup locations and the shipping tax class are stored inside the manual shipping plugin. The `fulfillment` and `tax` slot shapes get no version change for them in this phase. **Reversibility:** reversible.
- **D-31:** The named-developer list check runs in the phase gate script only, not in `ci:local`, so day-to-day local CI stays green while the list is empty. **Reversibility:** reversible.
- **D-32:** The Razorpay plugin uses only Node `fetch` and `crypto` (no Razorpay SDK, so no dependency exception), sets the Razorpay `receipt` to the checkout attempt id, and relies on no Razorpay idempotency header; the platform's own idempotency layer is the only retry protection. **Reversibility:** reversible.
- **D-33:** The researcher found payment slot gaps (no client payload for PAY-02, one `token` string for authorize, no `pending` status, no "not supported" error code) and an undeclared `row_absent` precondition kind in the template's webhook dedupe. These are fixed by versioned changes to the `payment` slot shape and the data API in this phase, as the research file specifies. The plan checks `test:contract`, `test:route-policy`, `test:import-boundary`, `test:soak`, `test:load` and `test:e2e`, which print NOT RUN today because no workspace defines them, and defines each one so the done gate cannot pass on a silent NOT RUN. **Reversibility:** costly: slot shape versions are contracts.

### Owner answers after code drafting (2026-12-06)
- **D-34:** The local-disk file-storage plugin gets disk access through a new plugin scan profile for storage plugins, in the style of the existing `database-driver` profile: a declared storage profile lets a file-storage plugin use `node:fs` and `node:crypto`, still in-process and reviewed. The file-storage slot stays the only door for files. The plan adds the scanner change, a test that other plugin kinds still cannot import `fs`, and a docs note. **Reversibility:** costly: it changes the plugin scanner contract.
- **D-35:** The once-only inbound events area for plugins is gated by a declared `inbound:use` capability, the same pattern as `numbers:use`. No null-capability special case. The event source key is prefixed `plugin:<name>` so a plugin never collides with core's provider-named sources. **Reversibility:** costly: it adds an SDK capability.
- **D-36:** The Razorpay plugin sends form-encoded request bodies, because the host refuses a numeric money amount in a JSON body. The first Razorpay task checks Razorpay's documentation for form-encoded support; if it is not accepted the executor stops at a checkpoint and reports, and does not change the host money rule. The encoding lives in one function. **Reversibility:** reversible. **Status: superseded by D-38.**
- **D-37:** A non-raster upload fails with `bad_input` and `details.reason` set to `unsupported_media_type`. The closed error-code list is not changed. **Reversibility:** reversible.
- **D-38:** (supersedes D-36) Razorpay documents JSON request bodies with an integer `amount`, and form encoding is unverified until the live test-mode run. The host gets a narrow exception: a plugin may declare, in its manifest, one named network host to which an integer money amount in a JSON body is allowed. Floats and decimal strings stay refused, and every other host keeps the current rule. The change needs a short RFC that names the qualifying hosts, plus tests that a float amount is still refused and that an undeclared host is still refused. The Razorpay plugin sends JSON with integer minor-unit amounts to `api.razorpay.com` only. It also sends Razorpay's `X-Refund-Idempotency` header on refund calls, keyed by our refund key, as a second safeguard on top of our own pending-refund row (D-32 still holds: the plugin does not depend on the header). **Reversibility:** costly: it changes the plugin network contract.

### Claude's Discretion
Plugin folder and package names, file names inside plugin folders, table and column names beyond the implicit columns of Phase 4, route paths (kept consistent with the API requirements API-01 to API-05), pagination defaults, error code names, and test file names. Tests are behavior lists; drafted code only for non-trivial logic.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read slices, not whole files; grep first (project rules).**

- `.planning/MONOREPO-OVERRIDE.md` (read first), `.planning/ROADMAP.md` Phase 5 section, `.planning/REQUIREMENTS.md` (the 70 ids, by id).
- `09-decision-log.md`: D-39, D-50, D-73, D-76, D-87, D-88, D-104, D-105, D-106 and the Phase 4 decisions carried forward.
- `.planning/phases/04-postgres-data-layer-outbox-hot-activation/04-CONTEXT.md` (scope, `adjust`, outbox, idempotency, numbers, rate limit, cache, job ticks).
- Design docs: `02-architecture.md`, `03-core-scope-and-data-model.md`, `04-plugin-system.md` (slot table at line 217), `05-security-rbac-and-auth.md`.
- `.claude/rules/project-stallforge-context.md` and the `common-*` rules (deny by default, DCO sign-off, signed commits, no plan ids in git).
- Code: `stallforge-monorepo/packages/contracts/{slot-shapes,src/money,src/api,src/idempotency,src/numbers,src/data-api}`, `packages/plugin-sdk/src`, `packages/runtime/src/{host,http,data,outbox,numbers,idempotency,providers,gate}`, `plugins/database-postgres`, `templates/plugin-template`.
- Local gates: `stallforge-monorepo/scripts/ci-local.sh`, `scripts/stage.mjs`, `package.json` scripts.
</canonical_refs>

<code_context>
## Existing Code Insights

- Monorepo packages today: `contracts`, `plugin-sdk`, `runtime`, `cli` under `packages/`, plus `plugins/database-postgres` and `templates/plugin-template`. There is no commerce plugin yet, so every core plugin is new.
- Twenty slot shapes exist in `packages/contracts/slot-shapes/`, including `payment`, `tax`, `fulfillment`, `notification` and `file-storage`. The roadmap's "shipping" slot is the `fulfillment` shape.
- Contracts already hold `money`, `api`, `idempotency`, `numbers` and `data-api` modules; the runtime already has `host`, `http`, `outbox`, `numbers`, `idempotency`, `providers`, `gate`, `tenancy`, `worker` and `cutover` directories from Phase 4.
- Root scripts expose one `test:*` stage per CI job and `ci:local`, which returns exit 2 for any step it could not run.
</code_context>

<specifics>
## Specific Ideas

- Tracer first: one scripted API checkout on the manual payment provider on PostgreSQL, then everything else widens that path.
</specifics>

<deferred>
## Deferred Ideas

- Discounts, outbound webhooks, customer accounts, fulfillment and refund flows, translations, privacy tooling, bulk APIs (Phase 6).
- Admin UI, signed registry and one-click install, storefront starter, child-process tier (Phase 7).
- Cloud storage, CDN, search, Redis, subscriptions, GraphQL (out of scope before 1.0).
</deferred>

---

*Phase: 05-checkout-skeleton-and-invite-only-alpha-3a*
*Context gathered: 2026-12-06*
