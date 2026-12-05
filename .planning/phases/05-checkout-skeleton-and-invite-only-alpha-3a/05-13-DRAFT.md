# 05-13 DRAFT: publishable policy, key tables, store resolution, field filter

STATUS: DRAFT CODE, UNTESTED. Nothing here was run against the monorepo. The executor must still follow test-first order, run the real suites and fix what breaks. Prose outside code fences may mention plan ids; code fences contain none and must stay that way.

Monorepo root: `/home/mrjarvis698/Projects/stallforge/stallforge-monorepo` (branch `active-dev`). Style read from neighbours: ESM `.mjs`, single quotes, semicolons, 2 spaces, 120 columns (Biome), `node --test` with `node:assert/strict`.

## Findings that change the plan (read first)

1. `packages/runtime/src/http/route.mjs` (`normalizePolicy`, `defineRoute`) is not in this plan's `files_modified` and no earlier plan owns it for the publishable kind (only 05-15 and 05-30 list it). Section C below drafts it; add `route.mjs`, `layer.mjs` (listing line) and `test/http/route-publishable.test.mjs` to the files the executor may touch.
2. The manifest validator is pure and reads no plugin folder (`packages/contracts/src/manifest/validate.mjs:1`). "public_fields file exists" cannot live in `validateManifest(input)`. Section B adds a separate `checkPublicFieldFiles(manifest, dir)` that the loader or `plugin validate` calls.
3. A manifest route at HEAD has only `method, path, handler, policy` (`plugin-manifest.schema.json:319-336`). There is no body mode in the manifest, so "publishable plus raw body is refused" has no manifest field to test. The raw-body refusal is therefore drafted on `defineRoute` (core routes, `bodyMode: 'raw'`). Plugin routes are always `bodyMode: 'json'` (`packages/runtime/src/loader/routes.mjs:28`).
4. The manifest `policy` def (`schemas/plugin-manifest.schema.json:602`) is also used by `screens[].permission`. Adding `publishable` to it would allow a screen permission of `publishable`. Section B adds a separate `route_policy` def used only by routes.
5. At HEAD the layer treats any non-null, non-`public` policy as "needs a signed-in actor" (`layer.mjs:249`). A `{ publishable: true }` route therefore fails closed with 401 until the gate lands. That is the safe default; do not change the layer branch in this plan. The gate plan replaces it.
6. `publishable_keys` and `store_hosts` are read before any scope exists. Columns named `tenant_id` and `store_id` with `NOT NULL` make a table "scoped": the scope check demands them and `apply_scope_policies()` puts row-level security on them, which would block the pre-scope lookup (`migrations/postgres/0070_scope_policies.sql:11-14`, `tools/check-scope.mjs:16-17`). The migration below names them `for_tenant` and `for_store`, so the tables are instance-level. The executor must add both tables with a reason to `packages/runtime/tools/scope-tables.json` (not in `files_modified`). No Postgres policy file is needed, so leave `0120_publishable_scope_policies.sql` out.
7. The plan says `key` is stored. The security rules say keys are stored hashed. The draft stores `key_hash` (`hashToken`, `sha256:<hex>`) and a short `key_prefix`; the full key is shown once at creation (key management is a later plan). Lookup is by hash, then `tokenMatches` runs as a constant-time confirmation.
8. `rate_limit` in the manifest is "integer per minute". The runtime limiter accepts only integer `per_second >= 1` (`route.mjs:55-66`), so a limit below 60 per minute cannot be expressed exactly. Not drafted; the gate plan must either relax that validation to fractional rates (the bucket math in `public-limit.mjs:21-22` already handles fractions) or change the manifest unit.

## Behaviors the tests pin

- Manifest: `publishable` is a route policy. A publishable route needs `public_fields`. `public_fields`, `embed`, `rate_limit` on a non-publishable route are refused. `embed` needs `GET`. `rate_limit` is an integer 1 to 10000. A missing allow-list file is refused by `checkPublicFieldFiles`. Several routes may share one file.
- `defineRoute`: `{ publishable: true }` is a fourth policy form. It needs a `publicFields` filter function, except an `embed` route which returns bytes. `embed` needs `GET`. `bodyMode: 'raw'` is refused.
- Origin: an empty allow-list allows no browser origin. Only an exact canonical string match passes. `null`, wildcards, paths, default ports, upper case and userinfo never match and are refused when stored.
- Resolution: key first, host only when no key was sent. A revoked, unknown, malformed or empty key never falls back to the host. Neither gives `null`. A suspended store does not resolve.
- Filter: only named fields survive, including fields inside arrays and top-level arrays. Naming an object keeps that whole subtree. An allow-list that names no field is a load error. Prototype-polluting names are a load error.

---

## A. Failing tests first

### packages/contracts/test/manifest-publishable.test.mjs

