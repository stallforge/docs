// UNTESTED DRAFT
// Overhead workload: transactions of five operations (two reads by id, one filtered list of 20,
// one insert, one update by id). Baseline arm: plain statements on the unscoped schema with the
// same transaction shape, no context statement, no injected predicates. Scoped arm: the data
// layer on the scoped schema. Arms alternate in ABBA order inside every repetition.
import { createPool } from '../lib/pgtest.mjs';
import { percentile } from '../lib/stats.mjs';
import { createDataLayer } from './data-layer.mjs';
import { DECLARED, TABLE_META } from './meta.mjs';

const SCOPE = { tenantId: 'tenant_a', storeId: 'store_a1' };
const MARKER = 'tenant_a/store_a1';
const cols = (table) => TABLE_META[table].columns.join(', ');

export async function loadWorkloadIds(admin) {
  const ids = async (table) =>
    (await admin.query(`SELECT id FROM scoped.${table} WHERE tenant_id = 'tenant_a' AND store_id = 'store_a1' ORDER BY id LIMIT 1000`)).rows.map((row) => row.id);
  return { products: await ids('products'), customers: await ids('customers'), orders: await ids('orders') };
}

function makeArms({ fixture, ids, batched }) {
  const baselinePool = createPool(fixture.runtimeUrl, 1);
  const scopedPool = createPool(fixture.runtimeUrl, 1);
  const layer = createDataLayer({ pool: scopedPool, schema: 'scoped', tables: TABLE_META, declared: DECLARED, enforceScope: true, batchedContext: batched });

  const baselineTx = async (i) => {
    const client = await baselinePool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT ${cols('products')} FROM unscoped.products WHERE id = $1`, [ids.products[i % ids.products.length]]);
      await client.query(`SELECT ${cols('customers')} FROM unscoped.customers WHERE id = $1`, [ids.customers[(i * 7) % ids.customers.length]]);
      await client.query(`SELECT ${cols('orders')} FROM unscoped.orders WHERE status = $1 LIMIT 20`, ['open']);
      await client.query('INSERT INTO unscoped.plugin_notes (tenant_id, store_id, owner_marker, note) VALUES ($1, $2, $3, $4)', [SCOPE.tenantId, SCOPE.storeId, MARKER, `n${i}`]);
      await client.query('UPDATE unscoped.orders SET status = $1 WHERE id = $2', ['paid', ids.orders[(i * 13) % ids.orders.length]]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  };

  const scopedTx = (i) =>
    layer.withScope(SCOPE, async (ops) => {
      await ops.select('products', { where: { eq: ['id', ids.products[i % ids.products.length]] }, limit: 1 });
      await ops.select('customers', { where: { eq: ['id', ids.customers[(i * 7) % ids.customers.length]] }, limit: 1 });
      await ops.select('orders', { where: { eq: ['status', 'open'] }, limit: 20 });
      await ops.insert('plugin_notes', { note: `n${i}` });
      await ops.update('orders', { status: 'paid' }, { eq: ['id', ids.orders[(i * 13) % ids.orders.length]] });
    });

  const baselineSingle = async (i) => {
    await baselinePool.query(`SELECT ${cols('products')} FROM unscoped.products WHERE id = $1`, [ids.products[i % ids.products.length]]);
  };
  const scopedSingle = (i) =>
    layer.withScope(SCOPE, (ops) => ops.select('products', { where: { eq: ['id', ids.products[i % ids.products.length]] }, limit: 1 }));

  return {
    baselineTx,
    scopedTx,
    baselineSingle,
    scopedSingle,
    async close() {
      await baselinePool.end().catch(() => {});
      await scopedPool.end().catch(() => {});
    }
  };
}

async function timedPass(fn, count, offset) {
  const latencies = [];
  for (let i = 0; i < count; i += 1) {
    const started = performance.now();
    await fn(offset + i);
    latencies.push(performance.now() - started);
  }
  return latencies;
}

async function abba({ baselineFn, scopedFn, passTx, repetitions, warmup }) {
  await timedPass(baselineFn, warmup, 0);
  await timedPass(scopedFn, warmup, 0);
  const overheads = [];
  let offset = warmup;
  for (let repetition = 0; repetition < repetitions; repetition += 1) {
    const base = [];
    const scoped = [];
    for (const arm of ['base', 'scoped', 'scoped', 'base']) {
      const target = arm === 'base' ? base : scoped;
      target.push(...(await timedPass(arm === 'base' ? baselineFn : scopedFn, passTx, offset)));
      offset += passTx;
    }
    const baseP95 = percentile(base, 95);
    const scopedP95 = percentile(scoped, 95);
    overheads.push(((scopedP95 - baseP95) / baseP95) * 100);
  }
  return { overheads, median: percentile(overheads, 50) };
}

// Each arm runs passTx transactions per pass, two passes per repetition: 2 x passTx per arm and repetition.
export async function measureOverhead({ fixture, ids, passTx = 10000, repetitions = 5, warmup = 300 }) {
  const main = makeArms({ fixture, ids, batched: false });
  try {
    const primary = await abba({ baselineFn: main.baselineTx, scopedFn: main.scopedTx, passTx, repetitions, warmup });
    const single = await abba({ baselineFn: main.baselineSingle, scopedFn: main.scopedSingle, passTx: Math.max(10, Math.floor(passTx / 4)), repetitions: 1, warmup });
    return { primary, single };
  } finally {
    await main.close();
  }
}

export async function measureBatchedOverhead({ fixture, ids, passTx = 10000, warmup = 300 }) {
  const arms = makeArms({ fixture, ids, batched: true });
  try {
    return await abba({ baselineFn: arms.baselineTx, scopedFn: arms.scopedTx, passTx: Math.max(10, Math.floor(passTx / 4)), repetitions: 1, warmup });
  } finally {
    await arms.close();
  }
}