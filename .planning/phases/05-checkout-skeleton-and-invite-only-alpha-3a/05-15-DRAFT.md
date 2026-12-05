# 05-15 DRAFT: streaming body reader, raster sniff, upload and serve logic, local-disk provider

> **Superseded in part.** Where this draft differs from owner decisions D-34 (a storage scan profile for the file plugin) and D-37 (a non-raster upload fails with `bad_input` and `details.reason` set to `unsupported_media_type`; the closed error-code list is unchanged), the plan text and the decisions win. Do not copy the `unsupported_media_type` code constant or the assumed alternative to the scan profile.

STATUS: DRAFT CODE, UNTESTED. Nothing here was run. Follow test-first order and run the real suites. Prose outside code fences may mention plan ids; code fences must not.

Monorepo root: `/home/mrjarvis698/Projects/stallforge/stallforge-monorepo` (branch `active-dev`). Style: runtime `.mjs` (single quotes, semicolons, 120 columns), plugin `.ts` with erasable syntax only (`tsconfig.json` of `plugins/database-postgres` has `erasableSyntaxOnly`, `allowImportingTsExtensions`).

## Findings that change the plan (read first)

BLOCKERS for task 1 (the file-local plugin):

1. The plugin scanner forbids `node:fs`, `node:crypto` and `node:fs/promises` in a plugin (`packages/plugin-sdk/src/scan.mjs:25-31, 59`; allowed built-ins are buffer, util, events, path, url, assert, string_decoder). The only widening is the `database-driver` profile (`scan.mjs:57`), applied by the loader only to `type: 'database'` image plugins (`packages/runtime/src/loader/boot.mjs:164`). The plan says to use the capability "the manifest schema names for local file access"; the schema has no such capability (enum at `plugin-manifest.schema.json:46-57`). So per the plan's own text the executor must stop and report. The owner decides: a new scan profile (for example `file-driver` allowing `fs`, `fs/promises`, `crypto`) applied to bundled `type: 'file-storage'` image plugins, or a capability. `plugins/file-local/src/*.ts` below is written as if a profile exists; the scanner change is not drafted.
2. `plugins/catalog`, `plugins/payment-manual` and the file-storage slot suite named in the plan's `read_first` do not exist at HEAD (only `plugins/database-postgres` does). The layout is copied from `database-postgres` instead (`plugin.json`, `src/index.ts` exporting `handlers` and a default `{ activate, dispose }`, handlers called as `(input, ctx)`).
3. The streaming handlers (`beginUpload`, `writeChunk`, `commitUpload`, `abortUpload`, `readChunk`) are not in `packages/contracts/slot-shapes/file-storage.json` at HEAD (contract version `0.2.0`, handlers put, get, delete, list). They arrive with the contract plan; the shapes used below are the ones that plan's RFC text states (`05-01-PLAN.md:114`): `beginUpload { path_hint?, content_type? } -> { upload_id }`, `writeChunk { upload_id, offset, content_base64 } -> { received }`, `commitUpload { upload_id, expected_size? } -> { path, size, etag }`, `abortUpload { upload_id } -> { aborted }`, `readChunk { path, offset, length } -> { content_base64, size, etag, content_type }`. There is no `eof` field (the plan text says `eof`); the end of file is `offset + length >= size`.
4. SDK message size: the plan and the contract say "at most the SDK message size" but `plugin-sdk/src/limits.mjs` and `plain.mjs` define no byte limit (only depth 32). The draft fixes 256 KiB raw (about 342 KiB of base64) as one constant and the executor must reconcile it with whatever the contract plan states.

Runtime changes the plan did not list:

5. `packages/runtime/src/http/layer.mjs` must change in two places (stream mode skips `readBody`; stream responses). It is only in `read_first`, not `files_modified`. At HEAD `buildResponse` can send only `text` or JSON `body` (`layer.mjs:67-91`) and it strips `content-length` (`layer.mjs:16-18`) and strips `cache-control` unless the route is `public` (`layer.mjs:71`). Patches are below.
6. The real route option for the byte limit is `maxBodyBytes`, not `maxBytes` (`route.mjs:48`). The draft uses `maxBodyBytes`.
7. Error code for a refused type: the plan says 415, but the closed list (`packages/contracts/error-codes.json`) has no 415 code, and `HttpError` throws a `TypeError` for an unlisted code (`http/errors.mjs:9-12`). The draft uses `unsupported_media_type` in one constant. It needs a listed code with status 415 (contracts change through the RFC process) or the executor switches the constant and the tests to `bad_input`. Owner decision.
8. A stream route with an idempotency key would hash an undefined body (`layer.mjs:277`), so two different files under one key would replay the first answer. The draft requires `idempotency: 'none'` for stream routes.
9. The dispatch helper the plan names (`packages/runtime/src/host/dispatch.mjs`) and `packages/runtime/src/http/publishable.mjs` do not exist at HEAD (the second arrives with the public API plans). `upload.mjs` and `serve.mjs` therefore take a `storage` object with `call(handler, input)` instead of importing a dispatcher. The wiring is ASSUMED.
10. `files` table: if boot does not call `apply_scope_policies()` for tables added after the first Postgres policy file, a policy file with that call is needed (`migrations/postgres/0070_scope_policies.sql:51` shows the call; the later tables' handling was not traced).

Smaller deviations from the plan text, each chosen on purpose:

| Plan text | Draft | Reason |
|---|---|---|
| out-of-order offset fails `conflict` | fails `bad_input` | the contract RFC text says `bad_input` |
| over `max_bytes` fails `bad_input` | fails `payload_too_large` | listed code, matches the commit handler's declared error |
| path `<hash2>/<random id>` | `<hash2>/<sha256 hex>-<random id>` | the digest travels in the name, so `etag` after a restart equals the digest of the bytes sent |
| `readChunk` returns `eof` | no `eof` | not in the contract shape |
| client body size from `media.max_bytes` per request | route ceiling plus a second per-request check in `uploadStream` | `maxBodyBytes` is fixed when the route is defined |

## Behaviors the tests pin

- Stream reader: chunks at most 256 KiB whatever size the source delivers; a running byte count; failure with `payload_too_large` the moment the count passes the limit, with no byte over the limit delivered and the source cancelled; a declared length over the limit fails before any read; read-ahead of at most two chunks under a slow consumer; abort or client disconnect throws an `AbortError` and cancels; early exit by the consumer cancels; `readBody` untouched.
- Sniff: four raster signatures; SVG, HTML, XML and short input return `null`; no header is read.
- Upload: type decided from the first bytes (collected across tiny chunks); refused before any storage call; stored type is the sniffed one; response has only `id`, `content_type`, `size`; SVG only with both settings; no chunk over 256 KiB reaches the provider for a 20 MiB upload; abort on every failure; delete of the stored file when the row cannot be written.
- Serve: same 404 for malformed, unknown and foreign ids; headers from the stored row; only the stored reference reaches the provider; a cancelled download stops reading.
- Provider: temp file then atomic rename, ordered offsets, size limit with temp cleanup, key and symlink attacks refused.

---

## A. Failing tests first

### packages/runtime/test/http/stream-body.test.mjs

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { streamBody } from '../../src/http/body.mjs';

const KIB = 1024;
const sourceOf = (chunks, stats = {}) => {
  let i = 0;
  stats.pulled = 0;
  stats.cancelled = false;
  return new ReadableStream(
    {
      pull(controller) {
        if (i >= chunks.length) return controller.close();
        stats.pulled += 1;
        controller.enqueue(chunks[i++]);
      },
      cancel() {
        stats.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
};
const requestOf = (stream, headers = {}) =>
  new Request('http://localhost/up', { method: 'POST', body: stream, duplex: 'half', headers });
const drain = async (iterable) => {
  const sizes = [];
  for await (const chunk of iterable) sizes.push(chunk.byteLength);
  return sizes;
};

test('chunks are at most 256 KiB whatever size the source delivers, and add up to the body', async () => {
  const sizes = await drain(streamBody(requestOf(sourceOf([new Uint8Array(1024 * KIB)])), { maxBytes: 4096 * KIB }));
  assert.ok(sizes.every((n) => n <= 256 * KIB));
  assert.equal(
    sizes.reduce((a, b) => a + b, 0),
    1024 * KIB,
  );
  assert.equal(sizes.length, 4);
});

test('an empty body yields nothing', async () => {
  assert.deepEqual(await drain(streamBody(new Request('http://localhost/up', { method: 'POST' }), { maxBytes: 10 })), []);
});

test('the count stops reading the moment it passes the limit and no byte over the limit is delivered', async () => {
  const stats = {};
  const chunks = Array.from({ length: 50 }, () => new Uint8Array(64 * KIB));
  const seen = [];
  await assert.rejects(
    async () => {
      for await (const chunk of streamBody(requestOf(sourceOf(chunks, stats)), { maxBytes: 200_000 })) {
        seen.push(chunk.byteLength);
      }
    },
    (error) => error.code === 'payload_too_large' && error.status === 413,
  );
  assert.ok(seen.reduce((a, b) => a + b, 0) <= 200_000);
  assert.ok(stats.pulled <= 4, `pulled ${stats.pulled} chunks`);
  assert.equal(stats.cancelled, true);
});

test('a declared length over the limit fails before any read', async () => {
  const stats = {};
  await assert.rejects(
    () => drain(streamBody(requestOf(sourceOf([new Uint8Array(10)], stats), { 'content-length': '500' }), { maxBytes: 100 })),
    { code: 'payload_too_large' },
  );
  assert.equal(stats.pulled, 0);
});

test('a malformed declared length is bad_input', async () => {
  await assert.rejects(
    () => drain(streamBody(requestOf(sourceOf([]), { 'content-length': '12abc' }), { maxBytes: 100 })),
    { code: 'bad_input' },
  );
});

test('read-ahead stays within two chunks under a slow consumer', async () => {
  const stats = {};
  const chunks = Array.from({ length: 20 }, () => new Uint8Array(64 * KIB));
  let consumed = 0;
  for await (const _chunk of streamBody(requestOf(sourceOf(chunks, stats)), { maxBytes: 64 * KIB * 40 })) {
    await new Promise((resolve) => setTimeout(resolve, 5));
    consumed += 1;
    assert.ok(stats.pulled - consumed <= 2, `pulled ${stats.pulled} while consumed ${consumed}`);
  }
  assert.equal(consumed, 20);
});

test('an abort mid-stream throws an AbortError and cancels the source', async () => {
  const stats = {};
  const controller = new AbortController();
  const chunks = Array.from({ length: 10 }, () => new Uint8Array(64 * KIB));
  let got = 0;
  await assert.rejects(
    async () => {
      for await (const _chunk of streamBody(requestOf(sourceOf(chunks, stats)), {
        maxBytes: 10 * 1024 * KIB,
        signal: controller.signal,
      })) {
        got += 1;
        if (got === 2) controller.abort();
      }
    },
    (error) => error.name === 'AbortError',
  );
  assert.equal(stats.cancelled, true);
});

test('an already aborted signal throws before reading', async () => {
  const stats = {};
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => drain(streamBody(requestOf(sourceOf([new Uint8Array(1)], stats)), { maxBytes: 10, signal: controller.signal })),
    (error) => error.name === 'AbortError',
  );
  assert.equal(stats.pulled, 0);
});

test('a consumer that stops early cancels the source', async () => {
  const stats = {};
  const chunks = Array.from({ length: 10 }, () => new Uint8Array(64 * KIB));
  for await (const _chunk of streamBody(requestOf(sourceOf(chunks, stats)), { maxBytes: 10 * 1024 * KIB })) break;
  assert.equal(stats.cancelled, true);
});

test('a source that errors mid-stream surfaces as an AbortError', async () => {
  const broken = new ReadableStream({
    pull(controller) {
      controller.error(new Error('socket reset'));
    },
  });
  await assert.rejects(() => drain(streamBody(requestOf(broken), { maxBytes: 100 })), (error) => error.name === 'AbortError');
});

test('maxBytes must be a positive integer', async () => {
  await assert.rejects(() => drain(streamBody(requestOf(sourceOf([])), {})), TypeError);
  await assert.rejects(() => drain(streamBody(requestOf(sourceOf([])), { maxBytes: 0 })), TypeError);
});
```

Add to `packages/runtime/test/http/body-modes.test.mjs` (or a new `route-stream.test.mjs`) the route rules and the layer proof:

```js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { defineRoute, STAGES } from '../../src/http/route.mjs';
import { call, makeLayer } from './helpers.mjs';

const streamRoute = {
  method: 'POST',
  path: '/t/stream',
  stages: STAGES,
  policy: { public: true, reason: 'webhook: test route for the stream body mode' },
  bodyMode: 'stream',
  maxBodyBytes: 1_000_000,
  idempotency: 'none',
};

test('a stream route needs an integer maxBodyBytes, idempotency none, a mutating method and no body schema', () => {
  const handler = async () => ({ body: {} });
  assert.equal(defineRoute({ ...streamRoute, handler }).bodyMode, 'stream');
  for (const bad of [
    { maxBodyBytes: undefined },
    { maxBodyBytes: 0 },
    { maxBodyBytes: 1.5 },
    { idempotency: undefined },
    { idempotency: 'required' },
    { idempotency: 'optional' },
    { method: 'GET', idempotency: undefined },
    { schema: { body: { type: 'object', additionalProperties: false, properties: {} } } },
  ]) {
    assert.throws(() => defineRoute({ ...streamRoute, handler, ...bad }), TypeError, JSON.stringify(bad));
  }
});

test('the layer hands a stream route a bounded iterator and never buffers the body', async () => {
  const { layer } = makeLayer([
    defineRoute({
      ...streamRoute,
      handler: async (ctx) => {
        const sizes = [];
        let sum = crypto.createHash('sha256');
        for await (const chunk of ctx.bodyStream) {
          sizes.push(chunk.byteLength);
          sum.update(chunk);
        }
        return { body: { max: Math.max(...sizes), sha: sum.digest('hex'), rawBody: ctx.rawBody } };
      },
    }),
  ]);
  const bytes = crypto.randomBytes(700_000);
  const res = await call(layer, 'POST', '/t/stream', { rawBody: bytes, duplex: true });
  assert.equal(res.status, 200);
  assert.ok(res.json.max <= 262_144);
  assert.equal(res.json.sha, crypto.createHash('sha256').update(bytes).digest('hex'));
  assert.equal(res.json.rawBody, null);
});

test('a stream route over its limit answers 413 and an ordinary route is unchanged', async () => {
  const { layer } = makeLayer([
    defineRoute({
      ...streamRoute,
      maxBodyBytes: 1000,
      handler: async (ctx) => {
        for await (const _chunk of ctx.bodyStream);
        return { body: {} };
      },
    }),
  ]);
  const res = await call(layer, 'POST', '/t/stream', { rawBody: crypto.randomBytes(5000), duplex: true });
  assert.equal(res.status, 413);
});

test('a stream result is sent as a streamed body with its length and type, and cache-control kept on a public route', async () => {
  const { layer } = makeLayer([
    defineRoute({
      method: 'GET',
      path: '/t/file',
      stages: STAGES,
      policy: { public: true, reason: 'health: stream result proof for the layer' },
      handler: async () => ({
        headers: { 'content-type': 'image/png', 'content-length': '6', 'cache-control': 'public, max-age=60' },
        stream: new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])]).stream(),
      }),
    }),
  ]);
  const res = await layer.fetch(new Request('http://localhost/t/file'));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('cache-control'), 'public, max-age=60');
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), new Uint8Array([1, 2, 3, 4, 5, 6]));
});
```

Note: the third layer test needs the final `ctx.rawBody` for stream routes to be `null` (the layer builds `rawBody` only for `raw` mode, so this holds). The route used in the last test is `GET` with policy `public` and reason prefix `health`, which exempts it from the public limiter; the executor can use any allowed reason.

### packages/runtime/test/media/sniff.test.mjs

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { looksLikeSvg, sniffRaster } from '../../src/media/sniff.mjs';

const bytes = (...parts) => Uint8Array.from(Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p)))));
const pad = (head, n = 32) => bytes(head, new Uint8Array(Math.max(0, n - head.length)));

test('the four raster signatures are recognised', () => {
  assert.equal(sniffRaster(pad([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(sniffRaster(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  assert.equal(sniffRaster(pad('GIF87a')), 'image/gif');
  assert.equal(sniffRaster(pad('GIF89a')), 'image/gif');
  assert.equal(sniffRaster(bytes('RIFF', [1, 2, 3, 4], 'WEBPVP8 ', new Uint8Array(8))), 'image/webp');
});

test('near misses are null', () => {
  assert.equal(sniffRaster(pad([0xff, 0xd8, 0x00])), null);
  assert.equal(sniffRaster(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0b])), null);
  assert.equal(sniffRaster(pad('GIF88a')), null);
  assert.equal(sniffRaster(bytes('RIFF', [1, 2, 3, 4], 'WAVEfmt ', new Uint8Array(8))), null);
  assert.equal(sniffRaster(bytes('RIFF', [1, 2, 3, 4], 'WEBX', new Uint8Array(8))), null);
});

test('SVG, HTML and XML starts are null, with or without whitespace, a byte order mark or upper case', () => {
  for (const text of [
    '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    '  \n\t<svg></svg>',
    '\ufeff<svg></svg>',
    '<?xml version="1.0"?><svg></svg>',
    '<!DOCTYPE html><html></html>',
    '<!doctype svg PUBLIC "x">',
    '<html><script>alert(1)</script></html>',
    '<HTML>',
    '<SVG onload=alert(1)>',
  ]) {
    assert.equal(sniffRaster(Buffer.from(text.padEnd(40, ' '), 'utf8')), null, text);
  }
});

test('under 12 bytes is null even with a valid signature, and so are empty and non-byte inputs', () => {
  assert.equal(sniffRaster(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])), null);
  assert.equal(sniffRaster(new Uint8Array(0)), null);
  assert.equal(sniffRaster(Uint8Array.from(Buffer.from('GIF89a'))), null);
  for (const bad of [null, undefined, 'GIF89a......', 5, {}]) assert.equal(sniffRaster(bad), null);
});

test('the function takes bytes only, so a client header cannot reach it', () => {
  assert.equal(sniffRaster.length, 1);
});

test('looksLikeSvg finds an svg root after a prolog, a comment or whitespace, and nothing else', () => {
  assert.equal(looksLikeSvg(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), true);
  assert.equal(looksLikeSvg(Buffer.from('<?xml version="1.0"?>\n<!-- c -->\n<svg/>')), true);
  assert.equal(looksLikeSvg(Buffer.from('<html><svg/></html>')), false);
  assert.equal(looksLikeSvg(Buffer.from('plain text <svg>')), false);
  assert.equal(looksLikeSvg(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), false);
});
```