```js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkPublicFieldFiles, validateManifest } from '../src/manifest/validate.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hello = () => JSON.parse(fs.readFileSync(path.join(root, 'fixtures/plugins/hello/plugin.json'), 'utf8'));
const route = (extra = {}) => ({
  method: 'GET',
  path: '/store/things',
  handler: 'listThings',
  policy: 'publishable',
  public_fields: 'public-fields.json',
  ...extra,
});
const manifestWith = (...routes) => ({ ...hello(), routes });
const refused = (manifest, fragment) => {
  const result = validateManifest(manifest);
  assert.equal(result.ok, false, 'should have been refused');
  assert.ok(
    result.errors.some((text) => text.includes(fragment)),
    `${fragment} not found in: ${result.errors.join('; ')}`,
  );
};

test('a publishable route with an allow-list path, embed and a rate limit is accepted', () => {
  const result = validateManifest(manifestWith(route({ embed: true, rate_limit: 120 })));
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.manifest.routes[0].policy, 'publishable');
  assert.equal(result.manifest.routes[0].public_fields, 'public-fields.json');
});

test('public and permission policies still validate and carry no publishable flags', () => {
  const plain = { method: 'GET', path: '/a', handler: 'a', policy: 'public' };
  const perm = { method: 'POST', path: '/b', handler: 'b', policy: 'orders:write' };
  assert.equal(validateManifest(manifestWith(plain, perm)).ok, true);
});

test('a publishable route without public_fields is refused', () => {
  const { public_fields: _gone, ...bare } = route();
  refused(manifestWith(bare), 'public_fields');
});

test('public_fields, embed and rate_limit are refused on a route that is not publishable', () => {
  for (const extra of [{ public_fields: 'public-fields.json' }, { embed: true }, { rate_limit: 10 }]) {
    refused(manifestWith({ method: 'GET', path: '/a', handler: 'a', policy: 'orders:read', ...extra }), 'publishable');
  }
});

test('embed is refused on a route that is not GET', () => {
  refused(manifestWith(route({ method: 'POST', embed: true })), 'embed');
});

test('rate_limit must be an integer from 1 to 10000', () => {
  for (const bad of [0, -1, 1.5, 10001, '10']) refused(manifestWith(route({ rate_limit: bad })), '/rate_limit');
});

test('public_fields must be a safe relative path', () => {
  for (const bad of ['../x.json', '/etc/passwd', 'a/../b.json', '']) {
    refused(manifestWith(route({ public_fields: bad })), '/public_fields');
  }
});

test('the screen permission field does not accept publishable', () => {
  const m = { ...hello(), screens: [{ id: 'one', attach_to: 'orders.list', file: 'one.js', permission: 'publishable' }] };
  assert.equal(validateManifest(m).ok, false);
});

test('two routes may share one allow-list file and each path is checked on its own', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-pub-'));
  try {
    fs.writeFileSync(path.join(dir, 'public-fields.json'), '{"allow":["id"]}');
    const shared = validateManifest(manifestWith(route(), route({ path: '/store/other', handler: 'other' })));
    assert.equal(shared.ok, true);
    assert.deepEqual(checkPublicFieldFiles(shared.manifest, dir), []);
    const mixed = validateManifest(manifestWith(route(), route({ path: '/store/other', public_fields: 'missing.json' })));
    const problems = checkPublicFieldFiles(mixed.manifest, dir);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /\/routes\/1\/public_fields/);
    assert.match(problems[0], /missing\.json/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a directory or a symlink out of the plugin folder does not count as an allow-list file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-pub-'));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-out-'));
  try {
    fs.mkdirSync(path.join(dir, 'public-fields.json'));
    fs.writeFileSync(path.join(outside, 'x.json'), '{"allow":["id"]}');
    fs.symlinkSync(path.join(outside, 'x.json'), path.join(dir, 'link.json'));
    const m = validateManifest(manifestWith(route(), route({ path: '/store/l', public_fields: 'link.json' })));
    assert.equal(checkPublicFieldFiles(m.manifest, dir).length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});
```

### packages/runtime/test/http/route-publishable.test.mjs

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { defineRoute } from '../../src/http/route.mjs';

const handler = async () => ({ body: {} });
const base = { method: 'GET', path: '/store/things', stages: ['commerce'], handler };
const keep = (value) => value;

test('publishable is a fourth explicit policy form', () => {
  const route = defineRoute({ ...base, policy: { publishable: true }, publicFields: keep });
  assert.deepEqual(route.policy, { publishable: true });
  assert.equal(route.embed, false);
  assert.equal(route.publicFields, keep);
});

test('policy shapes that only look like publishable are refused', () => {
  const bad = [
    { publishable: false },
    { publishable: 'true' },
    { publishable: true, extra: 1 },
    { publishable: true, public: true },
    { publishable: true, permission: 'orders:read' },
  ];
  for (const policy of bad) assert.throws(() => defineRoute({ ...base, policy, publicFields: keep }), TypeError);
});

test('a publishable route needs a field filter, unless it is an embed route that returns bytes', () => {
  assert.throws(() => defineRoute({ ...base, policy: { publishable: true } }), /publicFields/);
  assert.throws(() => defineRoute({ ...base, policy: { publishable: true }, publicFields: 'id' }), /publicFields/);
  assert.equal(defineRoute({ ...base, policy: { publishable: true }, embed: true }).embed, true);
});

test('embed needs a publishable GET route', () => {
  assert.throws(() => defineRoute({ ...base, policy: { authenticated: true }, embed: true }), /embed/);
  assert.throws(
    () => defineRoute({ ...base, method: 'POST', policy: { publishable: true }, publicFields: keep, embed: true }),
    /embed/,
  );
  assert.throws(() => defineRoute({ ...base, policy: { publishable: true }, publicFields: keep, embed: 'yes' }), /embed/);
});

