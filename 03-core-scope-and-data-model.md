# Core scope and data model

Purpose: defines what is in the kernel, which required core plugins ship with the project, what stays optional, and the data foundations every core feature is built on.

Status: draft, current as of decision D-92

Related documents:
- 00-README.md
- 01-vision-scope-and-principles.md
- 02-architecture.md
- 04-plugin-system.md
- 05-security-rbac-and-auth.md
- 06-setup-database-and-deployment.md
- 08-roadmap-risks-and-open-items.md
- 09-decision-log.md
- 10-requirements-catalog.md
- research/core-features-and-pain-points.md

"Commerce OS" is a placeholder name. Everything numeric here is a guess or a target unless stated otherwise. Items marked [unverified] come from general domain knowledge, not from a source read during research.

## 1. Guiding principle

**The core fixes the data model and the slots on day one, and implements the features inside the core thinly at first (D-40).**

Retrofitting a data model is what hurts: money handling, tax, order snapshots, inventory reservations, tenant scoping and idempotency touch every table, query and client. Adding a richer feature later as a plugin is cheap, as long as the slot and the data foundations already exist. So the plan never defers a data foundation, only features built on top of one (D-51).

Example: promotions ship as adjustment lines on carts and order lines plus basic percentage and fixed-amount codes. A rules engine can arrive later as a plugin, because the adjustment lines already exist.

## 2. Three layers (D-30, LAY)

| Layer | What it is | Can it be removed? |
|---|---|---|
| Kernel | The small set of runtime services every instance needs | No |
| Required core plugins | Official plugins shipped in the image, built on the same plugin SDK as community plugins, signed by the project | Not while something depends on them; replaceable only through an exclusive slot by a plugin that passes that slot's contract suite |
| Optional plugins | Everything else, mostly community-built, installed from the plugin directory | Yes (detach keeps data by default) |

Rules:
- LAY-03: core plugins use only the public SDK. CI fails if a core plugin imports a private runtime API. The product's own features therefore prove that the SDK is sufficient.
- LAY-04: core plugins run in-process (tier 0).
- EXT-01 and D-25: every core behavior that can vary is a typed slot. The core contains no plugin names, and CI fails if core imports a plugin package.
- SYS-03: the required core plugins that deliver commerce stay dormant until a commerce-capable database provider is active (see 06-setup-database-and-deployment.md).

## 3. Kernel

The kernel cannot be removed. It holds:

| Service | Summary | Requirement ids |
|---|---|---|
| Setup mode and superadmin login | First-run flow on the built-in SQLite system store | SYS-01, SYS-02 |
| Plugin manager and loader | Manifest validation, SDK range checks, capability enforcement, no-restart activation, feature registry | KRN-01 to KRN-03, EXT-01 to EXT-04, HOT-01 |
| RBAC | Always on, deny by default, scoped by platform, tenant and store | RBC, MTS-07 |
| Settings | Schema-driven settings validated at startup, secret handling | KRN-04, KRN-05 |
| Audit log and outbox | Security-relevant entries written in the same transaction as the change; events delivered after commit | KRN-07, KRN-08 |
| Scoped data layer | The only path to commerce and plugin data; injects tenant and store scope | MTS-02, MTS-03 |
| Idempotency keys | Stored first response per key on mutating APIs | CDM-08 |
| Number series | Named, gapless, never-reused number series allocated inside the caller's transaction; used for order numbers, invoices, credit notes and return numbers (section 6.1) | NUM-01 to NUM-06 |
| Provider interfaces | Cache, queue and lock, with in-process and database-backed defaults | KRN-10, KRN-11 |
| Migrations runner | Core and plugin migrations in deterministic order under a lock | KRN-06 |
| Health, metrics, tracing | Health and readiness endpoints, OpenTelemetry instrumentation | KRN-09 |
| Shared primitives | Money, ids, timestamps, namespaced metadata, translation keys | CDM-01, CDM-10, CDM-11, CDM-12 |

## 4. Required core plugins

All of these ship in the image. Each is a slot that can start thin. The required PostgreSQL database plugin ships in the image and is attached by the operator through the plugin manager as the first step of the setup flow; it needs no download.

