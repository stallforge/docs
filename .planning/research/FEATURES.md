# Feature Research

**Domain:** Headless, developer-first, open-source commerce platform (tiny kernel, required core plugins, community plugins)
**Researched:** 2026-11-30
**Confidence:** MEDIUM (see Confidence note and evidence tags below)

## Scope of this document

This is a cross-check, not a redo. The documented scope (328 requirements, 45 groups, decisions D-1 to D-84) was read and is treated as authoritative. This file compares it with what Medusa, Vendure, Saleor, Sylius, WooCommerce, commercetools and Shopify headless treat as table stakes, and reports four things: (a) table-stakes gaps, (b) over-scope for one developer, (c) anti-features worth recording, (d) dependencies that should drive phase order. Plugin-ecosystem features are covered as their own area.

**Evidence tags used throughout**

| Tag | Meaning |
|-----|---------|
| [DOC] | Stated in the project's own documents (03, 08, 10, research/core-features-and-pain-points.md). |
| [V-PRIOR] | Marked verified in the project's earlier research record. Not re-checked here. |
| [V-WEB] | Read in a vendor documentation page or search result during this session. The research-plan seam classifies the `websearch` and `webfetch` providers as LOW, so these are single-source claims. Treat them as supported, not proven. |
| [GK] | General domain knowledge, not checked against a source. Treat as a hypothesis. |

**Confidence note:** Platform comparison is verified for Medusa, Vendure and Saleor at the level of "is this in core or a plugin". Sylius and WooCommerce details were not re-verified (the Sylius search returned only a documentation index). Shopify headless claims are LOW. Nothing here measures demand; "table stakes" is an inference from what comparable platforms ship.

## Feature Landscape

### Table Stakes (Users Expect These)

Status column: **Covered** = in the documented core. **Partial** = in the documented core but thin or underspecified. **Gap** = missing or pushed to a plugin where comparable platforms ship it in core.

| Feature | Why Expected | Complexity | Status | Notes |
|---------|--------------|------------|--------|-------|
| Products, variants, options, categories | Every surveyed platform [V-PRIOR] | MEDIUM | Covered | COR-01. See gap G-3 on collections and tags. |
| Prices per currency, multi-currency | Core in headless platforms, extension in WooCommerce [V-PRIOR] | MEDIUM | Covered | Price table (CDM-03). Strong; better than a price column. |
| Stock levels, locations, reservations | Consensus core [V-PRIOR]; reservations prevent oversell [GK] | HIGH | Covered | INV-01 to INV-05, CDM-05. Spike 10 proves atomic claim. |
| Discount codes (percentage, fixed, free shipping) | Consensus core [V-PRIOR] | MEDIUM | Covered | PRM-01 to PRM-05. Adjustment lines make richer rules a plugin. |
| Cart and checkout, server-computed totals | Consensus core [V-PRIOR] | HIGH | Covered | COR-03, COR-09, COR-10. Checkout pipeline as a slot answers the "locked checkout" complaint [V-PRIOR]. |
| Shipping zones and methods | Consensus core [V-PRIOR] | MEDIUM | Covered | SHP-01 to SHP-04. Manual flat, free-over, pickup. |
| Payment-provider abstraction with a payment ledger | Consensus core [V-PRIOR]; Vendure and Saleor model authorize then settle [V-WEB] | HIGH | Partial | Ledger and manual provider are specified. Slot contract details that retrofit badly are listed in G-6 and G-7. |
| Tax: manual rates, includes-tax flag, per-line tax lines | First-class module in Medusa and Vendure, manual in WooCommerce [V-PRIOR] | MEDIUM | Covered | TAX-01 to TAX-03, CDM-04. |
| Orders with separate payment and fulfillment state, transition log | Vendure uses a state machine with custom states and transition hooks [V-WEB]; Medusa uses versioned order changes [V-WEB] | HIGH | Covered | ORD-01 to ORD-09, CDM-06, CDM-07. Plugin-declared states resemble Vendure's `OrderProcess` [V-WEB]. |
| Fulfillment records with partial shipment and tracking | Vendure supports partial states [V-WEB] | MEDIUM | Covered | FUL-01. |
| Operator refunds and cancellations | Every platform; commerce is unusable without them [GK] | MEDIUM | Covered | FUL-02. Good call to keep in core. |
| Customers, addresses, guest checkout | Consensus core [V-PRIOR]; Baymard guest-checkout figures are provisional [V-PRIOR] | MEDIUM | Covered | CUS-01 to CUS-08, CDM-14. |
| Admin users with roles | Consensus core; RBAC is Enterprise-only in Medusa [V-PRIOR] | MEDIUM | Covered | RBC group. Always-on RBAC is a differentiator (below). |
| Admin to manage catalog, orders, stock, customers | A weak admin is a recurring complaint [V-PRIOR, thin] | HIGH | Covered | ADM-11. Largest solo-effort item (see over-scope O-4). |
| Transactional email on order and password events | Needed for any live store [GK] | LOW | Covered | Outbox plus default templates in core, sending is the nodemailer plugin (NTF, COR-15). |
| Typed, documented API plus client SDK | Developers want a stable typed spec [V-PRIOR] | MEDIUM | Covered | OpenAPI 3.1, generated SDK, DX-02. |
| Outbound webhooks | Core in Saleor (apps receive them) [V-WEB]; varies elsewhere [V-PRIOR] | MEDIUM | Covered | WHK-01 to WHK-09. |
| Product import and export | Core in Medusa (CSV import with confirm step, CSV export) [V-WEB]; plugin in Vendure [V-WEB] | MEDIUM | Partial | Bulk APIs in core, screens are plugins (COR-21). See G-8. |
| Draft orders (operator-created orders for phone or in-person sales) | Core in Medusa since v2.10 (built on Order Edit) [V-WEB], core in Vendure admin [V-WEB], core in Saleor with no stock allocation until finalized [V-WEB] | MEDIUM | **Gap** | Pushed to plugin by D-84. See G-1. |
| Post-purchase order edits (address, quantity, add or remove lines) | Vendure order modification with price-difference preview [V-WEB]; Medusa Order Edit [V-WEB] | HIGH | **Gap** | Ledger exists (CDM-07); no edit flow or minimum edit is specified. See G-2. |
| Collections, tags and product types as catalog entities | Standard merchandising [GK]; Sylius lists taxons and channels [V-WEB] | LOW | Partial | CAT-01, PRM-03, PRD-07 refer to collections and tags but COR-01 and section 4 of doc 03 list only categories. See G-3. |
| A way to take real card payments | A store cannot launch without one [GK] | HIGH | **Gap (ecosystem)** | Only a manual provider ships (COR-05). No first-party real provider is planned (D-39). See G-5. |
| Guest order confirmation and status lookup | Required for guest checkout to be usable [GK] | LOW | Gap | No requirement for token-based order retrieval. See G-4. |

