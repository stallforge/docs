# Security, RBAC and authentication

Purpose: describes how the platform is made secure by construction: always-on RBAC, built-in authentication that plugins can replace, secrets, checkout correctness, plugin trust and supply-chain controls.

Status: draft, current as of decision D-92

Related documents:
- 00-README.md
- 01-vision-scope-and-principles.md
- 02-architecture.md
- 03-core-scope-and-data-model.md
- 04-plugin-system.md
- 06-setup-database-and-deployment.md
- 08-roadmap-risks-and-open-items.md
- 09-decision-log.md
- 10-requirements-catalog.md
- research/isolation-setup-and-database-switch.md

Nobody can promise zero vulnerabilities. The approach is to shrink the attack surface, deny by default, and catch problems automatically in CI. Items marked [unverified] come from general knowledge, not from a source read during research.

## 1. Principles

1. Deny by default. A route with no declared policy is closed to everyone except the superuser (RBC-02).
2. Authentication is pluggable; authorization is not (D-8). A plugin decides who you are; the platform decides what you can do.
3. The server computes every price, total, discount and tax (COR-09).
4. Money and security data are never held only in memory (KRN-08, KRN-11).
5. Plugins are guarded by capability checks, review and signing, and the documentation is honest that in-process capability checks are not a sandbox (D-42, R-17).

## 2. RBAC

RBAC is always loaded and is required to boot (RBC-01, D-13). It is designed independently from requirements and the standard RBAC model (D-19). The names below are generic on purpose.

### 2.1 Model

| Entity | Fields |
|---|---|
| actor | id, type (`user`, `team`, `api-key`, `partner`, extensible), display name, status |
| role | id, unique name, description, system flag (the superuser role is a system role and immutable) |
| policy | id, unique key of the form `resource:operation`, resource, operation, owner (core or plugin name) |
| role_policy | the join between a role and a policy |
| assignment | actor, role, scope level (platform, tenant or store) with scope id, and an optional finer narrowing such as a region or sales channel; unique per actor, role and scope |
| audit_log | actor, action, target, before and after, timestamp, request id, tenant and store context |

- A role is a named set of policies. Wildcards are allowed (`product:*`) (RBC-05).
- Assignments scope at three levels: platform, tenant and store (MTS-07). They can be narrowed further, for example by region (RBC-06).
- A superuser can create actors of several types (staff user, team, API key, partner account) and assign roles to them (RBC-04). API keys authenticate as an `api-key` actor with their own role assignments (RBC-11).

### 2.2 Authorization flow

1. Authenticate the actor (built-in login or an auth plugin).
2. Resolve the actor's roles and policies from the permission cache, falling back to the database.
3. Check the route's declared policy against the resolved policies and the assignment scope for the request's tenant and store.
4. Deny if the route has no declared policy, unless the actor holds the superuser role.
5. Record rejections in the audit log.

### 2.3 Superuser

- The superuser role holds `*:*`. It is created by the kernel at startup and is immutable. The last superuser cannot be deleted or demoted (RBC-07).
- The first superuser is created through the setup flow with the one-time setup token, or, for headless installs, from environment variables read once (RBC-08, SYS-02). See section 5.

### 2.4 Every route declares a policy

- Every route declares a policy (RBC-02).
- CI fails if any route lacks a declared policy (RBC-03). This closes the most common permission gap: a new route added without a check.
- Plugins declare their own policies in the manifest, and installing a plugin registers them (RBC-09).
- Public (store) routes expose only allowed fields, defined per route (COR-12).

### 2.5 Permission cache

Resolved permissions are cached through the cache provider, which is in-process on day one, and invalidated when roles or assignments change (RBC-10). There is no external cache service. Running several API processes requires a shared cache plugin, or notification-based invalidation added later, so caches stay consistent (PRF-09, D-56). Cache keys include the tenant and store.

### 2.6 Admin

The admin provides a role editor (a resource by operation matrix) and hides navigation and actions the actor cannot use (RBC-12). Every admin extension declares the permission needed to see it (ADM-04).

### 2.7 Audit log

- The audit log records every role, policy, assignment, plugin install, setting change and rejected capability call (KRN-08).
- Security-relevant entries are written in the same database transaction as the change. Only low-value access entries may be batched in memory, and that buffer is flushed on shutdown.
- Retention is configurable per data class (see 03-core-scope-and-data-model.md).
- An audit sink interface lets plugins forward entries to other systems (for example Grafana or Datadog).

