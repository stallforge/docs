---
phase: 06-remaining-core-plugins-3b
plan: 18
subsystem: host-network
tags: [network, ssrf, dns-rebinding, manifest, capability, test-kit, node-https]

requires:
  - phase: 05-checkout-skeleton-and-invite-only-alpha-3a
    provides: host network area (declared domains, private-address check, redaction, money shape check), capabilities hash and approval flow, fake host network area
provides:
  - Accepted RFC 0012 (dynamic network egress) with the owner's answers recorded
  - Manifest capability network:fetch_dynamic with composition rule (requires network:fetch); covered by the capabilities hash
  - Shared pure address guard isBlockedAddress / isBlockedHostName in @stallforge/contracts (extended IPv4 and IPv6 ranges, hex-mapped, NAT64, 6to4, Teredo, fec0::/10)
  - pinnedRequest (node:https, lookup override, agent false, no redirects, 1 MiB cap, timeout) and a dynamic path in the host network area that resolves once and connects to the checked address
  - Fake host parity: the test kit refuses the same literals, names, credentials and http as the host
affects: [06-01, 06-19, webhooks]

actuals:
  tokens: 11415
  tasks: 2
  commits: 6
  plan_head_before: 0202e919fdb6d0e47b6e66d3267fc91a3c1bddf3
  plan_head_after: 36b79c39e87388aec837f3953d4f7b3f9c88be8f

tech-stack:
  added: []
  patterns:
    - "Dynamic egress: resolve once per call, refuse the whole call on any blocked answer, pin the first answer through a node:https lookup override; static domains keep check-then-fetch"
    - "One shared pure guard in contracts used by both the runtime host and the test-kit fake host, so the fake never allows what the host refuses"

key-files:
  created:
    - stallforge-monorepo/packages/contracts/rfc/0012-dynamic-network-egress.md
    - stallforge-monorepo/packages/contracts/src/net/blocked-address.mjs
    - stallforge-monorepo/packages/contracts/test/blocked-address.test.mjs
    - stallforge-monorepo/packages/contracts/test/manifest-dynamic-network.test.mjs
    - stallforge-monorepo/packages/runtime/src/host/pinned-request.mjs
    - stallforge-monorepo/packages/runtime/test/host/pinned-request.test.mjs
    - stallforge-monorepo/packages/runtime/test/loader/registry-dynamic-capability.test.mjs
    - stallforge-monorepo/packages/plugin-sdk/test/host-network-dynamic.test.mjs
    - stallforge-monorepo/.changeset/sdk-dynamic-egress.md
  modified:
    - stallforge-monorepo/packages/contracts/schemas/plugin-manifest.schema.json
    - stallforge-monorepo/packages/contracts/types/manifest.d.ts
    - stallforge-monorepo/packages/contracts/src/manifest/validate.mjs
    - stallforge-monorepo/packages/contracts/public-surface.json
    - stallforge-monorepo/packages/runtime/src/host/network.mjs
    - stallforge-monorepo/packages/runtime/test/host/network.test.mjs
    - stallforge-monorepo/packages/plugin-sdk/src/host-fake.mjs
    - stallforge-monorepo/packages/runtime/docs/host-areas.md
    - stallforge-monorepo/packages/runtime/image-plugins.json

key-decisions:
  - "RFC 0012 accepted by the owner 2026-12-07 exactly as drafted: static-domain plugins stay unpinned; dynamic URLs may use any port; only the first checked address is tried; any blocked DNS answer refuses the whole call; the extended blocked-range list applies to static-domain plugins too"
  - "Dynamic plugins send every call (declared domain or not) through the pinned path; credentials in the URL are refused for dynamic plugins even on loopback test kernels"
  - "isPrivateAddress in network.mjs is kept as an alias of isBlockedAddress so existing callers and tests keep working"

patterns-established:
  - "Connect pinning without a new dependency: node:https request with lookup override answering both all:true and single-address forms, servername set to the original name, agent false"

requirements-completed: []