### Differentiators (Competitive Advantage)

These align with the Core Value ("a store works on install, everything else is a plugin, contributors never touch base code").

| Feature | Value Proposition | Complexity | Evidence | Notes |
|---------|-------------------|------------|----------|-------|
| Works on install: SQLite setup mode, then a no-restart switch to PostgreSQL | Medusa and Vendure are installed through npm projects and run as developer-built apps [V-WEB]. Zero-service start is rare. | VERY HIGH | [DOC] | Highest-risk feature in the whole scope (spike 5, spike 4). See O-1. |
| One-click plugin install from a signed directory, with capability approval, no restart, no rebuild | Medusa distributes plugins through npm [V-WEB]. Vendure Hub is a curated listing that requires an npm publish plus a contact-form submission [V-WEB]. Saleor's App Store is a Saleor Cloud feature [V-WEB]. | VERY HIGH | [DOC] | PLD-01 to PLD-16, HOT group. This is the product's real differentiator and also its biggest solo risk. |
| Deny-by-default RBAC and audit log, always on | Medusa RBAC and audit log are proprietary Enterprise packages [V-PRIOR] | HIGH | [DOC] | RBC, KRN-07. Closes the open-route gap. |
| Contract test suite per slot type | Medusa documents a test framework for integration tests only; no provider conformance suite was found in its testing page [V-WEB, absence of evidence] | HIGH | [DOC] | PLG-06. Makes replaceable core plugins credible. |
| Plugin-declared order states and transitions via manifest | Vendure does this in code with a merge strategy [V-WEB]; here it is declarative and validated by core | MEDIUM | [DOC] | ORD-02. |
| Manifest-driven admin (screens, widgets, actions) with no admin rebuild | Saleor extensions are manifest-declared and iframe-sandboxed [V-WEB]. Rebuild requirements for other admins are unverified [GK]. | HIGH | [DOC] | ADM-01, ADM-02. Needs the shared-React and CSP proof (spike 8). |
| Idempotency keys, gapless number series, immutable snapshots as built-in primitives | Rarely first-class in open-source commerce [GK] | MEDIUM | [DOC] | CDM-08, NUM group, CDM-02. Cheap now, very costly later. |
| Generated typed client SDK plus Next.js starter storefront | Saleor and Medusa ship SDKs; typed generation from one OpenAPI contract is a DX lever [GK] | MEDIUM | [DOC] | API group, DX-01. |
| Typed custom field definitions on core entities | Vendure's custom fields are a popular feature [GK, not verified this session] | MEDIUM | [DOC] | PRD-05, PRD-06. Candidate to thin (O-6). |
| Manual-but-correct defaults for tax, shipping, notifications and storage | WooCommerce has manual tax in core [V-PRIOR]. Store is functional with zero plugins. | MEDIUM | [DOC] | Needed for the "works on install" promise. |
| Test mode and staging flag enforced by payment plugins | Prevents live charges from staging [GK] | LOW | [DOC] | TST, STG group. |
| Honest trust model (capability enforcement, no sandbox claims, reviewed label) | Saleor apps are isolated by being separate servers [V-WEB]; here plugins run in-process, so the honest label is itself a trust feature | MEDIUM | [DOC] | TRU, D-42. |

### Anti-Features (Commonly Requested, Often Problematic)

