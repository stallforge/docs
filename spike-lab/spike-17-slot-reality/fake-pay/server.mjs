// UNTESTED DRAFT
import http from 'node:http';
import { createHmac } from 'node:crypto';

const AMOUNT_RE = /^[1-9][0-9]*$/;

function errorBody(code, message) {
  return { error: { code, message } };
}

export async function startFakePay({ webhookSecret, host = '127.0.0.1' } = {}) {
  if (typeof webhookSecret !== 'string' || webhookSecret.length < 8) {
    throw new Error('webhookSecret of at least 8 characters is required');
  }
  const intents = new Map();
  const remembered = new Map();
  const options = { duplicateWebhooks: false };
  let pending = [];
  let intentSeq = 0;
  let eventSeq = 0;
  let refundSeq = 0;
  let disputeSeq = 0;
  let origin = '';

  const snap = (intent) => structuredClone(intent);

  function emit(type, data) {
    const event = { id: `evt_${++eventSeq}`, type, created: Math.floor(Date.now() / 1000), data };
    const rawBody = JSON.stringify(event);
    const digest = createHmac('sha256', webhookSecret).update(`${event.created}.${rawBody}`).digest('hex');
    const delivery = {
      id: event.id,
      type,
      headers: { 'fakepay-signature': `t=${event.created},v1=${digest}`, 'content-type': 'application/json' },
      rawBody
    };
    pending.push(delivery);
    if (options.duplicateWebhooks) pending.push(structuredClone(delivery));
  }

  function settle(intent) {
    if (intent.capture_method === 'automatic') {
      intent.status = 'succeeded';
      intent.amount_captured = intent.amount;
      emit('intent.succeeded', { intent: snap(intent) });
    } else {
      intent.status = 'requires_capture';
    }
  }

  const ok = (intent) => ({ status: 200, body: snap(intent) });
  const conflict = (message) => ({ status: 409, body: errorBody('invalid_state', message) });

  function withKey(req, scope, body, produce) {
    const key = req.headers['idempotency-key'];
    if (!key) return { status: 400, body: errorBody('idempotency_key_required', 'Idempotency-Key header is required') };
    const fingerprint = `${scope}|${JSON.stringify(body)}`;
    const prior = remembered.get(key);
    if (prior) {
      if (prior.fingerprint !== fingerprint) {
        return { status: 409, body: errorBody('idempotency_conflict', 'key was used with another request') };
      }
      return { ...prior.response, replay: true };
    }
    const response = produce();
    remembered.set(key, { fingerprint, response });
    return response;
  }

  function createIntent(req, body) {
    return withKey(req, 'create', body, () => {
      const captureMethod = body.capture_method ?? 'automatic';
      if (typeof body.amount !== 'string' || !AMOUNT_RE.test(body.amount)) {
        return { status: 422, body: errorBody('invalid_amount', 'amount must be a string of minor units') };
      }
      if (typeof body.currency !== 'string' || !/^[A-Z]{3}$/.test(body.currency)) {
        return { status: 422, body: errorBody('invalid_currency', 'currency must be three capital letters') };
      }
      if (!['automatic', 'manual'].includes(captureMethod)) {
        return { status: 422, body: errorBody('invalid_capture_method', 'capture_method is not valid') };
      }
      const intent = {
        id: `pi_${++intentSeq}`,
        object: 'intent',
        status: 'requires_confirmation',
        amount: body.amount,
        currency: body.currency,
        capture_method: captureMethod,
        amount_captured: '0',
        amount_refunded: '0',
        next_action: null
      };
      intents.set(intent.id, intent);
      return { status: 201, body: snap(intent) };
    });
  }

  function confirm(intent, body) {
    if (!['requires_confirmation', 'requires_payment_method'].includes(intent.status)) {
      return conflict(`cannot confirm an intent in ${intent.status}`);
    }
    switch (body.token) {
      case 'tok_ok':
        settle(intent);
        return ok(intent);
      case 'tok_decline':
        intent.status = 'requires_payment_method';
        return { status: 402, body: errorBody('card_declined', 'the card was declined') };
      case 'tok_3ds':
        intent.status = 'requires_action';
        intent.next_action = { type: 'redirect', url: `${origin}/v1/intents/${intent.id}/complete_action` };
        emit('intent.requires_action', { intent: snap(intent) });
        return ok(intent);
      default:
        return { status: 400, body: errorBody('invalid_token', 'unknown token') };
    }
  }

  function capture(req, intent, body) {
    return withKey(req, `capture:${intent.id}`, body, () => {
      if (intent.status !== 'requires_capture') return conflict(`cannot capture an intent in ${intent.status}`);
      const amount = body.amount_to_capture ?? intent.amount;
      if (typeof amount !== 'string' || !AMOUNT_RE.test(amount)) {
        return { status: 422, body: errorBody('invalid_amount', 'amount_to_capture must be a string of minor units') };
      }
      if (BigInt(amount) > BigInt(intent.amount)) {
        return { status: 422, body: errorBody('amount_too_large', 'amount_to_capture exceeds the intent amount') };
      }
      intent.status = 'succeeded';
      intent.amount_captured = amount;
      emit('intent.succeeded', { intent: snap(intent) });
      return ok(intent);
    });
  }

  function refund(req, intent, body) {
    return withKey(req, `refund:${intent.id}`, body, () => {
      if (intent.status !== 'succeeded') return conflict(`cannot refund an intent in ${intent.status}`);
      if (typeof body.amount !== 'string' || !AMOUNT_RE.test(body.amount)) {
        return { status: 422, body: errorBody('invalid_amount', 'amount must be a string of minor units') };
      }
      const total = BigInt(intent.amount_refunded) + BigInt(body.amount);
      if (total > BigInt(intent.amount_captured)) {
        return { status: 422, body: errorBody('refund_exceeds_captured', 'refunds would exceed the captured amount') };
      }
      intent.amount_refunded = total.toString();
      const record = { id: `re_${++refundSeq}`, amount: body.amount, status: 'succeeded' };
      emit('charge.refunded', { intent: snap(intent), refund: record });
      return { status: 201, body: { ...record, intent: snap(intent) } };
    });
  }

  function route(req, url, body) {
    const method = req.method;
    if (method === 'GET' && url.pathname === '/v1/webhooks/pending') {
      const data = pending;
      pending = [];
      return { status: 200, body: { data } };
    }
    if (method === 'POST' && url.pathname === '/v1/intents') return createIntent(req, body);
    const match = /^\/v1\/intents\/([A-Za-z0-9_]+)(?:\/([a-z_]+))?$/.exec(url.pathname);
    if (!match) return { status: 404, body: errorBody('not_found', 'no such route') };
    const intent = intents.get(match[1]);
    if (!intent) return { status: 404, body: errorBody('intent_not_found', 'no such intent') };
    const action = match[2] ?? null;
    if (method === 'GET' && action === null) return ok(intent);
    if (method !== 'POST') return { status: 405, body: errorBody('method_not_allowed', 'method is not allowed') };
    switch (action) {
      case 'confirm':
        return confirm(intent, body);
      case 'complete_action':
        if (intent.status !== 'requires_action') return conflict(`cannot complete an intent in ${intent.status}`);
        intent.next_action = null;
        settle(intent);
        return ok(intent);
      case 'capture':
        return capture(req, intent, body);
      case 'cancel':
        if (!['requires_confirmation', 'requires_payment_method', 'requires_action', 'requires_capture'].includes(intent.status)) {
          return conflict(`cannot cancel an intent in ${intent.status}`);
        }
        intent.status = 'canceled';
        intent.next_action = null;
        return ok(intent);
      case 'refunds':
        return refund(req, intent, body);
      case 'dispute': {
        if (intent.status !== 'succeeded') return conflict(`cannot dispute an intent in ${intent.status}`);
        const dispute = { id: `dp_${++disputeSeq}`, amount: intent.amount_captured, reason: 'fraudulent' };
        emit('dispute.created', { intent_id: intent.id, dispute });
        return { status: 201, body: dispute };
      }
      default:
        return { status: 404, body: errorBody('not_found', 'no such action') };
    }
  }

  function send(res, status, body, headers = {}) {
    res.writeHead(status, { 'content-type': 'application/json', ...headers });
    res.end(JSON.stringify(body));
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://local');
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 100_000) return send(res, 413, errorBody('too_large', 'body is too large'));
    }
    let body = {};
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        return send(res, 400, errorBody('invalid_json', 'body is not JSON'));
      }
    }
    const result = route(req, url, body);
    return send(res, result.status, result.body, result.replay ? { 'idempotent-replayed': 'true' } : {});
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      if (!res.headersSent) send(res, 500, errorBody('internal', String(error?.message ?? error)));
    });
  });
  await new Promise((resolve) => server.listen(0, host, resolve));
  const { port } = server.address();
  origin = `http://${host}:${port}`;

  return {
    url: origin,
    port,
    setOptions(next) {
      Object.assign(options, next);
    },
    drainWebhooks() {
      const queued = pending;
      pending = [];
      return queued;
    },
    async close() {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
  };
}