test('publishable with a raw body is refused', () => {
  assert.throws(
    () =>
      defineRoute({ ...base, method: 'POST', policy: { publishable: true }, publicFields: keep, bodyMode: 'raw' }),
    /raw/,
  );
});

test('publicFields on a route that is not publishable is refused', () => {
  assert.throws(() => defineRoute({ ...base, policy: { authenticated: true }, publicFields: keep }), /publicFields/);
});
```

### packages/runtime/test/http/origin.test.mjs

(New file. The gate plan owns the call site; the pure rule is drafted here because the same canonical form is used when keys are written.)

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { createOriginPolicy, isCanonicalOrigin } from '../../src/http/origin.mjs';

test('an empty list allows no browser origin', () => {
  const policy = createOriginPolicy([]);
  for (const origin of ['https://shop.example', 'null', '', undefined, null]) assert.equal(policy.allows(origin), false);
});

test('only an exact canonical match passes', () => {
  const policy = createOriginPolicy(['https://shop.example', 'http://localhost:3000']);
  assert.equal(policy.allows('https://shop.example'), true);
  assert.equal(policy.allows('http://localhost:3000'), true);
  for (const miss of [
    'https://shop.example/',
    'https://shop.example:443',
    'http://shop.example',
    'https://SHOP.example',
    'https://shop.example.evil.test',
    'https://evil.test',
    'https://shop.example@evil.test',
    'http://localhost',
    'null',
  ]) {
    assert.equal(policy.allows(miss), false, miss);
  }
});

test('the stored form must be canonical and wildcards are refused', () => {
  for (const good of ['https://a.example', 'http://localhost:8080', 'https://a-b.example:8443', 'https://xn--bcher-kva.example']) {
    assert.equal(isCanonicalOrigin(good), true, good);
  }
  for (const bad of [
    '*',
    'https://*.example',
    '*.example',
    'https://a.example/',
    'https://a.example/path',
    'https://a.example?x=1',
    'https://a.example:443',
    'http://a.example:80',
    'https://a.example:0',
    'https://a.example:65536',
    'HTTPS://a.example',
    'https://A.example',
    'ftp://a.example',
    'null',
    'https://',
    'https://a.example@b.example',
    'https://a b.example',
    'https://[::1]',
    ' https://a.example',
  ]) {
    assert.equal(isCanonicalOrigin(bad), false, bad);
  }
});

test('a list with a non-canonical entry is refused when the policy is built', () => {
  assert.throws(() => createOriginPolicy(['https://*.example']), TypeError);
  assert.throws(() => createOriginPolicy('https://a.example'), TypeError);
});
```

### packages/runtime/test/tenancy/store-resolve.test.mjs

```js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { hashToken } from '../../src/crypto/tokens.mjs';
import { prepareSystemStore } from '../../src/store/index.mjs';
import { newKey, resolveStore } from '../../src/tenancy/store-resolve.mjs';

async function open(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'store-resolve-'));
  const { store } = await prepareSystemStore({ dataDir: dir });
  t.after(async () => {
    await store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  for (const [tenant, name] of [['t1', 'One'], ['t2', 'Two']]) {
    await store.run('INSERT INTO tenants (id, name, status, created_at) VALUES (?, ?, ?, ?)', [tenant, name, 'active', '2026-01-01T00:00:00.000Z']);
  }
  const addStore = (id, tenant, status = 'active') =>
    store.run('INSERT INTO stores (id, tenant_id, name, status, created_at) VALUES (?, ?, ?, ?, ?)', [
      id,
      tenant,
      id,
      status,
      '2026-01-01T00:00:00.000Z',
    ]);
  await addStore('s1', 't1');
  await addStore('s2', 't2');
  await addStore('sx', 't1', 'suspended');
  const addKey = async ({ tenant, storeId, status = 'active', origins = [], routes = [] }) => {
    const { key, hash, prefix } = newKey();
    await store.run(
      'INSERT INTO publishable_keys (id, for_tenant, for_store, key_hash, key_prefix, allowed_origins, allowed_routes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [`k-${prefix}`, tenant, storeId, hash, prefix, JSON.stringify(origins), JSON.stringify(routes), status, '2026-01-01T00:00:00.000Z'],
    );
    return key;
  };
  const addHost = (host, tenant, storeId) =>
    store.run('INSERT INTO store_hosts (host, for_tenant, for_store, created_at) VALUES (?, ?, ?, ?)', [
      host,
      tenant,
      storeId,
      '2026-01-01T00:00:00.000Z',
    ]);
  return { store, addKey, addHost };
}

test('a generated key has the pk_ prefix, 32 random bytes and is stored only as a hash', () => {
  const { key, hash, prefix } = newKey();
  assert.match(key, /^pk_[A-Za-z0-9_-]{43}$/);
  assert.equal(hash, hashToken(key));
  assert.ok(key.startsWith(prefix));
  assert.notEqual(newKey().key, key);
});

test('the key resolves its own store and carries its origin and route lists', async (t) => {
  const { store, addKey } = await open(t);
  const key = await addKey({ tenant: 't1', storeId: 's1', origins: ['https://shop.example'], routes: ['catalog:list'] });
  const found = await resolveStore(store, { key, host: 'unrelated.example' });
  assert.equal(found.via, 'key');
  assert.deepEqual([found.tenant, found.store], ['t1', 's1']);
  assert.deepEqual(found.allowedOrigins, ['https://shop.example']);
  assert.deepEqual(found.allowedRoutes, ['catalog:list']);
  assert.equal(JSON.stringify(found).includes(key), false);
});

test('the key wins over a host that maps to another store', async (t) => {
  const { store, addKey, addHost } = await open(t);
  await addHost('two.example', 't2', 's2');
  const key = await addKey({ tenant: 't1', storeId: 's1' });
  const found = await resolveStore(store, { key, host: 'two.example' });
  assert.deepEqual([found.tenant, found.store, found.via], ['t1', 's1', 'key']);
});

test('without a key the host map decides, lower-cased', async (t) => {
  const { store, addHost } = await open(t);
  await addHost('two.example', 't2', 's2');
  const found = await resolveStore(store, { key: undefined, host: 'Two.Example' });
  assert.deepEqual([found.tenant, found.store, found.via], ['t2', 's2', 'host']);
  assert.equal(await resolveStore(store, { host: 'unknown.example' }), null);
});

test('a revoked key with a known host does not resolve and does not fall back to the host', async (t) => {
  const { store, addKey, addHost } = await open(t);
  await addHost('one.example', 't1', 's1');
  const key = await addKey({ tenant: 't1', storeId: 's1', status: 'revoked' });
  assert.equal(await resolveStore(store, { key, host: 'one.example' }), null);
});

test('an unknown, malformed or empty key never falls back to the host', async (t) => {
  const { store, addHost } = await open(t);
  await addHost('one.example', 't1', 's1');
  for (const key of [newKey().key, 'pk_short', 'not-a-key', '', ' ', 'pk_' + 'A'.repeat(200)]) {
    assert.equal(await resolveStore(store, { key, host: 'one.example' }), null, JSON.stringify(key));
  }
});

test('neither a key nor a host gives null', async (t) => {
  const { store } = await open(t);
  assert.equal(await resolveStore(store, {}), null);
  assert.equal(await resolveStore(store, { key: null, host: null }), null);
  assert.equal(await resolveStore(store, { host: '' }), null);
});

test('a suspended store does not resolve by key or by host', async (t) => {
  const { store, addKey, addHost } = await open(t);
  const key = await addKey({ tenant: 't1', storeId: 'sx' });
  await addHost('suspended.example', 't1', 'sx');
  assert.equal(await resolveStore(store, { key }), null);
  assert.equal(await resolveStore(store, { host: 'suspended.example' }), null);
});

test('a host with a slash, an at sign, a space or an oversize name is not looked up', async (t) => {
  const { store } = await open(t);
  for (const host of ['a/b', 'a@b', 'a b', 'x'.repeat(300)]) assert.equal(await resolveStore(store, { host }), null);
});
```

