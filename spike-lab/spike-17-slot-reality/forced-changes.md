<!-- UNTESTED DRAFT -->
# Forced SDK changes

These rows were found while writing the payment plugin from `SDK-DOCS.md` and `FAKEPAY-API.md` only. When the scenarios are run, add a row for every further gap that is met, and never delete a row. Each row needs every column. Severity is `blocks` (the plugin cannot be written correctly without the change) or `friction` (it can, with a workaround).

| id | area | what was missing or ambiguous | what the plugin needed | proposed sdk v0 change | severity |
|---|---|---|---|---|---|
| FC-1 | crypto | The documents offer no signing or hashing primitive | An HMAC to verify the signed webhook | Add a crypto area with hmac and constant-time compare, or document that Web Crypto is available to plugins | friction |
| FC-2 | inbound webhooks | The documents do not say how an inbound HTTP webhook reaches a plugin or that the raw body is kept byte for byte | A handler named handleWebhook that receives headers and the raw body | The slot contract names the webhook handler and guarantees the raw body and lowercase header names | blocks |
| FC-3 | data | No transaction and no unique key other than id, so the plugin inserts the event id first and processes second, and a failure between the two loses the event | Atomic de-duplication together with the state change | Add a transaction call or an insert-if-absent result, plus guidance that handlers are idempotent | friction |
| FC-4 | settings | Settings have no secret type, so the webhook secret is stored and shown like any other setting | Keep the webhook secret out of logs and admin screens | Add a write-only secret setting type | friction |
| FC-5 | data | Tables are not declared in the manifest and there are no indexes, so a lookup by order id needs list plus filter | Find a payment by order id | Declare tables, columns and indexes in the manifest | friction |
| FC-6 | network | fetch returns the body as text only and has no timeout or retry settings | Parse JSON by hand and bound the wait | Add a json helper and a per-call timeout | friction |
| FC-7 | events | Event names are free text and no catalog says which events a payment plugin must emit | Emit payment.status_changed so core can update orders | Define the payment slot events in the contract | friction |
| FC-8 | errors | The documents do not list the error codes the host expects from a payment handler | Throw codes such as refund_rejected and not_configured | The contract defines a closed list of error codes | friction |