<!-- UNTESTED DRAFT -->
# Fake payment provider API

A small Stripe-style provider used only by this folder. All bodies are JSON. Amounts are strings of minor units. Errors look like `{ "error": { "code", "message" } }`.

## Intents

- `POST /v1/intents` with header `Idempotency-Key` (required) and body `{ amount, currency, capture_method }` where `capture_method` is `automatic` (default) or `manual`. Returns 201 with the intent. The same key and body again returns the same intent with header `idempotent-replayed: true`; the same key with another body returns 409 `idempotency_conflict`.
- `GET /v1/intents/{id}` returns the intent.
- `POST /v1/intents/{id}/confirm` with body `{ token }`. Token `tok_ok` succeeds (automatic capture gives `succeeded`, manual gives `requires_capture`). Token `tok_decline` returns 402 `card_declined` and the intent returns to `requires_payment_method`. Token `tok_3ds` gives `requires_action` and `next_action` `{ type: "redirect", url }`.
- `POST /v1/intents/{id}/complete_action` stands in for the browser return after the redirect. Only valid in `requires_action`; it then settles like `tok_ok`.
- `POST /v1/intents/{id}/capture` with `Idempotency-Key` and optional `{ amount_to_capture }`. Only valid in `requires_capture`. Returns the intent as `succeeded`.
- `POST /v1/intents/{id}/cancel` cancels an intent that is not yet captured.
- `POST /v1/intents/{id}/refunds` with `Idempotency-Key` and `{ amount }`. Only valid in `succeeded`. The sum of refunds may not exceed the captured amount (422 `refund_exceeds_captured`). Returns 201 with `{ id, amount, status, intent }`.
- `POST /v1/intents/{id}/dispute` is a test control: it records a dispute on a succeeded intent.

The intent has `id`, `status` (`requires_confirmation`, `requires_payment_method`, `requires_action`, `requires_capture`, `succeeded`, `canceled`), `amount`, `currency`, `capture_method`, `amount_captured`, `amount_refunded`, `next_action`.

## Webhooks

Events are `intent.succeeded`, `intent.requires_action`, `charge.refunded` and `dispute.created`. Each event is `{ id, type, created, data }` and is signed: header `fakepay-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">` with the secret given to the provider at start. Delivery is by pull: `GET /v1/webhooks/pending` returns `{ data: [{ id, type, headers, rawBody }] }` and empties the queue. The merchant side passes `headers` and `rawBody` to the plugin unchanged. An event is queued at the moment its state change happens, so a webhook can be waiting before the browser return is processed. A start option can queue every event twice.