### packages/runtime/test/http/public-fields.test.mjs

```js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadPublicFields, parsePublicFields } from '../../src/http/public-fields.mjs';

const filterOf = (allow) => parsePublicFields(JSON.stringify({ allow }), 'test');

test('only named fields survive, at every depth', () => {
  const apply = filterOf(['id', 'price.amount', 'price.currency']);
  assert.deepEqual(apply({ id: 'p1', secret: 'x', price: { amount: 5, currency: 'INR', cost: 2 }, stray: [1] }), {
    id: 'p1',
    price: { amount: 5, currency: 'INR' },
  });
});

test('fields inside arrays are filtered element by element', () => {
  const apply = filterOf(['items[].id', 'items[].price.amount', 'total']);
  const body = {
    total: 9,
    internal: true,
    items: [
      { id: 'a', cost: 1, price: { amount: 3, tax: 1 } },
      { id: 'b', note: 'x', price: { amount: 6, tax: 2 } },
    ],
  };
  assert.deepEqual(apply(body), {
    total: 9,
    items: [
      { id: 'a', price: { amount: 3 } },
      { id: 'b', price: { amount: 6 } },
    ],
  });
});

test('a top-level array and nested arrays work', () => {
  assert.deepEqual(filterOf(['[].id', '[].tags[]'])([{ id: 1, x: 2, tags: ['a', 'b'] }, { id: 2, y: 3 }]), [
    { id: 1, tags: ['a', 'b'] },
    { id: 2 },
  ]);
  assert.deepEqual(filterOf(['a[].b[].c'])({ a: [{ b: [{ c: 1, d: 2 }, { d: 3 }] }] }), { a: [{ b: [{ c: 1 }, {}] }] });
});

test('naming an object or an array keeps its whole subtree', () => {
  const apply = filterOf(['meta', 'list']);
  assert.deepEqual(apply({ meta: { a: 1, b: { c: 2 } }, list: [{ x: 1 }], other: 1 }), {
    meta: { a: 1, b: { c: 2 } },
    list: [{ x: 1 }],
  });
});

test('a value of the wrong shape is dropped, not passed through', () => {
  const apply = filterOf(['items[].id', 'price.amount']);
  assert.deepEqual(apply({ items: { id: 'x' }, price: 'free' }), {});
  assert.deepEqual(apply({ items: ['a', null, { id: 1, z: 2 }] }), { items: [{ id: 1 }] });
});

test('the filter never returns the input object and does not touch it', () => {
  const apply = filterOf(['a']);
  const input = { a: { b: 1 }, c: 2 };
  const out = apply(input);
  assert.deepEqual(input, { a: { b: 1 }, c: 2 });
  assert.notEqual(out.a, input.a);
});

test('scalars and null pass through only when the root names nothing else', () => {
  const apply = filterOf(['id']);
  assert.equal(apply(null), null);
  assert.equal(apply('text'), undefined);
  assert.equal(apply(5), undefined);
});

test('prototype keys in the data are never copied', () => {
  const apply = filterOf(['a']);
  const hostile = JSON.parse('{"a":1,"__proto__":{"polluted":true},"constructor":{"x":1}}');
  const out = apply(hostile);
  assert.deepEqual(out, { a: 1 });
  assert.equal({}.polluted, undefined);
});

test('an allow-list that names no field is a load error', () => {
  for (const text of ['{"allow":[]}', '{}', '{"allow":"id"}', '[]', 'null', '{"allow":[""]}', 'not json']) {
    assert.throws(() => parsePublicFields(text, 'f.json'), /f\.json/, text);
  }
});

test('malformed or unsafe paths are load errors', () => {
  for (const bad of ['a..b', '.a', 'a.', 'a b', '1a', 'a[', 'a[]b', '__proto__', 'a.constructor', 'a.prototype', 'a[][]', '[]']) {
    assert.throws(() => filterOf([bad]), /f?/, bad);
  }
  assert.throws(() => filterOf(['a[]', 'a.b']), /conflict/);
  assert.throws(() => filterOf(['a', 'a']), /twice/);
  assert.throws(() => filterOf(Array.from({ length: 501 }, (_, i) => `f${i}`)), /500/);
});

test('loadPublicFields reads the file once, at load', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'public-fields-'));
  try {
    const file = path.join(dir, 'public-fields.json');
    fs.writeFileSync(file, '{"allow":["id"]}');
    const apply = loadPublicFields(file);
    fs.writeFileSync(file, '{"allow":["id","secret"]}');
    assert.deepEqual(apply({ id: 1, secret: 2 }), { id: 1 });
    assert.throws(() => loadPublicFields(path.join(dir, 'missing.json')), /missing\.json/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
```