| Core plugin | Includes at 1.0 | Notes |
|---|---|---|
| PostgreSQL database | The database provider for commerce data; connection settings with a test-connection action; the migrate-and-swap flow | Always official and in-process. Commerce modules are PostgreSQL-only. |
| Catalog | Products (title, handle, status, description, images), variants (SKU, options, a requires-shipping flag, optional quantity rules), categories; handle history and custom field definitions (section 6.16) | Prices and stock are not columns on the variant (COR-01, PRD-01 to PRD-08) |
| Pricing | A price table: variant, currency, store or market, optional customer group, validity window, minimum quantity | Gives price history and multi-currency (CDM-03). A variant is sold in a currency only if it has a price there, unless the store enables opt-in conversion with the exchange-rate provider (section 6.2). Price lists and tiers are optional plugins. |
| Inventory | A stock ledger per location, with reservations that expire, manage-inventory and allow-backorder flags per variant, a priority order of locations per store and a low-stock event (section 6.12) | Atomic claims (CDM-05, COR-11, COR-17, INV-01 to INV-05) |
| Promotions | Adjustment lines on carts and order lines; basic percentage, fixed-amount and free-shipping codes with minimum subtotal, validity window, usage limits and targets (section 6.11) | Advanced rules, stacking and automatic discounts are optional plugins (COR-16, PRM-01 to PRM-05) |
| Customers and addresses | Registered and guest customers; structured addresses; guest checkout that creates no customer record; the account features of section 6.7 and customer groups | CDM-13, CDM-14, CUS-01 to CUS-08 |
| Cart and checkout | A cart with items, currency, addresses, selected shipping option and totals; a checkout pipeline whose steps are a slot | The server computes all totals, discounts and taxes (COR-09) |
| Orders | Separate state dimensions with the default state sets and a transition log; a payment ledger; immutable snapshots; the order-change ledger; fulfillment records (sections 6.9 and 6.10); an order timeline and internal staff notes (section 6.17) | CDM-02, CDM-06, CDM-07, ORD-01 to ORD-09, FUL-01; each order also gets a per-store customer-facing number from a number series (NUM-05) |
| Payment slot | The payment provider interface with a built-in manual provider; operator refunds and cancellations as payment actions | Real providers (Stripe, PayPal, Adyen, bank transfer) are plugins (COR-05, FUL-02) |
| Shipping slot | The fulfillment provider interface with a built-in manual provider that has shipping zones, flat-rate, free-over-threshold and local-pickup options (section 6.6) | Carriers, labels and weight-based rates are plugins (COR-06, SHP-01 to SHP-04) |
| Tax slot | The tax provider interface with a built-in manual rate-table provider, tax classes, and an includes-tax flag on prices (section 6.5) | Automatic and regional tax services are plugins (COR-07, CDM-04, TAX-01 to TAX-03) |
| Notifications | The notification interface with an outbox provider that records messages without sending them; templates per store, locale and event with a built-in logic-less renderer and default templates (section 6.3) | Sending email (for example SMTP through nodemailer) is a plugin (COR-15, NTF-01 to NTF-06) |
| Files and media | The file storage interface with local-disk storage and streamed uploads; original files with metadata; raster images only by default (section 6.4) | Cloud storage and image variants are plugins (COR-14, PRF-04, MED-01 to MED-04) |
| Regions and stores | Regions, the default tenant and store, store settings, store resolution from the publishable key and the request host | The scoping key exists from day one (MTS-01, MTS-08, API-02) |
| Translations | Translation tables with a locale fallback chain and the API | Admin translation screens come after 1.0 (COR-18, D-51) |
| Outbound webhooks | Signed with HMAC-SHA256, retried with backoff for about 24 hours and then dead-lettered, de-duplicated, delivered from the outbox; events use one envelope and a catalog, and payloads are snapshots with allow-listed fields (section 6.15) | COR-19, WHK-01 to WHK-09 |
| Reference admin | The Home, Sell, Configure and Platform screens of section 6.14; plugin screens attach through the UI extension tree | COR-20, ADM-11, ADM-12. A weak admin is a common complaint about other platforms [unverified, thin evidence]. |
| Bulk APIs | Bulk operations with idempotency | Import and export screens are optional plugins (COR-21) |

Built-in default providers (manual payment, manual shipping zones, a manual tax rate table, outbox notifications with default templates, local-disk storage, a manual exchange-rate table) exist so a store works on install. Each is replaceable through its slot.

## 5. What stays optional

Optional plugins, mostly community-built (COR-13, D-41, D-12):

- The customer return and exchange workflows and screens (see section 11). Operator-initiated refunds and cancellations are in core.
- Gift cards, wishlist, reviews, search, subscriptions, B2B (companies, quotes), advanced promotion rules, price lists and tiers, advanced multi-warehouse allocation.
- Analytics, SEO tools, import and export screens, GraphQL, CMS, loyalty.
- Abandoned-cart events, scheduled publishing, preview tokens for draft content, and operator-created draft orders (D-84). These are plugin territory, not core.
- Payment, shipping and tax providers; email sending; richer template engines; cloud storage and image-variant (media transform) plugins; automatic exchange-rate feeds; invoice and credit-note generation; backup destinations; auth providers and extra login methods; audit and telemetry exporters; shared cache, queue and lock providers; CDN and edge integrations.
- The EU compliance plugin (section 10).

