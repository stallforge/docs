# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary user: a solo developer-operator shipping their own store. They install the kernel, run first-run setup (system store, database choice, activate commerce), operate the admin shell, and extend behavior with plugins on the same SDK. They evaluate the product by getting a working store locally and through the HTTP API without rewriting base code.

Secondary audiences (not primary for product truth): merchant staff later using admin day-to-day; plugin authors extending slots from their own repositories. Design and copy prioritize the developer-operator unless a surface is explicitly merchant-facing.

## Product Purpose

Stallforge is a headless, developer-first, open-source commerce platform: a small kernel plus required core plugins that share one SDK with community plugins. A store works on install; everything that can vary (payment, shipping, tax, and beyond) is a plugin. Success means the operator can stand up checkout and catalog against a real API, switch system infrastructure (for example SQLite to PostgreSQL) without a product rewrite, and attach or detach plugins without patching the kernel.

## Positioning

Neighboring headless kits often bolt commerce onto a framework or treat extensions as patches to core. Stallforge’s claim is the opposite: every variable behavior sits behind a versioned SDK slot; core names no plugin; unreviewed plugins stay off by default and run only as a guardrailed child process. Money is integer minor units with a currency code, the server computes every total, mutating APIs take an idempotency key, and events go through a transactional outbox. Route policy is deny by default. That combination—kernel + same-SDK plugins + scoped data + money/idempotency/outbox discipline—is what a typical starter kit cannot truthfully copy.

## Operating Context

- First-run: setup document and token → system stage (database slot, plugins) → activate commerce → admin sign-in and day-to-day operation.
- Runtime serves the public HTTP API; the admin is a static build that may be same-origin under `/admin` (default) or hosted separately against a configured API origin.
- Local evaluation uses Docker Compose / container image patterns, SQLite for early setup, PostgreSQL as the reference production database, and docs under `stallforge-monorepo/docs/` plus root `ALPHA.md` / `SECURITY.md`.
- Invite-only alpha: 1–10 named developers try checkout and the plugin SDK; not for real money or real customers.
- Coding and UI live in the `stallforge-monorepo` working branch; this planning tree holds product and design context for the same product.

## Capabilities and Constraints

Confirmed:

- Kernel with setup mode, plugin loader/manager, feature registry, RBAC (platform/tenant/store), settings, audit, outbox, scoped data layer, idempotency, health/metrics hooks as built.
- Required core plugins on the same SDK (catalog, pricing, inventory, cart/checkout, orders, customers, manual payment/shipping/tax defaults, and related alpha set).
- SQLite → PostgreSQL cutover path as a first-class system concern (write gate, copy, verify, atomic swap); not a separate product rewrite.
- Admin shell: static SPA calling only the public HTTP API; same-origin serve with strict CSP and per-response nonces when the runtime hosts it.
- Storefront starter and public API with publishable keys and deny-by-default origin allow-list (as documented for alpha).
- Node runtime floor and pins per project context; core runtime dependency allow-list (Hono, Ajv, OpenTelemetry API, Node server adapter) unless the owner grants a written exception.
- Passwords: Argon2id (built-in); no default or fallback key.
- One maintainer; community plugins live outside the core monorepo.

Constraints / out of scope before 1.0 (do not invent UI or claims for these): payment providers beyond the reference plugin, carriers, tax services, search, cloud storage, CDN integrations, Redis, subscriptions, GraphQL, return workflows, multi-tenant modes beyond one tenant and one store.

Undecided (do not invent):

- Final product name (Stallforge is provisional).
- Final brand domain (open-source project; no domain commitment).
- Accessibility standard for shipped UI (none confirmed yet).

## Brand Commitments

- Working name: **Stallforge** (placeholder until the owner confirms it is final). Organization/npm/CLI conventions use `stallforge` / `@stallforge` in code and docs; do not treat that as a locked consumer brand.
- Every README carries an “About the name” note that the name is provisional.
- Until the name is final, do not spread brand literals outside one brand module in product code.
- No confirmed voice, logo set, or visual identity in this product record (visual world belongs elsewhere).

## Evidence on Hand

- Product and operator docs: `stallforge-monorepo/docs/` (start-here, admin hosting/integration, API, plugins, testing).
- Alpha rules: `stallforge-monorepo/ALPHA.md`, `stallforge-monorepo/docs/alpha.md`, `stallforge-monorepo/SECURITY.md`.
- Runnable monorepo with kernel, setup page, admin package, storefront starter, and contract/test suites.
- Planning tree under `.planning/` documents requirements and decisions for the same product; treat decision log and project context rules as engineering authority, not marketing claims.

Do not fabricate testimonials, customer logos, benchmarks, pricing, or production case studies.

## Product Principles

1. **Developer-operator first** — First-run, errors, and admin copy assume a technical operator standing up a store, not a non-technical merchant wizard.
2. **Plugins are the product surface** — Variable behavior stays behind SDK slots; UI and docs never imply core forks or unnamed hard-wired providers.
3. **Deny by default, say so plainly** — Missing policy, missing allow-list entry, or missing capability fails closed; messages should make the rule legible.
4. **Server owns money and mutations** — Totals, idempotency, and outbox semantics are non-negotiable; clients never invent amounts or one-shot side effects.
5. **Alpha honesty** — Invite-only, unfinished, no real money/customers; gaps documented in ALPHA.md beat implied completeness.
