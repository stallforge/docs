# Plugin system

Purpose: everything about how plugins are built, described, installed, trusted, versioned, and contributed: the manifest, the SDK, slots, lifecycle, plugin UI, the plugin directory, trust tiers, and the contribution flow.

Status: draft, current as of decision D-92

Related documents:
- 00-README.md
- 01-vision-scope-and-principles.md
- 02-architecture.md
- 03-core-scope-and-data-model.md
- 05-security-rbac-and-auth.md
- 06-setup-database-and-deployment.md
- 07-tech-stack-and-repositories.md
- 08-roadmap-risks-and-open-items.md
- 09-decision-log.md
- 10-requirements-catalog.md

Conventions: interface names and manifest keys in this document are provisional and illustrative; the slot modes are decided (D-57). The JSON Schema in the contracts repository, produced in the first phase, becomes the source of truth. Items marked "proposed" are not yet decided.

## 1. Principles

- **Plugins add features; the core does not change.** A contributor never opens, edits, patches, or tests the core (D-12, PLG-11).
- **Everything variable is declared, not hardcoded.** Settings, routes, events, menu entries, screens, and permissions come from the manifest (D-26, EXT-02).
- **Every varying core behavior is a slot** and the core names no plugin (D-25, EXT-01).
- **The SDK is the only door**, for community plugins and for the project's own core plugins (PLG-02, LAY-03).
- **Authentication is pluggable; authorization is not.** A plugin can decide who you are; the platform's RBAC decides what you can do (D-8, AUT-05).
- **Honest trust model.** Declared capabilities are advisory for in-process plugins; protections are review, signing, capability approval, and the operator's choice (D-42, TRU-03).

## 2. What a plugin is

A plugin is authored as an ordinary TypeScript project from a template and shipped as a prebuilt, single-file ESM bundle plus its manifest (`plugin.json`). The server never runs a package manager and never runs install scripts; it loads the bundle from the data directory (PLG-01, HOT-03). Dependencies are inlined into the bundle at build time.

Template layout (one template folder per plugin type; `cli create` copies the chosen type):

```
plugin-template/
  plugin.json            manifest
  src/index.ts           export default definePlugin({ register(sdk) { ... } })
  src/routes/            file-based routes
  src/subscribers/       event handlers
  migrations/            the plugin's own tables, namespaced to the plugin
  admin/                 settings page from the manifest, optional widgets
  tests/                 harness setup and the contract suite for the plugin type
  .github/workflows/     test, validate, publish
```

Plugin tables are namespaced to the plugin and migrated by the plugin's own migrations. Plugins never add columns to core tables; core entities have a validated, namespaced metadata column and plugin tables key to entity ids (PLG-04, CDM-11).

## 3. The manifest

The manifest is static, validated at load, and inspectable before any plugin code runs (EXT-02). Illustrative full example:

```json
{
  "name": "@acme/plugin-shipping-rates",
  "version": "1.2.0",
  "license": "MIT",
  "type": "shipping-provider",
  "sdk": "^1.0.0",

  "features": ["shipping.live-rates", "shipping.label-printing"],
  "slots": [{ "slot": "fulfillment" }],
  "dependsOn": [{ "plugin": "orders", "range": "^1.0.0" }],

  "capabilities": ["orders:read", "orders:update"],
  "network": { "domains": ["api.carrier.example"] },

  "settings": [
    { "key": "api_key",    "type": "secret",  "env": "SHIP_API_KEY", "required": true, "label": "API key" },
    { "key": "mode",       "type": "enum",    "values": ["test", "live"], "default": "test" },
    { "key": "origin_zip", "type": "string",  "default": "10001" },
    { "key": "free_over",  "type": "money",   "default": 5000,
      "ui": { "showIf": { "key": "mode", "equals": "live" } } },
    { "key": "enabled",    "type": "toggle",  "default": true }
  ],

  "policies": [{ "resource": "shipping-rate", "operations": ["read", "update"] }],

  "tables": "./migrations",
  "routes": "./routes",

  "events": { "subscribes": ["order.placed"], "emits": ["shipping.rate.calculated"] },

  "states": {
    "fulfillment": {
      "add": ["out_for_delivery"],
      "transitions": [
        { "from": "shipped", "to": "out_for_delivery" },
        { "from": "out_for_delivery", "to": "delivered" }
      ]
    }
  },
  "translations": { "en": "./i18n/en.json", "de": "./i18n/de.json" },

  "customFields": [
    { "entity": "product", "key": "material", "type": "enum", "values": ["cotton", "wool", "linen"], "label": "Material" }
  ],
  "jobs": [
    { "id": "refresh-rates", "cron": "*/30 * * * *" }
  ],

  "screens": [
    { "id": "order-rates", "attachTo": "order.detail", "file": "./admin/order-rates.screen.json",
      "permission": "shipping-rate:read" }
  ],
  "actions": [
    { "id": "test-connection", "label": "Test connection", "scope": "settings",
      "route": "POST /shipping/test", "permission": "shipping-rate:update" }
  ],
  "admin": ["./admin/settings.json"]
}
```