The project maintains the required core plugins, the PostgreSQL plugin and the nodemailer reference plugin (D-39). Everything else is community-built.

## 6. Data foundations (CDM)

These are fixed on day one. "Retrofit cost" is a judgment, not a measurement [unverified]. Most of this list comes from general domain knowledge; no real post-mortem of a commerce retrofit was found.

| Rule | What it means | Why | Retrofit cost |
|---|---|---|---|
| CDM-01 Money | Integer minor units, an ISO 4217 currency code on every price, line, payment and refund, an exponent lookup for zero-, two- and three-decimal currencies, and a documented per-line rounding policy | Floats and unlabeled decimals produce wrong totals and make multi-currency impossible to add cleanly | Very high: every column, calculation and history |
| CDM-02 Order snapshots | Price, tax lines, addresses, product title, SKU, currency and the exchange rate used are copied onto the order line | Orders must not change when live products or prices change; refunds must use the original rate | Very high, and the lost history cannot be backfilled |
| CDM-03 Price table | Variant, currency, store or market, optional customer group, validity window, minimum quantity | Price history and multi-currency come for free; a single price column cannot grow into this | High |
| CDM-04 Tax model | Every price has an includes-tax flag; every order line stores its tax lines (jurisdiction, rate, amount, rounding mode); calculation is a provider slot; tax class is a core field (section 6.5) | Tax-inclusive pricing changes every total and refund calculation | High |
| CDM-05 Inventory ledger | A ledger per location; reservations that expire; claims made with an atomic conditional update or a row lock; manage-inventory and allow-backorder flags | Decrement-at-checkout with no reservations oversells under concurrency | High, and customer-visible failures |
| CDM-06 Order state | Separate dimensions (order, payment, fulfillment, return), stored as extensible strings with the default sets of section 6.9, with a transition log | One status enum cannot express partial payment, partial shipment or returns, and plugins must be able to add states | High |
| CDM-07 Order changes | Edits, returns and refunds are versioned changes in a ledger | Gives returns, exchanges and refunds a place to live without schema changes | High |
| CDM-08 Idempotency | Mutating APIs accept an idempotency key and return the stored first response; inbound webhooks are de-duplicated by event id | Retries must never create a second order or charge; adding it later is a breaking change for clients | High |
| CDM-09 Outbox | Events are written to the outbox in the same transaction as the data | Avoids dual writes; webhooks, search indexing and audit all consume it | Medium to high |
| CDM-10 Ids and timestamps | Prefixed, time-sortable ids; UTC timestamps; created, updated and deleted columns; a version column for optimistic locking; the store's IANA time zone recorded | Changing primary keys later is extremely costly | Very high for ids |
| CDM-11 Extension strategy | Every entity has a validated, namespaced metadata column; plugins add their own tables keyed by entity id and never add columns to core tables | Keeps core migrations independent of plugins | Medium |
| CDM-12 Translations | Separate translation tables (entity, locale, field) with a locale fallback chain | Every read path and the search index change if added later | High |
| CDM-13 Addresses | Structured fields with ISO country and subdivision codes plus a formatted snapshot; validation is a slot | Postal rules differ by country; free-text addresses cannot be repaired later | Medium |
| CDM-14 Guest checkout | Works without creating a customer record | A guest order must not require an account; one platform survey source reports that forced account creation makes some users abandon (Baymard, provisional figures) | Medium |
| CDM-15 API contract | Cursor pagination, allow-listed filters, sort and field selection, a stable error envelope with machine-readable codes, a versioning header with a deprecation policy, and bulk operations | Public contract changes break every storefront and partner | High |

Stock reservation and order creation work together: stock is reserved atomically when checkout starts (COR-11), and the reservation is converted into a committed ledger entry inside the same database transaction that creates the order, which happens only after the payment provider confirms authorization (ORD-04). External payment calls use compensation if a later step fails (D-17).

### 6.1 Number series (D-60, NUM)

Numbering is a classic retrofit problem, and legal invoice rules in many countries need numbers that are sequential, gapless, never reused and unique per legal entity. So numbering is a generic kernel primitive and not something each plugin invents:

- **Named series (NUM-01).** Orders, invoices, credit notes and return numbers all draw from named series through the SDK. A series is scoped per store by default, and can be configured to per tenant for stores that share one legal entity.
- **Order numbers (NUM-05).** Each order has a per-store customer-facing number from a series, alongside its internal id, so customers and support staff have something short to quote.
- **Allocation inside the caller's transaction (NUM-02).** A number is taken in the same database transaction as the document it numbers, so a rolled-back order never consumes a number. The cost is that writers on one series serialize on its counter row; that is acceptable at the target volume (a guess, to be measured).
- **Format (NUM-03).** Configurable: a prefix, the year, a zero-padded counter and a starting number (for example `2026-0001`).
- **Immutability (NUM-04).** An issued number is never changed or reused, and a voided document is recorded, not deleted.
- **Invoices (NUM-06).** Generating invoice and credit-note documents (for example PDFs) is an optional plugin that draws its numbers from the series. Legal numbering rules remain the merchant's responsibility, and nothing here is legal advice.

### 6.2 Exchange rates and missing prices (D-62, CUR)

- **A rate-provider slot (CUR-01).** The slot is exclusive. The default is a manual rate table that the operator maintains, optionally with dates. The core never fetches rates from the network, so it needs no feed dependency; plugins add automatic feeds, such as a central-bank source.
- **Explicit prices come first (CUR-02).** A variant is sold in a currency only if it has a price in that currency. A store can turn on opt-in price conversion, which is off by default, for variants that lack one.
- **Snapshots (CUR-03, CDM-02).** When a conversion is used, the rate is stored on the order line, and reporting converts with the same rates.

### 6.3 Notification templates (D-63, NTF)

- **Ownership (NTF-01).** The notifications core plugin owns the templates, stored per store, locale and event. Content is therefore edited in one place whichever sending plugin is installed.
- **Rendering (NTF-02).** A small built-in logic-less renderer fills in variables from the event. Variables are escaped by default and no scripts are allowed. Richer engines, such as React Email or MJML, are plugins through an exclusive template-engine slot (NTF-05).
- **Defaults (NTF-03).** Templates ship for order confirmation, shipping confirmation, password reset and email verification, in plain text with simple HTML.
- **Editing (NTF-04).** At 1.0 templates are edited as text through the admin and API, with a preview that uses sample data. A visual email builder, if wanted, is a plugin.
- **Without a sending plugin (NTF-06).** Messages are recorded in the outbox, which the admin can view, so the operator can still see or copy a password reset link.

### 6.4 Media (D-66, MED)

- **Originals only (MED-01).** The core stores the original files with metadata: type, size, alt text and optional dimensions.
- **Variants (MED-02, MED-03).** Thumbnails and modern formats come from an exclusive media-transform slot (a plugin that generates them on the server, or a CDN plugin that resizes at the edge) or from the storefront framework's own image optimization. The core ships no image processing library, because that normally needs a native add-on, which conflicts with the dependency budget and the no-install-scripts rule.
- **Allowed types (MED-04).** Uploads allow raster images only by default. The allowed-types list is a setting, and SVG needs an explicit opt-in because it can carry script. The upload safety rules are in 05-security-rbac-and-auth.md.

### 6.5 Tax (D-67, TAX)

- **Default provider (TAX-01).** The default of the exclusive tax slot is a built-in manual rate table. A rule matches by country, optional region and tax class, and has validity dates and a priority order. A store in a taxed region can therefore charge correct tax with no plugin.
- **No match means zero tax (TAX-02).** Plugins (a tax service, regional VAT rules) replace the provider when a store needs automatic or more detailed rules.
- **Tax class (TAX-03).** Tax class is a core field on products, variants and shipping methods. It defaults to standard, and the operator can extend a small list (standard, reduced and zero to start). It is a core field because adding a tax class column later would change core tables. The manual provider maps class and destination to rates.
- **Shipping is taxed through its tax class (SHP-02).** Together with the includes-tax flag on prices and the tax lines stored on every order line (CDM-04), this gives one consistent tax model.

### 6.6 Shipping (D-68, SHP)

- **Manual provider (SHP-01, SHP-02).** The built-in shipping provider has shipping zones defined by country and region lists. Each zone has options: a flat rate, free above a subtotal threshold, or local pickup at a stock location. Each option has a delivery estimate and a tax class.
- **Physical attributes (SHP-03).** Variants have optional weight, dimensions, origin country and customs code as core fields. Carrier-rate plugins and weight-based rules rely on them, and adding them later would change core tables, so there is one shared convention. Weight is stored in grams and dimensions in millimeters (PRD-03), so plugins never guess units, and each store converts for display (PRD-04, section 6.16).
- **Plugins (SHP-04).** Weight-based tiers, carrier rates and labels, and carrier integrations come from plugins in the shipping slot.

