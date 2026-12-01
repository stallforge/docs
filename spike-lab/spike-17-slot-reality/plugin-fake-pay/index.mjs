// UNTESTED DRAFT
// Written from SDK-DOCS.md and FAKEPAY-API.md only.
const SIGNATURE_TOLERANCE_SECONDS = 300;
const RANK = { created: 0, declined: 0, requires_action: 1, authorized: 2, captured: 3, voided: 3 };
const AMOUNT_RE = /^[1-9][0-9]*$/;

function problem(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function bigMax(a, b) {
  return BigInt(a) >= BigInt(b) ? a : b;
}

function mapStatus(providerStatus) {
  switch (providerStatus) {
    case 'requires_capture':
      return 'authorized';
    case 'succeeded':
      return 'captured';
    case 'requires_action':
      return 'requires_action';
    case 'canceled':
      return 'voided';
    case 'requires_payment_method':
      return 'declined';
    default:
      return 'created';
  }
}

function refundState(row) {
  if (row.refunded === '0') return 'none';
  return BigInt(row.refunded) >= BigInt(row.captured) ? 'refunded' : 'partially_refunded';
}

async function callProvider(sdk, method, path, { body = null, idempotencyKey = null } = {}) {
  const base = await sdk.settings.get('apiBase');
  if (!base) throw problem('not_configured', 'apiBase is not set');
  const headers = { 'content-type': 'application/json' };
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;
  const response = await sdk.network.fetch(`${base}${path}`, {
    method,
    headers,
    body: body === null ? null : JSON.stringify(body)
  });
  let json = null;
  try {
    json = JSON.parse(response.body);
  } catch {
    json = null;
  }
  return { status: response.status, json };
}

const providerCode = (result) => result.json?.error?.code ?? 'provider_error';
const succeeded = (result) => result.status >= 200 && result.status < 300;

async function applyIntent(sdk, sessionId, intent) {
  const row = await sdk.data.get('payments', sessionId);
  let status = mapStatus(intent.status);
  if (RANK[status] < RANK[row.status]) status = row.status;
  const patch = {
    status,
    captured: bigMax(row.captured, intent.amount_captured ?? '0'),
    refunded: bigMax(row.refunded, intent.amount_refunded ?? '0')
  };
  const changed = patch.status !== row.status || patch.captured !== row.captured || patch.refunded !== row.refunded;
  const updated = changed ? await sdk.data.update('payments', sessionId, patch) : row;
  if (patch.status !== row.status) {
    await sdk.events.emit('payment.status_changed', { sessionId, status: patch.status });
  }
  return updated;
}

async function hmacHex(secret, text) {
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(text));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function sameText(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

function parseSignature(header) {
  const parts = {};
  for (const piece of String(header).split(',')) {
    const index = piece.indexOf('=');
    if (index > 0) parts[piece.slice(0, index).trim()] = piece.slice(index + 1).trim();
  }
  return parts;
}

export default {
  async register(sdk) {
    await sdk.logger.info('fake-pay ready');
  }
};

export const handlers = {
  async createSession(input, sdk) {
    if (!input || typeof input.orderId !== 'string' || input.orderId === '') {
      throw problem('invalid_input', 'orderId is required');
    }
    if (typeof input.amount !== 'string' || !AMOUNT_RE.test(input.amount)) {
      throw problem('invalid_amount', 'amount must be a string of minor units');
    }
    if (typeof input.currency !== 'string' || !/^[A-Z]{3}$/.test(input.currency)) {
      throw problem('invalid_currency', 'currency must be three capital letters');
    }
    const captureMethod = input.captureMethod === 'manual' ? 'manual' : 'automatic';
    const result = await callProvider(sdk, 'POST', '/v1/intents', {
      body: { amount: input.amount, currency: input.currency, capture_method: captureMethod },
      idempotencyKey: `session-${input.orderId}`
    });
    if (!succeeded(result)) throw problem('provider_error', providerCode(result));
    const intent = result.json;
    try {
      await sdk.data.insert('payments', {
        id: intent.id,
        orderId: input.orderId,
        amount: input.amount,
        currency: input.currency,
        captureMethod,
        status: 'created',
        captured: '0',
        refunded: '0',
        disputed: false
      });
    } catch (error) {
      if (error?.code !== 'conflict') throw error;
    }
    const row = await sdk.data.get('payments', intent.id);
    return { sessionId: row.id, status: row.status };
  },

  async authorize(input, sdk) {
    await sdk.data.get('payments', input.sessionId);
    const result = await callProvider(sdk, 'POST', `/v1/intents/${input.sessionId}/confirm`, {
      body: { token: input.token }
    });
    if (result.status === 402) {
      await sdk.data.update('payments', input.sessionId, { status: 'declined' });
      return { status: 'declined', code: providerCode(result), redirectUrl: null };
    }
    if (!succeeded(result)) throw problem('provider_error', providerCode(result));
    const row = await applyIntent(sdk, input.sessionId, result.json);
    return { status: row.status, code: null, redirectUrl: result.json.next_action?.url ?? null };
  },

  async completeAction(input, sdk) {
    await sdk.data.get('payments', input.sessionId);
    const result = await callProvider(sdk, 'GET', `/v1/intents/${input.sessionId}`);
    if (!succeeded(result)) throw problem('provider_error', providerCode(result));
    const row = await applyIntent(sdk, input.sessionId, result.json);
    return { status: row.status };
  },

  async capture(input, sdk) {
    await sdk.data.get('payments', input.sessionId);
    const amount = typeof input.amount === 'string' ? input.amount : null;
    const result = await callProvider(sdk, 'POST', `/v1/intents/${input.sessionId}/capture`, {
      body: amount === null ? {} : { amount_to_capture: amount },
      idempotencyKey: `capture-${input.sessionId}-${amount ?? 'full'}`
    });
    if (!succeeded(result)) throw problem('capture_failed', providerCode(result));
    const row = await applyIntent(sdk, input.sessionId, result.json);
    return { status: row.status, captured: row.captured };
  },

  async voidPayment(input, sdk) {
    await sdk.data.get('payments', input.sessionId);
    const result = await callProvider(sdk, 'POST', `/v1/intents/${input.sessionId}/cancel`, { body: {} });
    if (!succeeded(result)) throw problem('void_failed', providerCode(result));
    const row = await applyIntent(sdk, input.sessionId, result.json);
    return { status: row.status };
  },

  async refund(input, sdk) {
    await sdk.data.get('payments', input.sessionId);
    if (typeof input.amount !== 'string' || !AMOUNT_RE.test(input.amount)) {
      throw problem('invalid_amount', 'amount must be a string of minor units');
    }
    if (typeof input.refundKey !== 'string' || input.refundKey === '') {
      throw problem('invalid_input', 'refundKey is required');
    }
    const result = await callProvider(sdk, 'POST', `/v1/intents/${input.sessionId}/refunds`, {
      body: { amount: input.amount },
      idempotencyKey: input.refundKey
    });
    if (result.status === 422) throw problem('refund_rejected', providerCode(result));
    if (!succeeded(result)) throw problem('provider_error', providerCode(result));
    const row = await applyIntent(sdk, input.sessionId, result.json.intent);
    return { status: refundState(row), refunded: row.refunded };
  },

  async handleWebhook(input, sdk) {
    const secret = await sdk.settings.get('webhookSecret');
    if (!secret) throw problem('not_configured', 'webhookSecret is not set');
    const parts = parseSignature(input.headers?.['fakepay-signature'] ?? '');
    const stamp = Number(parts.t);
    if (!Number.isInteger(stamp) || !parts.v1) throw problem('invalid_signature', 'signature header is not valid');
    const expected = await hmacHex(secret, `${stamp}.${input.rawBody}`);
    if (!sameText(expected, parts.v1)) throw problem('invalid_signature', 'signature does not match');
    if (Math.abs(Math.floor(Date.now() / 1000) - stamp) > SIGNATURE_TOLERANCE_SECONDS) {
      throw problem('stale_webhook', 'timestamp is outside the tolerance');
    }

    const event = JSON.parse(input.rawBody);
    try {
      await sdk.data.insert('webhook_events', { id: event.id, type: event.type });
    } catch (error) {
      if (error?.code === 'conflict') return { handled: true, duplicate: true, type: event.type };
      throw error;
    }

    const known = async (sessionId) => {
      try {
        await sdk.data.get('payments', sessionId);
        return true;
      } catch (error) {
        if (error?.code === 'not_found') return false;
        throw error;
      }
    };

    switch (event.type) {
      case 'intent.succeeded':
      case 'intent.requires_action':
      case 'charge.refunded': {
        const intent = event.data.intent;
        if (!(await known(intent.id))) return { handled: false, duplicate: false, type: event.type };
        await applyIntent(sdk, intent.id, intent);
        return { handled: true, duplicate: false, type: event.type };
      }
      case 'dispute.created': {
        const { dispute, intent_id: sessionId } = event.data;
        if (!(await known(sessionId))) return { handled: false, duplicate: false, type: event.type };
        await sdk.data.insert('disputes', {
          id: dispute.id,
          sessionId,
          amount: dispute.amount,
          reason: dispute.reason
        });
        await sdk.data.update('payments', sessionId, { disputed: true });
        await sdk.events.emit('payment.disputed', { sessionId, disputeId: dispute.id });
        return { handled: true, duplicate: false, type: event.type };
      }
      default:
        return { handled: false, duplicate: false, type: event.type };
    }
  },

  async getStatus(input, sdk) {
    const row = await sdk.data.get('payments', input.sessionId);
    return { ...row, refundStatus: refundState(row) };
  }
};