| Key | Meaning |
|---|---|
| `name`, `version`, `license` | Identity. The license is the author's choice and is shown in the plugin directory (D-18). |
| `type` | The plugin type, which selects the contract suite the plugin must pass (section 6). |
| `sdk` | The supported SDK range, checked at load; an incompatible plugin is refused with a clear error and auto-disabled after an upgrade (KRN-02, UPG-02). |
| `features` | Features the plugin provides; they appear in the feature registry once the plugin is enabled (EXT-04). |
| `slots` | Slots the plugin fills. Whether another provider can be active at the same time is decided by the slot's mode: exclusive, multi, or fan-out (section 5, D-57, EXT-02, EXT-10). |
| `dependsOn` | Other plugins required; used for load order and to block detaching a plugin that others need (EXT-03, PLD-05). |
| `capabilities` | Operations the plugin may call through the SDK; shown for approval at install (KRN-03, SYS-11). |
| `network` | Domains the plugin may reach. Outbound network goes through a host function limited to these domains; a release that adds domains triggers human review (TRU-04, PLD-14). |
| `settings` | The settings schema. It drives the generated admin form, startup validation, and environment mapping. Types: `string`, `number`, `boolean` or `toggle`, `money` (minor units), `secret`, `enum`, `list`, `json`. Each may declare `label`, `help`, `default`, `required`, `env`, validation, and conditional visibility (PLG-05, EXT-06). |
| `policies` | Resources and operations the plugin adds to RBAC; installing the plugin registers them (RBC-09). |
| `tables`, `routes` | The plugin's own migrations and file-based routes. Every route declares a policy; a route without one returns 403 for everyone but the superuser (RBC-02). |
| `frontendOrigins` | The script, frame, and connect origins a payment plugin needs on the storefront payment page; shown for approval at install and exposed through the API (HDR-06, HDR-07, D-79). |
| `events` | Namespaced events (`<domain>.<entity>.<verb>`) the plugin subscribes to and emits; core events follow the event catalog and envelope in section 4.1. |
| `states` | Added order states and the allowed transitions, per state dimension (order, payment, fulfillment, return). The core validates and logs every transition; a transition the manifest does not allow is rejected (ORD-02, D-73). |
| `translations` | Translation files per locale for the plugin's own admin strings, with English as the fallback (ADM-08, section 7.4). |
| `customFields` | Typed custom field definitions (string, number, boolean, date, enumeration) the plugin adds to core entities. They are namespaced to the plugin, validated on write, shown in the admin through generated forms and exposed in the API (PRD-05, PRD-06, D-82). |
| `jobs` | Cron-style jobs the plugin registers with the scheduler. Each runs once per tick across several processes, and the admin shows its last run and status (OPS-03, OPS-04, D-83). |
| `screens` | Declarative screens attached to named attachment points (section 7). |
| `actions` | Buttons that call a route the plugin registered, for example a settings "test connection" or a list or row action (EXT-06, ADM-01). |
| `admin` | Extension files for settings pages, widgets, pages, and actions. Each declares the permission needed to see it (ADM-04). |