### 6.7 Customer accounts (D-70, CUS)

- **Account features (CUS-01 to CUS-03).** A customer can manage a profile and multiple addresses with defaults, view order history and reset a password.
- **Email verification (CUS-04).** A per-store setting, off by default. It is off by default so a store with no email plugin yet can still let customers log in, since the verification link would only land in the outbox.
- **Claiming guest orders (CUS-05).** A guest's earlier orders attach to an account only after the email address is verified. This is the takeover-sensitive step, so it always needs a verified email whatever the per-store setting is.
- **Self-service privacy (CUS-06, RET-02).** A customer can export their data and request deletion through the API, backed by the retention rules of section 9.
- **Customer groups (CUS-07).** A simple named group entity that the price table and promotions can reference.
- **Separate actor types (CUS-08).** Customers and admin users are different actor types with separate logins (see 05-security-rbac-and-auth.md).

### 6.8 Catalog baseline (D-72, CAT)

Without a search plugin, the catalog API provides filters by category, collection, tag, price range, availability and option values (CAT-01), sorting by price, newest and title (CAT-02), and a basic keyword match over title, handle and SKU using the database (CAT-03). Facet counts and relevance ranking come through the search slot. This is enough for a small store with no extra plugin, and a search plugin replaces the keyword match.

### 6.9 Order lifecycle and payment timing (D-73, ORD)

**Default state sets (ORD-01).** Each dimension of CDM-06 starts with a small set of values:

| Dimension | Default values |
|---|---|
| Order | pending, open, completed, canceled |
| Payment | not paid, authorized, partially captured, captured, partially refunded, refunded, failed, voided |
| Fulfillment | unfulfilled, partially fulfilled, fulfilled, shipped, delivered, canceled |
| Return | none by default; a returns plugin adds its own |

- **Plugins add states (ORD-02).** A plugin declares added states and the allowed transitions in its manifest. The core validates every transition, rejects a bad one and logs it, so returns, subscriptions and custom workflows can extend the lifecycle without core changes and cannot put an order into an arbitrary state.
- **Payment ledger (ORD-03).** Payments are recorded as a ledger of authorizations, captures and refunds, so partial captures and partial refunds work from the start.
- **When an order is created (ORD-04, ORD-05).** An order is created when checkout completes, after the payment provider confirms authorization. An asynchronous payment, for example a bank transfer through the manual provider, creates a pending order whose stock reservation lasts longer (section 6.12).
- **Capture timing (ORD-06).** A per-store setting. The default is automatic capture when the order is placed, which is the simplest and avoids expiring authorizations. A store that ships later can switch to capture on fulfillment, or to manual capture; the documentation states each provider's authorization window.
- **Cancellation (ORD-07).** Canceling an order releases its reservation and voids or refunds the payment through the provider.

### 6.10 Fulfillment and refunds (D-74, FUL)

- **Fulfillment record (FUL-01).** A fulfillment (shipment) record holds the order lines and quantities it covers, the stock location, the shipping method, the carrier, tracking numbers, shipped and delivered timestamps and a provider data field. Partial fulfillment is supported. Carrier integrations, labels and rates are plugins in the shipping slot.
- **Operator refunds and cancellations are in core (FUL-02).** They are payment actions in the reference admin, so a store with no plugin installed can always refund a customer.
- **The customer return workflow is a plugin (FUL-03).** Requests, approval, receiving items and restocking, with the plugin's own states and screens, build on the order-change ledger, the payment refund method, inventory ledger entries and the credit-note series.

### 6.11 Promotions (D-75, PRM)

- **Types (PRM-01).** Percentage off, fixed amount off and free shipping, applied as adjustment lines on the cart and order lines.
- **Conditions (PRM-02).** A minimum subtotal, a validity window, a total usage limit and a per-customer usage limit.
- **Targets (PRM-03).** The whole order, shipping, or selected products, collections and categories.
- **One code per cart (PRM-04).** Stacking rules, automatic discounts and tiered or bundle rules come from plugins on the adjustment-line hooks.
- **Calculation order (PRM-05).** Discounts reduce the taxable amount, then tax is computed on the discounted price, and the per-line rounding policy of CDM-01 applies.

### 6.12 Inventory details (D-76, INV)