### packages/runtime/test/media/upload.test.mjs

```js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { UNSUPPORTED_TYPE, uploadStream } from '../../src/media/upload.mjs';

const KIB = 1024;
const MIB = 1024 * KIB;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const policy = (extra = {}) => ({
  allowedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  allowSvg: false,
  maxBytes: 50 * MIB,
  ...extra,
});

function fakeStorage({ delay = 0, receivedOf = (offset, length) => offset + length, failOn = null } = {}) {
  const calls = [];
  const sizes = [];
  let received = 0;
  const hash = crypto.createHash('sha256');
  return {
    calls,
    sizes,
    hash: () => hash.copy().digest('hex'),
    async call(handler, input) {
      calls.push(handler);
      if (failOn === handler) throw Object.assign(new Error('provider down'), { code: 'unavailable' });
      if (handler === 'beginUpload') return { upload_id: 'u1' };
      if (handler === 'writeChunk') {
        const bytes = Buffer.from(input.content_base64, 'base64');
        sizes.push(bytes.length);
        if (delay) await new Promise((r) => setTimeout(r, delay));
        hash.update(bytes);
        assert.equal(input.offset, received, 'offsets arrive in order');
        received += bytes.length;
        return { received: receivedOf(input.offset, bytes.length) };
      }
      if (handler === 'commitUpload') return { path: 'ab/ref', size: received, etag: 'e' };
      if (handler === 'abortUpload') return { aborted: true };
      if (handler === 'delete') return { deleted: true };
      throw new Error(`unexpected ${handler}`);
    },
  };
}
const asyncChunks = async function* (list) {
  for (const item of list) yield item;
};
const run = (storage, chunks, extra = {}) => {
  const rows = [];
  return uploadStream({
    chunks: asyncChunks(chunks),
    storage,
    policy: policy(extra.policy),
    newId: () => 'file-1',
    record: async (row) => rows.push(row),
    ...extra.deps,
  }).then((result) => ({ result, rows }));
};

test('a PNG is accepted, stored as image/png whatever the client said, and the answer holds three fields', async () => {
  const storage = fakeStorage();
  const body = Buffer.concat([PNG, Buffer.alloc(100, 7)]);
  const { result, rows } = await run(storage, [body]);
  assert.deepEqual(result, { id: 'file-1', content_type: 'image/png', size: body.length });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].content_type, 'image/png');
  assert.equal(rows[0].size, body.length);
  assert.equal(rows[0].sha256, crypto.createHash('sha256').update(body).digest('hex'));
  assert.equal(rows[0].storage_ref, 'ab/ref');
  assert.deepEqual(storage.calls, ['beginUpload', 'writeChunk', 'commitUpload']);
});

test('the type is decided across tiny chunks', async () => {
  const storage = fakeStorage();
  const body = Buffer.concat([PNG, Buffer.alloc(50)]);
  const tiny = Array.from({ length: body.length }, (_, i) => body.subarray(i, i + 1));
  const { result } = await run(storage, tiny);
  assert.equal(result.content_type, 'image/png');
  assert.equal(result.size, body.length);
});

test('HTML sent as if it were an image is refused with no storage call at all', async () => {
  const storage = fakeStorage();
  await assert.rejects(() => run(storage, [Buffer.from('<html><script>alert(1)</script></html>')]), {
    code: UNSUPPORTED_TYPE,
  });
  assert.deepEqual(storage.calls, []);
});

test('a text file, an empty body and too-short bytes are refused before storage', async () => {
  for (const chunks of [[Buffer.from('hello world, this is text')], [], [Buffer.from([0xff, 0xd8])]]) {
    const storage = fakeStorage();
    await assert.rejects(() => run(storage, chunks), (error) => [UNSUPPORTED_TYPE, 'bad_input'].includes(error.code));
    assert.deepEqual(storage.calls, []);
  }
});

test('a raster type that is not in the allowed list is refused', async () => {
  const storage = fakeStorage();
  await assert.rejects(() => run(storage, [Buffer.concat([PNG, Buffer.alloc(20)])], { policy: { allowedTypes: ['image/jpeg'] } }), {
    code: UNSUPPORTED_TYPE,
  });
  assert.deepEqual(storage.calls, []);
});

test('SVG needs both the opt-in and a named type; script content in a raster slot is still refused', async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>');
  const types = ['image/png', 'image/svg+xml'];
  const refusals = [{}, { allowSvg: true }, { allowedTypes: types }];
  for (const extra of refusals) {
    const storage = fakeStorage();
    await assert.rejects(() => run(storage, [svg], { policy: extra }), { code: UNSUPPORTED_TYPE });
    assert.deepEqual(storage.calls, []);
  }
  const { result } = await run(fakeStorage(), [svg], { policy: { allowSvg: true, allowedTypes: types } });
  assert.equal(result.content_type, 'image/svg+xml');
});

test('no chunk the provider receives is over 256 KiB for a 20 MiB upload, whatever size the source sends', async () => {
  const storage = fakeStorage();
  const first = Buffer.concat([PNG, Buffer.alloc(MIB - PNG.length)]);
  const chunks = [first, ...Array.from({ length: 19 }, () => Buffer.alloc(MIB, 1))];
  const { result } = await run(storage, chunks);
  assert.equal(result.size, 20 * MIB);
  assert.ok(Math.max(...storage.sizes) <= 256 * KIB, `largest ${Math.max(...storage.sizes)}`);
  assert.equal(storage.sizes.reduce((a, b) => a + b, 0), 20 * MIB);
});

test('a slow provider makes the reader pause: the source is never more than two chunks ahead', async () => {
  const storage = fakeStorage({ delay: 3 });
  let pulled = 0;
  async function* source() {
    yield Buffer.concat([PNG, Buffer.alloc(64 * KIB)]);
    for (let i = 0; i < 15; i += 1) {
      pulled += 1;
      yield Buffer.alloc(64 * KIB, 2);
    }
  }
  const rows = [];
  let worstLead = 0;
  const original = storage.call.bind(storage);
  storage.call = async (handler, input) => {
    if (handler === 'writeChunk') worstLead = Math.max(worstLead, pulled - storage.sizes.length);
    return original(handler, input);
  };
  await uploadStream({ chunks: source(), storage, policy: policy(), newId: () => 'f', record: async (r) => rows.push(r) });
  assert.ok(worstLead <= 2, `lead ${worstLead}`);
});

test('over the size limit fails payload_too_large, aborts the upload and never commits', async () => {
  const storage = fakeStorage();
  const chunks = [Buffer.concat([PNG, Buffer.alloc(1000)]), Buffer.alloc(5000, 1)];
  await assert.rejects(() => run(storage, chunks, { policy: { maxBytes: 3000 } }), { code: 'payload_too_large' });
  assert.ok(storage.calls.includes('abortUpload'));
  assert.ok(!storage.calls.includes('commitUpload'));
});

test('a disconnect mid-upload aborts the stored upload and rethrows', async () => {
  const storage = fakeStorage();
  async function* source() {
    yield Buffer.concat([PNG, Buffer.alloc(100)]);
    throw new DOMException('gone', 'AbortError');
  }
  await assert.rejects(
    () => uploadStream({ chunks: source(), storage, policy: policy(), newId: () => 'f', record: async () => {} }),
    (error) => error.name === 'AbortError',
  );
  assert.ok(storage.calls.includes('abortUpload'));
  assert.ok(!storage.calls.includes('commitUpload'));
});

test('a provider that reports the wrong byte count fails and aborts', async () => {
  const storage = fakeStorage({ receivedOf: () => 1 });
  await assert.rejects(() => run(storage, [Buffer.concat([PNG, Buffer.alloc(100)])]));
  assert.ok(storage.calls.includes('abortUpload'));
});

test('a provider failure on begin or commit surfaces its listed code', async () => {
  await assert.rejects(() => run(fakeStorage({ failOn: 'beginUpload' }), [Buffer.concat([PNG, Buffer.alloc(40)])]), {
    code: 'unavailable',
  });
  const storage = fakeStorage({ failOn: 'commitUpload' });
  await assert.rejects(() => run(storage, [Buffer.concat([PNG, Buffer.alloc(40)])]), { code: 'unavailable' });
  assert.ok(storage.calls.includes('abortUpload'));
});

test('when the row cannot be written the stored file is deleted', async () => {
  const storage = fakeStorage();
  await assert.rejects(() =>
    uploadStream({
      chunks: asyncChunks([Buffer.concat([PNG, Buffer.alloc(40)])]),
      storage,
      policy: policy(),
      newId: () => 'f',
      record: async () => {
        throw new Error('db down');
      },
    }),
  );
  assert.ok(storage.calls.includes('delete'));
});
```

