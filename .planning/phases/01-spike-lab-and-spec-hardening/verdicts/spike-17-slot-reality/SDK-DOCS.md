<!-- UNTESTED DRAFT -->
# Plugin SDK stand-in: public surface

This page is everything a plugin author may rely on. If something is not here, it does not exist.

## Plugin module

A plugin folder holds `manifest.json` and an entry module. The entry module has a default export `{ register(sdk), dispose()? }` and a named export `handlers`, an object that maps handler names to async functions `(input, sdk) => result`. The host calls a handler by name with plain input and expects a plain result. A plugin imports nothing: the `sdk` object arrives as the argument of `register` and of every handler. A handler may throw an `Error` that has a string `code`; the caller sees `{ code, message }`.

## Manifest fields

`name` (lowercase letters, digits, hyphens), `version` (semver), `sdk` (range such as `^0.1.0`), `type` (string), `entry` (relative path), and optional `capabilities`, `network`, `settings`, `jobs`. No other top-level field is allowed.

- `capabilities`: a list of unique strings from `events:emit`, `events:subscribe`, `data:own`, `settings:read`, `numbers:allocate`, `jobs:register`, `network:fetch`.
- `network`: `{ "domains": ["host.name"] }`, allowed only together with `network:fetch`. Only the host name is matched.
- `settings`: a list of `{ key, type, default }` where type is `string`, `number` or `boolean`. The operator sets values; the plugin reads them with `settings.get`.
- `jobs`: a list of `{ id, cron }`.

## sdk methods (all async)

| Method | Needs | Returns |
|---|---|---|
| `events.emit(name, payload)` | `events:emit` | `{ delivered }` |
| `events.on(eventName, handlerName)` | `events:subscribe` | `null`; the host later calls the named handler with `(payload, sdk)` |
| `data.insert(table, row)` | `data:own` | the stored row, with an `id`; the row may carry its own string `id`; an existing `id` fails with code `conflict` |
| `data.get(table, id)` | `data:own` | the row, or fails with `not_found` |
| `data.list(table, { where?, limit?, cursor? })` | `data:own` | `{ items, nextCursor }`; `where` is equality on top-level fields; `limit` is 1 to 500 (default 50); `nextCursor` is `null` on the last page |
| `data.update(table, id, patch)` | `data:own` | the merged row, or `not_found` |
| `data.delete(table, id)` | `data:own` | `{ deleted: true }`, or `not_found` |
| `settings.get(key)` | `settings:read` | the value, the manifest default, or `null` |
| `numbers.next(series)` | `numbers:allocate` | `{ series, value }` |
| `jobs.register(id, cron, handlerName)` | `jobs:register` | `null` |
| `network.fetch(url, { method?, headers?, body? })` | `network:fetch` | `{ status, headers, body }` where `body` is text and `headers` has lowercase names |
| `logger.info(message, fields?)` | nothing | `null` |

Tables belong to the plugin, are created on first insert and have names of lowercase letters, digits and underscores. The host adds the tenant scope itself; a plugin never passes one. Using an area or method that the manifest does not declare fails with code `capability_denied` and is audited.

## Plain-data rule

Every argument, result and thrown error crosses as plain data: `null`, booleans, finite numbers, strings, arrays and plain objects. Functions, class instances, `Date`, `Map`, `Set`, typed arrays, `Buffer`, `bigint`, `symbol`, `undefined` values, promises, `Error` instances, circular structures and accessor properties are rejected with code `not_plain`. Dates travel as ISO strings, binary as base64 text, money as strings of minor units. A callback is never passed: register a handler name instead.

## Payment slot contract

The slot is `IPaymentProvider`. Slot mode is `multi`: several payment plugins can be active at once and the host picks one per order by plugin name. A manual payment provider is the built-in default and is not a plugin. A payment plugin has `type` `payment` and exports these handlers:

- `createSession({ orderId, amount, currency, captureMethod })` returns `{ sessionId, status }`. `amount` is a string of minor units; `captureMethod` is `automatic` or `manual`.
- `authorize({ sessionId, token })` returns `{ status, code, redirectUrl }` where status is `authorized`, `captured`, `requires_action` or `declined`.
- `completeAction({ sessionId })` handles the browser return and returns `{ status }`.
- `capture({ sessionId, amount? })` returns `{ status, captured }`.
- `voidPayment({ sessionId })` returns `{ status }`.
- `refund({ sessionId, amount, refundKey })` returns `{ status, refunded }`; a refund beyond the captured amount fails.
- `handleWebhook({ headers, rawBody })` returns `{ handled, duplicate, type }`. The host passes the inbound request headers (lowercase names) and the unparsed body text.
- `getStatus({ sessionId })` returns the stored payment record.

The plugin also emits `payment.status_changed` with `{ sessionId, status }` whenever its stored status changes.