A payment plugin also declares the origins its hosted fields need on the storefront payment page (HDR-06):

```json
"frontendOrigins": {
  "script": ["https://js.payments.example"],
  "frame": ["https://checkout.payments.example"],
  "connect": ["https://api.payments.example"]
}
```

The install screen shows these origins for approval, and the API exposes them so a storefront can build its content security policy around hosted fields (HDR-07, D-79).

## 4. The SDK

The SDK is the plugin's only door into the runtime (PLG-02). Provisional v1 surface (to be refined in the contracts phase):

| Area | What the plugin can do |
|---|---|
| `routes` | Register file-based routes, each with a declared policy |
| `events` | Subscribe to and emit namespaced events |
| `data` | Use the plugin's own tables through a restricted query API that injects tenant and store scope; read core data only through declared capabilities and core services |
| `admin` | Register settings pages, widgets, pages, and actions from manifest files |
| `policies` | Declare resources and operations |
| `settings` | Read validated settings |
| `numbers` | Allocate numbers from a named series (orders, invoices, credit notes, returns) inside the caller's database transaction (D-60, NUM-02) |
| `logger` | Scoped logging |
| `jobs` | The scheduler primitive: register cron-style jobs, each of which runs once per tick across several processes using a database lock; failures are retried and logged, and the admin shows each job's last run and status (D-83, OPS-03, OPS-04) |
| `customFields` | Read and write the custom field values defined on core entities by the operator or by the plugin itself (D-82, PRD-05, PRD-06) |
| host functions | Outbound `fetch` limited to the manifest's approved domains |

Design rules:
- **Async-only and serializable.** Every SDK call can cross a process boundary. The SDK therefore has two transports with identical typing: in-process for official and reviewed plugins, and RPC for the child-process path (D-37, TRU-04). A plugin can move from one to the other without changing its code.
- **No raw objects.** Plugins never see `process`, the file system, or the network directly, and never receive database credentials or raw SQL access if they are sensitive (TRU-04).
- **Scope everywhere.** SDK calls carry the tenant and store context, and the audit log records it (MTS-11).
- **Capability facade.** Each plugin gets a facade containing only what its manifest declares; undeclared operations do not exist on it (KRN-03).

Illustrative entry point:

```ts
import { definePlugin } from "@project/plugin-sdk"

export default definePlugin({
  register(sdk) {
    sdk.events.on("order.placed", async (event) => {
      const rates = await sdk.fetch("https://api.carrier.example/rates", { /* ... */ })
      // use sdk.data for the plugin's own tables
    })
  },
})
```

In the example, `@project` stands for the final npm scope, which follows the name gate (D-53, D-59); the scope is `@stallforge` and plugin authors install `@stallforge/plugin-sdk` from public npm. Inside the Stallforge monorepo the packages are reached through workspace links (D-104).

### 4.1 Events and webhooks (D-78, WHK-01 to WHK-09)

Core events and the events plugins emit share one envelope with CloudEvents-compatible field names: `id`, `type`, `time`, and `data`, plus the tenant and store ids, the API version, and a sequence number (WHK-01, WHK-09). The `type` follows `<domain>.<entity>.<verb>`, for example `order.placed`, `payment.captured`, `fulfillment.created`, or `inventory.low_stock`.

- **Catalog.** The core event catalog has one JSON Schema per event in the contracts repository, versioned with the API (WHK-02).
- **Payload.** Each event carries a snapshot of the primary entity with allow-listed fields per event (no secrets or unnecessary personal data) plus the entity id so a receiver can refetch the current state (WHK-03).
- **Delivery.** The outbound webhooks core plugin delivers events from the outbox. Each delivery is signed with HMAC-SHA256 over the timestamp and body, and secret rotation keeps the old secret valid for an overlap period (WHK-04). Failed deliveries retry with exponential backoff for about 24 hours and then move to a dead-letter state (WHK-05), and the admin shows a delivery log with replay (WHK-06).
- **Safety.** Endpoints must use HTTPS (localhost is allowed in test mode), and private and internal addresses are blocked by default with an explicit allow-list override (WHK-07). Deliveries have a short timeout, and an endpoint that keeps failing is disabled with a notice (WHK-08). The safety rules are described in 05-security-rbac-and-auth.md.
- **Ordering.** Ordering is not guaranteed, so receivers use the event id and the sequence number (WHK-09).
- **Staging.** In a staging instance, webhooks go to the outbox only (STG-02, D-81).