### packages/runtime/test/media/serve.test.mjs

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { FILE_ID, serveFile, streamFile } from '../../src/media/serve.mjs';

const KIB = 1024;
const ID = '0195a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
const bytes = Buffer.from(Array.from({ length: 600 * KIB }, (_, i) => i % 251));
const row = { id: ID, content_type: 'image/png', size: bytes.length, storage_ref: 'ab/ref-1' };

function storageOf(data = bytes) {
  const reads = [];
  return {
    reads,
    async call(handler, input) {
      assert.equal(handler, 'readChunk');
      reads.push(input);
      if (input.path !== 'ab/ref-1') throw Object.assign(new Error('x'), { code: 'not_found' });
      const part = data.subarray(input.offset, input.offset + input.length);
      return { content_base64: part.toString('base64'), size: data.length, etag: 'e', content_type: null };
    },
  };
}
const load = (rows) => async (id) => rows.get(id) ?? null;

test('the id format accepts a uuid and refuses everything else', () => {
  assert.equal(FILE_ID.test(ID), true);
  for (const bad of ['', '../etc/passwd', 'ab/ref-1', ID + 'x', ID.toUpperCase().replace(/-/g, ''), 'a'.repeat(300)]) {
    assert.equal(FILE_ID.test(bad), false, bad);
  }
});

test('the bytes come back in order through bounded chunks, with the stored type and headers', async () => {
  const storage = storageOf();
  const out = await serveFile({ id: ID, load: load(new Map([[ID, row]])), storage });
  assert.equal(out.status, 200);
  assert.equal(out.headers['content-type'], 'image/png');
  assert.equal(out.headers['content-length'], String(bytes.length));
  assert.equal(out.headers['cache-control'], 'public, max-age=3600');
  assert.equal(out.headers['x-content-type-options'], 'nosniff');
  assert.equal(out.headers['content-disposition'], undefined);
  const got = Buffer.from(await new Response(out.stream).arrayBuffer());
  assert.ok(got.equals(bytes));
  assert.ok(storage.reads.every((r) => r.length <= 256 * KIB));
  assert.ok(storage.reads.length >= 3);
});

test('only the stored reference reaches the provider', async () => {
  const storage = storageOf();
  const out = await serveFile({ id: ID, load: load(new Map([[ID, row]])), storage });
  await new Response(out.stream).arrayBuffer();
  assert.ok(storage.reads.every((r) => r.path === row.storage_ref));
});

test('an SVG row is an attachment under a policy that forbids scripts', async () => {
  const svgRow = { ...row, content_type: 'image/svg+xml', size: 10 };
  const out = await serveFile({ id: ID, load: load(new Map([[ID, svgRow]])), storage: storageOf(bytes.subarray(0, 10)) });
  assert.equal(out.headers['content-type'], 'image/svg+xml');
  assert.equal(out.headers['content-security-policy'], "default-src 'none'; style-src 'unsafe-inline'");
  assert.match(out.headers['content-disposition'], /^attachment/);
});

test('a malformed, an unknown and a foreign id all answer with the same not_found', async () => {
  const foreign = '0195a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c';
  const storage = storageOf();
  const errors = [];
  for (const id of ['../x', 'nope', foreign, undefined]) {
    try {
      await serveFile({ id, load: load(new Map([[ID, row]])), storage });
      assert.fail('should have failed');
    } catch (error) {
      errors.push(error);
    }
  }
  assert.ok(errors.every((e) => e.code === 'not_found' && e.status === 404));
  assert.equal(new Set(errors.map((e) => e.message)).size, 1);
  assert.equal(storage.reads.length, 0);
});

test('a row whose file has vanished from the provider answers the same not_found', async () => {
  const gone = { ...row, storage_ref: 'ab/missing' };
  const out = await serveFile({ id: ID, load: load(new Map([[ID, gone]])), storage: storageOf() }).catch((e) => e);
  const stream = out.stream ?? null;
  if (stream) await assert.rejects(() => new Response(stream).arrayBuffer());
  else assert.equal(out.code, 'not_found');
});

test('a cancelled download stops reading', async () => {
  const storage = storageOf();
  const stream = streamFile({ storage, ref: 'ab/ref-1', size: bytes.length, chunkBytes: 64 * KIB });
  const reader = stream.getReader();
  await reader.read();
  await reader.cancel();
  const seen = storage.reads.length;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(storage.reads.length, seen);
  assert.ok(seen <= 2);
});

test('an aborted signal ends the stream with an error', async () => {
  const controller = new AbortController();
  const stream = streamFile({ storage: storageOf(), ref: 'ab/ref-1', size: bytes.length, chunkBytes: 64 * KIB, signal: controller.signal });
  const reader = stream.getReader();
  await reader.read();
  controller.abort();
  await assert.rejects(() => reader.read());
});

test('a file shorter than its recorded size errors the stream instead of padding it', async () => {
  const stream = streamFile({ storage: storageOf(bytes.subarray(0, 100)), ref: 'ab/ref-1', size: 1000, chunkBytes: 64 * KIB });
  await assert.rejects(() => new Response(stream).arrayBuffer());
});
```

The non-GET refusal (a POST to the serve route) is a router behaviour (no such route, 404 or 405); test it in the end-to-end file, not here.

### plugins/file-local/test/file-local.test.ts

(Imports follow the `database-postgres` test layout. The slot-suite run and the plugin loader harness are not drafted; wire them like the payment-manual example once it exists.)

```ts
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm, symlink, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { createHandlers } from '../src/index.ts';

let root = '';
let outside = '';
let handlers: ReturnType<typeof createHandlers>;
const ctx = (settings: Record<string, unknown>) => ({ sdk: { settings: { get: async (key: string) => settings[key] ?? null } } });
const call = (name: string, input: Record<string, unknown>, settings: Record<string, unknown> = { root, max_bytes: 10 * 1024 * 1024 }) =>
  (handlers as any)[name](input, ctx(settings));
const b64 = (buffer: Buffer) => buffer.toString('base64');
const code = (expected: string) => (error: any) => error.code === expected;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'file-local-root-'));
  outside = await mkdtemp(join(tmpdir(), 'file-local-out-'));
  handlers = createHandlers();
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(outside, { recursive: true, force: true });
});

const upload = async (parts: Buffer[]) => {
  const { upload_id } = await call('beginUpload', { content_type: 'image/png' });
  let offset = 0;
  for (const part of parts) {
    const { received } = await call('writeChunk', { upload_id, offset, content_base64: b64(part) });
    offset += part.length;
    assert.equal(received, offset);
  }
  return { upload_id, offset };
};

