# Pitfalls Research

**Domain:** Headless, developer-first, open-source commerce platform with a tiny kernel, in-process plugins, a signed registry, a SQLite-to-PostgreSQL live switch, built and maintained by one developer (Commerce OS, placeholder name)
**Researched:** 2026-11-30
**Confidence:** MEDIUM overall. Commerce-domain and migration items are established engineering knowledge plus a few verified external facts. Solo-maintainer and spec-drift items are judgment calls grounded in the documents read. Nothing here was measured on this codebase, because no code exists.

## How to read this file

This file deliberately does **not** restate the risk register (R-1 to R-27 in `08-roadmap-risks-and-open-items.md`) or the security checklist (`05-security-rbac-and-auth.md` section 11). Each pitfall carries a status:

- **NEW**: not in the register, not in the checklist.
- **EXTENDS R-n**: the register names the topic, but the documented mitigation misses a concrete failure path.
- **UNDER-WEIGHTED R-n**: the register names the risk and a mitigation, but the roadmap's own rules (for example "solo scope rules", section 5) undercut or defer that mitigation.

Phase numbers are the documented roadmap phases 0 to 5. Source tags: **[verified]** read in a primary or official source during this research; **[doc]** read in the project documents; **[domain]** established practice, not re-verified here; **[inference]** my reasoning from the design as written.

Because the design is not built, the highest-value pitfalls are the ones that can still be fixed by editing the plan, a spike, or a requirement. They come first.

---

## Critical Pitfalls

### P-1: Slot contracts are frozen against the least informative implementation

**Status:** EXTENDS R-4, R-21, R-10 (the register names SDK instability but not how it will be caused)
**What goes wrong:** The payment, tax and shipping slots ship in Phase 3 with only the manual providers behind them (D-67, D-68, "payment slot with a manual provider"). Manual providers are synchronous, never redirect, never call back, never partially capture, never dispute. The slot contract is shaped by them, and the first real provider (Stripe-style: requires-action, 3-D Secure redirects, asynchronous capture, webhooks that arrive before the browser returns, partial refunds, disputes) cannot be expressed. The fix is an SDK breaking change right after the public alpha (D-50) has attracted plugin authors.
**Why it happens:** "Fix the data model and slots completely on day one" (D-40, solo rule 2) is applied to slot interfaces, not only to data tables. A slot interface is a design with no consumer. PLG-06 lists **21** plugin types, each needing "a contract interface and a contract test suite"; one developer cannot validate 21 interfaces against reality. The roadmap puts "one reference plugin proves the flow end to end" in Phase 5, after the alpha. [doc, inference]
**Consequences:** Pre-1.0 breakage is allowed (D-45, D-50), but the first external plugin authors are also the people whose goodwill the project needs. A slot redesign also invalidates the contract suites and the plugin template.
**How to avoid:**
1. Separate "slot exists" (name, mode, registry mechanism: cheap, fix on day one) from "slot contract is frozen" (only when two independent implementations pass the same suite). Mark every other slot `experimental` in the manifest schema and the docs.
2. Pull one real provider into Phase 3, built **as an external community-style plugin from the template**: a Stripe test-mode payment plugin, and one tax plugin that returns provider-computed amounts (see P-4). Make "real payment plugin completes a 3-D Secure test checkout" a Phase 3 exit criterion, before the alpha.
3. Treat the first 5 to 6 slots (payment, tax, shipping, notification, file, database) as the only ones with full contract suites at alpha. Defer suites for cache, queue, lock, rate provider, allocation strategy, audit sink, telemetry exporter, CDN, backup destination until a real plugin exists (solo rule 4 already says this for templates; extend it to contracts).
**Warning signs:** A contract interface method with no caller other than its own test. A slot whose only implementation lives in the same repo as the interface. The payment slot has no concept of "pending" or "requires action".
**Phase to address:** Phase 1 (what is frozen) and Phase 3 (the real provider before the alpha).

### P-2: The specification has no validation loop, so the spikes cannot fail

**Status:** NEW (R-10 says "revisit after the spikes" but defines no mechanism)
**What goes wrong:** Spikes 1 to 11 each name what they "settle", but none has a numeric pass/fail threshold. "Measure Hono rebuild time at 500 to 5,000 routes" has no definition of acceptable. "Write gate is brief by design; its length is unmeasured" has no budget. Any result can be rationalized as acceptable. Separately, execution happens in Cursor outside GSD, so spike results never flow back into `.planning/` or the decision log, and PROJECT.md "Validated" stays "(None yet)" indefinitely.
**Why it happens:** The project is deliberately documentation-first. Decisions D-2, D-3, D-4, D-9, D-14, D-16, D-17 and D-25 are still "Recommended", not confirmed, and D-9 (app swap) and D-25 (slot everything, SDK as the only door) are the two load-bearing ones. 328 requirements and 84 decisions exist with zero evidence behind any of them. [doc]
**Consequences:** The plan survives Phase 0 unchanged because nothing could contradict it. The assumptions then fail in Phase 2 to 4, when rework is expensive.
**How to avoid:**
1. Before running any spike, write a one-paragraph **go/no-go** for it, with numbers. Examples to propose (calibrate, do not copy blindly): app rebuild at 5,000 routes under an agreed p99 added latency for in-flight requests; write gate under an agreed number of seconds for a seeded system store; resident memory growth per plugin version loaded under an agreed ceiling; cutover with a verification failure restores a byte-identical SQLite state.
2. One file per spike in `.planning/spikes/` with fixed headings: hypothesis, threshold, method, result, verdict (confirmed, revised, rejected), decisions changed. Spike code is throwaway; the verdict file is the deliverable.
3. A rule: a decision with status "Recommended" cannot be referenced as settled by a Phase 2 plan until the spike that settles it has a verdict file. Flip the status in `09-decision-log.md` in the same edit.
4. Add the missing spikes listed in the "Additional spikes" section below.
**Warning signs:** A spike result written as prose with no number. A Phase 1 plan that cites D-9 or D-25 while their status is still "Recommended".
**Phase to address:** Phase 0.

### P-3: Checkout completion has three actors and no single owner of "the order exists"

**Status:** NEW (spike 10 and SEC-02 cover atomic stock claim and client idempotency keys, not this)
**What goes wrong:** The documented flow is: reserve stock at checkout start with a hold (15 minutes or 3 days, D-76), authorize payment externally, and create the order only after authorization (ORD-04), committing the reservation in the same transaction as the order. Four races follow:
1. **Hold expires mid-payment.** The customer completes 3-D Secure at minute 15; the expiry sweeper has released the unit; another cart took it. The payment is authorized, the order commit cannot claim stock. Without a defined branch the choices are oversell or silently abandoned paid carts.
2. **Browser and provider webhook both complete the cart.** The client idempotency key protects the browser retry. The webhook has no client key. Two code paths each try to create the order.
3. **Paid but no order.** The process dies between authorization and order commit. Money is held, no order exists, and nothing in the design reconciles it.
4. **Async payment methods** (bank transfer, vouchers, delayed debits) settle hours or days later, long after a 15-minute hold, yet ORD-04 says no order before confirmation.
**Why it happens:** Each requirement is individually correct; the interaction between hold TTL, external authorization and order creation is not specified. Medusa-style "cart completion" workflows have exactly this seam. [doc, inference, domain]
**Consequences:** Oversold stock, charged customers with no order, double orders, refund work for the operator. These are the failures that end trust in a commerce platform.
**How to avoid:**
1. Key cart completion on the **cart id / payment session id**, not (only) on a client key. One idempotent `completeCart(cartId)` function, called by both the browser path and the webhook path, serialized by a row lock on the cart.
2. When a payment session is created or its authorization starts, **extend the reservation** to a `payment_pending` state with its own TTL tied to the provider session lifetime. The expiry sweeper must skip `payment_pending` holds.
3. Specify the commit-failure branch: if authorization succeeded but stock cannot be committed, void or refund the authorization through the payment slot, record the outcome in the payment ledger, and emit an event. Test it.
4. A reconciliation job: payment sessions in `authorized` state older than N minutes with no order trigger an idempotent `completeCart` or a void. This is the recovery path for a crash.
5. Decide explicitly how async methods work (order created in a `pending_payment` state, or hold extended to days); do not leave it implied by "3 days".
**Warning signs:** The checkout test suite has no case with a delay between reserve and authorize. No test where the webhook arrives before the browser call. No test that kills the process between authorization and order commit.
**Phase to address:** Phase 0 (extend spike 10 to cover these), Phase 3 (implementation and exit tests).