## 5. Slots, features, and conflicts

A slot is a typed provider interface with one of three modes (D-57, EXT-10):

- **Exclusive:** exactly one provider is active; a second plugin claiming the slot fails at activation.
- **Multi:** several providers are active at once and one is chosen at use (for example a payment method at checkout).
- **Fan-out:** every installed provider receives everything (for example every audit sink receives every entry).

The kernel ships a built-in default for every slot a store needs on install, so a store works with no plugin installed (D-21, D-40).

### 5.1 Slot types, contracts, and defaults

| Slot | Provisional contract | Slot mode (D-57) | Built-in default on day one | Example plugins |
|---|---|---|---|---|
| Database | database provider interface | exclusive | SQLite, for the system tables in setup mode; PostgreSQL (official plugin) for commerce | PostgreSQL (official) |
| Payment | `IPaymentProvider` | multi | Manual payment provider | Stripe, PayPal, Adyen, bank transfer |
| Shipping and fulfillment | `IFulfillmentProvider` | multi | Manual provider with shipping zones and flat-rate, free-over-threshold and local-pickup options (D-68, SHP-01 to SHP-04) | Carrier rates, labels, weight-based rates, warehouse sync |
| Tax | `ITaxProvider` | exclusive (per store) | Manual rate table matched by country, region and tax class; zero tax when no rule matches (D-67, TAX-01 to TAX-03) | Regional VAT, tax-service integrations |
| Notification | `INotificationProvider` | exclusive per channel (one provider for email, one for SMS, and so on) | Outbox that records messages without sending them | SMTP email through nodemailer (the reference plugin we maintain), SMS, chat |
| File storage | `IFileProvider` | exclusive | Local disk with streamed uploads | S3, R2, GCS |
| Search | `ISearchProvider` | exclusive | None built in | Meilisearch, Typesense, Algolia |
| Login provider | `IAuthProvider` | exclusive; extra login methods contribute methods to the active login provider (AUT-05) | Built-in email and password login | Better-Auth, Supabase Auth, Google, SAML, magic link |
| Cache, queue, lock | `ICacheProvider`, `IQueueProvider`, `ILockProvider` | exclusive | In-process cache; database-backed queue and locks | Redis, Valkey |
| Audit sink and telemetry | `IAuditSink`, `ITelemetryExporter` | fan-out | Audit table in the active database; OpenTelemetry instrumentation built in | Grafana, Datadog, OpenTelemetry collectors |
| CDN and edge | `ICdnProvider` | exclusive | None; the base only sends cache headers and purge events | Cloudflare (cache purge, cache rules, bot protection) |
| Exchange-rate provider | `IRateProvider` | exclusive | A manual rate table, optionally dated; the core fetches nothing from the network (D-62, CUR-01) | Central-bank and rate-service feeds |
| Template engine | `ITemplateEngine` | exclusive | A built-in logic-less renderer with escaping on by default and no scripts (D-63, NTF-02, NTF-05) | React Email, MJML |
| Media transform | `IMediaTransform` | exclusive | None; originals are stored and served as uploaded (D-66, MED-02) | A server-side image-variant plugin, CDN image resizing |
| Allocation strategy | `IAllocationStrategy` | exclusive | A priority order of stock locations per store; a line comes from the first location with enough stock and is not split (D-76, INV-02, INV-03) | Nearest warehouse, cost-based allocation |
| Backup destination | `IBackupDestination` | multi | None; the export command produces the archive (D-65, BKP-03) | Scheduled shipping to remote storage |
| Event subscribers | event handlers registered through the SDK | fan-out | None | Any plugin that subscribes to events |
| Generic and admin extension | routes, events, tables, admin pages | not a slot | None | Subscriptions, loyalty, reviews, B2B, region-specific legal features, return and refund workflows, abandoned-cart events, scheduled publishing, preview tokens, operator-created draft orders |

