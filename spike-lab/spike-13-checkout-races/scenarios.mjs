// UNTESTED DRAFT
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { mulberry32, int, shuffle } from '../lib/rng.mjs';
import { seedVariants } from '../lib-stock/schema.mjs';
import { MIN, advanceTo, vnow } from './virtual-time.mjs';
import { HOLD_MS, beginAuthorization, completeCart, naiveCompleteCart, onWebhook, startPayment, tick } from './checkout.mjs';
import { checkRun, driveTimeline, makeCtx, pendingCount } from './harness.mjs';

const childPath = fileURLToPath(new URL('./child.mjs', import.meta.url));
const AMOUNT = 1999;

// A: the hold expires while the payment is being authorized; a rival cart takes the unit as soon as it is released.
export async function scenarioA(env, seed) {
  const rng = mulberry32(seed);
  const runId = `a-${seed}`;
  const extension = rng() < 0.5;
  const ctx = await makeCtx(env, runId, extension);
  const [variantId] = await seedVariants(env.pool, 1, 1);
  const cartId = randomUUID();
  const rivalId = randomUUID();
  const latency = int(rng, 30_000, 240_000);
  const authStart = 14 * MIN;
  const ready = authStart + latency;
  const browserAt = ready + int(rng, 0, 2 * MIN);
  let rivalHolds = false;
  await driveTimeline(
    ctx,
    [
      { at: 0, run: () => startPayment(ctx, { cartId, variantId, qty: 1, amount: AMOUNT }) },
      { at: authStart, run: () => beginAuthorization(ctx, cartId, latency) },
      { at: browserAt, run: () => completeCart(ctx, cartId, { source: 'browser' }) }
    ],
    browserAt + 16 * MIN,
    {
      onTick: async (now) => {
        if (rivalHolds || now < HOLD_MS) return;
        const taken = await startPayment(ctx, { cartId: rivalId, variantId, qty: 1, amount: AMOUNT });
        rivalHolds = taken.ok;
      }
    }
  );
  return checkRun(env.pool, runId);
}

// B: the webhook and the browser return arrive within 500 ms of virtual time, with duplicates and retries,
// as concurrent calls on separate connections with small real jitter. naive = true is the control.
export async function scenarioB(env, seed, { naive = false } = {}) {
  const rng = mulberry32(seed);
  const runId = `${naive ? 'n' : 'b'}-${seed}`;
  const extension = rng() < 0.5;
  const ctx = await makeCtx(env, runId, extension);
  const [variantId] = await seedVariants(env.pool, 1, 1);
  const cartId = randomUUID();
  const latency = int(rng, 30_000, 240_000);
  const deliverAt = MIN + latency + int(rng, 0, 500);
  const complete = naive ? naiveCompleteCart : completeCart;
  const calls = shuffle(rng, [...Array(int(rng, 1, 2)).fill('webhook'), ...Array(int(rng, 1, 4)).fill('browser')]);
  const jitters = calls.map(() => int(rng, 0, 4));
  await driveTimeline(
    ctx,
    [
      { at: 0, run: () => startPayment(ctx, { cartId, variantId, qty: 1, amount: AMOUNT }) },
      { at: MIN, run: () => beginAuthorization(ctx, cartId, latency) },
      {
        at: deliverAt,
        run: () =>
          Promise.all(
            calls.map(async (kind, i) => {
              await sleep(jitters[i]);
              if (kind === 'webhook') return onWebhook(ctx, { type: 'payment.authorized', cart_id: cartId }, complete);
              return complete(ctx, cartId, { source: 'browser' });
            })
          )
      }
    ],
    deliverAt + (naive ? 0 : 16 * MIN),
    { ticks: !naive }
  );
  return checkRun(env.pool, runId, { ordersTable: naive ? 'orders_naive' : 'orders' });
}

// Starts the payment flow in a real child process, waits for its marker, and sends a real SIGKILL.
async function runChildAndKill(env, params) {
  const child = spawn(
    process.execPath,
    [
      childPath, '--run', params.runId, '--cart', params.cartId, '--variant', params.variantId,
      '--marker', String(params.marker), '--latency', String(params.latency), '--extension', params.extension ? '1' : '0'
    ],
    { env: { ...process.env, SPIKE_PG_URL: env.url }, stdio: ['ignore', 'pipe', 'inherit'] }
  );
  const exited = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })));
  const seen = new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error('the child never reached its marker')), 60_000);
    child.stdout.on('data', (chunk) => {
      buffer += chunk;
      if (buffer.includes(`MARKER ${params.marker}\n`)) {
        clearTimeout(timer);
        resolve();
      }
    });
    exited.then((info) => {
      clearTimeout(timer);
      reject(new Error(`the child exited before its marker (${info.code ?? info.signal})`));
    });
  });
  try {
    await seen;
  } catch (error) {
    child.kill('SIGKILL');
    throw error;
  }
  child.kill('SIGKILL');
  const info = await exited;
  return info.signal === 'SIGKILL';
}

// C: kill after authorization. marker 1 = before the provider call, 2 = after the provider authorized but before
// the database recorded it, 3 = after the database recorded it, 4 = inside the order transaction before commit,
// 5 = after the commit before replying. Afterwards reconciliation runs once per virtual minute.
export async function scenarioC(env, seed, { marker } = {}) {
  const rng = mulberry32(seed);
  const runId = `c-${seed}`;
  const extension = rng() < 0.5;
  const chosen = marker ?? int(rng, 1, 5);
  const latency = int(rng, 30_000, 240_000);
  const ctx = await makeCtx(env, runId, extension);
  const [variantId] = await seedVariants(env.pool, 1, 1);
  const cartId = randomUUID();
  const killed = await runChildAndKill(env, { runId, cartId, variantId, marker: chosen, latency, extension });
  const after = await vnow(env.pool, runId);
  const charge = await env.pool.query('select ready_at_vms from fp_charges where cart_id = $1', [cartId]);
  const limit = Math.max(after, charge.rowCount > 0 ? Number(charge.rows[0].ready_at_vms) : 0) + 15 * MIN;
  let t = after;
  while ((await pendingCount(env.pool, runId)) > 0 && t < limit) {
    t += MIN;
    await advanceTo(env.pool, runId, t);
    await tick(ctx);
  }
  return { ...(await checkRun(env.pool, runId)), killed, marker: chosen };
}