### 2.8 Later

Field-level filtering and conditional policies beyond scope are optional and come after 1.0, unscheduled and driven by real demand (RBC-13, D-55).

## 3. Authentication

### 3.1 Built-in email and password (AUT-01 to AUT-03, D-8)

Built from the platform's own crypto primitives, with no authentication library in the core (DEPB-01):

- Passwords are hashed with Argon2id (built-in `crypto.argon2`) from the runtime's crypto module, with scrypt kept for fallback verification and hash imports (D-85), with the algorithm tagged on each hash (SYS-10, AUT-04).
- Sessions use random 256-bit tokens stored hashed in the database, delivered in HttpOnly, SameSite, secure cookies (or, for a headless storefront on another domain, as an opaque bearer token the storefront keeps in its own cookie, section 3.5).
- Login is rate limited in-process, with lockout after repeated failures.
- Password reset and verification links go to the notification outbox until an email plugin is installed.

Authentication is the most sensitive code in the project. Keep it small, test it heavily, and have it reviewed. Operators who want more use an auth plugin.

### 3.2 Identity and credentials are separate (AUT-04)

- The platform owns identity: a stable id, email and verified flag. Roles, permissions, orders and customers key to that id.
- Credentials, sessions and MFA live in separate tables keyed to the identity, with the hash algorithm tagged on each hash.
- Swapping auth providers therefore keeps user ids, roles and orders.

### 3.3 Pluggable authentication (AUT-05)

The login provider slot is exclusive (D-57, EXT-10): exactly one login provider is active.

- **Replacing the provider:** a plugin such as Better-Auth or Supabase Auth becomes the active provider and takes over login from the built-in one.
- **Extra login methods:** plugins such as Google, SAML, or magic link contribute methods to the active provider, whichever it is.

A provider returns a verified identity id (AUT-05). RBAC stays in the platform and never moves into the provider.

### 3.4 Replacing the provider later (AUT-06)

A replacement auth plugin must provide a documented migration path:
- Identities are imported. Password hashes are imported where possible, using self-describing, prefixed formats (scrypt, bcrypt and argon2 can be imported as they are) and rehashed on login.
- Accounts are linked by email only when the email is verified. Prefer explicit linking while signed in. Skipping the verified check raises account-takeover risk; the Better-Auth documentation warns about this for its `trustedProviders` option [verified in its docs].
- Changing the provider bumps a session epoch on the identity, which invalidates all sessions.
- MFA secrets are portable only if the platform controls their encryption; otherwise plan for re-enrollment [unverified for other providers].

### 3.5 Storefront API access (D-61, API)

A headless storefront often runs on a different domain from the API, so the API cannot tell which store a request is for from the host alone:

- **Publishable key per store (API-01).** The key is not secret. It identifies the store, carries an allowed-origin list (CORS, default deny), and can limit which public routes it may reach.
- **Store resolution (API-02).** The store is resolved from the publishable key first, then from the request host.
- **Secret keys (API-03).** These are for server-to-server use only and are never shipped to a browser. They act as an `api-key` actor with RBAC roles (RBC-11), are scoped to a store, and can be created, rotated and revoked.
- **Customer session transport (API-04).** A customer session is an opaque bearer token. The storefront keeps it in its own HttpOnly cookie and passes it on, which works across domains. When the API and the storefront share a site, the API may set a SameSite cookie directly.
- **Rate limits (API-05, SEC-04).** Limits apply per key and per IP and are stricter on login, checkout and password reset routes. On day one they are built in and per process; a CDN plugin adds edge limits.
- Public routes expose only allowed fields, defined per route (COR-12).

### 3.6 Customers and admin users (D-70, CUS)

