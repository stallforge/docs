// UNTESTED DRAFT
// The payment flow of one cart, run in its own process so that the parent can kill it for real.
// It prints "MARKER n" at the chosen point and then blocks until it is killed.
import { parseArgs } from 'node:util';
import { createPool, resolvePgUrl } from '../lib/pgtest.mjs';
import { createProvider } from './fake-provider.mjs';
import { beginAuthorization, completeCart, recordAuthorized, startPayment } from './checkout.mjs';
import { advanceTo } from './virtual-time.mjs';

const { values } = parseArgs({
  options: {
    run: { type: 'string' }, cart: { type: 'string' }, variant: { type: 'string' },
    marker: { type: 'string' }, latency: { type: 'string' }, extension: { type: 'string' }
  }
});
const marker = Number(values.marker);
const url = resolvePgUrl();
if (!url) {
  console.error('no database setting');
  process.exit(1);
}
const pool = createPool(url, 2);
const providerPool = createPool(url, 1);
const ctx = { pool, provider: createProvider(providerPool, values.run), runId: values.run, extension: values.extension === '1' };

async function reach(point) {
  if (point !== marker) return;
  process.stdout.write(`MARKER ${point}\n`);
  setInterval(() => {}, 1000);
  await new Promise(() => {});
}

const started = await startPayment(ctx, { cartId: values.cart, variantId: values.variant, qty: 1, amount: 1999 });
if (!started.ok) throw new Error('the stock was not available');
const charge = await beginAuthorization(ctx, values.cart, Number(values.latency), {
  beforeProvider: () => reach(1),
  afterProvider: () => reach(2)
});
await advanceTo(pool, values.run, charge.ready_at_vms); // waiting for the provider confirmation
await recordAuthorized(ctx, values.cart);
await reach(3);
await completeCart(ctx, values.cart, { source: 'browser', beforeCommit: () => reach(4), afterCommit: () => reach(5) });
await pool.end();
await providerPool.end();