Note on one test: `assert.throws(() => filterOf([bad]), /f?/, bad)` accepts any message; tighten to `Error` if the executor prefers. `[]` alone as a path is rejected on purpose (it would allow every element whole); a top-level array needs a field after it.

---

## B. Contract: schema, types, validator

### packages/contracts/schemas/plugin-manifest.schema.json (edits)

Route item: add three properties after `policy`, and point `policy` at the new def.

```json
"policy": { "$ref": "#/$defs/route_policy" },
"public_fields": { "$ref": "#/$defs/relative_path" },
"embed": { "type": "boolean" },
"rate_limit": { "type": "integer", "minimum": 1, "maximum": 10000 }
```

New def next to `policy` (leave `policy` untouched so `screens[].permission` keeps its form):

```json
"route_policy": {
  "type": "string",
  "pattern": "^(public|publishable|[a-z][a-z0-9-]{0,40}:[a-z][a-z0-9_-]{0,40})$"
}
```

### packages/contracts/types/manifest.d.ts (edit)

```ts
export interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  handler: string;
  /** `public`, `publishable` or `plugin:action`. */
  policy: string;
  /** Relative path of the JSON allow-list; required when policy is `publishable`. */
  public_fields?: string;
  /** Publishable GET routes only: resolved by host, with no Origin check. */
  embed?: boolean;
  /** Requests per minute per client; publishable routes only. */
  rate_limit?: number;
}
```