- **Per-variant flags (INV-01).** Manage-inventory is off for digital goods and services. Allow-backorder lets checkout succeed when stock is short and records the shortfall as backordered.
- **Allocation (INV-02, INV-03).** Each store has a priority order of stock locations. A line is fulfilled from the first location with enough stock and is not split by default. Advanced strategies, such as nearest warehouse, come from an exclusive allocation-strategy slot.
- **Reservation holds (INV-04).** Store settings with defaults of 15 minutes during checkout and 3 days for pending-payment orders, so short holds keep stock available to others while bank-transfer style orders have time to pay.
- **Low stock (INV-05).** The core emits a low-stock event when a variant crosses its threshold. Notifications are a plugin concern.

### 6.13 Demo data and test mode (D-77, DMO, TST)

- **Demo data (DMO-01).** A CLI command and an admin button on the setup checklist load a small sample catalog, shipping zones, tax rates and a discount code. They are idempotent, flag the records as demo, and can be removed again without touching real data. They use generated placeholder images, so no photos are bundled and there is no image licensing to manage.
- **Test mode (TST-01, TST-02).** Each store has a test or live mode flag. Every payment plugin must honor it by using its sandbox credentials.
- **Test orders (TST-03).** Orders placed in test mode are flagged as test and draw their numbers from a separate number series, so live invoice numbering stays gapless. Test data can be purged in one action.
- **Staging (STG-02).** A staging instance forces test mode, as described in 06-setup-database-and-deployment.md (section 12.4).

### 6.14 Reference admin (D-71, ADM-11, ADM-12)

The reference admin is minimal but complete. It is a client of the public API only, so it has no hidden capabilities.

| Area | Screens |
|---|---|
| Home | A setup checklist (including loading demo data) and recent orders; no analytics |
| Sell | Orders with fulfillment and payment actions; products with variants, prices and images; inventory and locations; customers and groups; promotion codes |
| Configure | Stores and settings (currencies, domains, publishable keys); shipping zones; tax rates; payment provider selection; notification templates and the outbox; number series; retention settings and data export and import |
| Platform | Plugins (directory, installed, configuration); users and roles; the audit log |

Analytics is a plugin. The admin's own language handling (externalized strings, per-user language, logical CSS properties) is described in 04-plugin-system.md (ADM-06 to ADM-10).

### 6.15 Webhook events and payloads (D-78, WHK)

The outbound webhooks core plugin turns events from the outbox into signed HTTP deliveries.

- **Envelope (WHK-01).** Every event has an `id`, a `type` of the form `domain.entity.verb`, a `time`, and `data`, plus the tenant and store ids, the API version, and a sequence number (WHK-09). The field names are compatible with CloudEvents.
- **Catalog (WHK-02).** The core events are defined in a catalog with one JSON Schema per event in the contracts repository, versioned with the API.
- **Payload (WHK-03).** The `data` holds a snapshot of the primary entity with allow-listed fields per event, so receivers can act without extra calls while secrets and unnecessary personal data are never included. The entity id is always present for refetching the current state.
- **Delivery.** Signing, retries, the delivery log with replay, endpoint safety and timeouts are in 04-plugin-system.md (section 4.1) and 05-security-rbac-and-auth.md (section 7). Delivery logs are pruned by the housekeeping job after 30 days (HKP-02).

### 6.16 Product data model additions (D-82, PRD)

- **Requires shipping (PRD-01, PRD-02).** Each variant has a requires-shipping flag. When no line in a cart requires shipping, checkout skips the shipping address and the shipping method, so digital goods and services do not ask for either. It works alongside the manage-inventory flag of section 6.12, which controls stock tracking.
- **Canonical units (PRD-03, PRD-04).** Weight is stored in grams and dimensions in millimeters. Each store has a display unit system, metric or imperial, used only to convert for display. Shipping and carrier plugins therefore never guess what a number means.
- **Custom field definitions (PRD-05, PRD-06).** Operators and plugins can define typed custom fields (string, number, boolean, date, enumeration) on core entities. A definition is namespaced, values are validated on write, the admin shows them through generated forms, and the API exposes them. They sit alongside the validated metadata column of section 7, which stays available for untyped data.
- **Handle history (PRD-07).** When a product or collection handle changes, the old handle is kept per store, and the API resolves it to the current handle with a redirect indication, so links and search rankings survive a rename.
- **Quantity rules (PRD-08).** A variant can have a minimum, a maximum and an increment quantity. The cart and checkout enforce them.

Each of these changes a core table or the public API contract, so adding it after launch would be a breaking change. That is why they are in core and not left to plugins or metadata.

### 6.17 Order timeline and notes (D-84, ORD-08, ORD-09)