- **Separate actor types (CUS-08).** Customers and admin users are different actor types with separate logins. Customer accounts use the same built-in credential and session primitives as section 3.1, but a customer login never grants access to the admin. Customers reach only their own records through the public store routes; RBAC roles are assigned to admin-side actors (staff users, teams, partners and API keys).
- **Email verification is a per-store setting, off by default (CUS-04).** It is off by default so that a store with no email plugin can still let customers log in, because the verification link would only land in the outbox (AUT-03).
- **Guest-order claiming needs a verified email (CUS-05).** A guest's earlier orders attach to a new account only after the email address is verified, whatever the per-store setting is. Claiming past orders is the takeover-sensitive step, because an unverified claim would let anyone read another person's order history.
- **Self-service export and deletion (CUS-06).** A signed-in customer can export their data and request deletion through the API. Deletion follows the retention rules: a request is honored by anonymization unless the class is keep forever or a legal hold applies (RET-03).
- **Customer groups (CUS-07)** are named groups that the price table and promotions reference. They are a pricing concept and not an authorization concept.

Install order matters: auth plugins are installed only after the PostgreSQL switch, because some auth libraries build their database adapter at construction and a database swap would require rebuilding it (R-20) [inference, not documented behavior].

Better-Auth facts used here, from its documentation: its organization plugin provides owner, admin and member roles with custom resources and roles; its migration tooling works only with its built-in Kysely adapter; its default password hash is scrypt, and custom hash and verify functions can be supplied. Supabase Auth stores bcrypt hashes; a pull request that would allow importing hashes was seen but not confirmed in current docs.

### 3.7 Admin MFA, sessions, and the IP allow-list (D-83, MFA)

A password alone is a weak protection for admin accounts on a platform that holds payments and customer data, so the core adds three admin protections, none of which needs a dependency:

- **Time-based one-time-code MFA (MFA-01, MFA-03).** An admin user can enroll an authenticator app and receives recovery codes. It is built from the runtime's built-in crypto module.
- **Enforceable per role (MFA-02).** An operator can make MFA mandatory for any role. A user in such a role must enroll before reaching the admin.
- **Session list and revoke (MFA-04).** Each user can list their own sessions and revoke any of them, so a lost device or a suspicious session can be ended without waiting for it to expire.
- **Optional IP allow-list (MFA-05).** A setting that limits where the admin can be reached from. It is empty by default. Behind a reverse proxy it relies on the forwarded address headers, which are honored only when the proxy is configured as trusted (DEP-04).

MFA applies to admin users. Customers keep password login (CUS-08), and stronger customer login methods come through auth plugins. If a replacement auth plugin takes over login, MFA enrollment may need to be repeated (section 3.4, AUT-06).

## 4. Secrets and keys (SYS-10, KRN-05)

| Secret | Handling |
|---|---|
| Master key | Generated at install, stored with owner-only permissions or supplied through the environment, versioned with a key id so it can be rotated, and never replaced by a default. Never stored in the database. |
| Stored secrets (API keys, SMTP passwords) | Encrypted with AES-256-GCM using the master key |
| Token signing key | A separate key supplied from the environment |
| Plugin secrets | Settings of type `secret`, read from the environment or stored encrypted, never written to plain config files or logs |
| Registry root key | Offline, on a hardware key; only its public half ships in the runtime (see section 10) |

Whole-file encryption is not hand-rolled. Disk encryption, or an encrypted-database option as a later plugin, covers that. Back up the master key separately from the data (see 06-setup-database-and-deployment.md).

## 5. Setup-window security (SYS-02, R-19)

Before the first superadmin exists, the instance is exposed in setup mode. Controls:

1. A one-time setup token is generated at first boot and printed to the server log. It is required to create the first superadmin.
2. Setup endpoints exist only while no admin exists, then return 404 permanently.
3. The "no admin exists" check and the admin insert are one atomic transaction, so two requests cannot both win.
4. Headless installs may supply the admin through environment variables, read once.
5. The master key is generated and versioned; there is no default or fallback key. (A forum report about another product describes an empty secret key silently falling back to a hardcoded default; that is the failure to avoid [unverified: single forum thread].)
6. The setup flow cannot be re-entered.

## 6. Checkout correctness (COR-09 to COR-11, CDM-08, TRU-05)