describe('streaming upload', () => {
  test('two chunks commit to <hash2>/<digest>-<id> and read back equal; the etag is the digest of the bytes sent', async () => {
    const parts = [randomBytes(100_000), randomBytes(50_000)];
    const { upload_id, offset } = await upload(parts);
    const done = await call('commitUpload', { upload_id, expected_size: offset });
    const whole = Buffer.concat(parts);
    const digest = createHash('sha256').update(whole).digest('hex');
    assert.equal(done.size, whole.length);
    assert.equal(done.etag, digest);
    assert.match(done.path, new RegExp(`^${digest.slice(0, 2)}/${digest}-[A-Za-z0-9_-]{22}$`));
    const read = await call('readChunk', { path: done.path, offset: 0, length: 262_144 });
    assert.ok(Buffer.from(read.content_base64, 'base64').equals(whole));
    assert.equal(read.size, whole.length);
    assert.equal(read.etag, digest);
    const tail = await call('readChunk', { path: done.path, offset: whole.length, length: 10 });
    assert.equal(tail.content_base64, '');
    assert.equal(tail.size, whole.length);
    assert.deepEqual(await readdir(join(root, '.tmp')), []);
  });

  test('an offset that does not equal the bytes received fails and leaves the upload usable', async () => {
    const { upload_id } = await call('beginUpload', {});
    await call('writeChunk', { upload_id, offset: 0, content_base64: b64(Buffer.alloc(10)) });
    await assert.rejects(() => call('writeChunk', { upload_id, offset: 5, content_base64: b64(Buffer.alloc(10)) }), code('bad_input'));
    await assert.rejects(() => call('writeChunk', { upload_id, offset: 20, content_base64: b64(Buffer.alloc(10)) }), code('bad_input'));
    const ok = await call('writeChunk', { upload_id, offset: 10, content_base64: b64(Buffer.alloc(10)) });
    assert.equal(ok.received, 20);
  });

  test('past max_bytes the write fails and the temp file is removed', async () => {
    const settings = { root, max_bytes: 1000 };
    const { upload_id } = await call('beginUpload', {}, settings);
    await assert.rejects(
      () => call('writeChunk', { upload_id, offset: 0, content_base64: b64(Buffer.alloc(2000)) }, settings),
      code('payload_too_large'),
    );
    assert.deepEqual(await readdir(join(root, '.tmp')), []);
    await assert.rejects(() => call('commitUpload', { upload_id }, settings), code('not_found'));
  });

  test('abort removes the temp file; commit on an unknown id is not_found; a wrong expected_size is bad_input', async () => {
    const { upload_id } = await upload([Buffer.alloc(10)]);
    assert.deepEqual(await call('abortUpload', { upload_id }), { aborted: true });
    assert.deepEqual(await call('abortUpload', { upload_id }), { aborted: false });
    assert.deepEqual(await readdir(join(root, '.tmp')), []);
    await assert.rejects(() => call('commitUpload', { upload_id: 'nope' }), code('not_found'));
    const second = await upload([Buffer.alloc(10)]);
    await assert.rejects(() => call('commitUpload', { upload_id: second.upload_id, expected_size: 11 }), code('bad_input'));
  });

  test('bad base64 and a bad offset type are bad_input', async () => {
    const { upload_id } = await call('beginUpload', {});
    for (const content_base64 of ['***', 5, null]) {
      await assert.rejects(() => call('writeChunk', { upload_id, offset: 0, content_base64 }), code('bad_input'));
    }
    for (const offset of [-1, 1.5, '0', null]) {
      await assert.rejects(() => call('writeChunk', { upload_id, offset, content_base64: '' }), code('bad_input'));
    }
  });

  test('readChunk length is capped at 256 KiB and an unknown path is not_found', async () => {
    const { upload_id } = await upload([randomBytes(300_000)]);
    const done = await call('commitUpload', { upload_id });
    const read = await call('readChunk', { path: done.path, offset: 0, length: 10_000_000 });
    assert.equal(Buffer.from(read.content_base64, 'base64').length, 262_144);
    await assert.rejects(() => call('readChunk', { path: 'ab/missing', offset: 0, length: 10 }), code('not_found'));
  });
});

describe('path attacks', () => {
  const attacks = ['../x', 'a/../../x', '/etc/passwd', 'a\\b', 'a\0b', '.tmp/x', './x', 'a//b', '', 'a/./b', 'x'.repeat(600)];
  test('a hostile key is bad_input on put, readChunk and delete', async () => {
    for (const path of attacks) {
      await assert.rejects(() => call('put', { path, content_base64: '' }), code('bad_input'), JSON.stringify(path));
      await assert.rejects(() => call('readChunk', { path, offset: 0, length: 1 }), code('bad_input'), JSON.stringify(path));
      await assert.rejects(() => call('delete', { path }), code('bad_input'), JSON.stringify(path));
    }
  });

  test('a link inside the root that points outside is refused for read and for write', async () => {
    await writeFile(join(outside, 'secret.txt'), 'top secret');
    await mkdir(root, { recursive: true });
    await symlink(outside, join(root, 'link'));
    await symlink(join(outside, 'secret.txt'), join(root, 'file-link'));
    await assert.rejects(() => call('readChunk', { path: 'link/secret.txt', offset: 0, length: 10 }), code('bad_input'));
    await assert.rejects(() => call('readChunk', { path: 'file-link', offset: 0, length: 10 }), code('bad_input'));
    await assert.rejects(() => call('put', { path: 'link/new.txt', content_base64: b64(Buffer.from('x')) }), code('bad_input'));
    assert.deepEqual(await readdir(outside), ['secret.txt']);
  });

  test('a dangling link at the target is refused instead of followed', async () => {
    await mkdir(root, { recursive: true });
    await symlink(join(outside, 'not-yet'), join(root, 'dangling'));
    await assert.rejects(() => call('put', { path: 'dangling', content_base64: b64(Buffer.from('x')) }), code('bad_input'));
    assert.deepEqual(await readdir(outside), []);
  });
});

describe('configuration', () => {
  test('a missing root is not_configured', async () => {
    await assert.rejects(() => call('beginUpload', {}, {}), code('not_configured'));
  });
});
```

---

## B. Streaming reader

### packages/runtime/src/http/body.mjs (additions; `readBody` keeps its behaviour)

Extract the declared-length check so both readers share it, then add the generator:

```js
export const STREAM_CHUNK_BYTES = 262_144;

function checkDeclared(request, limit) {
  const declared = request.headers.get('content-length');
  if (declared === null) return;
  if (!/^[0-9]{1,12}$/.test(declared)) throw new HttpError('bad_input', 'Content-Length is not a number.');
  if (Number(declared) > limit) throw tooLarge(limit);
}

const abortError = (message = 'The request body was cut off.') => new DOMException(message, 'AbortError');

/**
 * The request body as an async iterator of chunks of at most chunkBytes. Bytes are counted as they arrive; the chunk that
 * would take the total over maxBytes is never delivered, the source is cancelled and the iterator fails payload_too_large.
 * It reads only when the consumer asks for the next chunk, so a slow consumer slows the socket. A disconnect, an abort or a
 * source error ends it with an AbortError. Leaving the loop early cancels the source.
 */
export async function* streamBody(request, { maxBytes, chunkBytes = STREAM_CHUNK_BYTES, signal = request.signal } = {}) {
  if (!Number.isInteger(maxBytes) || maxBytes < 1) throw new TypeError('streamBody needs an integer maxBytes of 1 or more');
  checkDeclared(request, maxBytes);
  if (request.body === null) return;
  if (signal?.aborted) throw abortError();
  const reader = request.body.getReader();
  let onAbort;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(abortError());
    signal?.addEventListener('abort', onAbort, { once: true });
  });
  aborted.catch(() => undefined);
  let finished = false;
  let total = 0;
  try {
    for (;;) {
      let step;
      try {
        step = await Promise.race([reader.read(), aborted]);
      } catch (error) {
        throw error?.name === 'AbortError' ? error : abortError();
      }
      if (step.done) {
        finished = true;
        return;
      }
      const { value } = step;
      total += value.byteLength;
      if (total > maxBytes) throw tooLarge(maxBytes);
      for (let at = 0; at < value.byteLength; at += chunkBytes) yield value.subarray(at, at + chunkBytes);
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
    if (!finished) await reader.cancel().catch(() => undefined);
  }
}
```

Inside `readBody`, replace the first block (the `declared` lines) with `checkDeclared(request, limit);`. Behaviour and error text stay identical.

### packages/runtime/src/http/route.mjs (stream mode)

Change the mode list and add the rules after the existing `bodyMode` checks:

```js
  if (!['schema', 'json', 'raw', 'stream'].includes(bodyMode)) throw bad('bodyMode must be schema, json, raw or stream');
  if (bodyMode === 'stream') {
    if (!Number.isInteger(maxBodyBytes) || maxBodyBytes < 1) throw bad('a stream route needs an integer maxBodyBytes of 1 or more');
    if (method === 'GET') throw bad('a stream route needs a method that carries a body');
    // The layer hashes the body for replay protection, and a stream has no body to hash.
    if (idempotency !== 'none') throw bad('a stream route must set idempotency to none');
  }