- **Timeline (ORD-08).** Each order shows a timeline built from its transition log and events: state changes, payments, fulfillments and refunds, in time order. No new data is kept for it, since it reads what the lifecycle of section 6.9 already records.
- **Internal notes (ORD-09).** Staff can add internal notes to an order. Notes are never shown to customers and are audit-logged.
- **Left to plugins (D-84).** Abandoned-cart events, scheduled publishing, preview tokens for draft content and operator-created draft orders are not in core. Each is a small primitive or workflow that a plugin can supply on the existing slots and events.

## 7. Extension strategy (CDM-11)

- Every core entity carries a validated, namespaced metadata column. A plugin may store typed values under its own namespace.
- Operators and plugins can also define typed custom fields on core entities (PRD-05, PRD-06). A plugin contributes its definitions through its manifest, and the values are validated, shown in the admin and exposed in the API without any change to core tables.
- A plugin that needs structured data of its own declares tables in its manifest. They are namespaced to the plugin, keyed by the core entity id, migrated by the plugin's own migrations, and carry the same tenant and store scope columns as core tables (MTS-02).
- Plugins never add columns to core tables and never run unscoped queries (MTS-03).
- Plugins reach core data only through declared capabilities and the SDK data API (see 04-plugin-system.md).

## 8. Multi-tenant and multi-store (D-31, D-44, D-51, MTS)

### 8.1 Definitions

- A **tenant** owns users, billing information and data (MTS-05).
- A **store** has its own domain, currency and shipping, payment and tax settings, and sells products from its tenant's catalog.
- Catalog and customers belong to the tenant. Each store chooses which products it sells.
- A default tenant and a default store always exist (MTS-01).
- The **platform operator** sits above tenants and is the only one who installs plugin code (MTS-06). Tenants enable and configure plugins from the installed list, per tenant and, where it makes sense, per store. Per-tenant enablement comes after 1.0; at 1.0 there is one tenant (D-55, PLD-10).

### 8.2 Four modes

A configuration switch selects the mode (MTS-01):

| Mode | Tenants | Stores |
|---|---|---|
| 1 (default) | One | One |
| 2 | One | Several |
| 3 | Several | One each |
| 4 | Several | Several |

At 1.0 only mode 1 is available. Selecting modes 2 to 4 comes after 1.0 (MTS-01, D-55).

### 8.3 Scope from day one

- Every commerce table and every plugin table carries mandatory tenant and store scope columns from day one, even in mode 1 (MTS-02).
- All data access goes through the scoped data layer, which injects tenant and store scope. The SDK data API injects the same scope for plugins, and plugins cannot run unscoped queries or read across tenants (MTS-03, MTS-11).
- RBAC assignments scope at three levels: platform, tenant and store (MTS-07; see 05-security-rbac-and-auth.md).
- A request resolves to a store from the store's publishable key first, then from the request host (API-02; see 05-security-rbac-and-auth.md). Cache keys, CDN cache keys and rate limits include the tenant and store (MTS-08).
- Plugin SDK calls carry the tenant and store context, and the audit log records it (MTS-11).

### 8.4 PostgreSQL row-level security (MTS-04)

When a multi-tenant mode is on (after 1.0, D-55), row-level security is enabled as defense in depth. It is a backup for the scoped data layer, not a substitute. Pitfalls found in published guidance [verified in two sources: Bytebase and AWS guidance]:
- Table owners bypass row-level security unless it is forced; superusers and bypass roles skip it. Forced row-level security is required.
- With a transaction-mode pooler, tenant context must be set per transaction, not per session.
- Row-level security filters rows, not columns.
- The tenant id should come first in composite indexes.

### 8.5 Provisioning, lifecycle and mode switching

- Tenants and stores are provisioned through the API and CLI, which are the source of truth. The reference admin has a screen that calls the same API (MTS-12, D-44). At 1.0 a small settings API and CLI configure the one default store; tenant provisioning comes after 1.0 (D-55).
- Self-service sign-up is not in the core. The provisioning API is designed so that a sign-up plugin can call it (MTS-13).
- A tenant can be suspended, exported and deleted, following its retention policy (MTS-14, after 1.0).
- A store's custom domain is verified through a DNS record before it goes live (MTS-15, after 1.0).
- Moving from single to multi mode is supported. Moving from multi back to single is allowed only when exactly one tenant and one store remain (MTS-09, after 1.0).

### 8.6 Staged unlock (D-51, D-55, MTS-10)

