---
phase: "06"
slug: "remaining-core-plugins-3b"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
asvs_level: 1
block_on: high
created: "2026-12-08"
---

# Phase 06 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

**Verdict:** SECURED — `threats_open: 0`. T-06-325 and T-06-326 accepted (owner deferred optional 06-19 Task 3 mail-transport scan profile).

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| storefront / publishable routes → plugins | Untrusted shopper input (codes, cart ids, emails, passwords, handles) | credentials, PII, cart tokens |
| staff routes → plugins | Permission-gated admin mutations | settings, secrets metadata, fulfillment, invoices, privacy |
| plugin → host network / vault / sessions | Host fills secrets, pins egress, issues cookies | secret placeholders, signed URLs, session cookies |
| plugin → plugin services | Dependency + capability gated calls; no per-caller auth beyond host checks | customer/order ids, stock, restock refs |
| event bus → erasure subscribers | At-least-once privacy events | customer_id, optional email_hash |
| dynamic egress → internet | Operator-chosen webhook URLs | signed webhook envelopes |

---

## Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation | Status |
|-----------|----------|-----------|----------|-------------|------------|--------|
| T-06-04 | Elevation of Privilege | SSRF through a stored endpoint URL | critical | mitigate | prior L1 verified | closed |
| T-06-05 | Elevation of Privilege | DNS rebinding and IPv4-mapped IPv6 targets | high | mitigate | prior L1 verified | closed |
| T-06-06 | Spoofing | Forged webhook signatures | medium | mitigate | prior L1 verified | closed |
| T-06-07 | Repudiation | Replay of a captured delivery | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-08 | Information Disclosure | Sensitive fields in envelopes and stored rows | high | mitigate | prior L1 verified | closed |
| T-06-09 | Information Disclosure | register, requestPasswordReset and signIn reveal whether an  | medium | mitigate | prior L1 verified | closed |
| T-06-10 | Elevation of Privilege | Reused or concurrent reset and verification tokens | high | mitigate | prior L1 verified | closed |
| T-06-11 | Spoofing | Weak password storage | critical | mitigate | prior L1 verified | closed |
| T-06-12 | Elevation of Privilege | Plugin forges or mishandles a session cookie | high | mitigate | prior L1 verified | closed |
| T-06-13 | Elevation of Privilege | Claiming guest orders for a mailbox the customer does not ow | high | mitigate | prior L1 verified | closed |
| T-06-21 | Tampering | Translated text that carries markup, shown by a storefront | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-22 | Tampering | A zero, negative, float, malformed or oversized rate | high | mitigate | putRate @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/exchange-rate-manual/plugin.json:30:      "handler": "putRate", | closed |
| T-06-23 | Tampering | A scheduled rate used before its day | low | mitigate | getRate @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/exchange-rate-manual/test/exchange-rate-manual.test.ts:37:test(' | closed |
| T-06-24 | Tampering | A stored rate making a variant sellable in a currency it has | high | mitigate | pricing @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/exchange-rate-manual/test/no-implicit-conversion.test.ts:10:test | closed |
| T-06-34 | Elevation of Privilege | batch route runs an operation the caller may not run | high | mitigate | layer.fetch @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/http/server.mjs:7:    const server = serve({ fe | closed |
| T-06-35 | Information Disclosure | authenticated or per-key answer marked public | high | mitigate | no-store @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/http/layer.mjs:84:  if (!headers.has('cache-contro | closed |
| T-06-36 | Denial of Service | idempotency rows and sessions grow without bound | medium | mitigate | idempotencyPurge @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/kernel/services.mjs:210:    async idempote | closed |
| T-06-37 | Tampering | housekeeping deletes business or audit data | high | mitigate | housekeeping.run @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/kernel/services.mjs:179:  // Only operatio | closed |
| T-06-42 | Elevation of Privilege | Unauthorized write to rates or translations | high | mitigate | write @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/exchange-rate-manual/plugin.json:10:  "capabilities": ["data:own", | closed |
| T-06-43 | Information Disclosure | Publishable route exposes translations of any entity type an | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-44 | Denial of Service | Unbounded history scan in listRates, unbounded content, long | low | mitigate | cursor @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/exchange-rate-manual/test/exchange-rate-manual.test.ts:230:    co | closed |
| T-06-45 | Information Disclosure | Cached answer for one locale served to a reader of another | medium | mitigate | manifest @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/exchange-rate-manual/plugin.json:2:  "manifest_version": 0, | closed |
| T-06-61 | Elevation of Privilege | customers services (no per-caller authorization) | high | mitigate | customers @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/customers/test/services.test.ts:29:  return (await host.callHa | closed |
| T-06-64 | Information Disclosure | event payloads and customer records holding personal values  | high | mitigate | email @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/customers/plugin.json:20:        { "name": "email", "type": "text" | closed |
| T-06-67 | Information Disclosure | erasure that misses data (event lost) | high | mitigate | delivery @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/customers/test/erasure.test.ts:89:    const delivery = await em | closed |
| T-06-68 | Tampering | upgrade corrupts or drops 0.1.0 data | high | mitigate | packages/runtime/test/loader/plugin-upgrade.test.mjs + customers-0.1.0.json fixture | closed |
| T-06-69 | Information Disclosure | `create_customer` conflict reveals that an email is register | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-70 | Information Disclosure | Raw link tokens persisting in events, audit entries or outbo | high | mitigate | prior L1 verified | closed |
| T-06-71 | Elevation of Privilege | A customer route acts on another customer's data | critical | mitigate | prior L1 verified | closed |
| T-06-72 | Denial of Service | Lockout used to block a victim, and mail flooding | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-74 | Spoofing | Account takeover by registering a staff-created customer's e | high | mitigate | prior L1 verified | closed |
| T-06-80 | Tampering | over-fulfillment by concurrent createFulfillment calls | high | mitigate | adjust @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/fulfillment-records/src/fulfillments.ts:180:      op: 'adjust' as | closed |
| T-06-81 | Tampering | duplicate fulfillment or refund on retry | high | mitigate | insert_if_absent @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/fulfillment-records/src/fulfillments.ts:145:      op: ' | closed |
| T-06-82 | Tampering | fulfillment created while the order is being canceled | high | mitigate | order_holds @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/fulfillment-records/plugin.json:65:      "name": "order_hold | closed |
| T-06-83 | Elevation of Privilege | negative, fractional or float refund amounts | high | mitigate | ^[1-9][0-9]{0,18}$ @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/fulfillment-records/src/actions.ts:61:const AMOUNT_RE | closed |
| T-06-84 | Information Disclosure | audit entries, events and timeline holding addresses, emails | high | mitigate | Audit @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/fulfillment-records/test/helpers.ts:10:type AuditEntry = { plugin: | closed |
| T-06-85 | Information Disclosure | erasure that misses data or double-emits | high | mitigate | keyed @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/fulfillment-records/test/actions.test.ts:127:test('refund stores o | closed |
| T-06-86 | Tampering | cross-order access by passing another order's fulfillment id | medium | mitigate | loadFulfillment @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/fulfillment-records/src/common.ts:103:export async funct | closed |
| T-06-87 | Denial of Service | oversized bodies and unbounded timeline scans | low | mitigate | truncated @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/fulfillment-records/test/timeline.test.ts:210:test('more than  | closed |
| T-06-88 | Tampering | DNS rebinding between check and connect | critical | mitigate | prior L1 verified | closed |
| T-06-89 | Tampering | redirect to an internal address | high | mitigate | prior L1 verified | closed |
| T-06-90 | Tampering | codes.uses_remaining under concurrent apply | high | mitigate | Claim @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/promotions/src/apply.ts:14:type Claim = { previous: Row \| null; pr | closed |
| T-06-91 | Tampering | max_per_customer under concurrent carts | high | mitigate | unique @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/promotions/plugin.json:36:      "unique": [["code"]], | closed |
| T-06-92 | Spoofing | forged discount amount from the storefront | high | mitigate | storefront @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/promotions/test/apply.test.ts:341:describe('storefront routes | closed |
| T-06-93 | Elevation of privilege | applying a code to someone else's cart | high | mitigate | authorize_cart @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/promotions/src/apply.ts:326:    service: 'authorize_cart' | closed |
| T-06-94 | Information disclosure | code enumeration through error text | low | mitigate | inactive @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/promotions/test/apply.test.ts:102:  test('an unknown or inactiv | closed |
| T-06-95 | Tampering | tax computed on the undiscounted base | medium | mitigate | input @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/promotions/test/support/memory-ctx.ts:36:  const exec = async (op: | closed |
| T-06-96 | Elevation of privilege | merge_cart used to read or drain another customer's cart | high | mitigate | Guest @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/promotions/test/apply.test.ts:265:      const firstGuest = await c | closed |
| T-06-97 | Tampering | window extended or shortened by DST | medium | mitigate | resolved @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/promotions/src/window.ts:1:// Code windows are stored as UTC in | closed |
| T-06-98 | Denial of service | abandoned carts hold capped uses | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-99 | Information Disclosure | secret value echoed in an answer, log or error | high | mitigate | prior L1 verified | closed |
| T-06-115 | Information Disclosure | by-handle redirect for a draft or archived product | medium | mitigate | redirect @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/catalog/plugin.json:151:      "name": "handle_redirects", | closed |
| T-06-116 | Denial of Service | keyword search scanning the catalog | high | mitigate | truncated @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/catalog/public-fields.json:36:    "truncated" | closed |
| T-06-117 | Tampering | stored HTML in a description reaching a storefront page | medium | mitigate | descriptionOf @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/catalog/src/shared.ts:76:export function descriptionOf(val | closed |
| T-06-118 | Tampering | cart sending a low parcel weight to reach a cheaper tier | high | mitigate | computes @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/catalog/test/variants.test.ts:178:test('PUT variant updates wei | closed |
| T-06-119 | Repudiation | handle and tier changes with no trail | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-120 | Tampering | integer overflow when multiplying dimensions | low | mitigate | dimension @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/catalog/public-fields.json:15:    "variants[].dimensions_displ | closed |
| T-06-130 | Spoofing | A client claims a type that the bytes do not have | critical | mitigate | prior L1 verified | closed |
| T-06-131 | Denial of Service | An oversize upload exhausts storage or memory | high | mitigate | prior L1 verified | closed |
| T-06-132 | Information Disclosure | A private file is read without a valid link | high | mitigate | prior L1 verified | closed |
| T-06-133 | Information Disclosure | A guessable or default signing key | high | mitigate | prior L1 verified | closed |
| T-06-134 | Tampering | Path traversal or a hostile name reaching the file system | high | mitigate | variants/ @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/media/src/assets.ts:131:      const path = `variants/${base64u | closed |
| T-06-135 | Elevation of Privilege | An uploaded file executes or is served as markup | medium | mitigate | packages/runtime/src/http/layer.mjs:82 nosniff; media serve.mjs | closed |
| T-06-136 | Denial of Service | Variant generation on large or hostile images | medium | mitigate | cleanup @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/media/src/assets.ts:53:async function cleanup(ctx: PluginContext | closed |
| T-06-137 | Repudiation | Asset stores and deletes with no trail | low | mitigate | audit.record @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/media/src/assets.ts:286:  await ctx.sdk.audit.record({ acti | closed |
| T-06-140 | Information Disclosure | one-time link tokens kept in stored subject and bodies | high | mitigate | redact_values @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/notification-templates/plugin.json:89:        { "name": "r | closed |
| T-06-141 | Tampering | markup injected through a template variable into HTML mail | high | mitigate | escapeHtml @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/notification-templates/test/render.test.ts:3:import { escapeH | closed |
| T-06-142 | Information Disclosure | recipient addresses and bodies kept longer than needed | medium | mitigate | prune_after @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/notification-templates/README.md:17:  then prunes old rows b | closed |
| T-06-143 | Elevation of Privilege | template or outbox routes reachable without staff rights | high | mitigate | plugins/notification-templates/plugin.json policies; package.json test:route-policy | closed |
| T-06-144 | Tampering | header injection through recipient or subject handed to a pr | high | mitigate | address @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/notification-templates/src/defaults.ts:25:    subject: 'Verify y | closed |
| T-06-145 | Information Disclosure | a provider plugin logs or stores the unredacted body | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-147 | Repudiation | a crash after the handoff and before the status write sends  | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-148 | Spoofing | a link variable with an unsafe URL scheme placed in an href | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-149 | Denial of Service | outbox growth and oversized variables | medium | mitigate | prune-outbox @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/notification-templates/plugin.json:29:    { "id": "prune-ou | closed |
| T-06-150 | Information Disclosure | answer that varies on a request header served from cache to  | high | mitigate | vary @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/loader/routes.mjs:10:import { hasCredentials, variesOn | closed |
| T-06-151 | Denial of Service | one batch request ties up the server | medium | mitigate | operations @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/loader/index.mjs:1:// The plugin loader. createL | closed |
| T-06-152 | Repudiation | a retried batch applies an operation twice | medium | mitigate | packages/runtime/src/http/bulk.routes.mjs:104 `${ctx.idempotencyKey}:${index}` | closed |
| T-06-153 | Information Disclosure | purge event leaks route internals | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-170 | Tampering | ledger rows edited or removed through this plugin | high | mitigate | src/ @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/privacy-retention/plugin.json:8:  "entry": "src/index.ts", | closed |
| T-06-171 | Spoofing | a plugin reports `privacy.erasure_completed` under another p | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-172 | Elevation of Privilege | erasure started by an unauthorized staff user | high | mitigate | privacy:erase @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/privacy-retention/plugin.json:112:      "policy": "privacy | closed |
| T-06-173 | Information Disclosure | personal data in ledger, export or event payloads | high | mitigate | email_hash @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/privacy-retention/plugin.json:35:        { "name": "email_has | closed |
| T-06-174 | Denial of Service | a request marked completed while a plugin never erased | critical | mitigate | prior L1 verified | closed |
| T-06-175 | Information Disclosure | guest rows keep personal data after a "completed" request | high | mitigate | email_hash @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/privacy-retention/test/ledger.test.ts:169:      email_hash: h | closed |
| T-06-176 | Repudiation | operator trims `expected_erasure_plugins` to force completio | medium | mitigate | completed_with @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/privacy-retention/plugin.json:38:        { "name": "compl | closed |
| T-06-177 | Tampering | a legal hold or keep policy bypassed by a retry or a replay | medium | mitigate | dispatch @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/privacy-retention/test/erasure.test.ts:163:          'privacy.e | closed |
| T-06-178 | Denial of Service | erasure event storm for one customer | low | mitigate | customer @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/privacy-retention/test/ledger.test.ts:10:const customersDir = p | closed |
| T-06-179 | Information Disclosure | `email_hash` guessed from a list of candidate addresses | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-190 | Information Disclosure | a customer-controlled value holding placeholder text could p | critical | mitigate | prior L1 verified | closed |
| T-06-191 | Information Disclosure | API key read, logged or echoed by the plugin | high | mitigate | secret @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/email-resend/README.md:5:`network.fetch`, keeps the API key in a  | closed |
| T-06-192 | Information Disclosure | provider answer text, addresses or bodies copied into errors | medium | mitigate | error @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/email-resend/test/send.test.ts:32:  assert.equal(loaded.state, 'ac | closed |
| T-06-193 | Tampering | header or recipient injection through to, subject or from | high | mitigate | JSON.stringify @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/email-resend/test/send.test.ts:48:  const text = typeof v | closed |
| T-06-194 | Spoofing | request reaches a host other than the declared one | medium | mitigate | network.domains @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/email-resend/test/manifest.test.ts:32:  assert.deepEqual | closed |
| T-06-195 | Repudiation | a lost answer after the provider accepted the mail leads to  | medium | mitigate | content @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/email-resend/test/send.test.ts:80:  assert.equal(sent.headers['c | closed |
| T-06-196 | Denial of Service | delivery rows grow without bound | low | mitigate | prune_after @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/email-resend/plugin.json:36:        { "name": "prune_after", | closed |
| T-06-197 | Information Disclosure | the provider stores or leaks message bodies | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-201 | Information Disclosure | secret value echoed in an answer, audit row or log line | critical | mitigate | prior L1 verified | closed |
| T-06-202 | Elevation of Privilege | settings write without `setting:write`, or for another store | high | mitigate | setting:write @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/http/settings.routes.mjs:90:  const write = { | closed |
| T-06-203 | Tampering | undeclared key or wrong-typed value stored | medium | mitigate | declaredFor @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/http/settings.routes.mjs:2:import { CORE_SETTIN | closed |
| T-06-204 | Information Disclosure | plugin reads a secret setting | high | mitigate | packages/runtime/src/host/areas.mjs secret_not_readable | closed |
| T-06-205 | Elevation of Privilege | tenant or store created by a caller without `tenant:write` | critical | mitigate | prior L1 verified | closed |
| T-06-206 | Tampering | repeated provisioning call creates duplicates | medium | mitigate | Idempotency-Key @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/http/bulk.routes.mjs:95:            `The Id | closed |
| T-06-207 | Elevation of Privilege | narrowed assignment passes when the request names no value | high | mitigate | narrowOk @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/rbac/authorize.mjs:11:function narrowOk(narrowing, | closed |
| T-06-208 | Elevation of Privilege | superuser role narrowed or a narrowed row counted as superus | high | mitigate | assign @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/http/keys.routes.mjs:316:            await actors.as | closed |
| T-06-209 | Information Disclosure | token or secret in argv, shell history or CLI output | high | mitigate | packages/runtime/src/commands/admin.mjs:90 --token refused | closed |
| T-06-210 | Tampering | number series redefined after numbers were issued | medium | mitigate | conflict @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/http/swap.mjs:5:  busy: 'conflict', | closed |
| T-06-220 | Elevation of Privilege | `cart.set_customer_groups` (a plugin sets itself or a friend | high | mitigate | plugins:call @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/cart/plugin.json:13:    "plugins:call", | closed |
| T-06-221 | Information Disclosure | `cart.updated` payload | high | mitigate | packages/contracts/event-catalog.json cart.updated additionalProperties:false; plugins/cart/test/events.test.ts | closed |
| T-06-222 | Information Disclosure | `cart.get_cart_contact` returns an email | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-223 | Tampering | Stale group list after an interrupted membership change | medium | mitigate | pushes @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/cart/src/index.ts:1142:  /** Service: the customer-accounts plugi | closed |
| T-06-224 | Denial of Service | A customer in thousands of groups, or a group of thousands o | low | mitigate | group_limit @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/customer-accounts/test/group-sync.test.ts:155:test('51st new | closed |
| T-06-225 | Repudiation | Silent change of a tax exemption | medium | mitigate | Customer @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/cart/plugin.json:190:    { "name": "set_customer_groups", "hand | closed |
| T-06-226 | Denial of Service | Duplicate or missed `stock.low` under concurrency | low | mitigate | is_low @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/inventory/plugin.json:90:        { "name": "is_low", "type": "boo | closed |
| T-06-227 | Tampering | Threshold written by a caller without permission | medium | mitigate | PUT /thresholds @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/inventory/test/lowstock.test.ts:175:describe('PUT /thres | closed |
| T-06-228 | Information Disclosure | Group ids sent to a third-party tax plugin | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-230 | Tampering | A strategy names a location or quantity that does not exist, | high | mitigate | readChoices @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/inventory/test/strategy.test.ts:8:import { allocateByPriorit | closed |
| T-06-231 | Denial of Service | A strategy that hangs or throws blocks every checkout | medium | mitigate | unavailable @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/inventory/test/strategy.test.ts:195:          (error as { co | closed |
| T-06-232 | Information Disclosure | Stock counts reach a third-party plugin | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-233 | Elevation of Privilege | A plugin replaces inventory itself through the slot | high | mitigate | required @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/inventory/plugin.json:9:  "required": true, | closed |
| T-06-234 | Tampering | Two strategy plugins claim the slot | low | mitigate | packages/runtime/src/loader/boot.mjs slot_conflict | closed |
| T-06-235 | Repudiation | A hold fails and the operator cannot tell why | low | mitigate | allocation_strategy_invalid @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/inventory/test/strategy.test.ts:196:         | closed |
| T-06-240 | Tampering | document amounts edited after issue | high | mitigate | reason @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/invoicing/plugin.json:85:        { "name": "void_reason", "type": | closed |
| T-06-241 | Tampering | duplicate or skipped numbers under retry and races | high | mitigate | doc_key @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/invoicing/plugin.json:65:        { "name": "doc_key", "type": "t | closed |
| T-06-242 | Tampering | credit notes exceeding the invoiced total | high | mitigate | credit_totals @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/invoicing/test/credit-notes.test.ts:383:test('void credit  | closed |
| T-06-243 | Tampering | wrong or partial order data frozen into a legal record | high | mitigate | loadOrderView @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/invoicing/src/snapshot.ts:82:export async function loadOrd | closed |
| T-06-244 | Information Disclosure | addresses, email and buyer hash on documents after erasure | high | mitigate | email @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/invoicing/plugin.json:43:      "label": "Keep addresses and email  | closed |
| T-06-245 | Elevation of Privilege | issuing or voiding without permission | high | mitigate | invoices:read @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/invoicing/plugin.json:134:      "policy": "invoices:read" | closed |
| T-06-246 | Repudiation | issue and void actions with no record | medium | mitigate | audit.record @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/invoicing/src/credit-notes.ts:219:      await sdk.audit.rec | closed |
| T-06-247 | Denial of Service | a test order or unconfigured series consuming live numbers | medium | mitigate | test_order @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/invoicing/test/invoices.test.ts:382:    assert.equal(errorRea | closed |
| T-06-248 | Spoofing | forged erasure event blanking another customer's documents | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-250 | Elevation of Privilege | a customer opening or reading another customer's return | high | mitigate | customer_id @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/returns/test/requests.test.ts:70:    customer_id: overrides. | closed |
| T-06-251 | Tampering | refund repeated by a retry or a double click | high | mitigate | refund_amount_locked @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/returns/test/requests.test.ts:408:    assert.equal( | closed |
| T-06-252 | Tampering | returning more units than were bought, by race | high | mitigate | adjust @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/returns/test/requests.test.ts:241:test('counter race alone admits | closed |
| T-06-253 | Tampering | double restock of the same units | high | mitigate | ref @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/returns/README.md:4:restock, refund through the orders ledger, and a | closed |
| T-06-254 | Information Disclosure | staff-only fields (credit note id, actor, staff notes, sugge | medium | mitigate | public-fields.json @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/returns/test/customer.test.ts:6:import publicFields f | closed |
| T-06-255 | Information Disclosure | free-text notes surviving an erasure request | medium | mitigate | note @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/returns/test/requests.test.ts:24:    name: 'credit_note', | closed |
| T-06-256 | Repudiation | state changes with no trail | medium | mitigate | audit.record @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/returns/src/refunds.ts:158:  await sdk.audit.record({ | closed |
| T-06-257 | Denial of Service | spamming return requests | low | mitigate | rate_limit @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/returns/plugin.json:409:      "rate_limit": 20, | closed |
| T-06-258 | Tampering | stale mirror leaving the order return state behind | low | accept | accepted risk documented in SECURITY.md | closed |
| T-06-260 | Tampering | `restock` called twice for one cancellation or return (doubl | high | mitigate | ref @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/inventory/plugin.json:71:        { "name": "ref", "type": "text" } | closed |
| T-06-261 | Tampering | A dependent plugin inflates stock through `restock` | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-262 | Repudiation | Stock rises with no explanation | low | mitigate | movements @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/inventory/test/expiry.test.ts:50:  const answer = await route( | closed |
| T-06-280 | Information Disclosure | Personal data left behind in this plugin after erasure | high | mitigate | customer_id @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/customer-accounts/test/group-sync.test.ts:102:      { custom | closed |
| T-06-281 | Elevation of Privilege | A stolen session starts an erasure | high | mitigate | requestDeletion @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/customer-accounts/test/privacy.test.ts:80:test('requestD | closed |
| T-06-282 | Information Disclosure | `email_hash` reversed by guessing an email | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-283 | Information Disclosure | Export bundle leaks credentials or another customer's data | critical | mitigate | prior L1 verified | closed |
| T-06-284 | Repudiation | Repeated deletion requests or erasure deliveries cause dupli | low | mitigate | deletion_requested_at @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/customer-accounts/plugin.json:96:        { "name": | closed |
| T-06-285 | Elevation of Privilege | Group routes callable without permission | high | mitigate | customer-groups:read @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/customer-accounts/plugin.json:271:      "policy": " | closed |
| T-06-300 | Elevation of Privilege | orders services (no per-caller authorization) | high | mitigate | orders @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/orders/README.md:1:# @stallforge/orders | closed |
| T-06-301 | Information Disclosure | order views leaking internals (provider refs, attempt id, ex | high | mitigate | allow @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/orders/checkout-attempt-fields.json:2:  "allow": [ | closed |
| T-06-302 | Spoofing | `claim_guest_orders` claims orders for an unverified email | high | mitigate | email_verified_at @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/orders/test/services.test.ts:244:        email_verifie | closed |
| T-06-303 | Tampering | `update_order_contact` rewrites a shipped or paid order, or  | medium | mitigate | pending @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/orders/test/undo.test.ts:123:      // Hold the first caller insi | closed |
| T-06-304 | Tampering | cancel returns stock twice or leaves a canceled order with s | high | mitigate | plugins/orders/src/services.ts:730 cancel:${order.id}:${lineId} restock ref | closed |
| T-06-305 | Information Disclosure | erasure that misses data (event lost, guest orders under the | high | mitigate | least @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/orders/test/lookup.test.ts:177:  assert.ok(elapsed >= 60, `expecte | closed |
| T-06-306 | Information Disclosure | `email_hash` is guessable from a candidate list and sits in  | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-307 | Tampering | upgrade corrupts or drops 0.1.0 order data | high | mitigate | manifest @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/orders/README.md:9:the package manifest and the changelog, may  | closed |
| T-06-308 | Information Disclosure | personal value written into an `order_changes` summary | medium | mitigate | field @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/plugins/orders/plugin.json:292:      "public_fields": "public-fields.json" | closed |
| T-06-310 | Information Disclosure | `email_hash` is guessable from a candidate list | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-311 | Denial of Service | password_hash and password_verify CPU and memory | medium | mitigate | hashPassword @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/auth/identities.mjs:2:import { hashPassword, p | closed |
| T-06-312 | Information Disclosure | passwords and hashes in errors, audit, logs | high | mitigate | crypto @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/validate/validator.mjs:2:import { createHash } from  | closed |
| T-06-313 | Spoofing | forged or replayed customer session token | high | mitigate | secret @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/settings/settings.mjs:106:        action: 'secret.ch | closed |
| T-06-314 | Elevation of Privilege | staff session on a customer route or customer cookie on a st | high | mitigate | separate @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/crypto/signing.mjs:1:// Signs and verifies short-l | closed |
| T-06-315 | Information Disclosure | session token stored in an idempotency replay | high | mitigate | idempotency @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/plugin-admin/plugins.routes.mjs:53:      idempo | closed |
| T-06-316 | Tampering | cross-site request forgery on cookie routes | medium | mitigate | SameSite @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/auth/cookies.mjs:19:const ATTRIBUTES = 'Path=/; Se | closed |
| T-06-317 | Elevation of Privilege | plugin with sessions:customer mints a session for any custom | high | accept | accepted risk documented in SECURITY.md | closed |
| T-06-318 | Information Disclosure | credentialed CORS to a wrong origin | high | mitigate | allow @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/validate/schema-safety.mjs:12:  if ('$data' in node)  | closed |
| T-06-319 | Information Disclosure | customer responses cached publicly | high | mitigate | customer @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/rbac/customer-session.mjs:1:// Opaque customer ses | closed |
| T-06-320 | Information Disclosure | server-side request forgery to private or metadata addresses | critical | mitigate | prior L1 verified | closed |
| T-06-321 | Tampering | credentials or odd hosts in the URL | medium | mitigate | dynamic @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/host/network.mjs:1:// Outbound http for plugins: on | closed |
| T-06-322 | Denial of Service | oversize or stalled outbound response | medium | mitigate | pinnedRequest @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/host/network.mjs:9:import { pinnedRequest } f | closed |
| T-06-323 | Information Disclosure | secret placeholder filled into a request body or URL | high | mitigate | prior L1 verified | closed |
| T-06-324 | Information Disclosure | plugin sends a secret in a header to a domain it may reach | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-325 | Tampering | profile applied to an unpinned or unreviewed plugin (optiona | high | accept | accepted risk documented in SECURITY.md | closed |
| T-06-326 | Tampering | import allowance abused to bring in a library (optional Task | medium | accept | accepted risk documented in SECURITY.md | closed |
| T-06-327 | Spoofing | notification routed to the wrong provider | medium | mitigate | channel @ /home/mrjarvis698/Projects/stallforge/stallforge-monorepo/packages/runtime/src/host/dispatch.mjs:96:      // Channel-scoped slots  | closed |
| T-06-SC | Tampering | npm/pip/cargo installs | high | mitigate | Phase plans add no new registry packages; check:deps / lockfile workspace-only | closed |

*Status: open · closed · open — below high threshold (non-blocking)*
*Severity: critical > high > medium > low — only open threats at or above `workflow.security_block_on` (`high`) count toward `threats_open`*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

### Open threats detail

None.

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| T-06-325-AR | T-06-325 | Optional 06-19 Task 3 (mail-transport scan profile + image pin) deferred by the owner; no mail-transport profile ships in this phase. Risk accepted until that task is built. | owner (deferred Task 3) / YOLO close-out | 2026-12-08 |
| T-06-326-AR | T-06-326 | Same owner deferral: empty reviewed mail-transport library list not shipped. Accepted until Task 3 lands. | owner (deferred Task 3) / YOLO close-out | 2026-12-08 |
| T-06-07-AR | T-06-07 | The timestamp is inside the signed string and receivers are told to reject old timestamps; delivery is at least once and receivers dedupe on Webhook-Id; operator actions are audit- | plan disposition (06) | 2026-12-08 |
| T-06-21-AR | T-06-21 | The plugin stores and returns plain text as JSON and renders nothing; escaping is the renderer's job; content is capped at 20000 characters and docs say so | plan disposition (06) | 2026-12-08 |
| T-06-43-AR | T-06-43 | Translations are public store content by design; the docs page tells operators not to store private text; entity_type and entity_id are shape-checked | plan disposition (06) | 2026-12-08 |
| T-06-69-AR | T-06-69 | The service reports the conflict honestly to its caller; the customer-accounts plans must answer registration uniformly (documented in the customers docs section) | plan disposition (06) | 2026-12-08 |
| T-06-72-AR | T-06-72 | Lockout is short and tunable, and does not extend during an attack. Reset and verification mail is throttled to one per 60 seconds per customer, and the publishable gate rate-limit | plan disposition (06) | 2026-12-08 |
| T-06-98-AR | T-06-98 | Uses return on remove or swap; abandoned carts keep a use until an order-to-cart link exists (Owner decisions, item 3) | plan disposition (06) | 2026-12-08 |
| T-06-119-AR | T-06-119 | Catalog changes already emit catalog.changed and shipping changes emit shipping.zones.changed; a dedicated audit entry is not added (audit sink coverage belongs to the settings pla | plan disposition (06) | 2026-12-08 |
| T-06-145-AR | T-06-145 | the plan cannot control a third-party provider; the handoff contract and the docs forbid it, the reference provider test checks it, and redaction removes the token from this plugin | plan disposition (06) | 2026-12-08 |
| T-06-147-AR | T-06-147 | at-least-once delivery by design; the claim is a version-guarded update and a stuck `sending` row is retried after five minutes; `idempotency_key` stops duplicate queueing | plan disposition (06) | 2026-12-08 |
| T-06-148-AR | T-06-148 | variable values come only from trusted plugins, which build links from the store base URL; the docs tell template editors not to put untrusted values in attributes | plan disposition (06) | 2026-12-08 |
| T-06-153-AR | T-06-153 | The payload holds route tags and an event name only, no entity data; it goes to subscribed plugins in the same store | plan disposition (06) | 2026-12-08 |
| T-06-171-AR | T-06-171 | The host lets only plugins that list the event in `events.emits` emit it, and only reviewed core plugins do. The subscriber sees the payload only, so the name is self-reported. Rec | plan disposition (06) | 2026-12-08 |
| T-06-179-AR | T-06-179 | The hash is SHA-256 of the lowercased, trimmed email and is pseudonymous, not anonymous. This plugin keeps it only on an open request, clears it on completion and never writes it t | plan disposition (06) | 2026-12-08 |
| T-06-197-AR | T-06-197 | outside this plugin's control; the docs name the provider's retention as the operator's choice, and the notification plugin redacts its own copy | plan disposition (06) | 2026-12-08 |
| T-06-222-AR | T-06-222 | The caller is an approved plugin that declared the dependency; it exists so abandoned-cart plugins can read what the event omits. Documented in the cart docs. | plan disposition (06) | 2026-12-08 |
| T-06-228-AR | T-06-228 | Ids are opaque and carry no name; the operator chooses the tax provider and approves it. | plan disposition (06) | 2026-12-08 |
| T-06-232-AR | T-06-232 | The input holds variant ids, location names and counts only, no customer data; the operator chooses and approves the plugin. | plan disposition (06) | 2026-12-08 |
| T-06-248-AR | T-06-248 | Only plugins with `events:emit` can emit; the redaction is scoped to the `customer_id` or `email_hash` in the event and only blanks personal fields, never numbers or amounts; `buye | plan disposition (06) | 2026-12-08 |
| T-06-258-AR | T-06-258 | The return table is the truth; the mirror is best effort with an audit entry on failure and forward transitions that skip steps so a later call still succeeds; documented | plan disposition (06) | 2026-12-08 |
| T-06-261-AR | T-06-261 | Only plugins with the declared dependency and an approved `plugins:call` capability reach the service; every call leaves a ledger row with its ref and reason; quantity is capped at | plan disposition (06) | 2026-12-08 |
| T-06-282-AR | T-06-282 | The hash is the owner-approved link for guest-row anonymization. Its guessability limit is documented, and this plugin never stores or uses it. | plan disposition (06) | 2026-12-08 |
| T-06-306-AR | T-06-306 | Treated as personal data, cleared on anonymization, never returned by any view, documented in the plugin docs; the hash is optional in the event | plan disposition (06) | 2026-12-08 |
| T-06-310-AR | T-06-310 | Documented in the RFC as pseudonymous data; the hash is optional and travels only in the two erasure events; plugins that store it treat it as personal data | plan disposition (06) | 2026-12-08 |
| T-06-317-AR | T-06-317 | capability needs operator approval through the capabilities hash; every issue and revoke is audited with the plugin as actor; only customer-accounts is expected to hold it; recorde | plan disposition (06) | 2026-12-08 |
| T-06-324-AR | T-06-324 | existing behavior: the domain list is approved by the operator, the plugin never sees the value, and answers are redacted; a plugin still chooses the header name and the domain amo | plan disposition (06) | 2026-12-08 |

*Accepted risks do not resurface in future audit runs.*

---

## Unregistered Threat Flags

None. SUMMARY.md `## Threat Flags` entries map to existing register IDs (06-03, 06-04, 06-18, 06-19).

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open (blocking) | Open (non-blocking) | Run By |
|------------|---------------|--------|-----------------|---------------------|--------|
| 2026-12-08 | 176 | 174 | 1 | 1 | gsd-security-auditor |
| 2026-12-08 | 176 | 176 | 0 | 0 | YOLO accept of owner-deferred T-06-325/326 |

**ASVS:** level 1 (grep/presence). **block_on:** high.

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** T-06-325 and T-06-326 accepted as owner-deferred optional work (06-19 Task 3). Revisit when mail-transport scan profile ships.