```

The existing rule "bodyMode json or raw cannot also declare a body schema" already needs `bodyMode !== 'schema'`, which covers `stream`; update its message to name `stream`. For the existing `mode` computation the explicit `'none'` passes the GET rule only for GET, so stream routes must be POST, PUT or PATCH (the check above already refuses GET first; keep it before the `mode` validation or the generic idempotency error fires first).

### packages/runtime/src/http/layer.mjs (two patches)

1. Import `streamBody`. In `run`, replace the `readBody` line and the raw check:

```js
      const streaming = route.bodyMode === 'stream';
      const bytes = streaming ? new Uint8Array(0) : await readBody(request, route.maxBodyBytes ?? maxBodyBytes);
      let body;
      if (route.bodyMode === 'raw' || streaming) {
        // raw keeps the bytes for ctx.rawBody; a stream is read by the handler through ctx.bodyStream
      } else if (bytes.byteLength > 0) {
```

and add to the frozen `ctx`:

```js
        bodyStream: streaming ? streamBody(request, { maxBytes: route.maxBodyBytes, signal: request.signal }) : null,
```

The access checks, the public limiter and the permission check all run before the handler touches the stream, so an unauthorised caller's body is never read. `tooLarge` carries `connection: close`; keep it.

2. Stream results. In `normalizeResult` accept `stream`:

```js
  if (
    typeof result !== 'object' ||
    [result.body, result.text, result.stream].filter((part) => part !== undefined).length > 1 ||
    !Number.isInteger(status) || status < 200 || status > 599
  ) {
    throw new TypeError('a handler returns { status (200 to 599), headers, body }, { status, headers, text } or { status, headers, stream }');
  }
  return { status, headers: result.headers ?? {}, body: result.body, text: result.text, stream: result.stream };
```

In `buildResponse`, keep `content-length` for stream results and send the stream:

```js
    if ((RESERVED.has(lower) && !(lower === 'content-length' && result.stream !== undefined)) || (lower === 'cache-control' && !isPublic)) continue;
```

```js
  } else if (result.status !== 204 && result.status !== 304 && result.stream !== undefined) {
    payload = result.stream;
  } else if (...body...)
```

(The content type comes from the handler's headers, which the first loop already copies.) `isPublic` must also be true for publishable routes so `cache-control` survives: `route?.policy?.public === true || route?.policy?.publishable === true`; the gate plan owns that line, coordinate. `held.complete(result)` is only reached for idempotent routes, and stream routes are `none`; the serve route is a `GET`, also `none`.

---

## C. Raster sniff

### packages/runtime/src/media/sniff.mjs

```js
// Image type from the first bytes. No header, file name or client claim reaches this module.
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MIN_BYTES = 12;
const WHITESPACE = new Set([0x09, 0x0a, 0x0c, 0x0d, 0x20]);

const startsWith = (bytes, signature, at = 0) => signature.every((value, i) => bytes[at + i] === value);
const ascii = (text) => [...text].map((c) => c.charCodeAt(0));

/** Index of the first byte after a UTF-8 byte order mark and whitespace. */
function skipLead(bytes) {
  let at = startsWith(bytes, [0xef, 0xbb, 0xbf]) ? 3 : 0;
  while (at < bytes.length && WHITESPACE.has(bytes[at])) at += 1;
  return at;
}

/** @returns {'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | null} */
export function sniffRaster(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < MIN_BYTES) return null;
  // Markup never counts, whatever else the bytes contain.
  if (bytes[skipLead(bytes)] === 0x3c) return null;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, PNG)) return 'image/png';
  if (startsWith(bytes, ascii('GIF87a')) || startsWith(bytes, ascii('GIF89a'))) return 'image/gif';
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp';
  return null;
}

/** True when the first bytes open an SVG document: an optional prolog, comments and doctype, then an svg root element. */
export function looksLikeSvg(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) return false;
  const text = Buffer.from(bytes.subarray(skipLead(bytes), 1024)).toString('latin1').toLowerCase();
  const stripped = text.replace(/^(?:<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!doctype[^>]*>|\s+)+/, '');
  return /^<svg[\s>/]/.test(stripped);
}
```

`looksLikeSvg` is only reached when the operator opted in; it does not make SVG safe. Safety comes from serving it as an attachment under a policy that forbids scripts. The plan's rule that "bytes starting like SVG return null" refers to `sniffRaster`, kept above.

---

## D. Upload logic

### packages/runtime/src/media/upload.mjs

```js
// Streaming upload: decide the type from the first bytes, then forward bounded chunks to the file-storage provider.
// Nothing here holds the whole body: at most the first 1 KiB for the sniff plus one chunk in flight.
import { createHash } from 'node:crypto';
import { HttpError } from '../http/errors.mjs';
import { looksLikeSvg, sniffRaster } from './sniff.mjs';

export const WRITE_CHUNK_BYTES = 262_144;
export const SNIFF_BYTES = 1024;
// ASSUMED: this code must be in the closed error list with status 415; otherwise use 'bad_input' here and in the tests.
export const UNSUPPORTED_TYPE = 'unsupported_media_type';
const SVG = 'image/svg+xml';

const unsupported = () =>
  new HttpError(UNSUPPORTED_TYPE, 'Only image files of an allowed type can be uploaded.');

/** The type the first bytes show, when the settings allow it. */
export function decideType(head, { allowedTypes, allowSvg }) {
  const allowed = new Set(allowedTypes);
  const raster = sniffRaster(head);
  if (raster !== null) return allowed.has(raster) ? raster : null;
  if (allowSvg === true && allowed.has(SVG) && looksLikeSvg(head)) return SVG;
  return null;
}

async function* replay(held, iterator) {
  for (const chunk of held) yield chunk;
  for (;;) {
    const next = await iterator.next();
    if (next.done) return;
    yield next.value;
  }
}

async function collectHead(iterator) {
  const held = [];
  let size = 0;
  while (size < SNIFF_BYTES) {
    const next = await iterator.next();
    if (next.done) break;
    held.push(next.value);
    size += next.value.byteLength;
  }
  const head = Buffer.concat(held.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))).subarray(0, SNIFF_BYTES);
  return { held, head, size };
}

/**
 * @param {object} input
 * @param {AsyncIterable<Uint8Array>} input.chunks   the bounded request body
 * @param {{ call(handler: string, input: object): Promise<any> }} input.storage   the file-storage provider
 * @param {{ allowedTypes: string[], allowSvg: boolean, maxBytes: number }} input.policy
 * @param {() => string} input.newId
 * @param {(row: object) => Promise<void>} input.record   writes the files row; may throw
 */
export async function uploadStream({ chunks, storage, policy, newId, record }) {
  const iterator = chunks[Symbol.asyncIterator]();
  let uploadId = null;
  let committed = null;
  try {
    const { held, head, size: headSize } = await collectHead(iterator);
    if (headSize === 0) throw new HttpError('bad_input', 'The upload is empty.');
    const contentType = decideType(head, policy);
    if (contentType === null) throw unsupported();

    ({ upload_id: uploadId } = await storage.call('beginUpload', { content_type: contentType }));
    const hash = createHash('sha256');
    let offset = 0;
    for await (const chunk of replay(held, iterator)) {
      // Defensive re-slice: a source may hand over more than the provider accepts in one call.
      for (let at = 0; at < chunk.byteLength; at += WRITE_CHUNK_BYTES) {
        const part = chunk.subarray(at, at + WRITE_CHUNK_BYTES);
        if (offset + part.byteLength > policy.maxBytes)
          throw new HttpError('payload_too_large', `The file is over the limit of ${policy.maxBytes} bytes.`, {
            details: { limit: policy.maxBytes },
          });
        const { received } = await storage.call('writeChunk', {
          upload_id: uploadId,
          offset,
          content_base64: Buffer.from(part.buffer, part.byteOffset, part.byteLength).toString('base64'),
        });
        offset += part.byteLength;
        if (received !== offset) throw new HttpError('internal_error', 'The storage provider lost track of the upload.');
        hash.update(part);
      }
    }
    committed = await storage.call('commitUpload', { upload_id: uploadId, expected_size: offset });
    uploadId = null;
    const id = newId();
    try {
      await record({
        id,
        content_type: contentType,
        size: offset,
        sha256: hash.digest('hex'),
        storage_ref: committed.path,
      });
    } catch (error) {
      await storage.call('delete', { path: committed.path }).catch(() => undefined);
      throw error;
    }
    return { id, content_type: contentType, size: offset };
  } catch (error) {
    if (uploadId !== null) await storage.call('abortUpload', { upload_id: uploadId }).catch(() => undefined);
    await iterator.return?.().catch?.(() => undefined);
    throw error;
  }
}
```

Check in review: `await iterator.return?.().catch?.(...)` is clumsy; when the iterator is already finished `return()` resolves at once. Replace with `try { await iterator.return?.(); } catch {}` if Biome complains. The `provider` column is not in the row here; the route fills it from the dispatch result.

### packages/runtime/src/media/media.routes.mjs (sketch of the stream route only; wiring is ASSUMED)

```js
import { newId } from '../store/normalize.mjs';
import { defineRoute, STAGES } from '../http/route.mjs';
import { uploadStream } from './upload.mjs';

const HARD_CEILING = 104_857_600; // route-level cap; the per-request setting is checked again inside uploadStream