### P-4: The money and tax model is specified at the principle level, not at the arithmetic level

**Status:** EXTENDS CDM-01, CDM-04 (integer minor units and "a per-line rounding policy" are stated; the cases that actually break are not)
**What goes wrong:** Totals disagree by a unit, refunds do not equal payments, or the platform disagrees with the tax provider. Specific gaps:
1. **Order-level discount allocation.** A fixed discount on a cart with several lines must be allocated to lines to compute per-line tax. The remainder (the leftover minor unit) has no documented owner. Refunds of a single line later cannot be computed from the order total.
2. **Tax-inclusive prices when the destination rate differs.** A gross price of 100.00 shown in a 19 percent market and shipped to a 20 percent market: either the gross stays and the net moves, or the net stays and the gross moves. Both are valid, neither is chosen. Tax-exempt B2B customers on tax-inclusive prices need the tax removed from a displayed price. [domain]
3. **Provider-authoritative totals.** When a tax plugin (Avalara, Stripe Tax style) returns line tax amounts, the core must store them as authoritative and not recompute with its own rounding, or the stored order disagrees with the invoice the provider reports. CDM-04 stores a "rounding mode" per tax line, which implies the core computes. [inference]
4. **Rate arithmetic.** Rates as JavaScript floats (`0.19`) multiplied by integer amounts reintroduce binary rounding. Store rates as decimal strings or integer basis points and do integer or BigInt math.
5. **Exponent tables drift.** ISO 4217 changes (Croatia moved from HRK to EUR on 1 January 2023). Provider tables differ from ISO: Stripe documents ISK and UGX as zero-decimal currencies that must nevertheless be sent in two-decimal form with `00` decimals, and HUF and TWD as zero-decimal for payouts only [verified: https://docs.stripe.com/currencies]. A single static exponent table inside core will be wrong for some provider.
6. **Wire format.** Integer minor units above 2^53 are not representable in JSON numbers, and PostgreSQL `bigint` is returned as a string by common Node drivers. The OpenAPI contract needs a decided representation (string-encoded integer) before the generated storefront SDK exists. [domain]
**Why it happens:** "Integer minor units" feels like the solution, so the remaining design is treated as an implementation detail.
**Consequences:** The data foundation (the thing the project says it never defers) is right, but the behavior on top of it is wrong and appears in every order, refund and invoice. Fixing it after orders exist means a backfill with legal consequences.
**How to avoid:**
1. Write a short **money and tax calculation specification** in `contracts` in Phase 1: allocation algorithm (largest-remainder, deterministic tie-break), rounding point (per line, per tax rate total, or per invoice, and which is stored), the inclusive/exclusive destination policy as an explicit store setting, and the provider-authoritative rule.
2. Store on each order line: the computed amounts **and** the inputs that produced them (rate used, rate source and version, inclusive flag, currency exponent used), so a refund never recomputes from live tables.
3. Make the currency table a versioned data file with the exponent snapshotted on the order; add a provider exponent mapping on the payment slot.
4. Build a **golden test vector file** of 40 to 100 hand-checked carts (mixed rates, zero- and three-decimal currencies, percentage and fixed discounts, partial refunds, inclusive and exclusive) and run the pricing, promotions and tax plugins against it. Property tests (already planned) check invariants (sum of line tax equals total tax, refund total never exceeds paid); vectors check the actual numbers. Source some vectors from a real tax provider's documented examples, not from the code under test.
**Warning signs:** A function that takes a `number` for a rate. A refund endpoint that recomputes totals. Two different rounding helpers in the repo.
**Phase to address:** Phase 1 (specification in contracts), Phase 3 (pricing, promotions, tax, orders implementations and vectors).

### P-5: The outbox is the backbone of everything and its ordering is under-specified

**Status:** NEW
**What goes wrong:** "Polling is enough on day one" (research doc, section 4 item 9) is correct, but the usual implementation (poll `WHERE id > last_seen_id ORDER BY id`) silently **skips events**. Sequence and ULID values are assigned before the transaction commits, and commit order does not match assignment order, so a late-committing row with a lower id appears after the poller has moved past it. This is documented behavior in PostgreSQL outbox implementations; the known fixes are claiming rows by status, polling by transaction id below the snapshot horizon, or reading the WAL [verified: https://event-driven.io/en/ordering_in_postgres_outbox/]. The audit log, outbound webhooks, search indexing and notifications all read this outbox, so a skipped event is a lost email, a lost webhook and a missing audit row.
Two related problems: WHK-09 says every event carries "a sequence number" without saying **sequence of what** (global, per store, per entity). A global gapless counter would serialize every writer; a per-entity version is what a receiver needs. And "snapshot payloads" (WHK-03) plus retries with backoff for about 24 hours (WHK-05) means an old snapshot can arrive **after** a newer one and overwrite it at the receiver.
**Why it happens:** The failure only appears under concurrent writers with long transactions; single-developer tests do not produce it.
**How to avoid:**
1. Claim outbox rows by a status column (`pending` to `claimed` to `done`) using `FOR UPDATE SKIP LOCKED` on PostgreSQL, not by id cursor. For per-entity ordering, deliver per aggregate in version order and hold back a row whose predecessor is not `done`.
2. Define the event `sequence` as a **per-entity version** (the order's change version), and add `entity_version` to the payload contract in `contracts`. Document for receivers (and for plugin subscribers): apply only if `entity_version` is greater than the stored one.
3. Add a concurrency test in Phase 2: N writers with randomized transaction duration, assert every committed event is delivered exactly once at least once and per-entity order holds. Include it in the Phase 0 spike list.
4. The SQLite system store has a single writer, so the problem hides there; the test must run on PostgreSQL.
**Warning signs:** Any `WHERE id >` or `WHERE created_at >` in the outbox reader. A "last processed id" row in settings.
**Phase to address:** Phase 2 (kernel outbox), Phase 3 (webhooks consume it).

### P-6: The boot record lives only in SQLite, and SQLite lives on a disk the platform does not control

**Status:** NEW (R-16 and R-19 cover cutover corruption and the initial setup window; neither covers state loss after cutover)
**What goes wrong:** After the switch, the authoritative pointer to PostgreSQL (connection reference, generation number, state) is in the SQLite boot record, as are the master key (owner-only file in the data directory) and the "an admin exists" fact. The reference deployment is "one container image" (D-23). On any PaaS-style host, or a Compose setup without the data volume mounted correctly, the container filesystem is ephemeral. Redeploy and the instance boots with an **empty SQLite**: it enters **setup mode**, prints a fresh setup token to the log, and offers superadmin creation on a store whose real data is in PostgreSQL. The master key is gone, so the encrypted secrets in PostgreSQL cannot be decrypted. [doc, inference]
**Why it happens:** "Zero-service start" optimizes the first five minutes; the failure appears on the first redeploy. Operators will deploy to platforms that give containers ephemeral disks, regardless of what the reference says.
**Consequences:** Store unreachable or, worse, an attacker who can read container logs or reach the exposed port during the redeploy window creates the superadmin. Loss of the master key is unrecoverable for stored secrets.
**How to avoid:**
1. Write a reverse marker into PostgreSQL at swap time (instance id, generation, "retired SQLite" flag). At boot, if the configured PostgreSQL URL (environment) points at a database with an active marker, **refuse setup mode** and start in a degraded "database found, system store missing" mode that requires an explicit recovery action.
2. Allow the PostgreSQL URL and master key to be supplied by environment variable as the supported production configuration, with the SQLite file as a cache of that, not the source of truth.
3. A startup check that detects "data directory is on overlay filesystem / not a mounted volume" and warns loudly in the logs, health endpoint and `doctor` command (OPS).
4. Document the volume requirement in the first screen of the quickstart, and test "redeploy with a wiped data directory" in Phase 2 as an explicit scenario.
**Warning signs:** The setup token appears in logs of a previously configured instance. `doctor` has no check for volume persistence.
**Phase to address:** Phase 2.

### P-7: The cutover is tested for deliberate verification failure, not for the failures that actually happen

**Status:** EXTENDS R-16 and spike 5
**What goes wrong:** Spike 5 and the Phase 2 exit criterion test "a forced verification failure that rolls back". Real cutovers fail differently:
1. **Process killed at each step** (OOM, deploy, power). The boot record has states `active`, `migrating`, `retired`, but boot behavior after a crash in each step (gate on, copy half done, swap written but gate not lifted) is not specified beyond "refuses an older generation".
2. **Background writers during the gate.** The gate rejects API writes, but session "last seen" updates, rate-limit counters, login-failure lockout records, audit entries for rejected requests and the scheduler all write to the system store. Either they error (visible failures) or they write to SQLite after the copy (silent loss, then split brain on a lockout or revoked session).
3. **SQLite does not enforce foreign keys unless `PRAGMA foreign_keys = ON` is set on every connection**, and accepts any value type in any column unless the table is declared `STRICT` [verified: SQLite documentation, foreign keys and datatypes; domain]. Data that was never constrained in SQLite fails when copied into PostgreSQL's constrained schema, at cutover time on the operator's real data, not in tests.
4. **Synchronous SQLite API.** `node:sqlite` `DatabaseSync` executes every call synchronously [verified: Node documentation], so reading a large audit table for the copy and checksum blocks the event loop and stalls the health endpoint and the gate itself unless it is chunked with yields. The same API is currently "Release candidate" (Stability 1.2) in recent Node docs, while Node 22 docs still show the older label [verified via Node documentation search], and Bun's `bun:sqlite` has a different API, so the adapter has two backends to test.
5. **Audit log size.** The system store holds the audit log. It grows unboundedly until housekeeping runs (HKP), and it dominates the copy time, so the write-gate length scales with how long the operator waited.
**How to avoid:**
1. Specify and test a **crash matrix**: kill -9 at every numbered step in `06` section 5 (1 to 8), then boot; the expected outcome for each row is written down first. This belongs in spike 5.
2. Enumerate every writer to the system store and route all of them through the gate (or make them tolerate a rejected write). Add a test that fails if a new code path writes to the system store without going through the gate-aware writer.
3. Create SQLite tables as `STRICT`, with foreign keys on for every connection, from the first migration. Run the contract suite with foreign keys on in both engines.
4. Copy in bounded chunks with `setImmediate` yields; measure event-loop lag during the copy in the spike.
5. Run the copy dry-run (already planned) against a seeded 1 million row audit log, and put audit pruning before the switch in the recommended setup flow.
**Warning signs:** A spike report with only a happy path and one forced failure. A system-store write that does not go through the adapter's gate check.
**Phase to address:** Phase 0 (spike 5 scope), Phase 2.

### P-8: Managed PostgreSQL is not the PostgreSQL the design assumes

**Status:** EXTENDS R-14, R-22 (queue/lock throughput and RLS are named; connection poolers, roles and extensions are not)
**What goes wrong:** The switch flow takes a connection string from the operator. In practice that string often points at a managed service with a **transaction-mode pooler** (many managed offerings expose a pooled URL as the default). Consequences for this design:
1. **Session-level advisory locks do not work in transaction pooling mode** [verified: PgBouncer features table, https://www.pgbouncer.org/features.html]. The migration lock (KRN-06) and the "database-backed locks" provider (KRN-10) are natural advisory-lock use cases. Under a pooler they silently stop excluding each other, so two instances can run migrations concurrently.
2. Prepared statements are only partly supported (protocol-level since PgBouncer 1.21; SQL-level `PREPARE` is not) [verified: same source and vendor documentation]. A driver that auto-prepares will fail intermittently.
3. **Row-level security via per-transaction context** (`SET LOCAL`, as spike 9 proposes) works in transaction mode only if set inside each transaction, which the design says; but the **table owner bypasses RLS unless forced**, and the switch flow likely connects with one owner role. If the runtime keeps using the owner role, the "forced RLS as backup" (R-22) silently does nothing when multi-tenant mode unlocks after 1.0. Retrofitting means operators re-run a role split on live data.
4. `CREATE EXTENSION citext` (SYS-12 suggests it) needs privileges that some managed plans withhold.
**How to avoid:**
1. At switch time, **probe** the connection: detect a pooler (compare `pg_backend_pid()` across consecutive statements outside a transaction, and read `server_version`), check extension availability, and report results in the dry run before anything is copied.
2. Use **transaction-scoped** advisory locks (`pg_advisory_xact_lock`) or a lease table for the migration lock and the lock provider, and require a direct (non-pooled) URL for the migration step if a pooler is detected.
3. Decide in Phase 2 that the switch captures (or creates) **two roles**: a migrator/owner role and a least-privilege runtime role. Do this even though forced RLS is post-1.0, because the role split is the part that is hard to retrofit.
4. Use a lower-cased unique index instead of `citext` (already offered in `06`); drop the extension dependency.
5. Add a managed-Postgres smoke test (a free-tier instance on one provider) to the Phase 2 exit criteria.
**Warning signs:** The lock provider code calls `pg_advisory_lock` (no `xact`). The runtime connects as the schema owner.
**Phase to address:** Phase 2.

### P-9: In-process plugins are a reliability risk, not only a security risk

**Status:** NEW (R-17, R-18, R-4 are about malicious code and process-host latency; R-15 about memory)
**What goes wrong:** All reviewed plugins run on the single event loop of the single API process (D-56). One plugin that does synchronous CPU work (a tax calculation, a CSV import, a PDF), awaits a hung network call, throws an unhandled rejection, or leaks a timer takes the **whole store** down or stalls checkout. A fan-out slot (D-57) on the checkout path multiplies this: the slowest handler sets the latency of every order. Review and signing do not catch slow or buggy code. Also, HOT-04 deals with the memory of old plugin code, but not the **live handles** of a deactivated version: intervals, listeners, open sockets and DB pools created by the old bundle keep running after "detach", and a scheduler registration made by the new version duplicates the old one (double-sent emails, double-run jobs).
**How to avoid:**
1. Every slot call goes through a wrapper with a **timeout and a circuit breaker**. A failing exclusive slot falls back to the built-in default provider where one exists (manual payment, manual tax, flat shipping); a failing fan-out handler is isolated and logged, never fails the order unless declared critical.
2. Attribute work to a plugin with `AsyncLocalStorage`; sample event-loop lag; when lag crosses a threshold during a plugin's call, auto-disable that plugin version and raise an admin alert.
3. Install a process-level `unhandledRejection` / `uncaughtException` policy that attributes and disables the plugin rather than exiting, with a hard cap to avoid loops.
4. Define a `deactivate()` lifecycle hook as part of the SDK contract: the loader owns timers and listeners via SDK-provided registrars (`sdk.schedule`, `sdk.on`), so deactivation can cancel them. Plugins get no raw `setInterval` registration that outlives them (a lint rule in `validate`).
5. Add "plugin blocks the event loop for 2 seconds" and "plugin throws synchronously in a hook" as scenarios in spike 4 and the contract harness.
**Warning signs:** Core code calls plugin functions with a bare `await`. No code path that disables a plugin automatically.
**Phase to address:** Phase 0 (spike 4 scope), Phase 2 (loader), Phase 4 (harness scenarios).

### P-10: "Roll back" means "restore a backup", which loses orders

**Status:** EXTENDS R-24
**What goes wrong:** UPG-04 says the operator can roll back to the previous image "when the backup taken before migration is restored". After a live upgrade has run for an hour, restoring the pre-migration backup discards every order placed since. In practice operators will not roll back, or will lose sales. The same applies to **plugin** upgrades: a plugin's own migration runs under the migration lock on install or upgrade, then the new bundle fails at startup; the old bundle is code-compatible but the schema moved forward. PLD-05 keeps data on detach, which makes re-attach with a different version a schema-compat question nobody owns. Plugin migrations are authored by third parties, not reviewed for lock behavior, and run on a live PostgreSQL. A plugin `ALTER TABLE` without a lock timeout can block checkout writes.
**How to avoid:**
1. Adopt a hard rule enforced in CI: **version N+1's schema must be readable and writable by version N's code** (expand-and-contract, UPG-01 already says expand-and-contract). Add a CI job that runs the previous release's core test suite against the new schema. With that, "roll back" is "run the previous image", with no restore.
2. Plugin migration contract: each migration runs in a transaction with `lock_timeout` and `statement_timeout` set by the runner; `CREATE INDEX CONCURRENTLY` and similar are handled by a declared non-transactional step type; the manifest declares each migration `reversible` or `irreversible`; `validate` fails a migration that drops or renames a column in the same version it stops using it.
3. A plugin upgrade runs a **smoke check** after migration and before swap; on failure, keep serving the old bundle and mark the new one failed, instead of disabling the feature.
4. Reword UPG-04 and the docs so the restore path is described as disaster recovery, not rollback.
**Warning signs:** A migration file containing `DROP COLUMN` in the same release as the code change. The upgrade guide says "restore the backup to roll back".
**Phase to address:** Phase 2 (runner), Phase 4 (plugin migration contract and CI).

### P-11: The registry trust model covers compromise, not takeover, abandonment, or loss

**Status:** EXTENDS R-25, R-26, R-4
**What goes wrong:** Several plugin-ecosystem failure modes sit outside the register:
1. **Capability-neutral malicious update.** The gate re-reviews a release only if it "adds capabilities, network domains or significant dependencies" (PLD-14). A payment or customer-data plugin that already holds `network: api.example.com` and read access to orders can start sending extra fields in the same request; no capability changed. "Significant dependency" is a judgment call. The author's own account controls the PR that updates the entry.
2. **Ownership transfer and account takeover.** An author hands a popular plugin to a new maintainer or has their GitHub account taken over. The next version, from a trusted entry, passes the automated gate. This is the well-known pattern from earlier package ecosystems (a maintainer handover to an attacker). The design pins hashes and rebuilds from tagged source but binds trust to the registry entry, not to a verified maintainer identity.
3. **Name squatting and impersonation.** A plugin named `stripe-payments` or `paypal` published by anyone is indistinguishable at a glance from an official one for a payment slot, where trust matters most.
4. **Abandoned plugins.** No state for "unmaintained", no policy when a reviewed plugin has a known vulnerability and the author is gone, no fork or takeover procedure. Operators keep running a reviewed-labeled plugin with a known flaw.
5. **Lost (not compromised) root key.** The root public key is embedded in every deployed image, and rotation (PLD-12) is signed by the root key. If the single hardware key is lost, destroyed or its holder is unavailable, no rotation is possible for deployed instances.
6. **Index expiry behavior.** Instances reject expired indexes (PLD-12) and the signing key expires about every 90 days. One maintainer on holiday, a broken CI job or a GitHub outage means installs stop; it is unspecified whether **already installed** plugins keep running, and whether revocations stop being seen (the revocation list lives in the same index).
**How to avoid:**
1. Add a per-version **diff review rule** for sensitive plugin types (payment, customer data, auth): any change to code that touches SDK data or network calls requires a human diff review, not only new capabilities. Provide a `validate` report listing every SDK call site by capability so the reviewer reads a short list.
2. Registry entries have a **CODEOWNERS / maintainer list with required 2FA**, and an ownership change resets the reviewed label and requires a fresh review.
3. Reserve provider names (payment, shipping and tax provider brand names) for plugins verified by the provider or by the maintainer; show the verified publisher in the install screen.
4. Define lifecycle states `active`, `deprecated`, `unmaintained`, `revoked` in the index, an automatic `unmaintained` flag after N months without a release for sensitive types, and a documented fork/adoption path.
5. Embed **two root public keys** from the first release (primary and an escrowed offline backup stored in a separate place with a named second holder). The key ceremony in the pre-launch checklist should include the backup, and a "root key lost" recovery drill.
6. Specify: expired index means **no new installs and no upgrades**, installed plugins continue, a warning appears in the admin and `doctor`, and a grace window exists before enforcement. Monitor index freshness externally (an uptime check that alerts at 14 days to expiry), because the one maintainer is the only alert recipient.
**Warning signs:** A plugin review checklist that mentions only capabilities. A key ceremony document with a single holder. No test for "index expired, plugin still running".
**Phase to address:** Phase 4 (registry design and gate), Phase 5 (key ceremony drill).

### P-12: The semver surface is much larger than "the SDK"

**Status:** EXTENDS R-2 (and D-45, UPG-03)
**What goes wrong:** The promise of "no breaking changes in minor versions" from SDK 1.0 is written about the SDK. Plugins and storefronts actually depend on: the OpenAPI contract, event names and payload schemas (`order.placed`, the webhook catalog), **policy keys** (`resource:operation`, which are stored in operators' roles), plugin-declared order states and transitions (stored in data), metadata namespaces, the service APIs of every core plugin that others read through ("reads across plugin boundaries go through the owning plugin's service API", `02`), manifest schema, settings schema semantics, admin extension points, CLI flags, and the template. With roughly 14 to 17 core plugins each exposing a service API, the surface multiplies. Renaming one policy key or an event field breaks operators' saved RBAC roles or every webhook consumer without touching a TypeScript type. [doc, inference; count of core plugin repos is my estimate from the planned polyrepo list]
**How to avoid:**
1. Define the **public surface list** as a document in `contracts` in Phase 1, naming each surface and its versioning rule. Anything not on the list is internal by definition.
2. Automate the diff for each surface in CI: TypeScript API extractor report for the SDK and core-plugin service APIs, an OpenAPI diff for the HTTP contract, a JSON Schema diff for event payloads, and a snapshot test for the set of policy keys and state names. A breaking diff fails the build unless the PR carries a major-bump marker.
3. Treat stored identifiers (policy keys, state strings, event types) as **data-compatible forever**: renames need an alias table and a migration, never a rename.
4. Core plugins' service APIs are marked `internal` until they are listed as public, so the compat promise is not accidentally made 15 times.
**Warning signs:** A PR that changes a string constant and no test fails. No generated API report is committed.
**Phase to address:** Phase 1 (list and tooling), Phase 4 (enforcement in the plugin test kit).

### P-13: Premature polyrepo, and its mitigation is the part scheduled to be skipped (Superseded by D-104, 2026-12-05: core is one monorepo; research kept as history)

**Status:** UNDER-WEIGHTED R-5 (the register mitigation includes "a nightly integration job"; solo rules in `08` section 5 defer it: "run it by hand at first")
**What goes wrong:** The planned polyrepo is `contracts`, `plugin-sdk`, `runtime`, one `core-plugin-*` per required core plugin (roughly 14 to 17), `plugin-testkit`, `cli`, `plugin-template`, `registry`, `admin`, `sdk`, `storefront-starter`, `infra`, `docs`, `dev-config`. That is on the order of 25 to 30 repositories for one person, each with its own CI, release, versions and compat range. The reality of Phases 1 to 3 is that **every cross-cutting change is 5 to 15 coordinated pull requests**: a manifest field touches `contracts`, `plugin-sdk`, `runtime`, `plugin-testkit`, `cli` and every plugin using it. Without a nightly job, breakage between repos is discovered by hand, late. Solo rule 5 ("repositories appear as needed") reduces the count but not the cross-repo change cost for the core set.
**Why it happens:** The polyrepo decision (D-11, D-52) is made to model the contributor experience ("a contributor touches one repo") before there are contributors. The cost is paid by the only developer; the benefit accrues later.
**How to avoid** (a recommendation that conflicts with D-52's timing; the decision log wins, so this is flagged for an explicit decision):
1. Keep the **boundary** and defer the **repository split**: until the first external contributor or the public alpha, develop `contracts`, `plugin-sdk`, `runtime` and all core plugins in one local workspace (one git repository or a workspace with pinned local links), with the boundary enforced by lint (plugins import only the SDK, LAY-03) and by per-package versions. Split with history-preserving tooling when a package has an external consumer.
2. If the split stays as decided, a CI job in `contracts` that checks out all current repos at their main branches and runs the cross-repo suite on **every contract change** (not nightly, not manual) is the minimum. Budget it as Phase 1 work.
3. Use one version-bump and release script for all repos from day one.
**Warning signs:** Three or more PRs open for one logical change. A "fix compat" commit in a downstream repo after an upstream release. The integration job is "run by hand" for more than a month.
**Phase to address:** Phase 0/1 (decide), then Phase 2 to 3.

### P-14: Scope creep is already happening inside the "complete" specification

**Status:** UNDER-WEIGHTED R-1, R-21
**What goes wrong:** R-1 guards core scope with the rule "only COR-01 to COR-22". But the catalog has 328 requirements in 45 groups, and the late decisions D-82, D-83 and D-84 (after "no open design question") added to core: handle history with redirects, typed custom field definitions, a requires-shipping flag, admin MFA with recovery codes, session list and revoke, an IP allow-list, maintenance mode, a `doctor` command, a scheduler primitive, min/max/increment quantities, an order timeline with internal notes. Each is individually justified; together they are weeks of work that contradict "thin on day one" for a solo developer. The catalog has **no priority or phase column**, so nothing distinguishes "needed for the first checkout" from "needed for 1.0".
**How to avoid:**
1. Tag every requirement id with one of `alpha` (needed for the first end-to-end checkout and the public alpha, D-50), `1.0`, or `post-1.0`. This tagging is the first deliverable of roadmap creation, and the alpha cut is the roadmap's critical path.
2. A freeze rule after Phase 0: a new core requirement must name the requirement it displaces, and must cite a retrofit-cost argument (the criterion in D-40). Anything else goes to the post-1.0 list or becomes a plugin.
3. Track the count of core requirements per phase as a visible metric; if the alpha tag exceeds what the Phase 3 plan can carry, cut features, never foundations.
4. Re-open D-83 and D-84 items for the alpha cut specifically: MFA recovery codes, IP allow-lists, handle redirects and the order timeline do not block a first checkout.
**Warning signs:** Requirements added with ids but no tier. A decision log entry labeled "core" for something a plugin could do.
**Phase to address:** Phase 0 (tiering), every phase transition (freeze).

---

## Moderate Pitfalls

### P-15: The two-transport SDK promise is violated silently until the child-process path is built

**Status:** NEW
**What goes wrong:** The SDK must be async-only and serializable so the in-process and RPC transports are identical (`05` section 10.1). The RPC transport and the child-process path (TRU-02) are deliberately built later. Every core plugin written in Phases 2 and 3 can pass an `Error` subclass, a `Date`, a `Map`, a stream, a function or a class instance across the facade, and nothing fails until Phase 4. Then the rework spans all required core plugins.
**Prevention:** From Phase 1, run the contract suites through a **loopback transport** that round-trips every call and result through `structuredClone` or JSON and rejects functions and non-plain objects. It is a small adapter, and it makes the constraint a test, not a promise. Streaming (uploads, exports) needs a defined chunked protocol in the SDK now, not later.
**Phase to address:** Phase 1 to 2.

### P-16: The placeholder name is baked into the contract surface before the name gate

**Status:** NEW
**What goes wrong:** The gate (D-59) blocks only the first public repository, organization, scope or domain. But Phase 0 to 2 code written privately will contain the name in: the SDK import specifier every plugin must use (`@commerce-os/...`), the manifest `$schema` URL, the `COMMERCE_OS_*` environment variables, HTTP header and cookie names (`__Host-` prefixed session cookie), the HMAC and signature **domain-separation strings** embedded in the runtime for the registry, the CLI binary name, the database table prefix, and the demo-data identifiers. Renaming after the first plugin exists is a breaking change to every plugin and every deployment. The registry public key and signed-index context strings are the worst case because they are embedded in published images.
**Prevention:** Move the name decision earlier than "before the first public repository": make it a gate **before Phase 1 freezes the manifest schema and SDK specifier**. If that is not possible, route every one of those strings through a single `brand.ts` constants module in `contracts` and forbid literals by lint, and treat signature context strings as neutral (`registry-index-v1`) from the start.
**Phase to address:** Phase 0 (decide), Phase 1 (enforce).

### P-17: Security-critical code written by AI and tested by the same AI, under a three-dependency budget

**Status:** UNDER-WEIGHTED R-11 (the doc says authentication code must be "reviewed"; the reviewer is the single developer)
**What goes wrong:** The dependency budget (Hono, Ajv, OpenTelemetry API; D-58) forces hand-built password hashing flow, sessions, lockout, CSRF, TOTP with recovery codes, AES-GCM with key versioning, Ed25519 index verification, signed webhooks and the cutover. The primitives are Node built-ins, but the bugs live in the glue: timing-safe comparison, enumeration through error messages and timing, session fixation, single-use reset tokens, TOTP replay window, nonce reuse in AES-GCM, signature verification that accepts a missing signature field. When an AI assistant writes both the code and its tests, both share the same blind spots.
**Prevention:**
1. Maintain a short **human-only-review list**: auth, MFA, secret storage, index and bundle verification, webhook signing, the cutover, money arithmetic. Each change to these paths needs a written self-review checklist and, before launch, an external review (the penetration test in Phase 5 is too late as the first look; schedule a focused review of these modules after Phase 2).
2. Tests for these modules use **external vectors**: RFC 6238 test vectors for TOTP, published Ed25519 test vectors (for example Wycheproof-style negative cases), Stripe-style documented webhook signature examples. [domain]
3. Treat the dependency budget as a posture, not a law: allow a **vetted-dependency exception process** (audited, tiny, pinned) for any primitive where a mistake is a security incident.
**Phase to address:** Phase 1 to 2, review before Phase 4.

### P-18: The public alpha arrives mid-roadmap, before there is a support model

**Status:** UNDER-WEIGHTED R-11
**What goes wrong:** D-50 ships a public alpha after the first end-to-end checkout (end of Phase 3), with Phases 4 and 5 (plugin template, registry, directory, hardening) still unbuilt, no payment provider other than manual, and a pre-1.0 SDK that may break. The first audience (developers who read about a Medusa alternative) will file issues, ask for Stripe, ask for the plugin docs and compare to mature platforms. One person is then answering issues while building the next two phases. R-11's mitigation ("no response-time guarantees") does not address the burnout path: the guilt and context-switching come from being publicly visible, not from SLAs.
**Prevention:** Use a **launch ladder**: private repositories, then an invite-only alpha with 5 to 10 named developers (a plugin author, a storefront builder, an operator), then public. Pin an `ALPHA.md` that states what does not work, what will break, and that pull requests are not yet accepted. Set up issue templates that force reproduction steps, disable discussions until Phase 4, and block time (a fixed weekly slot) for the public inbox. Define in advance a stop condition (for example, pause public intake for two weeks) that is not a failure.
**Phase to address:** End of Phase 3.

### P-19: Spec drift across many documents with no consistency check

**Status:** NEW
**What goes wrong:** The same facts are repeated across `00` to `11`, four research files and PROJECT.md. Drift has already started: PROJECT.md records stale text in research files (flat-rate shipping, zero-tax default, visual editor deferral). Facts exist in several places (for example the 21 plugin types, the slot list in D-57, the OQ answers, the requirement counts, section cross-references such as "section 12" for the link mechanism). Each spike result and each decision must be reflected in 3 to 6 files by hand. Over months, the documents disagree, and the roadmap and the Cursor build will pick whichever file the assistant reads first. The rule "the decision log wins" helps but does not detect conflicts.
**Prevention:**
1. A small script (run in `gsd-health` style or as a pre-commit check) that verifies: every `R-n`, `D-n`, `OQ-n`, and requirement id referenced anywhere exists in its defining file; the count of requirements and groups in the catalog matches `00-README` and PROJECT.md; every decision with status "Recommended" is listed in PROJECT.md's pending list; no requirement id is defined twice.
2. A **research ledger** of every `[unverified]` tag that a decision depends on, so verifying them is a scheduled task rather than a scan for tags.
3. Add a status header to superseded research files saying "superseded by D-n in section X" rather than leaving stale text.
4. When a spike changes a decision, record it in `09-decision-log.md` and `11-discussion-history.md` the same day, then touch the dependent files in a single edit.
**Phase to address:** Phase 0 and continuous.

---

### P-20: Inventory ledger and other "limited resource" counters

**Status:** EXTENDS CDM-05 / spike 10
**What goes wrong:** (a) A pure ledger (append movements, sum them) makes "available" an O(n) sum that is slow and not lockable; the atomic claim needs a **balance row** updated by a conditional `UPDATE ... SET reserved = reserved + n WHERE available >= n`, with the ledger as the audit trail. (b) A multi-line cart locking several variant rows in different orders deadlocks under concurrency; lock rows in a fixed order (sorted by variant id) and retry on deadlock. (c) A hot product (a launch drop) serializes on one row; fine at the 2,000 user target, but the load test must include a single-SKU scenario, not only a spread catalog. (d) **Promotion code redemption limits** (max uses, one per customer) are the same race: a conditional counter increment inside the order transaction, not read-then-write. Spike 10 names only stock.
**Prevention:** Extend spike 10 to cover deadlock ordering, the hot-row case and promo redemption caps. Add the single-SKU scenario to the k6 test in Phase 5.
**Phase to address:** Phase 0 (spike 10), Phase 3.

### P-21: Immutable order snapshots versus privacy erasure, and what the snapshot forgets

**Status:** EXTENDS R-23 (R-23 covers keep-forever retention, not where the PII copies live)
**What goes wrong:** The order is immutable, but erasure by anonymization (RET-03, CUS-06) must change the customer's name, email and addresses in it. The same personal data is copied into: the audit log `before` and `after` columns, the outbox payload, the outbound webhook delivery log with the stored payload for replay (WHK-06), the order-change ledger, search indexes and notification records. HKP redacts outbox link bodies after 24 hours, which does not cover these. An erasure request then leaves PII in five places, while the "immutable" claim blocks the fix in the order itself.
Snapshot completeness is also easy to get wrong. Items commonly forgotten: option and variant titles as displayed, the tax rate **source and version**, the promotion's definition at that time (not only the discount amount), shipping method name and estimate text, the display locale and the display currency with the rate used, the plugin name and version that computed price and tax, and plugin-written metadata that affects fulfilment.
**Prevention:** Write an explicit rule: **immutable except an anonymization overwrite** applied by one service, which also walks a registry of PII-bearing tables (declared by each core plugin and, via manifest, by community plugins) and records the erasure in the audit log without PII. Store PII in audit `before/after` and webhook logs as references or redacted values where possible. Create a snapshot checklist test: delete or change live catalog, price, tax and promotion rows, then assert the order renders identically.
**Phase to address:** Phase 1 (rule), Phase 3 (orders, webhooks, audit).

### P-22: Idempotency is specified as a header and not as a protocol

**Status:** EXTENDS SEC-02 and CDM-08
**What goes wrong:** "A repeated key returns the stored first result" leaves open: key scope (key plus route plus actor plus store, or a global key that lets one tenant read another's response); behavior when the **same key is sent with a different body** (should be an error, as Stripe-style APIs do [domain]); behavior when a **duplicate arrives while the first is still running** (it must wait or return a conflict, not start a second run); key expiry; whether the stored response may contain personal data; and whether side effects outside the database (the payment call, the email) are covered. The idempotency record must be written in the same transaction as the work it protects, otherwise a crash leaves a key with no result.
**Prevention:** Specify in `contracts`: scope tuple, request hash comparison, in-flight state with a lock, TTL, and a rule that outbound calls (payment slot) carry a derived key (`hash(key, step)`). Test the four cases above, including a crash between the side effect and the record.
**Phase to address:** Phase 2 (kernel), Phase 3.

### P-23: Admin UI schema validation conflicts with the strict admin CSP

**Status:** NEW
**What goes wrong:** The manifest-driven admin renders plugin settings and screens from JSON Schema (PLG-05, ADM) and Ajv is the allowed validator. Ajv compiles schemas into functions using code generation, so in a browser it needs `unsafe-eval` in `script-src`; its documentation says to avoid that and precompile to standalone validation code instead [verified: https://ajv.js.org/security.html]. HDR-02 forbids `unsafe-eval` in the admin CSP. The schemas for plugin settings are **runtime data** (loaded after install by hot activation), so they cannot be precompiled at admin build time. The collision shows up in Phase 4, when the generated forms first run under the real CSP.
A related server-side cost: each app swap (HOT-01) rebuilds the route table; if request validation compiles Ajv schemas per route at that point, rebuilding 5,000 routes recompiles thousands of validators and blocks the event loop. Spike 3 measures the Hono rebuild, not validator compilation.
**Prevention:** Validate on the **server only** for plugin-supplied schemas, and have the admin do light client-side checks without a code-generating validator; or generate standalone validators server-side per plugin version and serve them as content-hashed ES modules (compatible with HOT-05). On the server, cache compiled validators by schema hash across swaps. Add both to spikes 3 and 8.
**Phase to address:** Phase 0 (spikes 3 and 8), Phase 4.

### P-24: Number series: gapless where it is not needed, and a serialization point where it hurts

**Status:** EXTENDS NUM-01 to NUM-06
**What goes wrong:** Gapless allocation inside the caller's transaction means every order creation locks one counter row until commit. If allocation happens early in the order transaction, it holds the lock across the rest of the work (snapshots, tax lines, events) and serializes all checkouts per store. Gaplessness is a legal concern for **invoices** in some jurisdictions, not for order numbers, and invoices are an optional plugin (D-60).
**Prevention:** Allocate as the **last** statement before commit, so the lock is held only briefly. Use a gap-tolerant sequence for order numbers by default and reserve the gapless series for invoices. Measure order throughput per store in the load test with the series enabled.
**Phase to address:** Phase 2 (primitive), Phase 5 (load test).

### P-25: Contract suites are mistaken for compatibility guarantees

**Status:** EXTENDS R-24 (the register relies on "a published compatibility test kit")
**What goes wrong:** A plugin that passes the contract suite is shown with a compatible label (PLD-01) and the registry gate requires a passing suite (PLD-13). Suites written by the same author as the interface test the paths the author thought of. A passing payment plugin can still mishandle webhook-before-return, retries, partial refunds or currency exponents. The label then misleads operators.
**Prevention:** Seed each suite with scenarios taken from the real-provider plugin built in P-1 and from the failure cases in P-3 and P-4. Label a plugin "passes contract suite vN" with the suite's scenario list visible, not a bare "compatible". Add every field bug report as a suite case.
**Phase to address:** Phase 3 to 4.

---

## Minor Pitfalls

### P-26: Outbound webhook endpoint safety is checked at configuration, not at connection time
**Status:** EXTENDS WHK-07 / WHK-08. Validate the address that is **actually connected to**, not only the hostname at save time (DNS rebinding), do not follow redirects (or re-validate each hop), handle IPv6 and IPv4-mapped IPv6 private ranges, and re-resolve per delivery. Add negative tests for each. **Phase 3.**

### P-27: Time zone and validity-window handling
**Status:** NEW. Promotions, tax rates (validity dates), scheduled publishing and holds all have windows. Store UTC instants but evaluate "valid on date D" in the **store's time zone**; test around DST changes and at the exact boundary instant. Tax-rate validity changes on a local date, not on a UTC date. **Phase 3.**

### P-28: Bun as a "secondary runtime" doubles the matrix for little value
**Status:** EXTENDS R-6. Bun's SQLite API differs from `node:sqlite`, Hono and Ajv run on both, but every adapter and every spike (2, 4, 6, 7) is measured twice and Node permission flags do not exist on Bun. With one developer, consider declaring Bun "best effort, unsupported" until after 1.0 and running spikes 2 and 6 on Node only first. **Phase 0.**

### P-29: Two lock/queue semantics for one interface
**Status:** NEW. The lock and queue providers run on SQLite in setup mode and PostgreSQL after the switch (KRN-10). Behavior differs (single-writer SQLite versus concurrent PostgreSQL; `BEGIN` deferred versus immediate causing `SQLITE_BUSY` on upgrade). Any lock or queue semantics that "work" on SQLite by accident (for example no real contention) mask races that appear on PostgreSQL. Run the lock and queue contract suite with concurrent workers on both engines. **Phase 2.**

### P-30: Plugin-declared states and transitions can strand orders
**Status:** EXTENDS ORD-02 / ORD-03. A plugin that adds order states (for example `awaiting_pickup`) and is later detached leaves orders in a state the core no longer validates. Detach must refuse, or map, orders in plugin-owned states; the uninstall check should list affected rows. **Phase 3 to 4.**

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Float or `number` for tax rates | Simple arithmetic | Wrong totals, refund mismatch, provider disagreement (P-4) | Never |
| Cursor-based outbox poller (`id > last`) | Trivial to write | Silently skipped events (P-5) | Never on PostgreSQL |
| Freeze all 21 slot contracts on day one | Looks like a complete SDK | Redesign when the first real provider arrives (P-1) | Only for slots with two real implementations |
| One owner database role for the app | Simpler switch flow | RLS bypass, retrofit on live data (P-8) | Never if RLS is planned |
| Session-level advisory locks | Easiest lock | Silent failure behind poolers (P-8) | Only with a detected direct connection |
| Restore-backup as the rollback story | No expand-contract discipline needed | Lost orders (P-10) | Never as the documented upgrade path |
| Skip nightly cross-repo integration | Saves CI setup time | Silent breakage across 25+ repos (P-13) | Only if repos are not split yet |
| In-process plugin calls with no timeout | Fewer code paths | One slow plugin takes the store down (P-9) | Never for slots on the checkout path |
| Spike results in chat or code only | Faster | Plan never revised, decisions stay "Recommended" (P-2) | Never |
| SQLite tables non-STRICT, foreign keys off | Fewer errors in setup mode | Cutover fails on real data (P-7) | Never |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Payment provider (hosted) | Treating the browser return as the source of truth; ignoring that the webhook may arrive first | One idempotent `completeCart` keyed on payment session, called from both paths (P-3) |
| Payment provider currencies | Using ISO 4217 exponent for the provider amount | Per-provider exponent mapping; Stripe sends ISK/UGX with `00` decimals [verified: https://docs.stripe.com/currencies] |
| Tax provider | Recomputing totals in core with core rounding | Store provider amounts as authoritative, store inputs (P-4) |
| Managed PostgreSQL | Pasting the pooled URL, running migrations through it | Detect the pooler at switch time, direct URL for migrations, transaction-scoped locks (P-8) |
| Outbound webhook receivers | Applying an older snapshot that arrives late | `entity_version` in payload, receivers apply only newer (P-5) |
| Registry author PRs | Trusting the entry because the hash matches the tag | Verified maintainer identity, review on ownership change (P-11) |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Event loop shared by plugins, jobs and requests (D-56) | p99 latency spikes during imports, exports, webhook bursts, a plugin install | Plugin call timeouts and loop-lag monitor (P-9), chunked copy and import, cap job concurrency | Any CPU-bound plugin; export of a few hundred thousand rows |
| Ajv compile on every app swap | Latency spike when a plugin is enabled under load | Cache compiled validators by schema hash (P-23) | Hundreds of routes upward; measure in spike 3 |
| Single counter row for order numbers | Throughput plateau per store, lock waits | Allocate last, gap-tolerant order numbers (P-24) | Concurrent checkouts per store in the low hundreds |
| Single hot SKU row | Lock waits and deadlocks in cart reservation | Conditional counter update, ordered locking (P-20) | Launch-day traffic on one variant |
| Unbounded audit log in the system store | Cutover and backup time grows | Prune before the switch, chunked copy (P-7) | Months of operation before the switch |
| Ledger sum for availability | Slow stock reads | Balance row plus ledger (P-20) | Tens of thousands of movements per variant |

## Security Mistakes

These add to, and do not repeat, `05` section 11.

| Mistake | Risk | Prevention |
|---------|------|------------|
| Setup mode re-entered after a state loss (ephemeral disk) | Superadmin takeover on a live store (P-6) | Reverse marker in PostgreSQL, refuse setup when the URL has an active marker |
| Capability-neutral malicious plugin update | Data exfiltration through an already-approved domain (P-11) | Diff review for sensitive plugin types, SDK call-site report |
| Plugin ownership transfer inherits the reviewed label | Trusted entry ships hostile code | Label resets on maintainer change |
| Single holder of the offline root key | Unrecoverable rotation if the key is lost (P-11) | Two embedded root public keys, named second holder |
| PII left in audit `before/after`, webhook logs, outbox after erasure | Privacy violation, failed erasure request (P-21) | One anonymization service with a PII registry |
| Webhook SSRF checked only at save time | Internal network reach via DNS rebinding or redirect (P-26) | Validate the connected address, no redirects |
| AI-written, AI-tested crypto glue | Subtle auth, MFA, signature bugs (P-17) | External test vectors, human-only-review list |
| Idempotency keys shared across actors or stores | One tenant reads another's stored response (P-22) | Scope tuple includes actor and store |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Price changes between display and checkout on tax-inclusive stores shipping across rates | Customer sees a different total than the listing | Explicit store policy (keep gross or keep net) and storefront tests (P-4) |
| Paid cart with no order after a hold expiry | Customer charged, no confirmation | Void path and extended `payment_pending` hold (P-3) |
| Plugin auto-disabled after an upgrade with only a warning (UPG-02) | Checkout loses a payment method silently | Block the upgrade on a compatibility pre-check for plugins on the checkout path, and notify by email through the outbox |
| Admin forms that fail under CSP only in production | Settings pages broken after install | Test the admin under the real CSP in CI (P-23) |
| Operator told to "restore backup" to roll back | Lost orders | Previous image keeps working with the new schema (P-10) |

## "Looks Done But Isn't" Checklist

- [ ] **Checkout:** Often missing the delay and webhook-first cases. Verify a test with a hold expiry between reserve and authorize, one with the webhook before the browser call, and one killing the process after authorization.
- [ ] **Money:** Often missing refund and partial-refund arithmetic. Verify golden vectors cover discounted, tax-inclusive, multi-rate and zero- and three-decimal currency refunds.
- [ ] **Outbox:** Often missing concurrent-writer ordering. Verify with N concurrent writers of random duration on PostgreSQL that nothing is skipped.
- [ ] **Cutover:** Often missing crash and background-writer cases. Verify kill -9 at each step, foreign keys enforced, writers behind the gate.
- [ ] **Setup:** Often missing the wiped-volume scenario. Verify redeploy with an empty data directory refuses setup mode when a PostgreSQL marker exists.
- [ ] **Plugin loader:** Often missing deactivation of timers and listeners. Verify a detach leaves no running intervals and a re-enable does not double-schedule jobs.
- [ ] **Plugin upgrade:** Often missing N-1 schema compatibility. Verify the previous release's suite passes against the new schema.
- [ ] **Registry:** Often missing expiry behavior. Verify installed plugins keep running with an expired index and the admin warns.
- [ ] **SDK 1.0 promise:** Often missing surface diffs. Verify CI fails on a renamed policy key, event field or state string.
- [ ] **Erasure:** Often missing copies. Verify an erased customer's PII is absent from audit, outbox, webhook logs and order-change rows.
- [ ] **Docs:** Often drifted. Verify the id-consistency script passes and every "Recommended" decision has a spike verdict or a confirmation.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Slot contract wrong after the alpha (P-1) | HIGH | Bump the SDK pre-1.0 with migration notes, ship a compatibility shim for one release, rebuild the suite, notify the invited alpha group directly |
| Rounding or allocation bug found in live orders (P-4) | HIGH | Because inputs are stored on each order line, recompute and write a correction row (never edit the snapshot), issue credit notes where required, publish a notice |
| Skipped outbox events (P-5) | MEDIUM | Replay from the audit table or entity versions, add the claim-by-status reader, resend webhooks via the replay feature (WHK-06) |
| Lost SQLite system store after the switch (P-6) | HIGH | Recover from the PostgreSQL marker and the backup of the master key; without the master key, re-enter all provider secrets |
| Lost registry root key (P-11) | HIGH | If a backup root key is embedded: rotate to it. Otherwise ship a new runtime image with a new embedded key and require operators to upgrade manually |
| Paid carts with no order (P-3) | MEDIUM | Run the reconciliation job, void or complete each, email affected customers |
| Cross-repo breakage (P-13) | MEDIUM | Pin versions in a lock manifest, bisect by repo, add the missing integration job |
| Spec drift (P-19) | LOW | Run the id-consistency script, repair against the decision log |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| P-1 Slot contracts frozen against manual provider | Phase 1 (what is frozen), Phase 3 (real provider) | A real payment plugin passes a 3-D Secure test checkout before the alpha; every frozen slot has two implementations |
| P-2 No validation loop for spikes | Phase 0 | Every spike has a threshold and a verdict file; no decision cited as settled while "Recommended" |
| P-3 Checkout completion owner and races | Phase 0 (spike 10 scope), Phase 3 | The three race tests above are green |
| P-4 Money and tax arithmetic | Phase 1 (spec), Phase 3 | Golden vectors pass in pricing, promotions, tax, orders |
| P-5 Outbox ordering | Phase 2 | Concurrent-writer test passes on PostgreSQL |
| P-6 Boot record on ephemeral disk | Phase 2 | Wiped-volume redeploy refuses setup mode |
| P-7 Cutover crash matrix and typing | Phase 0 (spike 5), Phase 2 | Eight-step crash matrix has expected outcomes and passes |
| P-8 Managed PostgreSQL realities | Phase 2 | Probe detects a pooler; migration lock holds under a pooled URL; two roles created |
| P-9 Plugin reliability isolation | Phase 0 (spike 4), Phase 2, Phase 4 | Loop-block and sync-throw scenarios disable the plugin, not the store |
| P-10 Rollback equals data loss | Phase 2, Phase 4 | N-1 compatibility CI job; plugin migration lint |
| P-11 Registry takeover, abandonment, key loss, expiry | Phase 4, Phase 5 | Key-loss drill; expired-index test; diff-review rule in the gate |
| P-12 Semver surface | Phase 1, Phase 4 | Surface list committed; CI diff tools fail a breaking change |
| P-13 Premature polyrepo (superseded by D-104) | Phase 0/1 decision | Cross-repo suite runs on every contract change, or the split is deferred |
| P-14 Scope creep inside the spec | Phase 0, each transition | Every requirement tagged `alpha`, `1.0` or `post-1.0`; freeze rule applied |
| P-15 Two-transport serializability | Phase 1 to 2 | Loopback transport suite passes for every core plugin |
| P-16 Placeholder name in contracts | Phase 0 (decide), Phase 1 | No literal brand string outside `brand.ts` |
| P-17 AI-written security code | Phase 1 to 2, review before Phase 4 | External vectors in tests; focused review done |
| P-18 Alpha without support model | End of Phase 3 | `ALPHA.md`, issue templates, invite list in place |
| P-19 Spec drift | Phase 0, continuous | Consistency script passes |
| P-20 Inventory and counters | Phase 0 (spike 10), Phase 3 | Deadlock, hot-row and promo-cap tests pass |
| P-21 Snapshots versus erasure | Phase 1, Phase 3 | Snapshot checklist test and erasure walk test pass |
| P-22 Idempotency protocol | Phase 2, Phase 3 | Four-case idempotency tests pass |
| P-23 Admin CSP versus Ajv | Phase 0 (spikes 3, 8), Phase 4 | Admin settings forms work under the real CSP in CI |
| P-24 Number series contention | Phase 2, Phase 5 | Load test with the series enabled meets target |
| P-25 Suites mistaken for guarantees | Phase 3 to 4 | Suite scenario list shown; real-provider scenarios included |

Pitfalls P-26 to P-30 are minor and map to the phases named in their entries.

## Additional spikes recommended (not in `08` section 6)

| # | Spike | Settles |
|---|-------|---------|
| 12 | Money and tax golden vectors: build the allocation and rounding function and 40 to 100 hand-checked carts, including partial refunds | P-4, CDM-01, CDM-04 |
| 13 | Checkout completion races: hold expiry mid-authorization, webhook-first, process kill after authorization, with a fake async payment provider | P-3, ORD-04, D-76 |
| 14 | Outbox concurrency: N writers, random transaction length, claim-by-status reader on PostgreSQL; verify no skips and per-entity order | P-5 |
| 15 | Cutover crash matrix with background writers, STRICT tables, foreign keys on, event-loop lag during the copy, a seeded large audit table | P-7, spike 5 |
| 16 | Managed-PostgreSQL probe: pooler detection, transaction-scoped locks, owner and runtime role split, extension availability | P-8 |
| 17 | Slot reality check: a throwaway Stripe-style plugin written only from the SDK docs, then list every SDK change it forced | P-1, spike 1 |
| 18 | Loopback transport: run a core plugin's contract suite through a structured-clone transport | P-15, D-37 |

## Sources

- Project documents read: `.planning/PROJECT.md`, `08-roadmap-risks-and-open-items.md`, `05-security-rbac-and-auth.md`, `research/core-features-and-pain-points.md`, plus targeted reads of `06-setup-database-and-deployment.md` and the requirements catalog `10-requirements-catalog.md` (CDM, PLD, UPG, DX, HOT groups). [doc] HIGH for what the documents say.
- Ajv security and CSP guidance (read directly): https://ajv.js.org/security.html. HIGH.
- Stripe currencies, special-case currencies (ISK, UGX, HUF, TWD): https://docs.stripe.com/currencies (via search). MEDIUM. Older Stripe pages disagree about UGX; the current docs take precedence.
- PgBouncer feature matrix (session-level advisory locks never in transaction pooling; protocol-level prepared statements since 1.21): https://www.pgbouncer.org/features.html (via search). MEDIUM.
- Outbox ordering in PostgreSQL (sequence-based polling skips rows; xmin-horizon, WAL or claim-by-status fixes): https://event-driven.io/en/ordering_in_postgres_outbox/ (via search). MEDIUM.
- Node `node:sqlite` stability and synchronous `DatabaseSync` (release candidate in recent docs, older label in Node 22 docs): https://nodejs.org/api/sqlite.html (via search). MEDIUM. Re-check the label for the Node 24 LTS line when the build starts; the search did not establish it.
- SQLite foreign keys off by default and flexible typing unless `STRICT`: SQLite documentation. [domain, not re-fetched this session] MEDIUM.
- Items tagged [domain] or [inference] (allocation remainders, tax-inclusive destination policy, checkout race analysis, registry takeover patterns, polyrepo cost, solo-maintainer burnout path) are engineering judgment and should be confirmed by the spikes proposed above. LOW to MEDIUM.

---
*Pitfalls research for: headless open-source commerce platform with plugin SDK, signed registry and live SQLite-to-PostgreSQL switch, solo maintainer*
*Researched: 2026-11-30*