- Totals, discounts and taxes are computed on the server. The client never supplies a price.
- The checkout request carries an idempotency key. A repeated key returns the stored first result, so retries never create a second order or charge.
- Stock is reserved atomically when checkout starts, using a conditional update or a row lock. The reservation is committed in the same database transaction that creates the order, so stock cannot be oversold.
- Events are written to the outbox in the same transaction and delivered after commit.
- External payment calls use compensation if a later step fails. Payment calls carry idempotency keys and are never retried automatically when non-idempotent (TRU-05).
- Inbound webhooks from providers are signature-verified, de-duplicated by event id, and processed idempotently.
- An order exists only after the payment provider confirms authorization (ORD-04). Capture is automatic when the order is placed by default, with a per-store setting for capture on fulfillment or manual capture (ORD-06).
- Operator-initiated refunds and cancellations are payment actions in core (FUL-02). They are subject to RBAC policies, are idempotent, and are recorded in the audit log.

### 6.1 Test mode isolation (D-77, TST)

- Each store has a test or live mode flag (TST-01).
- Payment plugins must use their sandbox credentials when the store is in test mode (TST-02).
- Orders placed in test mode are flagged as test and draw their numbers from a separate number series, so live invoice numbering stays gapless. Test data can be purged in one action (TST-03).
- A staging instance (D-81) forces payments into test mode (STG-02), so a copy of production data cannot charge real cards.

## 7. Webhooks

- Inbound: verify the provider signature with replay protection (SEC-03), de-duplicate by event id (CDM-08).
- Outbound (COR-19, D-78, WHK-01 to WHK-09): each delivery is signed with HMAC-SHA256 over the timestamp and body, and secret rotation keeps the old secret valid for an overlap period (WHK-04). Failed deliveries retry with exponential backoff for about 24 hours and then move to a dead-letter state, and the admin shows a delivery log with replay (WHK-05, WHK-06).
- Endpoint safety (WHK-07, WHK-08): endpoints must use HTTPS (localhost is allowed in test mode). Private and internal addresses are blocked by default, so the platform cannot be used to reach internal services; an operator can allow-list an address explicitly. Deliveries have a short timeout, and an endpoint that keeps failing is disabled with a notice.
- Payloads carry a snapshot of the primary entity with allow-listed fields, with no secrets or unnecessary personal data (WHK-03). Ordering is not guaranteed, so receivers use the event id and the sequence number (WHK-09).
- A staging instance sends webhooks to the outbox only (STG-02).

## 8. PCI scope

The platform and its plugins never touch card numbers. Payment plugins use the provider's hosted fields or a redirect, which keeps the project at the smallest PCI scope. The scripts on the payment page remain the merchant's responsibility. The exact PCI wording was not verified against the standard's text; treat this as a design rule and check it with the payment provider and a specialist [unverified].

Payment plugins declare the script, frame, and connect origins their hosted fields need in their manifest (HDR-06). The install screen shows these origins for approval, and the API exposes them so the storefront can build its own content security policy around the hosted fields (HDR-07, D-79).

## 9. Upload safety (SEC-10, PRF-04)

- Uploads are streamed to storage and never buffered in memory.
- Validate type and size, use random server-generated file names, never execute uploaded files, protect against path traversal, keep personal data out of file names, and strip image metadata where feasible.
- Uploads allow raster images only by default. The allowed-types list is a setting, and SVG needs an explicit opt-in because it can carry script (MED-04, D-66). Other types, such as PDFs for digital goods, are enabled deliberately.
- Serve files from a separate path or domain, cached by the CDN plugin when one is installed.

## 10. Plugin trust and supply-chain controls

### 10.1 Capability enforcement

Each plugin receives an SDK facade built at load time that contains only the operations its manifest declares. Calls outside it do not exist on the facade. The runtime also checks the acting user's RBAC role, and rejections are audited (KRN-03, TRU-04). The SDK is async-only and serializable so it has two transports (in-process and RPC) with identical typing, and plugins never see process, file-system or network objects.

### 10.2 Trust tiers (D-42, D-38, TRU)

| Tier | Plugins | Where they run |
|---|---|---|
| 0 | Official and reviewed plugins, including all core plugins | In-process behind the SDK interface. A CI scan rejects imports of file, network and child-process modules unless the manifest allows them. |
| 1 | Unreviewed plugins, only when an instance setting is on (off by default) | One child process each inside the same container, with a scrubbed environment and runtime permission flags, over a coarse-grained RPC. Network access is brokered through a host function limited to the domains the manifest declares and the operator approved. Data access is brokered through coarse operations. The core supervises with heartbeats and capped backoff, rejects pending calls when the process exits, and applies upgrades by spawn, wait until ready, swap routes, kill the old one. |

