// UNTESTED DRAFT
// Run normally (code generation allowed): shows that validation on the server rejects an invalid
// settings body with a readable error list and accepts a valid body.
import { Hono } from 'hono';
import { pathToFileURL } from 'node:url';
import { getValidator } from './validators.mjs';

const settingsSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['retries'],
  properties: {
    retries: { type: 'integer', minimum: 0, maximum: 10 },
    label: { type: 'string', minLength: 1 }
  }
};

export async function runServerValidationCheck() {
  const validate = getValidator(settingsSchema);
  const app = new Hono();
  app.post('/settings', async (c) => {
    const body = await c.req.json();
    if (!validate(body)) {
      return c.json({ errors: validate.errors.map((error) => `${error.instancePath || '/'} ${error.message}`) }, 400);
    }
    return c.json({ ok: true });
  });
  const send = (body) =>
    app.fetch(
      new Request('http://localhost/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      })
    );
  const invalid = await send({ retries: 'x', label: '' });
  const invalidBody = await invalid.json();
  const valid = await send({ retries: 3, label: 'ok' });
  return {
    invalid_rejected: invalid.status === 400,
    readable_errors:
      Array.isArray(invalidBody.errors) &&
      invalidBody.errors.length > 0 &&
      invalidBody.errors.every((entry) => typeof entry === 'string' && entry.length > 0),
    valid_accepted: valid.status === 200
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runServerValidationCheck();
  console.log(JSON.stringify(result));
  process.exit(result.invalid_rejected && result.readable_errors && result.valid_accepted ? 0 : 1);
}