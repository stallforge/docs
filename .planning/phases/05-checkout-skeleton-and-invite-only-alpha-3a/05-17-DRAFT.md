# 05-17 DRAFT: once-only inbound events host area and SDK method

> **Superseded in part.** Where this draft differs from owner decisions D-35 (the `inbound:use` capability, no null-capability special case, source key `plugin:<name>`), the plan text and the decision win. Do not copy the null-capability design.

STATUS: DRAFT CODE, UNTESTED. Nothing here was run. Follow test-first order and run the real suites. Prose outside code fences may mention plan ids; code fences must not.

Monorepo root: `/home/mrjarvis698/Projects/stallforge/stallforge-monorepo` (branch `active-dev`). Style: ESM `.mjs`, single quotes, semicolons, 120 columns.

## Findings that change the plan (read first)

1. Host wiring is not a new `case` in `host/index.mjs`. The real mechanism is the `areas` option of `createHostAreas`: `invoke` dispatches any area found in `areas` to `handler.call(plugin, method, args)` (`packages/runtime/src/host/index.mjs:105-110`), and the numbers area is wired this way at `packages/runtime/src/kernel/services.mjs:106`. Follow it: add `inbound` beside `numbers` in `services.mjs`. `host/index.mjs` then needs only the "no capability" change below. Add `services.mjs` to the files the executor may touch.
2. "No capability is required" is not supported by the current structure. Every method maps to a capability in `METHODS` (`plugin-sdk/src/facade.mjs:3-27`), and four places read `METHODS[...]` as a capability: the facade (`facade.mjs:44`), the real host (`host/index.mjs:89-91`), the fake host (`host-fake.mjs:471-473`) and the scanner (`scan.mjs:365-374`). A `null` capability value fixes all four; drafted below. `plugin-sdk/src/surface.mjs:74` declares the type `Record<string, Capability>` and needs `| null`. Add `scan.mjs` and `surface.mjs` to the files the executor may touch. Alternative the owner may prefer: add a capability such as `inbound:use` to the manifest enum, exactly as `numbers:use` was added. It touches the manifest schema instead of the four read sites, and a plugin must declare it. The plan says none, so the draft follows the plan.
3. The plan names `createInboundArea({ inbound, scopeOf })`. `createInboundEvents` already carries its own scope supplier (`resolver.current()`, `services.mjs:61`), so `scopeOf` would be unused. The draft takes `{ inbound }` only.
4. The plan says the source is the plugin name. Core code also calls `inbound.once(source, id)` with provider-style sources. A plugin named like such a source would share its claims. The draft prefixes the source as `plugin:<name>`. Same isolation between plugins, no collision with core sources. Revert to the bare name if the owner insists.
5. 20 parallel claims: on SQLite the single connection serialises, so the test proves little there; the real concurrency proof is the existing Postgres test (`test/idempotency/inbound.test.mjs:30-34`). The draft runs the 20-way test on every store `openStores` offers and relies on the `store_unique` branch in `idempotency/inbound.mjs:31` for the race.

## Behaviors the tests pin

- First call returns `{ first: true }`, later calls `{ first: false }`.
- `event_id` outside 1 to 200 characters, or not a string, or extra input keys, is `bad_input`.
- Two plugins with the same id, and two stores with the same id, do not collide.
- 20 parallel first claims give exactly one winner.
- No capability is needed (the manifest declares none); the scanner does not demand one.
- The fake host answers the same way.

---

## A. Failing tests first

### packages/runtime/test/host/inbound.test.mjs

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { createInboundEvents } from '../../src/idempotency/inbound.mjs';
import { createInboundArea } from '../../src/host/inbound.mjs';
import { openStores } from '../idempotency/helpers.mjs';

function areaFor(store, scopeRef) {
  const inbound = createInboundEvents({ store, scope: () => scopeRef.current });
  return { area: createInboundArea({ inbound }), inbound };
}
const once = (area, plugin, event_id) => area.call(plugin, 'once', [{ event_id }]);

test('the first claim wins and later claims lose', async (t) => {
  for (const { name, store } of await openStores(t)) {
    const { area } = areaFor(store, { current: { tenant: 't1', store: 's1' } });
    assert.deepEqual(await once(area, 'pay', 'evt_1'), { first: true }, name);
    assert.deepEqual(await once(area, 'pay', 'evt_1'), { first: false }, name);
    assert.deepEqual(await once(area, 'pay', 'evt_2'), { first: true }, name);
  }
});