- No plugin runs on a separate server (D-42, TRU-03).
- The database provider is always official and in-process.
- Sensitive plugins (payments, customer data) are official or reviewed by default. No community payment plugin gets the reviewed label until the maintainers have reviewed it (D-38).
- Installing an unreviewed plugin shows a prominent warning and the requested capabilities, and needs explicit confirmation (PLD-08).

### 10.3 Honesty about isolation

Inside one non-root container, an unreviewed plugin has no strong isolation. The Node permission model is a guardrail, not a security boundary: its documentation says it does not provide guarantees against malicious code, and it has documented gaps (symlinks followed outside granted paths, existing file descriptors bypass it, one debugging call is not gated, and network access is all-or-nothing) [verified in the Node documentation]. Bun has no confirmed equivalent [unverified]. Worker threads, WebAssembly and V8-isolate options were evaluated and none gives strong isolation together with full npm compatibility (see research/isolation-setup-and-database-switch.md). The real protections are review, signing, capability approval, the off-by-default setting and the operator's own choice. Operators who run their own container orchestration may add isolation outside the project. Never describe capability checks as a sandbox (R-17).

### 10.4 Supply chain (TRU-06, HOT-03, PLD)

- Plugin bundles are prebuilt single-file ESM. No package manager and no install scripts run on the server (the September 2025 npm worm spread through install scripts [verified: CERT/CC]).
- The registry index is signed and pins each bundle's hash, author signatures are an extra trust signal where present, and the hash is verified before the bundle is written to the data directory (PLD-03, PLD-04, TRU-06).
- The registry index is signed with a two-level Ed25519 scheme: the root public key is embedded in the runtime image, the offline root key signs a CI signing key that expires after about 90 days, and that key signs an index carrying a version number, an expiry and the revocation list. Instances reject unsigned, expired or older-version indexes (PLD-12).
- Every plugin version passes an automated gate: valid manifest, declared capabilities match actual use, no forbidden imports, license present, clean dependency audit, passing contract suite, and an isolated network-less, secret-less rebuild from the tagged source whose hash must match (PLD-13). Builds of untrusted source run in isolated containers with resource limits (R-27).
- A human reviews first listings and releases that add capabilities, network domains or significant dependencies. The label means a maintainer read the code at that version, not a guarantee (PLD-14, D-49).
- The instance installs only from the official registry, registries the operator added, or an uploaded bundle, never from an arbitrary URL (PLD-09, D-54).
- The registry can revoke a version. Instances show a warning, and a version flagged critical is disabled automatically with an audit entry (PLD-07).
- Only the platform operator (the superadmin, or a role with the explicit permission) installs plugin code, and the install screen shows requested capabilities for approval (SYS-11, MTS-06).
- Tenants never install code; they enable and configure from the installed list (PLD-10; per-tenant enablement comes after 1.0).

## 11. Security checklist

| Risk | Defense |
|---|---|
| Missing permission checks | Deny by default; CI fails if a route has no declared policy |
| Bad input | Schema validation on every request at the boundary; parameterized queries only (SEC-01) |
| Price or discount tampering | The server computes totals and never trusts a client price |
| Overselling stock | Atomic reservations committed inside the order transaction |
| Double charges or duplicate orders | Idempotency keys on checkout and payment (SEC-02) |
| Forged webhooks | Signature verification with replay protection (SEC-03) |
| Outbound webhooks used to reach internal services | HTTPS only, private and internal addresses blocked by default, short timeouts, failing endpoints disabled (WHK-07, WHK-08) |
| Brute force and bots | Rate limiting on all public routes (SEC-04). Day-one rate limiting is built in and per process; bot protection on login and checkout, and edge limits, come from a CDN plugin when installed |
| Stolen or guessed admin credentials | Optional per-role MFA with recovery codes, a session list with revoke, and an optional admin IP allow-list (MFA-01 to MFA-05, section 3.7) |
| Browser attacks | Strict default headers and admin content security policy, secure cookies, CSRF defenses for the session setup (SEC-05, HDR-01 to HDR-07, section 13) |
| Abuse of the public API | Publishable keys with a default-deny origin allow-list, secret keys kept server-side and rotatable, and per-key and per-IP rate limits (API-01, API-03, API-05) |
| Vulnerable dependencies | Audit and static analysis in CI, few dependencies, pinned versions (SEC-06, DEPB-01) |
| Leaked secrets | Master key outside the database, secrets only in environment or encrypted storage (SEC-07) |
| Hostile uploads | Section 9 |
| Hostile or careless plugins | Capability checks, audit log, review, signing, hash pinning, off-by-default unreviewed plugins |
| Cross-tenant data leaks | Scoped data layer and two-tenant CI tests from 1.0; forced row-level security as a backup once multi-tenant mode is on (after 1.0) (R-22) |
| Cached private pages | Private routes send `no-store`; cache rules are allow-lists (R-12) |
| Takeover of a guest's order history | Guest orders can be claimed only after the email address is verified, whatever the verification setting (CUS-05) |
| Test orders consuming live invoice numbers | Test-mode orders are flagged and use a separate number series (TST-03) |
| A staging copy acting on live systems | Staging forces test mode and sends emails and webhooks to the outbox only (STG-02) |
| Secrets carried into a copy | Exports exclude secrets by default; including them needs an explicit option and a passphrase (STG-06) |
| Setup takeover | Setup token, atomic first admin, no default key (R-19) |
| Registry compromise | Offline root key, short-lived signing key, hash pins, revocation (R-25) |
| Keep-forever retention conflicts with privacy law | Per-class policy, admin warning, anonymization on erasure requests (R-23) |