Summary of the modes (D-57):

| Mode | Slots |
|---|---|
| Exclusive | database, cache, queue, lock, file storage, search, CDN, tax (per store), the login provider, notification per channel, exchange-rate provider, template engine, media transform, allocation strategy |
| Multi | payment, shipping and fulfillment, backup destinations |
| Fan-out | audit sinks, telemetry exporters, event subscribers |

Each type has a contract test suite in `plugin-testkit`; passing it is the definition of compatible (PLG-06, EXT-09). Core plugins can be replaced only through an exclusive slot by a plugin that passes that slot's suite (LAY-02).

Plugin territory (D-84): abandoned-cart events, scheduled publishing, preview tokens for draft content, and operator-created draft orders are not in core. A plugin supplies each one on the existing events, the scheduler primitive (OPS-03) and the generic extension surface.

### 5.2 Feature registry, conflicts, load order

- The **feature registry** lists the features of enabled plugins. The admin and storefront read it to show or hide options, so features come from plugins and not from core code (D-26, EXT-04).
- **Conflicts fail at activation** with a clear message: two plugins claiming one exclusive slot (or one notification channel, or one store's tax slot), a missing dependency, or an incompatible SDK range (EXT-03, EXT-10).
- **Load order** comes from a topological sort of `dependsOn`, never priorities (EXT-03).
- **Authentication slot.** A replacement auth plugin must supply a documented migration path (identities imported and, where possible, password hashes imported and rehashed on login); accounts are linked by email only when verified; changing the auth provider bumps a session epoch that invalidates all sessions; MFA may need re-enrollment (AUT-06). Auth plugins are installed only after the PostgreSQL switch (D-24, R-20). Details are in 05-security-rbac-and-auth.md.

## 6. Plugin lifecycle

1. **Discover** in the plugin directory (a registry) or upload a bundle (PLD-01, PLD-02).
2. **Install**: check SDK compatibility and dependencies, show requested capabilities for approval, download only from the official registry or a registry the operator added (or use an uploaded bundle), verify the SHA-256 (and the author signature when present), store the bundle in the data directory (PLD-03, PLD-09).
3. **Configure**: settings are entered in the generated settings page. Secrets come from environment variables or mounted secret files, or are stored encrypted in the system store; they are never written to plain config files or logs (KRN-05, SYS-10).
4. **Migrate**: apply the plugin's namespaced migrations under the migration lock, in a deterministic order (KRN-06).
5. **Activate without a restart**: the loader builds the capability-limited SDK facade, builds a new app instance, and swaps it in (HOT-01). Child-process plugins are spawned instead. The configuration page opens.
6. **Operate**: capability and RBAC checks on every call; rejections audited (KRN-08).
7. **Upgrade or roll back**: the same flow as install, with approval; the admin says when old code will stay in memory (HOT-04, PLD-06). There are no automatic upgrades without approval. Rollback restores the previous version.
8. **Detach**: disables the plugin and keeps its data by default. A plugin that another attached plugin depends on cannot be detached (PLD-05).
9. **Remove data**: a separate, explicit action with confirmation and an audit entry (PLD-05).

Installing, upgrading, and removing are audited (PLG-10). In multi-tenant modes only the platform operator installs plugin code; tenants enable and configure from the installed list (MTS-06, PLD-10).

## 7. Plugin UI

### 7.1 Three layers

| Layer | Covers | How |
|---|---|---|
| 1. Settings pages | Every plugin's configuration, with conditional fields, validation, secret fields, and test buttons | Generated from the manifest's settings schema (JSON Schema plus a UI schema); the server validates with the same schema; no UI code from the author (EXT-06, PLG-05) |
| 2. Declarative screens | Layout, text, enabled login methods, and design tokens of screens such as the login page | JSON trees of components from an allow-listed registry, stored with draft and published versions and per-locale text. They are edited as JSON through the admin and API; visual or live editors are plugins, not part of core (D-27, D-51, EXT-07) |
| 3. Code escape hatch | Anything else | Reviewed or signed plugin UI only, loaded at runtime as ESM from same-origin content-hash URLs with React shared through a static import map under a strict content security policy (HOT-05) |

Admin extension types (ADM-01, ADM-04):
- **Settings page**: generated entirely from the settings schema.
- **Widget**: a card inside an existing detail page, declaring the entity it attaches to and the data it needs.
- **Page**: a new route with an automatic navigation entry.
- **Action**: a button on a list or row that calls a route registered by the same plugin.

Extensions attach to named attachment points in a typed UI extension tree defined by the admin; config can disable them, and predicates on features and permissions gate their visibility (EXT-05). Adding a plugin needs no admin rebuild (ADM-02). Branding (logo, colors, names) is configurable through settings, not code (ADM-03).

### 7.2 Design tokens and component kit

Design tokens are CSS variables exposed through the Tailwind v4 theme. The component kit is distributed as a versioned package, not a copy-paste registry, because copies drift; plugins use tokens and kit components and do not bring their own styling systems (EXT-08). The kit is expected to build on unstyled accessible primitives (Radix or Base UI, a choice not yet made).

### 7.3 Editable-content security rules

Editable content must never become a script-injection path (EXT-07):
- Raw HTML, CSS, and script are never accepted in editable content or screen trees.
- Every node is validated on save against a per-component schema; text is escaped on render; URLs are validated (for example `javascript:` is rejected).
- Rich text, if allowed, is a restricted format, never HTML.
- Credential-handling blocks (the email and password form, social buttons, SSO buttons) are core-owned and not editable. The admin edits order, copy, enabled methods, and tokens only. A plugin cannot override credential forms or submit handlers.
- Editing screens requires a `screen:update` permission, is audited, and publishing emits a cache purge event.

### 7.4 Admin language (D-69, ADM-06 to ADM-10)

The admin's own language is separate from translating product content. The admin screens come from the core, the core plugins and every plugin, so one convention applies to all of them:
- Every admin string is externalized into translation files from day one (ADM-06). English is the only language shipped at 1.0, and community-contributed languages are accepted.
- Each admin user picks a language in their profile, with fallback to the instance default and then English (ADM-07).
- A plugin ships its own translation files per locale, declared in the manifest's `translations` key, with English as the fallback (ADM-08).
- Dates, numbers and money use the platform's built-in formatting, so no formatting dependency is added (ADM-10).
- The component kit uses logical CSS properties from day one, so right-to-left languages can be added later without redoing layouts (ADM-09). Plugins that use kit components and tokens inherit this.

## 8. The plugin directory

### 8.1 Registries and entries

The admin lists available plugins from registries: the official signed index, any registries the operator adds, and manual bundle upload through the admin or CLI for offline installs. The instance installs only from those sources and never from an arbitrary URL (PLD-01, PLD-02, PLD-09, D-43).

**The registry serves the bundles (D-54, PLD-16).** The registry's CI rebuilds each bundle from the tagged source, in the isolated build of the automated gate, and the registry serves that exact bundle with its hash pinned. Instances download only from the official registry or from registries the operator added, or use an uploaded bundle. Authors host nothing.

Each entry shows name, description, version, license, requested capabilities, dependencies, the reviewed label, and whether it is compatible with this instance's SDK (PLD-01). An entry pins the bundle's SHA-256 (PLD-04); the registry builds and signs its index in CI from the registry repository (PLD-11).

### 8.2 One-click install, attach, and detach

Install flow (PLD-03): browse, check compatibility and dependencies, approve the requested capabilities, verify hash and signature, store the bundle, enable by app swap, open the configuration page. Attach and detach follow the lifecycle in section 6. A tenant attaches a plugin by enabling and configuring it from the installed list.

### 8.3 Signing and keys

- The index is signed with a two-level Ed25519 scheme: the root public key is embedded in the runtime image; the offline root key, kept on a hardware key, signs a CI signing key that expires after about 90 days; that key signs the index, which carries a version number, an expiry, and the revocation list (D-48, PLD-12).
- Instances reject unsigned, expired, or older-version indexes. A documented key rotation procedure exists. Operators may point at a mirror (PLD-11).
- Each entry pins the bundle's SHA-256. An author signature (for example Sigstore) is shown as an extra trust signal where present; it is not mandatory (D-43).

### 8.4 Revocation

The registry can revoke a version. Instances show a warning, and a version flagged critical is disabled automatically with an audit entry and a notice (PLD-07, D-43).

### 8.5 Review rules and the reviewed label

- **Automated gate on every version** (PLD-13): a valid manifest, declared capabilities that match actual use, no forbidden imports, a license, a clean dependency audit, a passing contract suite, and a rebuild of the bundle from the tagged source in an isolated build with no network and no secrets, whose hash must match (the isolated builds also guard the registry pipeline, R-27).
- **Human review** on first listing and on any release that adds capabilities, network domains, or significant dependencies (PLD-14).
- **What the label means:** a maintainer read the code at that version. It is not a guarantee (D-49).
- **Who reviews:** the maintainer first; trusted community reviewers may be invited later. Review notes are public and signed, naming the reviewer and the version they cover (PLD-15).
- Free and open plugins only for now (D-35). The reviewed label is part of the signed index (PLD-04).
- The criteria are a risk for one maintainer; the automated gate and the unreviewed path exist so the label does not become a bottleneck (R-26).

## 9. Trust tiers and the instance setting

Plugins never run on a separate server (D-42, TRU-03).

| Tier | Who | Where it runs |
|---|---|---|
| 0 | Official and reviewed plugins, and the core plugins | In-process behind the SDK; a CI scan rejects file, network, and child-process imports in plugin bundles unless the manifest allows them (TRU-01) |
| 1 | Unreviewed plugins | Only when the "allow unreviewed plugins" instance setting is on (off by default). One child process each inside the same container, with a scrubbed environment and runtime permission flags, over a coarse-grained RPC; network access brokered through a host function limited to approved domains; data access brokered through coarse operations; heartbeats and capped backoff, pending calls rejected when the process exits, upgrades by spawning the new process, waiting until ready, swapping routes, and killing the old one (TRU-02) |

Install of an unreviewed plugin shows a prominent warning and the requested capabilities and needs explicit confirmation (PLD-08). Sensitive plugins (payments, customer data) run in-process only when official or reviewed; the database provider is always official and in-process; payment calls carry idempotency keys and are never retried automatically when non-idempotent (D-38, TRU-05).

Honest limits: inside one non-root container, tier 1 is a guardrail, not a sandbox. The Node permission model is documented as not giving security guarantees against malicious code, and Bun has no confirmed equivalent (R-17). Blocking network access by flag needs Node 25 or later (D-85). Operators who run their own container orchestration may add isolation outside the project.

## 10. SDK versioning and support

- **Strict semantic versioning.** From SDK 1.0 there are no breaking changes in minor versions; before 1.0 the SDK may change with a changelog and migration notes (D-45, UPG-03, D-50).
- **Support window.** The current and previous major are both supported for 12 months after a new major ships, using a thin compatibility layer for mechanical differences. A new major ships at most once a year (D-45, UPG-05).
- **Compatibility range.** Each plugin declares its SDK range in the manifest. After a core upgrade, plugins whose range is incompatible are disabled automatically with a visible warning in the admin, never silently broken (D-33, UPG-02).
- **Deprecations** last at least one major version, and a compatibility test kit is published (UPG-03).
- **Contract suites** per slot are the definition of compatible (EXT-09).
- **Changelog and migration notes.** A changelog follows semantic versioning and includes migration notes, and deprecations are announced in advance (D-64, DX-04).
- **RFC process.** Changes to the SDK, the manifest and the public API follow a lightweight RFC process in the contracts repository, with about two weeks of public discussion for breaking changes before the maintainer decides. The decision log keeps recording the maintainer's internal decisions (D-64, DX-03).
- **Security reports.** A SECURITY file describes vulnerability reporting and a disclosure timeline (DX-05).

## 11. Contribution flow

A contributor works in their own plugin repository and never opens the core (D-12).

1. `cli create`: copy the template for the plugin type. Template types are added only when a real plugin needs them; the first are generic and payment.
2. Implement `register(sdk)`. Only the SDK is imported.
3. `cli dev`: run the plugin in a local sandbox runtime (details provisional).
4. `cli test`: run the plugin's tests plus the contract suite for its type in the in-memory test harness (a fake runtime provided by `plugin-testkit`), which also runs against both transports with identical typing.
5. `cli validate`: check the manifest, compare declared capabilities with actual SDK usage, and check the SDK range (PLG-08).
6. `cli publish`: build the single-file bundle locally, compute its hash, and prepare the registry entry with the source tag. Authors host nothing: the registry's CI rebuilds the bundle from the tagged source and serves it (D-54).
7. Open a one-line pull request to the registry repository. CI runs the automated gate; a human reviews if required (PLG-07, PLG-09, D-49).

The CLI also carries runtime commands such as migrate, export and import, and loading demo data (DEP-07, BKP-01, DMO-01); the first superadmin comes from the setup token flow, not from a CLI command (SYS-02). The project maintains the core plugins, the Postgres plugin, and the nodemailer reference plugin; everything else is community-built (D-39).

Required release documents (D-64, DX-01, DX-02): the quickstart and operator guide (deploy, upgrade, backup), the API reference generated from the OpenAPI contract, the plugin authoring guide that uses the nodemailer reference plugin as its worked example, and the starter storefront tutorial. They live in a documentation repository (see 07-tech-stack-and-repositories.md).

## 12. Supply-chain controls

| Control | Where it applies |
|---|---|
| No package manager and no install scripts on the server | Prebuilt single-file bundles only (HOT-03, TRU-06) |
| Hash pinning | Each bundle's SHA-256 pinned in the signed index and verified before the file is written to its final path |
| Signed registry index | Two-level Ed25519 with expiry and version, mirrors allowed (D-48) |
| Author signature | Shown as an extra trust signal where present |
| Isolated rebuild | The registry rebuilds each version from the tagged source with no network and no secrets and compares hashes (PLD-13) |
| Forbidden-import scan | Rejects file, network, and child-process imports unless the manifest allows them (TRU-01) |
| Dependency audit | Part of the automated gate (PLD-13) |
| Capability approval at install | The operator sees what the plugin requests and approves it (SYS-11) |
| Content-hash loading | Bundles load from a path derived from the hash and are never re-imported at the same path (HOT-03) |
| Revocation | A critical revocation disables a version automatically (PLD-07) |
| Install only from known sources | Official index, operator-added registries (which serve bundles their CI rebuilt, D-54), or an uploaded bundle (PLD-09) |
| Off-by-default unreviewed plugins | An instance setting, with a warning at install (PLD-08) |

Background: the September 2025 npm worm spread through install scripts and stolen tokens (https://kb.cert.org/vuls/id/534320), which is why install scripts never run here.

## 13. Not yet specified or provisional

- Interface names, manifest keys, and the SDK surface are proposals to be fixed in the contracts phase (the slot modes are decided, D-57).
- The exact registry entry format.
- The details of `cli dev`.
- A visual or live screen editor and its draft and publish interface: these are plugins, not part of core (D-27, D-51); core provides JSON editing, the screen schema, and the renderer.
- Which unstyled primitives the component kit builds on.
- Whether a plugin-to-plugin data link mechanism is needed beyond namespaced tables keyed by entity id.
- Unproven by spike: app swap and no-restart enabling, memory growth from loaded bundle versions, the child-process path and its messaging speed, whether Node permission flags actually block access, shared React for plugin UI, and the end-to-end install flow (08-roadmap-risks-and-open-items.md).