test('two plugins using one event id do not collide', async (t) => {
  const [{ store }] = await openStores(t);
  const { area } = areaFor(store, { current: { tenant: 't1', store: 's1' } });
  assert.deepEqual(await once(area, 'pay-a', 'evt_1'), { first: true });
  assert.deepEqual(await once(area, 'pay-b', 'evt_1'), { first: true });
  assert.deepEqual(await once(area, 'pay-a', 'evt_1'), { first: false });
});

test('two stores using one event id do not collide', async (t) => {
  const [{ store }] = await openStores(t);
  const scopeRef = { current: { tenant: 't1', store: 's1' } };
  const { area } = areaFor(store, scopeRef);
  assert.deepEqual(await once(area, 'pay', 'evt_1'), { first: true });
  scopeRef.current = { tenant: 't1', store: 's2' };
  assert.deepEqual(await once(area, 'pay', 'evt_1'), { first: true });
  scopeRef.current = { tenant: 't2', store: 's1' };
  assert.deepEqual(await once(area, 'pay', 'evt_1'), { first: true });
});

test('a plugin cannot claim under another source: the caller name is the only source', async (t) => {
  const [{ store }] = await openStores(t);
  const { area, inbound } = areaFor(store, { current: { tenant: 't1', store: 's1' } });
  await once(area, 'pay', 'evt_1');
  // The same id claimed directly under the bare name, or under another plugin, is still free.
  assert.deepEqual(await inbound.once('pay', 'evt_1'), { first: true });
  assert.deepEqual(await once(area, 'other', 'evt_1'), { first: true });
  // Input cannot name a source.
  await assert.rejects(() => area.call('pay', 'once', [{ event_id: 'e', source: 'other' }]), { code: 'bad_input' });
});

test('bad event ids and bad shapes are bad_input', async (t) => {
  const [{ store }] = await openStores(t);
  const { area } = areaFor(store, { current: { tenant: 't1', store: 's1' } });
  for (const id of ['', 'x'.repeat(201), 5, null, undefined, {}, ['a']]) {
    await assert.rejects(() => once(area, 'pay', id), { code: 'bad_input' }, JSON.stringify(id));
  }
  assert.deepEqual(await once(area, 'pay', 'x'.repeat(200)), { first: true });
  for (const args of [[], [null], ['evt'], [[]], [{}, {}]]) {
    await assert.rejects(() => area.call('pay', 'once', args), { code: 'bad_input' });
  }
  await assert.rejects(() => area.call('pay', 'purge', [{ event_id: 'e' }]), { code: 'unknown_method' });
});

test('20 parallel first claims give exactly one winner', async (t) => {
  for (const { name, store } of await openStores(t)) {
    const { area } = areaFor(store, { current: { tenant: 't1', store: 's1' } });
    const got = await Promise.all(Array.from({ length: 20 }, () => once(area, 'pay', 'race')));
    assert.equal(got.filter((r) => r.first).length, 1, name);
  }
});
```

### packages/plugin-sdk/test/inbound.test.mjs

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { METHODS } from '../src/facade.mjs';
import { loadPlugin } from '../src/loader.mjs';
import { scanSource } from '../src/scan.mjs';
import { SDK_SURFACE } from '../src/surface.mjs';
import { baseManifest, createFixture, makePluginDir } from '../src/testkit.mjs';

async function open({ name = 'pay', fixture = createFixture() } = {}) {
  const dir = makePluginDir({ manifest: baseManifest({ name, capabilities: [] }) });
  const loaded = await loadPlugin({ dir, ...fixture });
  assert.equal(loaded.state, 'active', loaded.errors.join('; '));
  return { fixture, sdk: loaded.plugin.sdk };
}

test('METHODS names inbound.once with no capability, and the surface lists it', () => {
  assert.equal(Object.hasOwn(METHODS, 'inbound.once'), true);
  assert.equal(METHODS['inbound.once'], null);
  assert.ok(SDK_SURFACE.map((item) => item.id).includes('sdk:inbound.once'));
});

test('once claims an event a single time over the loopback transport, with no capability declared', async () => {
  const { sdk } = await open();
  assert.deepEqual(Object.keys(sdk.inbound), ['once']);
  assert.deepEqual(await sdk.inbound.once({ event_id: 'evt_1' }), { first: true });
  assert.deepEqual(await sdk.inbound.once({ event_id: 'evt_1' }), { first: false });
});

test('plugins and stores do not collide in the fake host', async () => {
  const fixture = createFixture();
  const a = await open({ name: 'pay-a', fixture });
  const b = await open({ name: 'pay-b', fixture });
  assert.deepEqual(await a.sdk.inbound.once({ event_id: 'e' }), { first: true });
  assert.deepEqual(await b.sdk.inbound.once({ event_id: 'e' }), { first: true });
  fixture.host.setScope?.({ tenant: 'tenant-test', store: 'store-two' });
  assert.deepEqual(await a.sdk.inbound.once({ event_id: 'e' }), { first: true });
});

test('bad ids are bad_input in the fake host', async () => {
  const { sdk } = await open();
  for (const id of ['', 'x'.repeat(201), 5, null]) {
    await assert.rejects(() => sdk.inbound.once({ event_id: id }), (error) => error.code === 'bad_input');
  }
  await assert.rejects(() => sdk.inbound.once(), (error) => error.code === 'bad_input');
});

test('20 parallel first claims give exactly one winner in the fake host', async () => {
  const { sdk } = await open();
  const got = await Promise.all(Array.from({ length: 20 }, () => sdk.inbound.once({ event_id: 'race' })));
  assert.equal(got.filter((r) => r.first).length, 1);
});

test('the scanner accepts sdk.inbound.once with no declared capability and raises no unused-capability warning', () => {
  const source = 'export default { async activate(ctx) { await ctx.sdk.inbound.once({ event_id: "e" }); } };';
  const result = scanSource(source, { capabilities: [] });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});
```