Already rejected or deferred in the documents are marked [DOC]. Additions proposed by this research are marked **NEW**.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Built-in themeable storefront or page builder [DOC, D-18/D-34/D-42 family] | Merchants want a visual store | Turns a platform into a product, doubles surface area for one developer | Starter Next.js storefront plus generated SDK |
| Hook-only extensibility [DOC, D-25] | Easy to ship first | Forces core edits for varying behavior (the documented pain) | Slot-everything rule |
| Plugins as separate servers or microservices [DOC, D-42] | Language-agnostic, strong isolation (Saleor's model [V-WEB]) | Breaks plug-and-play inside one container, adds ops burden [V-PRIOR pain point 5] | In-process tier 0 plus a child-process path later |
| Paid plugins and marketplace monetization [DOC, rejected] | Revenue (Vendure Hub accepts paid listings, official Vendure gift-card plugin listed at EUR 576 per year [V-WEB]) | Needs billing, licensing enforcement, support, legal terms | Keep registry free; revisit only after adoption |
| GraphQL in core [DOC, D-51 deferral] | Saleor is GraphQL-first [V-WEB] | Second API contract to version and secure | OpenAPI first; GraphQL as a plugin |
| Promotion rules engine, stacking, automatic discounts in core [DOC] | Merchant requests | Large surface, retrofit-safe via adjustment lines | Plugin on adjustment-line hooks |
| Core fetching live exchange rates [DOC, D-62] | Convenience | Network dependency, provider lock-in | Manual table plus rate-provider plugin |
| Arbitrary-URL plugin install, auto-upgrades [DOC, PLD-06, PLD-09] | Convenience | Supply-chain risk | Registry-only plus operator-added registries |
| Plugins adding columns to core tables [DOC, CDM-11] | Easy extension | Couples core migrations to plugins | Namespaced tables plus metadata |
| Single order status enum [DOC, CDM-06] | Simple | Cannot express partial payment or shipment | Separate state dimensions |
| **NEW:** Rich-text or HTML product descriptions authored in core | Merchants expect a WYSIWYG | Core would own a sanitizer and editor, XSS risk on every storefront | Store plain text or Markdown in core, require a decision on format (see G-9); rich editors as admin plugin |
| **NEW:** Built-in analytics or reporting dashboards | Every admin demo has charts | Home screen explicitly has "no analytics" [DOC]; reporting needs a data model of its own | Outbox events feed an analytics plugin |
| **NEW:** Built-in review, wishlist, loyalty, gift card or store credit | Common storefront asks | Not core in Medusa [V-PRIOR]; gift cards are core in Saleor [V-WEB] and a paid plugin in Vendure [V-WEB] | Plugins, provided the payment ledger allows multiple tenders (G-7) |
| **NEW:** Hosted-checkout lock-in as the default | Lower PCI and fraud burden | Customization limits are the second-ranked pain point [V-PRIOR]; Shopify gates deep checkout extensions to Plus [V-WEB, LOW] | Pipeline slot checkout, with hosted fields or redirects inside payment plugins |
| **NEW:** Bundled card-data handling | Simplicity | PCI scope [V-PRIOR] | Hosted fields or redirects only |

## Gaps vs the Documented Scope

Each gap is rated by how likely it is to hurt adoption or force a core schema change later.

| Id | Gap | Severity | Evidence | Recommendation |
|----|-----|----------|----------|----------------|
| G-1 | **Draft orders are a plugin (D-84), but ORD-04 says an order is created only after payment authorization.** A draft-order plugin needs an order that exists before payment, with no stock allocated (Saleor behavior [V-WEB]). The documented "pending order" for async payment is close but is created after provider confirmation. | HIGH (schema and invariant) | [DOC] plus [V-WEB] | Keep draft orders as a plugin if desired, but write the invariant now: the Orders core plugin must allow a staff-created order in a pre-payment state, with no reservation, convertible by a transition. Otherwise this becomes a core change after launch, which D-40 forbids. Record it as an explicit requirement on ORD, not on the plugin. |
| G-2 | **No post-purchase edit flow.** The order-change ledger (CDM-07) exists, but nothing specifies even the minimum: correcting a shipping address or contact data on an unfulfilled order. Vendure and Medusa both ship order modification in core [V-WEB]. | MEDIUM | [DOC] plus [V-WEB] | Add one thin requirement: operator can edit address and contact on an unfulfilled order through the ledger, audit-logged. Line edits with repricing and tax recalculation can be a plugin; the ledger already supports it. |
| G-3 | **Collections and tags are referenced but not defined as entities.** CAT-01 filters by collection and tag, PRM-03 targets collections, PRD-07 keeps collection handle history, but COR-01 and doc 03 section 4 list only products, variants, categories. | MEDIUM (spec ambiguity) | [DOC] | Decide in requirements: collections (manual merchandising groups), tags (free labels), product type. Add to COR-01. Low complexity, but promotion targeting depends on it. |
| G-4 | **No guest order lookup.** Guest checkout creates no customer (CDM-14) and CUS-05 only covers claiming later. A storefront still needs an order confirmation page and a status link without an account. | MEDIUM | [GK] | Add a requirement for an order retrieval token (or email plus order number) with rate limiting, store-scoped. |
| G-5 | **No real payment provider is planned from the project (D-39).** The project maintains required core plugins, PostgreSQL and a nodemailer reference. A store cannot take cards at 1.0 unless the community ships a provider. Medusa, Vendure and Saleor all ship or link first-party payment integrations [GK, not verified this session]. | HIGH (adoption) | [DOC] | Choose one first-party reference payment plugin (Stripe is the obvious candidate, with hosted fields or redirect) as the plugin that proves phase 5's "one reference plugin proves the flow end to end." It also exercises test mode (TST), the payment contract suite and the CSP origins (HDR-06). Needs a decision record because it widens D-39. |
| G-6 | **Storefront-side payment contract is unstated.** Headless means the storefront must render the provider's UI. The payment slot must return provider session data to the storefront and the starter storefront needs a pluggable payment step. HDR-06 handles script origins only. | MEDIUM (retrofit risk in the slot shape) | [DOC] | Define payment-session data shape and the storefront integration pattern in the payment contract before the first provider exists. |
| G-7 | **Payment slot shape for later features.** Saved payment methods, multiple tenders (gift card plus card), and async confirmation callbacks change the slot interface and the ledger. ORD-03 gives a ledger of authorizations, captures and refunds but does not say several providers may pay one order. | MEDIUM | [GK] | State that an order or cart may carry several payment records from different providers, and reserve a customer-on-provider reference field. This keeps gift card and store credit plugins possible (Medusa lists a Store Credit module [V-WEB]; Saleor models gift cards as a payment method [V-WEB]). |
| G-8 | **Import and export is bulk-API only.** Merchant migration is a typical first obstacle [GK]. Medusa ships CSV import with a confirm step in core [V-WEB]. | LOW to MEDIUM | [DOC] plus [V-WEB] | Keep screens as plugins, but ship one official CLI command that imports a CSV through the bulk APIs, reusing the idempotent demo-data loader (DMO-01). |
| G-9 | **Product description format not specified.** | LOW | [GK] | Decide plain text or Markdown in core. Affects translation tables and the SDK types. |
| G-10 | **Private files and signed URLs for digital goods.** PRD-01 supports requires-shipping off for digital products, but MED covers only public originals. Digital download plugins need access-controlled files. | LOW to MEDIUM | [GK] | Add one sentence to the file slot contract: files may be marked private and served through time-limited signed URLs. |
| G-11 | **Cart must carry customer email early.** D-84 pushes abandoned-cart events to a plugin, which works only if the cart stores email before an order exists and emits an update event. | LOW | [GK] | Make cart email a documented cart field emitted on `cart.updated`. |
| G-12 | **Cart-to-customer association and merge on login.** Not specified. | LOW | [GK] | One requirement in COR-03. |
| G-13 | **Customer tax exemption.** B2B and tax-exempt buyers are common. The tax slot input should include customer or group so a plugin can implement exemption. | LOW | [GK] | Pass customer and group into the tax provider input; no new feature needed in 1.0. |
| G-14 | **Customer-facing return flow absent at 1.0.** Medusa ships returns, exchanges and claims in core [V-WEB, early-release caveat]. The project's position (ledger plus refund method in core, workflow as plugin) is sound, but nothing ships at 1.0. | LOW (accepted trade-off) | [DOC] | Keep. Plan the returns plugin as the first post-alpha official plugin only if demand appears; operator refunds cover launch. |

## Over-Scope Risks for a One-Developer Team

Ratings: HIGH means the item alone can consume a phase. "Candidate to cut" means requirements that can move after 1.0 without changing a data foundation (D-40, D-51 permit this).

| Id | Item | Requirements | Risk | Recommendation |
|----|------|--------------|------|----------------|
| O-1 | SQLite-to-PostgreSQL switch with no restart, write gate, atomic swap, rollback | SYS, HOT | VERY HIGH | Keep, but sequence so commerce plugins never wait on it: develop and test them against PostgreSQL directly. Treat the switch as a Phase 2 proof gated by spike 5. If the spike fails, fall back to "choose a database in setup, restart once," which still delivers install-and-go. |
| O-2 | No-restart plugin activation by app swap | HOT-01 to HOT-05, D-9 | VERY HIGH | Spikes 2 to 4 decide this. Fallback for the directory flow: restart-on-install. The data model and manifest are unaffected, so the fallback is cheap. |
| O-3 | Plugin trust pipeline: two-level Ed25519 index signing, 90-day signing key, key ceremony, hermetic rebuild of every release, human review, public signed review notes, community reviewers | PLD-11 to PLD-16, TRU-06 | HIGH | At first release ship: signed static index, SHA-256 pinning, automated gate (manifest, capabilities, forbidden imports, license, contract suite). Defer: hermetic rebuild-and-compare, community reviewers (PLD-15), operator-added registry UI polish, key rotation automation. Keep the signature format versioned so these arrive later. |
| O-4 | Reference admin with Home, Sell, Configure and Platform screens plus manifest-driven plugin UI | ADM-01 to ADM-12, COR-20 | HIGH | Generate screens from schemas wherever possible (CRUD forms, tables, settings) and hand-build only orders, fulfillment and the plugin directory. Defer admin RTL verification, bundle-size budgets, and per-user language until the screen set is stable. Keep string externalization (cheap now, costly later). |
| O-5 | 21 plugin types, each with a contract interface and a contract suite | PLG-06 | HIGH | Doc 08 section 5 already says to start with generic and payment. Align the requirement: define interfaces for slots the core consumes at 1.0 (database, payment, shipping, tax, notification, file, rate provider, cache, queue, lock, auth). Add audit sink, telemetry exporter, CDN, backup destination, media transform, search, template engine, allocation strategy when a plugin needs them. |
| O-6 | Typed custom field definitions with generated forms and API exposure | PRD-05, PRD-06 | MEDIUM | The validated, namespaced metadata column (CDM-11) already covers 1.0 extension. Defer typed definitions and form generation until a real plugin needs them. Doc 03 says each PRD item "changes a core table or the public API contract," but definitions stored in their own table and values in metadata may not, so this claim is worth testing before accepting it. |
| O-7 | Opt-in price conversion with rate snapshots | CUR-02, CUR-03 | LOW to MEDIUM | Keep the rate-provider slot and the order-line rate field (foundation). Defer the conversion feature itself; explicit prices per currency are enough at launch. |
| O-8 | Webhook delivery log with replay, 24-hour retry window, endpoint safety | WHK-04 to WHK-09 | MEDIUM | Required because the outbox consumer exists. Keep signing, retry, de-dup and dead letter. Replay UI and sequence numbers can follow. |
| O-9 | Operations surface: whole-instance export and import with passphrase-protected secrets, staging banner and flag, maintenance mode, doctor, scheduler admin, housekeeping, MFA, CSP | BKP, STG, OPS, HKP, MFA, HDR | MEDIUM (many small items) | Group and tier. Must have: health and readiness, doctor, housekeeping of operational tables, MFA, security headers, demo data, test mode. Reuse the SQLite-to-PostgreSQL copy-and-verify machinery for BKP-01 and BKP-02 rather than building export separately. Defer: staging banner polish, secrets-in-export passphrase flow. |
| O-10 | Multi-tenant plumbing in 1.0: scope columns everywhere, scoped data layer, three-level RBAC, tenant-aware cache keys, CI run with two tenants | MTS, CDM, RBC | MEDIUM | Justified by retrofit cost [DOC]. Keep it thin: no tenant admin screens, no provisioning, no forced row-level security. The two-tenant CI run is the cheap guard that stops the plumbing rotting. |
| O-11 | Starter Next.js storefront with WCAG 2.2 AA and accessibility CI over browse, cart, checkout and login | LEG-04, DX-01 | MEDIUM | Needed for the "plugin template to working store" story, but not for public alpha (alpha follows the first end-to-end checkout). Build browse, cart, checkout, account only, on accessible primitives. |
| O-12 | Gapless number series allocated inside the caller's transaction | NUM-01 to NUM-06 | LOW to MEDIUM | Keep. Ship one series (orders) at 1.0, add invoice and credit-note series with their plugins. |
| O-13 | Translation tables with locale fallback on every read path | CDM-12, COR-18 | MEDIUM | Foundation, keep. Defer all admin screens (already deferred). |
| O-14 | 2000 concurrent users load target | PRF-01 | LOW | Phase 5 only. It is a target, not a measurement [DOC]. |

## Plugin-Ecosystem Features (Feature Area)

This is the product's differentiator, so it needs the same scrutiny as commerce features.

### What comparable ecosystems provide

| Capability | Medusa | Vendure | Saleor |
|-----------|--------|---------|--------|
| Plugin definition | Package of modules, routes, workflows, hooks, links, subscribers, jobs and admin extensions; available since v2.3.0 [V-WEB] | Plugin API in code, peer dependency on core, `compatibility` property [V-WEB] | App with a manifest endpoint, separate HTTP service [V-WEB] |
| Distribution | npm [V-WEB] | npm, then submit to Vendure Hub via contact form; README and changelog required, e2e tests recommended [V-WEB] | Manifest install; App Store is a Saleor Cloud feature [V-WEB] |
| Scaffold | Docs guides, example wishlist plugin [V-WEB] | Official plugin-template repo with e2e setup and npm publish steps [V-WEB] | `saleor-app-template` and a hackathon starter [V-WEB] |
| Test tooling | `@medusajs/test-utils` for integration tests (HTTP and module); unit tests use plain Jest [V-WEB] | e2e test setup in the template [V-WEB] | Not examined |
| Compatibility guard | Not examined | `compatibility` property [V-WEB] | Dashboard and App SDK version requirements per extension feature [V-WEB] |
| Admin UI extension | Admin extensions inside plugin [V-WEB] | Admin UI helper plugins [V-WEB] | Manifest-declared extensions rendered in a sandboxed iframe through an App Bridge [V-WEB] |

### Table stakes for plugin authors

| Feature | Complexity | Documented? | Notes |
|---------|-----------|-------------|-------|
| Plugin template that runs and passes tests on first generation | LOW | Yes (PLG-07, PLD group, MIT-0 template) | Vendure and Saleor both ship one [V-WEB]. Start with generic and payment templates only (doc 08 section 5). |
| Local dev loop (`dev`) with hot reload against a running instance | MEDIUM | Yes (PLG-07) | Depends on loader and manifest. |
| Test harness with a fake runtime and contract suites | HIGH | Yes (PLG-06) | Medusa's equivalent is integration-only [V-WEB]; contract suites go further. |
| `validate` command that checks manifest, capabilities and SDK range | MEDIUM | Yes (PLG-08) | Same checks run in the registry gate (PLD-13); one implementation, two callers. |
| Version compatibility declaration and automatic disabling on mismatch | MEDIUM | Yes (UPG-02, UPG-03, UPG-05) | Matches Vendure's `compatibility` property [V-WEB]. |
| Plugin authoring guide and generated API reference | MEDIUM | Yes (DX-01, DX-02) | Vendure requires a README and changelog for listing [V-WEB]; adopt the same listing checklist. |
| Publish flow that needs no hosting by the author | MEDIUM | Yes (PLD-16) | Better than npm-plus-form flows. |
| At least one end-to-end reference plugin per major slot | MEDIUM | Partial | Only nodemailer is named (D-39). See G-5. |

### Ecosystem features that need a decision

| Feature | Why | Recommendation |
|---------|-----|----------------|
| Plugin listing quality bar (README, changelog, tests, screenshots) | Vendure's curated Hub uses documentation as an acceptance criterion [V-WEB] | Fold into the automated registry gate as warnings, not human review, to protect the solo maintainer. |
| Registry website | Doc 08 already defers it | Keep deferred. The admin plugin directory plus a static index is enough. |
| Plugin dependency resolution between plugins | PLG-03 declares dependencies, PLD-05 blocks detach | Implement the minimum: declared required plugins and a refusal to detach. No version solver. |
| Payment plugin storefront integration | See G-6 | Define pattern with the first provider. |

## Feature Dependencies

```
Primitives: money, ids, timestamps, scope columns, metadata (CDM-01, CDM-10, CDM-11, MTS-02)
    ├──required by──> every core plugin
    └──required by──> Outbox (CDM-09), idempotency (CDM-08), number series (NUM)

Plugin SDK + manifest + contracts (PLG, LAY-03)
    ├──required by──> every core plugin (core plugins use only the SDK)
    ├──required by──> Contract suites ──required by──> Test harness ──required by──> Registry gate (PLD-13)
    └──required by──> CLI (create, dev, test, validate, publish)

Scoped data layer + migrations runner (KRN-06, MTS-03)
    └──required by──> any plugin with tables

SQLite system store + setup mode (SYS)
    └──required by──> PostgreSQL plugin + switch ──required by──> all commerce plugins (SYS-03)
        (commerce plugins can be developed against PostgreSQL directly; only the "works on install" path needs the switch)

Catalog (products, variants, collections)
    ├──required by──> Pricing ──required by──> Cart totals
    ├──required by──> Inventory ledger ──required by──> Checkout reservation ──required by──> Order creation
    ├──required by──> Promotions (targets) ──required by──> Cart adjustment lines
    └──required by──> Demo data

Regions and stores (currency, store resolution, API-01/02)
    └──required by──> Pricing, Cart, Tax, Shipping, publishable keys

Cart ──requires──> Pricing + Tax slot + Shipping slot + Promotions + Customers
Checkout pipeline ──requires──> Cart + Inventory reservation + Payment slot + Idempotency (COR-10)
Orders (ORD-04: created after authorization) ──requires──> Checkout pipeline + Payment ledger + Number series + Snapshots
Orders ──enables──> Fulfillment records, operator refunds, order timeline and notes

Outbox ──required by──> Webhooks, Notifications, Audit, search indexing plugins
Notifications outbox + templates ──required by──> Password reset (CUS-03), email verification (CUS-04)
Nodemailer reference plugin ──enhances──> Notifications (messages leave the outbox)

OpenAPI contract
    ├──required by──> Generated SDK, API reference, starter storefront
    └──required by──> Reference admin (ADM-12: public API only)

Manifest-driven admin (ADM-01) ──required by──> Plugin screens, plugin settings forms (PLG-05), plugin directory UI

Registry index + signing ──required by──> Plugin directory (PLD-01) ──requires──> Loader + activation (HOT) + capability approval

Order-change ledger + refund method + restock entries + credit-note series
    └──required by──> (post-1.0) returns plugin, draft-order plugin, order-edit plugin
Multi-tender payment ledger (G-7) ──required by──> (post-1.0) gift card and store-credit plugins

Test mode (TST) ──requires──> Payment plugin conformance + separate test number series (NUM-05)
Privacy export and erasure (RET-02) ──requires──> Customers + Orders + anonymization rules
```

### Dependency Notes

- **Commerce plugins do not require the database switch.** SYS-03 keeps them dormant until a commerce-capable database is active, but nothing in them depends on how it got there. Building them against PostgreSQL directly removes the highest-risk item (O-1) from the critical path.
- **ORD-04 couples orders to the payment slot.** An order exists only after authorization, so the payment slot and a manual provider must be built before orders can be tested end to end. Order the work: payment ledger interface, manual provider, then orders. This is also why G-1 matters: a draft-order plugin pulls against this invariant.
- **The reference admin requires the generated API.** ADM-12 forbids private access, so the OpenAPI pipeline (and RBAC policy declarations, CI check on routes) must exist before admin screens.
- **Contract suites require frozen slot interfaces.** Freeze each interface and ship its manual provider before writing its suite, or the suites churn with the interface.
- **Registry gate reuses `validate` and the contract suites.** Build the CLI and harness first (Phase 4), then the registry automation. Do not build the registry gate separately.
- **Hot activation conflicts with an early directory release.** If spike 4 fails, the plugin directory must still work with a restart. Design the install flow so activation is a replaceable last step.
- **Test-mode orders require a second number series** (TST-03), so the number-series primitive must precede the test-mode work.
- **Demo data depends on catalog, shipping, tax and promotions,** so it lands at the end of core-plugin work, not the start.

## MVP Definition

Planning-only project: "launch" here means the documented milestones in doc 08. These lists respect the existing phases and only suggest moves.

### Launch With (public alpha: first end-to-end checkout, D-50)

- [ ] Primitives and kernel: money, ids, scope, outbox, idempotency, settings, audit, RBAC, setup mode — everything else sits on these
- [ ] PostgreSQL plugin and (if spike passes) the switch — "works on install"
- [ ] Catalog with collections and tags (resolve G-3), pricing table, inventory ledger with reservations
- [ ] Cart, checkout pipeline, payment ledger with manual provider, orders with snapshots and state dimensions
- [ ] Customers with guest checkout and guest order lookup (G-4)
- [ ] Manual shipping zones and manual tax rates (store works on install)
- [ ] Outbox notifications with default templates, local file storage
- [ ] Generated OpenAPI and typed SDK
- [ ] Minimal admin for orders, products, inventory and plugins (schema-generated where possible)
- [ ] Plugin SDK, manifest, loader, template, CLI `create` and `test` (so plugin authors can start at alpha)

### Add for 1.0 (documented phases 3 to 5)

- [ ] Promotions (basic codes), regions and stores, translations (tables and API), signed webhooks, bulk APIs, operator refunds and cancellations, order timeline and notes
- [ ] One reference payment plugin (G-5), nodemailer plugin, starter Next.js storefront
- [ ] Registry with signed index, automated gate, plugin directory with one-click install, detach and attach
- [ ] Operations baseline: health, doctor, housekeeping, MFA, CSP, demo data, test mode, backup export and import
- [ ] Load test, penetration test, legal check, two-tenant CI run

### Candidates to Move After 1.0 (see O-items)

- [ ] Typed custom field definitions and generated forms (O-6)
- [ ] Opt-in price conversion (O-7)
- [ ] Hermetic rebuild comparison, community reviewers, key rotation automation (O-3)
- [ ] Child-process path for unreviewed plugins (already sequenced after in-process, TRU-02)
- [ ] Webhook replay UI (O-8)
- [ ] Admin RTL verification and bundle-size budgets (O-4)
- [ ] Contract suites for rarely used plugin types (O-5)

### Future Consideration (v2+, community plugins)

- [ ] Draft orders (preserve the invariant now, G-1), order line edits with repricing, returns and exchanges, gift cards and store credit, subscriptions, B2B, search, reviews, wishlist, analytics, GraphQL, advanced promotions, price lists, multi-warehouse allocation, multi-tenant unlock

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Data primitives (money, snapshots, scope, idempotency, outbox) | HIGH | MEDIUM | P1 |
| Catalog, pricing table, inventory with reservations | HIGH | HIGH | P1 |
| Cart and checkout pipeline, payment ledger, orders | HIGH | HIGH | P1 |
| Manual payment, shipping, tax defaults | HIGH | MEDIUM | P1 |
| Plugin SDK, manifest, loader, capability checks | HIGH | HIGH | P1 |
| Generated OpenAPI contract and SDK | HIGH | MEDIUM | P1 |
| Minimal reference admin (orders, products, stock, plugins) | HIGH | HIGH | P1 |
| Guest order lookup, collections and tags | MEDIUM | LOW | P1 |
| One real payment provider plugin | HIGH | HIGH | P1 |
| SQLite-to-PostgreSQL switch | HIGH | VERY HIGH | P1 (gated by spike 5, with fallback) |
| Plugin template, CLI, contract suites (payment first) | HIGH | MEDIUM | P1 |
| Signed webhooks | MEDIUM | MEDIUM | P1 |
| Promotions (basic codes) | MEDIUM | MEDIUM | P2 |
| Registry with signed index and automated gate | HIGH | HIGH | P2 |
| One-click install with no restart | HIGH | VERY HIGH | P2 (fallback to restart) |
| Minimal address and contact edit on orders | MEDIUM | LOW | P2 |
| CSV import CLI | MEDIUM | LOW | P2 |
| Starter storefront with accessibility CI | MEDIUM | HIGH | P2 |
| Number series for invoices and credit notes | LOW | LOW | P3 (with invoice plugin) |
| Typed custom field definitions | MEDIUM | MEDIUM | P3 |
| Opt-in price conversion | LOW | MEDIUM | P3 |
| Hermetic rebuild, community reviewers | LOW | HIGH | P3 |
| Multi-tenant unlock | LOW now | HIGH | P3 (post 1.0) |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

## Competitor Feature Analysis

| Feature | Medusa | Vendure | Saleor | Our Approach |
|---------|--------|---------|--------|--------------|
| Core module breadth | 23 modules in v2, including Store Credit, Sales Channel, API Key, Auth [V-PRIOR, V-WEB]; gift cards, wishlist and reviews are not modules [V-PRIOR] | Core concepts doc; gift cards are a premium plugin [V-WEB] | Gift cards in core [V-WEB] | Thin core, gift cards as plugin; confirm payment ledger supports multiple tenders (G-7) |
| Draft orders | Core since v2.10, built on Order Edit [V-WEB] | Core in Admin UI [V-WEB] | Core, no stock allocation [V-WEB] | Plugin per D-84, with the ORD invariant written now (G-1) |
| Order modification | Order Edit and OrderChange versioning, supports returns and exchanges [V-WEB] | Core, with price-difference preview [V-WEB] | Not examined | Ledger in core, minimal address edit (G-2), full edit as plugin |
| Returns, exchanges, claims | Core, still being polished at v2.0.7 [V-WEB] | Not examined | Not examined | Plugin; operator refunds in core |
| Order state customization | Not examined | `OrderProcess` with merge strategy and transition hooks [V-WEB] | Not examined | Manifest-declared states, validated by core (ORD-02) |
| Product import and export | Core CSV import with confirm, CSV export [V-WEB] | Plugin [V-WEB] | Not examined | Bulk APIs plus one CLI import (G-8) |
| Extension model | npm plugins, rebuild and restart [V-WEB] | npm plugins, Hub listing [V-WEB] | External apps via manifest [V-WEB] | Signed prebuilt bundles, no restart (to be proven) |
| Plugin discovery | npm | Vendure Hub, curated, paid listings possible [V-WEB] | App Store in Saleor Cloud [V-WEB] | Free signed directory in the admin |
| RBAC and audit log | RBAC Enterprise-only [V-PRIOR] | Roles and permissions [V-PRIOR, thin] | Permission groups [GK] | Always on, deny by default |
| Admin extensibility | Admin extensions in plugins [V-WEB] | Admin UI helper plugins [V-WEB] | Manifest extensions in iframe sandbox [V-WEB] | Manifest-driven, no rebuild, shared React (spike 8) |
| Checkout customization | Workflows with compensation [V-PRIOR] | Order interceptors and process hooks [V-WEB] | Synchronous webhooks for tax, shipping, payment [V-WEB] | Pipeline steps as a slot |
| Headless checkout (Shopify) | n/a | n/a | n/a | Shopify keeps checkout on its own flow, deep extensions gated to Plus [V-WEB, LOW]; this project exposes checkout as API |

## Sources

- Project documents (authoritative): `03-core-scope-and-data-model.md`, `08-roadmap-risks-and-open-items.md`, `10-requirements-catalog.md`, `research/core-features-and-pain-points.md`, `.planning/PROJECT.md`.
- Medusa commerce modules (module names only): https://docs.medusajs.com/resources/commerce-modules
- Medusa plugins overview: https://docs.medusajs.com/learn/fundamentals/plugins
- Medusa testing tools: https://docs.medusajs.com/learn/debugging-and-testing/testing-tools
- Medusa draft orders announcement and user guide: https://medusajs.com/blog/announcing-draft-orders, https://docs.medusajs.com/user-guide/orders/drafts
- Medusa Order Module and order change docs: https://docs.medusajs.com/resources/commerce-modules/order
- Medusa product export and import: https://docs.medusajs.com/user-guide/products/export
- Vendure order concepts (states, process, interceptors): https://docs.vendure.io/guides/core-concepts/orders/
- Vendure draft orders and order modification user guide: https://docs.vendure.io/current/core/user-guide/orders/draft-orders.md
- Vendure Gift Card plugin listing: https://vendure.io/hub/vendure-gift-card-plugin
- Vendure publishing a plugin: https://docs.vendure.io/guides/how-to/publish-plugin/
- Saleor draft orders: https://docs.saleor.io/developer/order/draft-order
- Saleor gift cards: https://docs.saleor.io/developer/gift-cards
- Saleor apps, manifest and dashboard extensions: https://docs.saleor.io/developer/extending/apps/architecture/manifest, https://docs.saleor.io/developer/extending/apps/extending-dashboard-with-apps
- Saleor app template: https://www.github.com/saleor/saleor-app-template
- Sylius documentation index (topics only): https://docs.sylius.com
- Shopify headless and checkout extensibility (secondary sources, LOW): search results on Hydrogen, Customer Account API and Checkout Extensibility; not read in full.

## Open items for phase-specific research

- Verify Sylius, WooCommerce and commercetools returns, draft-order and order-edit behavior (only Medusa, Vendure, Saleor were checked this session).
- Decide G-1 (draft-order invariant), G-5 (first-party payment plugin) and G-3 (collections and tags) before requirements are finalized, because each changes core scope.
- Look for evidence on whether typed custom fields (O-6) require a core table change, since doc 03 asserts it without proof.
- Check Vendure customFields and Saleor permission model if either is used to justify a differentiator claim.

---
*Feature research for: headless open-source commerce platform with plugin-first architecture*
*Researched: 2026-11-30*