## 12. Verification

- RBAC integration tests: a role without a policy gets 403 on every route; CI fails on any route without a declared policy.
- Property-based tests for pricing, discounts, tax and inventory.
- Checkout integration tests: idempotency, concurrent stock reservation, failed-payment compensation.
- Tenant-scope tests: the core suite runs with two tenants in CI; attempted cross-tenant reads from a plugin fail.
- Authentication tests for each path, including lockout and session invalidation on a provider change.
- Customer tests: a customer login cannot reach the admin or another customer's records, and a guest order cannot be claimed without a verified email (CUS-05, CUS-08).
- Test-mode tests: a test-mode order uses the separate number series and the sandbox credentials (TST-02, TST-03).
- A test that asserts `no-store` on every non-public route.
- Header tests: the default headers and the admin content security policy are present, relaxing one requires the explicit setting, and the policy allows no `unsafe-eval` and no framing (HDR-01, HDR-02, HDR-04).
- Webhook tests: signatures verify and rotate with an overlap, retries end in a dead-letter state, and endpoints that resolve to private or internal addresses are refused unless allow-listed (WHK-04, WHK-05, WHK-07).
- Staging tests: a staging instance forces test mode and routes emails and webhooks to the outbox only (STG-02).
- A dependency audit and static analysis in CI, and an external penetration test before the first stable release (SEC-08).

## 13. Security headers and content security policy (D-79, HDR-01 to HDR-07)

The core sets strict, documented default headers for the API and the admin, so a deployment is secure without depending on every operator's proxy setup.

- **API and admin defaults.** `nosniff`, a restrictive referrer policy, and `no-store` on private routes (HDR-01).
- **Cookies.** HttpOnly, Secure, and SameSite, with the `__Host-` prefix where possible (HDR-03). CORS is default deny per publishable key (API-01).
- **Admin content security policy.** Scripts and styles are allowed only from the admin's own origin; framing is forbidden; `unsafe-eval` is forbidden; and the inline import map that shares React uses a per-response nonce (HDR-02). This fits the plugin UI design, since plugin UI loads from same-origin content-hash URLs (HOT-05).
- **Relaxing a default.** Changing a default header needs an explicit setting that shows a warning (HDR-04).
- **Transport.** HSTS and TLS are the reverse proxy's job. The core sends HSTS only when it knows it is behind HTTPS (HDR-05).
- **Storefront.** The storefront builds its own policy. The API exposes the origins payment plugins declare, so the policy around hosted fields is explicit and reviewable (HDR-06, HDR-07, and section 8).

## 14. Known limits

- In-process and child-process plugins share one container and are not sandboxed (see section 10.3).
- The legal check is still needed for the independent design of RBAC, audit and SSO, and for retention and the storefront obligations (see 08-roadmap-risks-and-open-items.md).
- Several controls are design rules, not verified practice: setup-token handling, outbound webhook signing details and PCI scope wording are [unverified].