The plumbing for all four modes is built on day one. Unlocking modes with more than one tenant or store is scheduled after 1.0 and happens only after the isolation tests pass. Until then, the core test suite runs in CI with two tenants, so the scoping code does not rot unused.

**Stays in 1.0 (D-55):** tenant and store columns on every table, the scoped data layer, a default tenant and store, tenant and store context in every SDK call, RBAC scope levels (platform, tenant, store), operator-only plugin installs, cache and CDN keys that include tenant and store, and a small settings API and CLI to configure the one default store.

**After 1.0 (D-55):** selecting modes 2 to 4, forced row-level security (it only matters in multi-tenant mode), the rules for switching modes, the tenant provisioning API and CLI, tenant suspend, export and delete, store domain verification by DNS, and per-tenant plugin enablement. The unlock work is tenant administration screens, provisioning UI, domain verification and the full isolation test suite.

## 9. Retention and privacy (D-32, RET)

### 9.1 Policy per data class (RET-01)

Classes: audit logs, carts, sessions, customers, orders, files. Each has one policy:

| Policy | Effect |
|---|---|
| Keep forever | Nothing is deleted or anonymized. A warning appears when this holds personal data (RET-04). |
| Anonymize after N days | Personal fields are removed; financial records stay |
| Delete after N days | The record is removed |

A no-delete mode makes chosen classes append-only or soft-deleted (RET-06). Scheduled enforcement of the age-based policies (anonymize or delete after N days) arrives after 1.0 (RET-07, section 9.3).

### 9.2 Export and erasure (RET-02, RET-03)

- Customer data export and deletion are built in, including self-service by the customer (CUS-06).
- A deletion request is honored by anonymization, unless the class is set to keep forever or a legal hold applies. Order financial records follow their configured policy.
- Consent records store a timestamp and the policy version (RET-05).

### 9.3 What works at 1.0 and what is deferred (RET-07, D-51)

At 1.0: per-class policy settings, anonymization, export and erasure requests, and a built-in housekeeping job that prunes only operational tables with changeable defaults (processed outbox events and idempotency keys after 7 days, expired sessions 30 days after expiry, anonymous carts 30 days after last activity, webhook delivery logs and notification outbox messages after 30 days), with link bodies in the outbox redacted after 24 hours (D-80, HKP-01 to HKP-05; details in 06-setup-database-and-deployment.md, section 12.3). The housekeeping job never touches orders, customers, or the audit log. Scheduled age-based enforcement of the business-data policies is deferred until after 1.0.

### 9.4 Caveat

Keep forever on a class that holds personal data may conflict with privacy law. The operator is responsible for compliance, and a legal check is advised before launch (see 08-roadmap-risks-and-open-items.md, pre-launch checklist). Nothing here is legal advice.

## 10. Storefront legal scope (D-46, LEG)

- The core keeps consent records, order event dates and the order-change ledger so region-specific plugins have the data they need (LEG-01).
- The starter storefront captures consent and terms acceptance at checkout (LEG-02).
- Region-specific features, such as the EU withdrawal function and VAT display rules, are an optional EU compliance plugin (LEG-03).
- The starter storefront targets WCAG 2.2 AA, with automated accessibility checks in CI for browsing, cart, checkout and login (LEG-04). Automated checks catch only part of the issues.
- The documentation states that a manual accessibility audit and legal compliance remain the merchant's responsibility, and lists the known obligations (LEG-05).

Research notes [each rests on a single source and needs a legal check]: one law-firm source says an EU withdrawal "button" with a separate confirmation step applies from 19 June 2026; the EU Accessibility Act applies to e-commerce services since 28 June 2025, with exemptions for microenterprises and disagreement on thresholds. Order confirmation email, VAT-inclusive display and cookie consent were not verified. Most of this affects the starter storefront and merchant behavior, not the platform core.

## 11. Refunds and returns (COR-13, COR-22, D-74)

Operator-initiated refunds and cancellations are in core as payment actions (FUL-02). The customer return and exchange workflows and screens are optional plugins (FUL-03). The core provides what they build on:
- the versioned order-change ledger (CDM-07);
- the payment refund method on the payment provider interface;
- separate order, payment, fulfillment and return state dimensions (CDM-06), with plugins declaring their own states and transitions (ORD-02);
- inventory ledger entries for restocking and the credit-note number series (NUM-01);
- consent records and order event dates (LEG-01).

A returns plugin adds states, screens and rules without any change to core tables.

## 12. Known limits

- The retrofit ranking is mostly standard domain knowledge, not post-mortem evidence.
- The platform comparison behind this scope is largely unverified outside four platforms (see research/core-features-and-pain-points.md).