coverage:
  - id: D1
    description: "Shared address guard blocks the full IPv4 and IPv6 range list and allows the listed public addresses"
    verification:
      - kind: unit
        ref: "packages/contracts/test/blocked-address.test.mjs"
        status: pass
    human_judgment: false
  - id: D2
    description: "network:fetch_dynamic is in the manifest enum and needs network:fetch (composition error otherwise)"
    verification:
      - kind: unit
        ref: "packages/contracts/test/manifest-dynamic-network.test.mjs"
        status: pass
    human_judgment: false
  - id: D3
    description: "Dynamic egress resolves once, pins the first checked address, refuses rebinding, mixed and mapped answers, literal IPs, local names, credentials and http, and returns 3xx unfollowed"
    verification:
      - kind: unit
        ref: "packages/runtime/test/host/network.test.mjs"
        status: pass
      - kind: integration
        ref: "packages/runtime/test/host/pinned-request.test.mjs (real loopback socket: Host header, redirect, size cap, timeouts, refused connection)"
        status: pass
    human_judgment: false
  - id: D4
    description: "Adding network:fetch_dynamic changes the capabilities hash and voids the old approval"
    verification:
      - kind: unit
        ref: "packages/runtime/test/loader/registry-dynamic-capability.test.mjs"
        status: pass
    human_judgment: false
  - id: D5
    description: "Test-kit fake host allows any public https host for dynamic plugins and blocks the same literals as the host"
    verification:
      - kind: unit
        ref: "packages/plugin-sdk/test/host-network-dynamic.test.mjs"
        status: pass
    human_judgment: false

duration: 40min
completed: 2026-12-07
status: complete
---

# Phase 6 Plan 18: Dynamic network egress with a connect-time address guard Summary

**New capability `network:fetch_dynamic`: plugins can reach any public https host. The host resolves each name once, refuses the call if any answer is blocked, and connects to the checked address through `node:https`. One shared guard in contracts covers the extended IPv4 and IPv6 ranges for both the host and the test kit.**

## Performance

- **Duration:** about 40 min across two sessions (the draft RFC, then the rest after the owner accepted it), not counting the CI and freeze runs
- **Completed:** 2026-12-07
- **Tasks:** 2 of 2
- **Files:** 9 created, 9 modified

## Accomplishments

- RFC 0012 written as a draft, then accepted by the owner exactly as drafted. The five answers are recorded in its discussion section.
- `packages/contracts/src/net/blocked-address.mjs`: a pure guard covering the 15 IPv4 ranges and the IPv6 forms (::/96, mapped through the IPv4 table, NAT64, 6to4, Teredo, documentation, discard, ULA, link-local, site-local and multicast). The IPv6 check works on expanded groups, so the hex and dotted forms reach the same check.
- Manifest changes: the capability enum and type entries, plus the composition rule. Surface hashes were regenerated with `surface:write`.
- `pinnedRequest`, plus a dynamic path in the network area. Both paths now return `{ status, headers, bytes }` and share the redaction and JSON tail. The `substitute` calls and the body line are unchanged.
- The fake host uses the shared guard, so `isPrivateHost` is gone.
- A Dynamic egress section was added to `host-areas.md`, and the changeset is a patch bump for contracts, plugin-sdk and runtime.
- The database-postgres image pin was updated because the bundle embeds the manifest schema.

## Task Commits

1. **Draft RFC (first session):** `4934967` docs(contracts): add draft rfc for dynamic network egress
2. **RFC accepted:** `9945047` docs(contracts): accept the rfc for dynamic network egress
3. **Task 1, contracts:** `e09bacb` feat(contracts): add dynamic network capability and shared address guard
4. **Task 1, runtime:** `eab3180` feat(runtime): pin dynamic outbound calls to the checked address
5. **Task 2, test kit, runtime negative tests and changeset:** `8e86c42` feat(plugin-sdk): use the shared address guard in the test kit host
6. **Task 2, docs:** `98d5402` docs(runtime): document dynamic egress in the host network area
7. **Image pin:** `36b79c3` fix(runtime): re-pin the database-postgres bundle