Check against the real scanner export name before running: the draft assumes `scanSource(source, options)` returning `{ errors, warnings }` (options shape `{ capabilities }` is from `types/scan.d.ts:22`; the export name was not read). The `fixture.host.setScope` call is guarded with `?.`; the fake host holds `currentScope` (`host-fake.mjs:124`, assigned at line 372) so find the real setter name and use it, or drop that test and keep the runtime store-separation test.

---

## B. Runtime host area

### packages/runtime/src/host/inbound.mjs

```js
// SDK-facing inbound events area for createHostAreas({ areas: { inbound } }): a once-only claim for a provider event.
// The source is always the calling plugin, so one plugin cannot claim or probe another plugin's events. The scope (tenant
// and store) comes from the inbound instance, never from the caller.
import { HostError } from './errors.mjs';

const MAX_EVENT_ID = 200;

export function createInboundArea({ inbound }) {
  return {
    async call(plugin, method, args) {
      if (method !== 'once') throw new HostError('unknown_method', `method inbound.${method} does not exist`);
      const input = args?.[0];
      if (!Array.isArray(args) || args.length !== 1 || input === null || typeof input !== 'object' || Array.isArray(input))
        throw new HostError('bad_input', 'inbound calls take one input object');
      const keys = Object.keys(input);
      if (keys.length !== 1 || keys[0] !== 'event_id')
        throw new HostError('bad_input', 'the input holds event_id and nothing else');
      const id = input.event_id;
      if (typeof id !== 'string' || id.length < 1 || id.length > MAX_EVENT_ID)
        throw new HostError('bad_input', `event_id must be 1 to ${MAX_EVENT_ID} characters`);
      // The prefix keeps plugin claims apart from claims core code makes under a provider name.
      const { first } = await inbound.once(`plugin:${plugin}`, id);
      return { first };
    },
  };
}
```

### packages/runtime/src/kernel/services.mjs (edit near line 106)

```js
import { createInboundArea } from '../host/inbound.mjs';
// ...
    areas: {
      numbers: createNumbersArea({ numbers, scope: scopeSupplier }),
      inbound: createInboundArea({ inbound }),
    },
```

`inbound` is already created above at line 61, before `hostOptions`.

### packages/runtime/src/host/index.mjs (edit in `invoke`, lines 89-100)

```js
    const needed = METHODS[qualified];
    // A method mapped to null needs no capability (inbound.once); every other method still does.
    if (needed !== null && !(manifest.capabilities ?? []).includes(needed)) {
      // ...existing denial audit and throw, unchanged
    }
```

---

## C. SDK facade, fake host, scanner, types

### packages/plugin-sdk/src/facade.mjs

Add to `METHODS` after the numbers entries:

```js
  'inbound.once': null,
```

and replace the facade loop body's guard:

```js
  for (const [qualified, capability] of Object.entries(METHODS)) {
    const [area, method] = qualified.split('.');
    areas[area] ??= {};
    areas[area][method] =
      capability === null || declared.has(capability)
        ? (...args) => transport.call(manifest.name, qualified, args)
        : async () => {
            onDenied?.({ capability, method: qualified });
            throw deniedError(capability, qualified);
          };
  }
```

### packages/plugin-sdk/src/host-fake.mjs

Next to `const numbers = createReferenceNumbers({ now });` add:

```js
  const inboundSeen = new Set(); // `${tenant}|${store}|${plugin}|${event_id}`
```

Replace the capability check in `invoke` (line 472):

```js
      if (needed !== null && !(target.manifest.capabilities ?? []).includes(needed)) {
```

Add a case before `case 'settings'`:

```js
        case 'inbound': {
          const input = args[0];
          if (
            args.length !== 1 ||
            input === null ||
            typeof input !== 'object' ||
            Array.isArray(input) ||
            Object.keys(input).join() !== 'event_id'
          )
            throw bad('inbound calls take one input object with event_id', 'bad_shape');
          const id = input.event_id;
          if (typeof id !== 'string' || id.length < 1 || id.length > 200)
            throw new HostError('bad_input', 'event_id must be 1 to 200 characters');
          const mark = JSON.stringify([currentScope.tenant, currentScope.store, plugin, id]);
          if (inboundSeen.has(mark)) return { first: false };
          inboundSeen.add(mark);
          return { first: true };
        }
```

(`bad(message, code)` and `HostError` are already used in this switch.) The check and the add run in one synchronous step, so 20 parallel calls give one winner.

### packages/plugin-sdk/src/scan.mjs (lines 365-374)

```js
  const usedCapabilities = [
    ...new Set([...used.keys()].map((key) => METHODS[key]).filter((capability) => capability !== null)),
  ].sort();
  if (Array.isArray(capabilities)) {
    const declared = new Set(capabilities);
    for (const [key, at] of used)
      if (METHODS[key] !== null && !declared.has(METHODS[key]))
        add(/* unchanged */);
```

### packages/plugin-sdk/src/surface.mjs

Add after the numbers entries (line 28), and change the `METHODS` type text at line 74 to `Record<string, Capability | null>`:

```js
  method('inbound.once', 'inbound.once(input: { event_id: string }): Promise<{ first: boolean }>'),
```

### packages/plugin-sdk/types/sdk.d.ts

```ts
export interface InboundArea {
  /** Claims a provider event once for this plugin and store. The first call returns `first: true`, later calls `false`. */
  once(input: { event_id: string }): Promise<{ first: boolean }>;
}
```

and add `readonly inbound: InboundArea;` to `Sdk` after `numbers`.

Then regenerate the contracts surface (`npm run surface:write -w @stallforge/contracts`). `plugin-sdk/test/numbers.test.mjs:28-29` asserts specific entries only, so the new `null` value does not break it. Any test that iterates `Object.values(METHODS)` and expects capability strings (not searched) would need the same `null` allowance; run the whole SDK suite.

---

## D. Docs section (prose for `docs/checkout-races.md`, "Once-Only Inbound Events")

Explain `sdk.inbound.once({ event_id })`, that it needs no capability, that the claim is scoped to the calling plugin and the current store, ids are 1 to 200 characters, and a provider plugin uses it as the second line beside its own `row_absent` duplicate check. Active voice, no em dashes.

## Not verified / assumed

- Nothing ran.
- ASSUMED `openStores(t)` returns `[{ name, store }]` and the first entry is SQLite (`test/idempotency/helpers.mjs:50-53`); the Postgres entry appears only when PostgreSQL is available. If it is not, say the Postgres stage is NOT RUN.
- ASSUMED `HostError(code, message)` is the constructor shape (used as such in `host/index.mjs:80` and `numbers/area.mjs:12`), and that `HostError` codes surface as `error.code` through `toHostError`.
- ASSUMED the scanner export is `scanSource` and the fake host exposes a scope setter. Both are unverified; see the note under the SDK test.
- ASSUMED the loopback transport keeps `null` capability methods callable end to end (it only calls `host.invoke`); not read in full.
- ASSUMED the fake host's `bad` helper takes `(message, code)` as used in `host-fake.mjs:490`.
- The `plugin:` source prefix, the `null` capability and the `areas` wiring are deviations from the plan text, listed above for the owner.
- The RFC text and changeset are not drafted (prose only).