export function createMediaRoutes({ storage, readPolicy, recordFile }) {
  return [
    defineRoute({
      method: 'POST',
      path: '/media/uploads',
      stages: STAGES.filter((stage) => stage !== 'setup'),
      policy: { permission: 'media:write' },
      bodyMode: 'stream',
      maxBodyBytes: HARD_CEILING,
      idempotency: 'none',
      handler: async (ctx) => {
        const policy = await readPolicy(); // { allowedTypes, allowSvg, maxBytes } from media.* settings, capped at the provider limit
        const out = await uploadStream({
          chunks: ctx.bodyStream,
          storage,
          policy,
          newId,
          record: (row) => recordFile(ctx, row),
        });
        return { status: 201, body: out };
      },
    }),
  ];
}
```

(`routes` must be exported as an array from a `*.routes.mjs` module for the route check; the factory above becomes `export const routes = ...` once the dependencies are wired in `core.routes.mjs`.)

### packages/runtime/migrations/core/0130_files.sql

```sql
-- Stored files. The bytes live with the file-storage provider; the row holds the sniffed type, size and digest.
CREATE TABLE files (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  store_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  provider TEXT NOT NULL,
  storage_ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK (size >= 0),
  CHECK (length(sha256) = 64)
);

CREATE INDEX files_scope ON files (tenant_id, store_id, created_at);
```

`INTEGER` is 32-bit on PostgreSQL; the size cap must stay under 2 GiB, or use `BIGINT` after checking how other core tables type large counters and how the driver returns it.

---

## E. Serve logic

### packages/runtime/src/media/serve.mjs

```js
// Streams a stored file to an image tag. The request supplies only an id; the provider is only ever given the stored
// reference. Malformed, unknown and foreign ids all fail the same way.
import { HttpError } from '../http/errors.mjs';
import { STREAM_CHUNK_BYTES } from '../http/body.mjs';

export const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const notFound = () => new HttpError('not_found', 'No such file.');
const SVG = 'image/svg+xml';

/** A pull-based stream: one provider read per consumer pull, nothing read ahead, nothing read after cancel. */
export function streamFile({ storage, ref, size, chunkBytes = STREAM_CHUNK_BYTES, signal }) {
  let offset = 0;
  return new ReadableStream(
    {
      async pull(controller) {
        if (signal?.aborted) return controller.error(new DOMException('The download was cut off.', 'AbortError'));
        if (offset >= size) return controller.close();
        let out;
        try {
          out = await storage.call('readChunk', { path: ref, offset, length: Math.min(chunkBytes, size - offset) });
        } catch (error) {
          return controller.error(error);
        }
        const part = Buffer.from(out.content_base64, 'base64');
        if (part.length === 0) return controller.error(new Error('The stored file is shorter than its recorded size.'));
        offset += part.length;
        controller.enqueue(new Uint8Array(part));
      },
    },
    { highWaterMark: 0 },
  );
}

/**
 * @param {{ id: unknown, load: (id: string) => Promise<{ content_type: string, size: number, storage_ref: string } | null>,
 *   storage: { call(handler: string, input: object): Promise<any> }, signal?: AbortSignal }} input
 */
export async function serveFile({ id, load, storage, signal }) {
  if (typeof id !== 'string' || !FILE_ID.test(id)) throw notFound();
  // load runs inside the resolved store's scope, so another store's id comes back null.
  const row = await load(id);
  if (row === null || row === undefined) throw notFound();
  const headers = {
    'content-type': row.content_type,
    'content-length': String(row.size),
    'cache-control': 'public, max-age=3600',
    'x-content-type-options': 'nosniff',
  };
  if (row.content_type === SVG) {
    headers['content-security-policy'] = "default-src 'none'; style-src 'unsafe-inline'";
    headers['content-disposition'] = 'attachment; filename="image.svg"';
  }
  return { status: 200, headers, stream: streamFile({ storage, ref: row.storage_ref, size: row.size, signal }) };
}
```

The `load` function for the route: `runScoped(store, scope, (tx) => tx.get('SELECT content_type, size, storage_ref FROM files WHERE id = ?', [id]))` with the scope resolved by host for the embed route (store resolution from the public API plans; ASSUMED here).

---

## F. The file-local plugin

### plugins/file-local/plugin.json

```json
{
  "manifest_version": 0,
  "name": "file-local",
  "version": "0.1.0",
  "license": "Apache-2.0",
  "type": "file-storage",
  "sdk": "^0.4.0",
  "entry": "src/index.ts",
  "required": true,
  "capabilities": ["settings:read"],
  "slots": [{ "slot": "file-storage", "mode": "exclusive" }],
  "settings": [
    { "key": "root", "type": "string" },
    { "key": "max_bytes", "type": "number", "default": 10485760 }
  ]
}
```

The `settings` entry shape was not read from the manifest schema; copy the real declaration shape from the schema (`settings` def) and the `database-postgres`-style example. The slot `mode` value `exclusive` and the `type` value follow the database plugin and the registry; check `packages/contracts/slots.json`. The plan wants `root` to default to a folder under the instance data directory, which a plugin cannot learn from the SDK. The draft makes `root` required (a missing value is `not_configured`); the host can inject a default into the setting when it activates the plugin, which is ASSUMED and not drafted.

### plugins/file-local/src/paths.ts

```ts
// Path rules for the local provider. Paths come from generated ids or from a validated key; nothing is joined unchecked.
import { lstat, realpath } from 'node:fs/promises';
import { join, sep } from 'node:path';

export function fail(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

export const TMP_DIR = '.tmp';
const MAX_KEY = 512;

/** A key is relative, uses forward slashes, has no empty, dot or dot-dot segment and never reaches the temp folder. */
export function validateKey(key: unknown): string {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_KEY) throw fail('bad_input', 'the path is not valid');
  if (key.includes('\0') || key.includes('\\') || key.startsWith('/')) throw fail('bad_input', 'the path is not valid');
  const segments = key.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..')) throw fail('bad_input', 'the path may not leave the storage root');
  if (segments[0] === TMP_DIR) throw fail('bad_input', 'the path is reserved');
  return key;
}

const inside = (realRoot: string, candidate: string) => candidate === realRoot || candidate.startsWith(realRoot + sep);

/**
 * The absolute path for a key, checked against the real root. The deepest existing ancestor is resolved through links;
 * a link that leaves the root, or a dangling link at the target, is refused.
 */
export async function resolveInside(realRoot: string, key: unknown): Promise<string> {
  const valid = validateKey(key);
  const target = join(realRoot, ...valid.split('/'));
  let probe = target;
  for (;;) {
    try {
      const real = await realpath(probe);
      if (!inside(realRoot, real)) throw fail('bad_input', 'the path may not leave the storage root');
      return target;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'bad_input') throw error;
      if (code !== 'ENOENT') throw error;
      // Nothing resolves here. A link that points nowhere still counts: writing through it would create its target.
      const link = await lstat(probe).catch(() => null);
      if (link !== null) throw fail('bad_input', 'the path is a broken link');
      const parent = join(probe, '..');
      if (parent === probe || !inside(realRoot, parent)) throw fail('bad_input', 'the path may not leave the storage root');
      probe = parent;
    }
  }
}
```

### plugins/file-local/src/index.ts

```ts
// Local-disk file storage on the file-storage slot, including streaming uploads. Imports only node built-ins that the
// scan profile for this plugin allows (ASSUMED, see the draft notes) and the SDK types.
import { createHash, randomBytes } from 'node:crypto';
import type { FileHandle } from 'node:fs/promises';
import { mkdir, open, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fail, resolveInside, TMP_DIR } from './paths.ts';

const CHUNK_MAX = 262_144;
const MAX_OPEN_UPLOADS = 64;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const DIGEST_NAME = /^[0-9a-f]{2}\/([0-9a-f]{64})-[A-Za-z0-9_-]{22}$/;

type Ctx = { sdk: { settings: { get(key: string): Promise<unknown> } } };
type Upload = { tmp: string; handle: FileHandle; received: number; hash: ReturnType<typeof createHash>; started: number };

async function config(ctx: Ctx): Promise<{ root: string; maxBytes: number }> {
  const root = await ctx.sdk.settings.get('root');
  if (typeof root !== 'string' || root === '') throw fail('not_configured', 'the root setting is not set');
  const max = await ctx.sdk.settings.get('max_bytes');
  const maxBytes = typeof max === 'number' && Number.isInteger(max) && max > 0 ? max : 10_485_760;
  await mkdir(join(root, TMP_DIR), { recursive: true });
  return { root: await realpath(root), maxBytes };
}

const etagOf = (relative: string, info: { size: number; mtimeMs: number }) =>
  DIGEST_NAME.exec(relative)?.[1] ?? `${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}`;