(Match the existing `Route` declaration's modifiers, `readonly` and quoting, when merging.)

### packages/contracts/src/manifest/validate.mjs (additions)

Add inside `crossChecks`, after the `duplicates(m.routes ...)` line:

```js
  (m.routes ?? []).forEach((route, i) => {
    const at = `/routes/${i}`;
    if (route.policy === 'publishable') {
      if (route.public_fields === undefined)
        add(`${at}/public_fields`, 'required', 'is required when the policy is publishable');
      if (route.embed === true && route.method !== 'GET')
        add(`${at}/embed`, 'embed_method', 'embed is only allowed on a GET route');
      return;
    }
    for (const field of ['public_fields', 'embed', 'rate_limit']) {
      if (route[field] !== undefined) add(`${at}/${field}`, 'publishable_only', 'is only allowed when the policy is publishable');
    }
  });
```

Add as a new export (imports `node:path` next to `node:fs`; the file already imports `fs`):

```js
// Folder-aware check kept apart from validateManifest, which reads no plugin code or files. Returns error strings that
// start with the field path. An allow-list must be a regular file inside the plugin folder; a link that leaves the folder
// does not count.
export function checkPublicFieldFiles(manifest, pluginDir) {
  const problems = [];
  const base = fs.realpathSync(pluginDir);
  (manifest.routes ?? []).forEach((route, i) => {
    if (route.policy !== 'publishable' || route.public_fields === undefined) return;
    const where = `/routes/${i}/public_fields`;
    try {
      const real = fs.realpathSync(path.join(base, route.public_fields));
      if (real !== base && !real.startsWith(base + path.sep)) {
        problems.push(`${where}: ${route.public_fields} leaves the plugin folder`);
      } else if (!fs.statSync(real).isFile()) {
        problems.push(`${where}: ${route.public_fields} is not a file`);
      }
    } catch {
      problems.push(`${where}: ${route.public_fields} does not exist in the plugin folder`);
    }
  });
  return problems;
}
```

---

## C. Route layer: the publishable policy form

### packages/runtime/src/http/route.mjs (replace `normalizePolicy`, extend `defineRoute`)

```js
function normalizePolicy(policy, id) {
  if (policy === undefined || policy === null) return null;
  const keys = typeof policy === 'object' && !Array.isArray(policy) ? Object.keys(policy) : [];
  if (keys.length === 1 && PERMISSION.test(policy.permission)) return Object.freeze({ permission: policy.permission });
  if (keys.length === 1 && policy.authenticated === true) return Object.freeze({ authenticated: true });
  if (keys.length === 1 && policy.publishable === true) return Object.freeze({ publishable: true });
  if (keys.length === 2 && policy.public === true && PUBLIC_REASON.test(policy.reason)) {
    return Object.freeze({ public: true, reason: policy.reason });
  }
  throw new TypeError(
    `${id}: policy must be { permission }, { authenticated: true }, { publishable: true } or { public: true, reason: 'setup|sign-in|health|webhook: text' }`,
  );
}
```

In `defineRoute`: add `embed` and `publicFields` to the destructured definition, then after the `bodyMode` validation and before the `params` loop:

```js
  const normalizedPolicy = normalizePolicy(policy, id);
  const publishable = normalizedPolicy?.publishable === true;
  if (embed !== undefined && typeof embed !== 'boolean') throw bad('embed must be a boolean');
  if (embed === true && !(publishable && method === 'GET')) throw bad('embed is only allowed on a publishable GET route');
  if (publicFields !== undefined && !publishable) throw bad('publicFields is only allowed on a publishable route');
  if (publishable) {
    if (bodyMode === 'raw') throw bad('a publishable route cannot use bodyMode raw');
    // An embed route returns bytes, so it has no JSON to filter. Every other publishable route filters its answer.
    if (publicFields === undefined ? embed !== true : typeof publicFields !== 'function')
      throw bad('a publishable route needs a publicFields filter function');
  }
```

and in the returned object replace `policy: normalizePolicy(policy, id),` with:

```js
    policy: normalizedPolicy,
    embed: embed === true,
    publicFields,
```

### packages/runtime/src/http/layer.mjs (listing only)

In `register`'s route listing (`policy: r.policy,` near line 145) add the flag only for publishable routes, so the existing listing assertions stay valid:

```js
      policy: r.policy,
      ...(r.policy?.publishable === true ? { embed: r.embed } : {}),
```

### packages/runtime/tools/check-routes.mjs (listing; the file is owned by the response-cache plan too, so merge both edits)

After the violation loop, print publishable routes so the route-policy stage names them:

```js
    const publishable = [];
    // inside the `for (const route of loaded.routes)` loop, after the policy check:
    if (route.policy?.publishable === true) publishable.push(`${route.id}${route.embed ? ' (embed)' : ''}`);
```

and extend the final `console.log` block:

```js
  for (const line of publishableRoutes) console.log(`publishable: ${line}`);
```

(`publishableRoutes` is a module-level array that `checkRoutes` fills and returns beside `violations` and `routeCount`; keep the existing return shape and add the field.)

---

## D. Origin rule

### packages/runtime/src/http/origin.mjs

```js
// Origin matching for browser requests: an exact string match against a canonical list, and nothing else.
// An empty list allows no browser origin. There are no wildcards, no suffix rules and no normalisation of the request value.
const ORIGIN = /^(https?):\/\/([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*)(?::([0-9]{1,5}))?$/;
const DEFAULT_PORT = { http: '80', https: '443' };

/** True for the exact form a browser sends: lower-case scheme and host, no path, no userinfo, no default port. */
export function isCanonicalOrigin(value) {
  if (typeof value !== 'string' || value.length > 255) return false;
  const match = ORIGIN.exec(value);
  if (match === null) return false;
  const [, scheme, , port] = match;
  if (port === undefined) return true;
  const number = Number(port);
  if (String(number) !== port || number < 1 || number > 65535) return false;
  return port !== DEFAULT_PORT[scheme];
}

export function createOriginPolicy(allowed) {
  if (!Array.isArray(allowed)) throw new TypeError('allowed origins must be a list');
  for (const entry of allowed) {
    if (!isCanonicalOrigin(entry)) throw new TypeError('an allowed origin must be a canonical scheme://host[:port] value');
  }
  const set = new Set(allowed);
  return Object.freeze({
    size: set.size,
    allows: (origin) => typeof origin === 'string' && set.has(origin),
  });
}
```

---

## E. Migration

### packages/runtime/migrations/core/0120_publishable_keys.sql

```sql
-- Publishable keys and store hosts. Both are read before any scope exists, so they carry for_tenant and for_store rather
-- than tenant_id and store_id and stay instance-level. A key is stored only as a tagged hash.
CREATE TABLE publishable_keys (
  id TEXT PRIMARY KEY,
  for_tenant TEXT NOT NULL,
  for_store TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  allowed_origins TEXT NOT NULL DEFAULT '[]',
  allowed_routes TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT,
  UNIQUE (key_hash),
  CHECK (status IN ('active', 'revoked')),
  FOREIGN KEY (for_tenant) REFERENCES tenants (id)
);

CREATE INDEX publishable_keys_store ON publishable_keys (for_tenant, for_store, status);

CREATE TABLE store_hosts (
  host TEXT PRIMARY KEY,
  for_tenant TEXT NOT NULL,
  for_store TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK (host = lower(host)),
  FOREIGN KEY (for_tenant) REFERENCES tenants (id)
);

CREATE INDEX store_hosts_store ON store_hosts (for_tenant, for_store);
```

Add to `packages/runtime/tools/scope-tables.json` under `instance` (reason text needs 10 or more characters):

```json
{ "table": "publishable_keys", "reason": "looked up by key hash before a store scope exists" },
{ "table": "store_hosts", "reason": "looked up by request host before a store scope exists" }
```

---

## F. Store resolution

### packages/runtime/src/tenancy/store-resolve.mjs

```js
// Store resolution for public requests: the publishable key first, the request host only when no key was sent.
// A key that is sent but unknown, revoked or malformed never falls back to the host, so a bad key cannot pick a store.
import { hashToken, randomToken, tokenMatches } from '../crypto/tokens.mjs';

const KEY = /^pk_[A-Za-z0-9_-]{43}$/;
const HOST = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$/;
const LIST_LIMIT = 200;

/** A new key: shown once, stored as `hash`. 32 random bytes in base64url make 43 characters. */
export function newKey() {
  const key = `pk_${randomToken(32)}`;
  return { key, hash: hashToken(key), prefix: key.slice(0, 11) };
}

function parseList(text) {
  try {
    const value = JSON.parse(text);
    if (Array.isArray(value) && value.length <= LIST_LIMIT && value.every((item) => typeof item === 'string')) return value;
  } catch {
    // a damaged list is treated as empty, which allows nothing
  }
  return [];
}

export function normalizeHost(host) {
  if (typeof host !== 'string') return null;
  const lower = host.trim().toLowerCase();
  return lower.length > 0 && lower.length <= 255 && HOST.test(lower) ? lower : null;
}

async function byKey(store, key) {
  if (typeof key !== 'string' || !KEY.test(key)) return null;
  const hash = hashToken(key);
  const row = await store.get(
    `SELECT k.id, k.for_tenant, k.for_store, k.key_hash, k.allowed_origins, k.allowed_routes
       FROM publishable_keys k
       JOIN stores s ON s.id = k.for_store AND s.tenant_id = k.for_tenant AND s.status = 'active'
       JOIN tenants t ON t.id = k.for_tenant AND t.status = 'active'
      WHERE k.key_hash = ? AND k.status = 'active' AND k.revoked_at IS NULL`,
    [hash],
  );
  // The lookup is by hash; the constant-time comparison confirms it so a row is never trusted on the index alone.
  if (row === null || !tokenMatches(key, row.key_hash)) return null;
  return {
    via: 'key',
    tenant: row.for_tenant,
    store: row.for_store,
    keyId: row.id,
    allowedOrigins: parseList(row.allowed_origins),
    allowedRoutes: parseList(row.allowed_routes),
  };
}

async function byHost(store, host) {
  const name = normalizeHost(host);
  if (name === null) return null;
  const row = await store.get(
    `SELECT h.for_tenant, h.for_store
       FROM store_hosts h
       JOIN stores s ON s.id = h.for_store AND s.tenant_id = h.for_tenant AND s.status = 'active'
       JOIN tenants t ON t.id = h.for_tenant AND t.status = 'active'
      WHERE h.host = ?`,
    [name],
  );
  return row === null ? null : { via: 'host', tenant: row.for_tenant, store: row.for_store };
}

/**
 * @param {{ get(sql: string, params: unknown[]): Promise<Record<string, any> | null> }} store
 * @param {{ key?: string | null, host?: string | null }} input
 * @returns {Promise<{ via: 'key' | 'host', tenant: string, store: string, keyId?: string, allowedOrigins?: string[], allowedRoutes?: string[] } | null>}
 */
export async function resolveStore(store, { key, host } = {}) {
  // "Sent" means present at all, including an empty value.
  if (key !== undefined && key !== null) return byKey(store, key);
  return byHost(store, host);
}
```

Caller contract: the gate plan reads the key from its header, strips nothing, and never logs it. `via: 'host'` results carry no origin list; the gate allows host resolution only on `embed` routes.

---

## G. Response field filter

### packages/runtime/src/http/public-fields.mjs

```js
// Response allow-list: a JSON file { "allow": [paths] } cuts a handler's JSON answer down to the named fields.
// A path is dotted names; `[]` after a name means each element of that array, and a path may start with `[]` for a
// top-level array. Naming an object or an array keeps its whole subtree. Anything not named is removed.
import fs from 'node:fs';

const NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_PATHS = 500;

function fail(label, why) {
  return Object.assign(new Error(`${label}: ${why}`), { code: 'manifest_invalid' });
}

const node = () => ({ all: false, children: new Map(), each: null });

function insert(root, path, label) {
  if (typeof path !== 'string' || path === '') throw fail(label, 'every allow-list entry must be a non-empty path');
  const segments = path.split('.');
  let at = root;
  segments.forEach((segment, index) => {
    const last = index === segments.length - 1;
    let name = segment;
    let each = 0;
    while (name.endsWith('[]')) {
      name = name.slice(0, -2);
      each += 1;
    }
    if (each > 1) throw fail(label, `"${path}": nested [] without a field in between is not supported`);
    if (name === '' && !(index === 0 && each === 1)) throw fail(label, `"${path}" is not a valid path`);
    if (name !== '') {
      if (!NAME.test(name) || UNSAFE.has(name)) throw fail(label, `"${path}" has an invalid name`);
      if (at.each !== null) throw fail(label, `"${path}" conflicts with an array entry on the same field`);
      if (!at.children.has(name)) at.children.set(name, node());
      at = at.children.get(name);
    }
    if (each === 1) {
      if (at.children.size > 0 || at.all) throw fail(label, `"${path}" conflicts with an entry on the same field`);
      at.each ??= node();
      at = at.each;
    }
    if (last) {
      if (at === root) throw fail(label, `"${path}" would allow everything; name a field after []`);
      if (at.all) throw fail(label, `"${path}" is listed twice`);
      if (at.children.size > 0 || at.each !== null) throw fail(label, `"${path}" overlaps a longer entry`);
      at.all = true;
    }
  });
}

function copy(value) {
  return structuredClone(value);
}

function cut(value, at) {
  if (at.all) return copy(value);
  if (Array.isArray(value)) {
    if (at.each === null) return undefined;
    const out = [];
    for (const item of value) {
      const kept = cut(item, at.each);
      // Scalars and nulls inside an array that names fields are dropped, never passed through.
      if (kept !== undefined) out.push(kept);
    }
    return out;
  }
  if (value !== null && typeof value === 'object') {
    if (at.children.size === 0) return undefined;
    const out = {};
    for (const [name, child] of at.children) {
      if (!Object.hasOwn(value, name)) continue;
      const kept = cut(value[name], child);
      if (kept !== undefined) out[name] = kept;
    }
    return out;
  }
  return undefined;
}

export function parsePublicFields(text, label = 'public fields') {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw fail(label, 'is not valid JSON');
  }
  const allow = parsed !== null && typeof parsed === 'object' ? parsed.allow : undefined;
  if (!Array.isArray(allow) || allow.length === 0) throw fail(label, 'must be { "allow": [paths] } and name at least one field');
  if (allow.length > MAX_PATHS) throw fail(label, `names more than ${MAX_PATHS} fields`);
  const root = node();
  for (const path of allow) insert(root, path, label);
  return (value) => {
    if (value === null) return null;
    return cut(value, root);
  };
}

/** Reads the file once. The returned function is pure and never touches the file again. */
export function loadPublicFields(filePath) {
  let text;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch {
    throw fail(filePath, 'cannot be read');
  }
  return parsePublicFields(text, filePath);
}

/** Applies a filter to a handler result of the layer's shape { status, headers, body }; only body is cut. */
export function filterResult(result, apply) {
  if (result === null || result === undefined || result.body === undefined) return result;
  return { ...result, body: apply(result.body) };
}
```

Behaviors to double check when running: a test case in section A expects `{ a: [{ b: [{ c: 1 }, {}] }] }` for the nested-array input; an element object that keeps no field becomes `{}` (kept), while a scalar element is dropped. `'a[][]'` and `'[]'` are rejected by the parser above (`each > 1` and the `at === root` check).

---

## H. Docs section (prose for `docs/api.md`, "Publishable Routes")

Cover: the `publishable` policy value; `public_fields` path and the allow-list format (`{ "allow": ["id", "items[].price.amount"] }`, whole subtree when an object is named, empty list refused); `embed` (GET only, resolved by host, no Origin check; the RFC records the choice for owner review); `rate_limit` (per minute). Active voice, no em dashes, Title Case headings.

## Not verified / assumed

- Nothing ran. Only `node --check` on scratch copies is possible for this draft; tests are unrun.
- ASSUMED `store.get(sql, params)` exists on the system store with `null` for no row (seen in `src/rbac/api-keys.mjs:99` and `src/idempotency/inbound.mjs:25`) and `store.run(sql, params)` for inserts in tests (seen as `tx.run`; the plain store's `run` was not read). If `run` exists only on `tx`, wrap the test inserts in `store.transaction((tx) => ...)`.
- ASSUMED `prepareSystemStore({ dataDir })` applies every `migrations/core/*.sql`, including the new file (used as in `test/idempotency/helpers.mjs:11`).
- ASSUMED SQLite and PostgreSQL both accept `lower()` in a `CHECK`, `JOIN ... AND` conditions and `DEFAULT '[]'` as written. Run `npm run test:conformance-pg` or mark the Postgres stage NOT RUN.
- ASSUMED the `tenants` row needs only `id, name, status, created_at` (from `0070_tenancy.sql`) and `stores` needs `id, tenant_id, name, status, created_at`.
- `key_prefix` takes the first 11 characters (`pk_` plus 8). Eight characters of a 256-bit key is not secret-bearing, but if the owner wants no key material at rest beyond the hash, drop the prefix column.
- The `route_policy` def and `Route` type edits were written against the quoted schema and `types/manifest.d.ts:52-55`; the exact `Route` interface text (readonly, quoting) was not copied.
- `structuredClone` copies subtrees; for very large responses the executor may prefer a manual copy. Not measured.
- The `filterResult` helper is not wired anywhere in this plan; the gate plan decides where the answer is cut (before the response cache stores it, per the cache plan).
- `check-routes.mjs` listing: only a sketch of the added lines. The file also changes in the response-cache plan; merge by hand.