`commits: 6` is measured from the ledger base `0202e91` (the owner's re-pin commit). The draft RFC commit `4934967` came earlier, before other plans' commits landed in between, so the plan's total is 7 commits.

## Verification

- Task 1 verify (4 test files, `surface:check`, `check:deps`): pass. Task 2 verify (5 test files, `check:deps`): 37 passed, 0 failed.
- `npm run test:contract`: exit 0.
- `npm run freeze:check`: exit 0, "READY TO FREEZE (read the warnings and the not-run items)". `plugin-pin` passes after the re-pin.
  - **Not run:** `no-breaking-change-since-release`, because there is no release to compare with. `tests-runtime` and `runtime-checks` are marked not run because the PostgreSQL tests are skipped locally.
  - **Warnings:** open owner actions (`main_protected`, `cross_repo_token_set`, `first_monorepo_publish_done`, `second_vendor_result`), and `postgres-runtime`, because PG_TEST_URL and PG_PLUGIN_BUNDLE are not set locally.
  - None of these come from this plan, and PostgreSQL 18 conformance passed under `ci:local`.
- `npm test`: contracts 355 passed, 0 failed, 0 skipped; plugin-sdk 233 passed, 0 failed, 0 skipped; runtime 824 passed, 0 failed, 159 skipped. All 159 runtime skips are PostgreSQL tests marked "not run: PG_PLUGIN_BUNDLE / PG_TEST_URL / PG_TEST_POOLED_URL not set". They are covered by the `act:conformance-pg18` job below.
- `check:deps`, `plan-ids:check`, `brand:check`, `docs:check` and `test:import-boundary`: pass.
- Workspace typecheck and `biome check --error-on-warnings .`: pass.
- `npm run ci:local`: passed=13 failed=0 not-run=0. The jobs were actionlint, zizmor, biome, sweep preflight, act lint, typecheck, unit, contract, route-policy, import-boundary, conformance on SQLite and PostgreSQL 18, and the sweep leak check.

## Deviations from Plan

### Process deviations

**1. One commit holds both the test-kit change and the runtime negative tests.**
- **Found during:** Task 2 commit
- **Issue:** The `test(runtime)` commit was rejected by commitlint because its header was 75 characters, over the 72 limit. Its staged files went into the next commit, `8e86c42` feat(plugin-sdk), which was pushed before this was noticed.
- **Fix:** None. Splitting it would need a history rewrite and force-push, which the rules forbid. Each commit still builds and passes on its own.
- **Commit:** `8e86c42`

**2. [Rule 2 - Security] Credentials are refused for dynamic plugins on loopback test kernels too.**
- The plan put the userinfo check inside the non-loopback block. It runs for every dynamic call instead, which is stricter. The literal-IP and address guard is still skipped on loopback test kernels, as the plan says.

**3. [Rule 1 - Correctness] An empty DNS answer gives network_failed for dynamic calls.**
- Before, an empty answer would have passed the check. Static calls keep their current behaviour.

**4. [Rule 3 - Blocking] The image pin was updated.**
- The database-postgres bundle embeds the manifest schema, so adding the capability changed its hash (`10fbe78…` became `ce662c5…`).
- Re-pinned in its own commit (`36b79c3`) with `tools/pin-image-plugins.mjs`. The built folder `dist/database-postgres-0.1.0` was copied into a temp folder named `database-postgres`. Copying `dist` itself does not work, because the tool needs `plugin.json` at the top of the folder.

**5. The header comment of network.mjs was changed.**
- It was edited to stay true ("or any public https host for a plugin with dynamic egress"). The plan gives that comment to 06-19, so 06-19 must re-read the file before editing it.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model. Mitigations as delivered:

- **T-06-320:** the shared guard; refusing any blocked or mixed answer; refusing literal IPs and local names.
- **T-06-88:** one resolve per call and the pinned connect. The rebinding negative test runs against the real guard. Static domains stay unpinned, as the owner accepted.
- **T-06-89:** redirects are not followed, tested both on a real socket and through the network area.
- **T-06-321:** credentials, literal IPs, http, localhost, .local and .internal are refused.
- **T-06-322:** the 1 MiB cap, the timeout before an answer and a stall partway through the body are each tested on a real socket.

## Next Phase Readiness

- Plan 06-01 (webhooks) can declare `network:fetch` and `network:fetch_dynamic` and send to operator-chosen URLs without claiming rebinding protection of its own.
- Plan 06-19 must re-read `packages/runtime/src/host/network.mjs` first. Its body line and the `substitute` calls are untouched, but the header comment and the send section changed.

## Self-Check: PASSED

All created files exist, and every listed commit is an ancestor of `HEAD` on `active-dev` and is pushed.