export function createHandlers() {
  const uploads = new Map<string, Upload>();

  async function drop(id: string, upload: Upload) {
    uploads.delete(id);
    await upload.handle.close().catch(() => undefined);
    await rm(upload.tmp, { force: true });
  }

  return {
    async beginUpload(_input: Record<string, unknown>, ctx: Ctx) {
      const { root } = await config(ctx);
      if (uploads.size >= MAX_OPEN_UPLOADS) throw fail('unavailable', 'too many uploads are open');
      const id = randomBytes(16).toString('base64url');
      const tmp = join(root, TMP_DIR, id);
      const handle = await open(tmp, 'wx', 0o600);
      uploads.set(id, { tmp, handle, received: 0, hash: createHash('sha256'), started: Date.now() });
      return { upload_id: id };
    },

    async writeChunk(input: Record<string, unknown>, ctx: Ctx) {
      const { maxBytes } = await config(ctx);
      const id = String(input.upload_id);
      const upload = uploads.get(id);
      if (upload === undefined) throw fail('not_found', 'no such upload');
      const { offset, content_base64: text } = input;
      if (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0) throw fail('bad_input', 'offset is not valid');
      if (typeof text !== 'string' || !BASE64.test(text)) throw fail('bad_input', 'content_base64 is not valid');
      if (offset !== upload.received) throw fail('bad_input', 'the offset does not equal the bytes received so far');
      const bytes = Buffer.from(text, 'base64');
      if (bytes.length > CHUNK_MAX) throw fail('bad_input', 'the chunk is too large');
      if (upload.received + bytes.length > maxBytes) {
        await drop(id, upload);
        throw fail('payload_too_large', 'the file is over the size limit');
      }
      await upload.handle.write(bytes, 0, bytes.length, null);
      upload.hash.update(bytes);
      upload.received += bytes.length;
      return { received: upload.received };
    },

    async commitUpload(input: Record<string, unknown>, ctx: Ctx) {
      const { root, maxBytes } = await config(ctx);
      const id = String(input.upload_id);
      const upload = uploads.get(id);
      if (upload === undefined) throw fail('not_found', 'no such upload');
      const expected = input.expected_size;
      if (expected !== undefined && expected !== upload.received) throw fail('bad_input', 'expected_size does not match the bytes received');
      if (upload.received > maxBytes) {
        await drop(id, upload);
        throw fail('payload_too_large', 'the file is over the size limit');
      }
      await upload.handle.sync();
      await upload.handle.close();
      const digest = upload.hash.digest('hex');
      const relative = `${digest.slice(0, 2)}/${digest}-${randomBytes(16).toString('base64url')}`;
      await mkdir(join(root, digest.slice(0, 2)), { recursive: true });
      // The temp folder is inside the root, so the rename stays on one file system and is atomic.
      await rename(upload.tmp, join(root, ...relative.split('/')));
      uploads.delete(id);
      return { path: relative, size: upload.received, etag: digest };
    },

    async abortUpload(input: Record<string, unknown>, ctx: Ctx) {
      await config(ctx);
      const id = String(input.upload_id);
      const upload = uploads.get(id);
      if (upload === undefined) return { aborted: false };
      await drop(id, upload);
      return { aborted: true };
    },

    async readChunk(input: Record<string, unknown>, ctx: Ctx) {
      const { root } = await config(ctx);
      const { offset, length } = input;
      if (typeof offset !== 'number' || !Number.isInteger(offset) || offset < 0) throw fail('bad_input', 'offset is not valid');
      if (typeof length !== 'number' || !Number.isInteger(length) || length < 1) throw fail('bad_input', 'length is not valid');
      const target = await resolveInside(root, input.path);
      let handle: FileHandle;
      try {
        handle = await open(target, 'r');
      } catch (error) {
        if ((error as { code?: string }).code === 'ENOENT') throw fail('not_found', 'no such file');
        throw error;
      }
      try {
        const info = await handle.stat();
        if (!info.isFile()) throw fail('not_found', 'no such file');
        const want = Math.max(0, Math.min(length, CHUNK_MAX, info.size - offset));
        const buffer = Buffer.alloc(want);
        const { bytesRead } = want === 0 ? { bytesRead: 0 } : await handle.read(buffer, 0, want, offset);
        return {
          content_base64: buffer.subarray(0, bytesRead).toString('base64'),
          size: info.size,
          etag: etagOf(String(input.path), info),
          content_type: null,
        };
      } finally {
        await handle.close();
      }
    },

    /** Whole-file write for the older contract: temp file in the temp folder, then an atomic rename. */
    async put(input: Record<string, unknown>, ctx: Ctx) {
      const { root, maxBytes } = await config(ctx);
      const target = await resolveInside(root, input.path);
      const text = input.content_base64;
      if (typeof text !== 'string' || !BASE64.test(text)) throw fail('bad_input', 'content_base64 is not valid');
      const bytes = Buffer.from(text, 'base64');
      if (bytes.length > maxBytes) throw fail('payload_too_large', 'the file is over the size limit');
      const tmp = join(root, TMP_DIR, randomBytes(16).toString('base64url'));
      await writeFile(tmp, bytes, { flag: 'wx', mode: 0o600 });
      await mkdir(join(target, '..'), { recursive: true });
      // A directory made after the check could be a link; check once more before the rename.
      await resolveInside(root, input.path);
      await rename(tmp, target);
      const info = await stat(target);
      return { path: String(input.path), size: info.size, etag: etagOf(String(input.path), info) };
    },

    async delete(input: Record<string, unknown>, ctx: Ctx) {
      const { root } = await config(ctx);
      const target = await resolveInside(root, input.path);
      const info = await stat(target).catch(() => null);
      if (info === null || !info.isFile()) return { deleted: false };
      await rm(target);
      return { deleted: true };
    },

    /** Removes temp files older than maxAgeMs that no open upload owns. A job calls this once an hour. */
    async sweepStale(root: string, now: number, maxAgeMs: number) {
      const open = new Set([...uploads.values()].map((u) => u.tmp));
      let removed = 0;
      for (const name of await readdir(join(root, TMP_DIR))) {
        const file = join(root, TMP_DIR, name);
        if (open.has(file)) continue;
        const info = await stat(file).catch(() => null);
        if (info !== null && now - info.mtimeMs > maxAgeMs) {
          await rm(file, { force: true });
          removed += 1;
        }
      }
      return removed;
    },
  };
}

export const handlers = createHandlers();

// The loader requires a default module with activate; named exports alone are not enough.
// biome-ignore lint/style/noDefaultExport: host contract loads default.activate / default.dispose
export default {
  async activate() {},
  async dispose() {
    // open temp files are removed by the stale sweep; handles close with the process
  },
};
```

`get` and `list` of the older contract are plain CRUD and are not drafted (list must skip the `.tmp` folder and return paths in ascending order with the digest-or-stat etag). `sweepStale` is not a slot handler; the hourly job needs the `jobs:register` capability and a manifest `jobs` entry, left to the executor.

---

## G. Docs (prose)

`docs/media.md`: the two routes, the byte-sniff rule, `media.allowed_types`, `media.allow_svg` and `media.max_bytes` with defaults, streaming and memory behaviour, product images referencing file ids. `docs/plugins/file-local.md`: the provider, `root` and `max_bytes`, replacing it with a cloud plugin through the same contract. Active voice, no em dashes, no plan numbers.

## Not verified / assumed

- Nothing ran; `node --check` was not run either in this pass.
- ASSUMED a scan profile (or another route) lets `file-local` import `node:fs`, `node:fs/promises` and `node:crypto` (blocker 1).
- ASSUMED the streaming slot shapes exactly as the contract plan's text states them (finding 3), and that the contract plan sets `contract_version` `0.3.0`.
- ASSUMED `unsupported_media_type` becomes a listed code with status 415 (finding 7).
- ASSUMED `request.signal` aborts when the client disconnects under the Node server adapter in use. Not read (`packages/runtime/src/http/server.mjs` was not opened). If it does not, disconnect still surfaces as a read error on the body stream, which `streamBody` maps to an `AbortError`.
- ASSUMED undici's `Request` with a `ReadableStream` body and `duplex: 'half'` does not pre-read beyond one chunk; the read-ahead test would show it. The two-chunk bound is only as strict as the platform stream machinery and a web chunk can itself exceed 256 KiB (it is re-sliced, not avoided).
- ASSUMED the layer test helper `call(..., { rawBody, duplex: true })` passes a Buffer body fine; for `Request` a Buffer body needs `duplex` only with a stream, so `duplex: true` may be unnecessary (`test/http/helpers.mjs:40-43`).
- ASSUMED `layer.fetch` returns a web `Response` and that the stream result reaches it unbuffered; the Hono adapter's handling of a stream body was not read.
- ASSUMED `storage.call(handler, input)` is how the runtime reaches the claimed `file-storage` plugin and that provider errors keep their listed `code` (unlisted ones become `internal_error` through `toHttpError`).
- ASSUMED the `settings` declaration shape in `plugin.json` and the slot `mode` value.
- The route wiring (`core.routes.mjs`, settings definitions `media.allowed_types`, `media.allow_svg`, `media.max_bytes`, publishable embed gate, permission `media:write` registration) is not drafted. The embed route needs the `publicFields: undefined` plus `embed: true` form from the publishable policy draft in the public API plan.
- The end-to-end test, the PostgreSQL stage and the slot-suite run are not drafted.
- Biome formatting was not applied; long lines in the test blocks may need a reformat.
