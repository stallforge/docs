// UNTESTED DRAFT
import { randomUUID } from 'node:crypto';

// One redemption: a guarded per-customer counter, then the guarded global counter, then the redemption row,
// all in one transaction. Both counters use the same guarded conditional increment as the stock reservation.
export async function redeemPromotion(pool, { code, customerId, cartId }) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const own = await client.query(
      `insert into promotion_customer_use (code, customer_id, used) values ($1, $2, 1)
       on conflict (code, customer_id) do update set used = promotion_customer_use.used + 1
       where promotion_customer_use.used < (select per_customer_limit from promotions where code = $1)
       returning used`,
      [code, customerId]
    );
    if (own.rowCount === 0) {
      await client.query('rollback');
      return 'customer_limit';
    }
    const capped = await client.query(
      'update promotions set used = used + 1 where code = $1 and used < max_uses returning code',
      [code]
    );
    if (capped.rowCount === 0) {
      await client.query('rollback');
      return 'cap_reached';
    }
    await client.query(
      'insert into promotion_redemptions (id, code, customer_id, cart_id) values ($1, $2, $3, $4)',
      [randomUUID(), code, customerId, cartId]
    );
    await client.query('commit');
    return 'ok';
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function scalar(pool, sql, params) {
  const result = await pool.query(sql, params);
  return Number(Object.values(result.rows[0])[0]);
}

// A promotion with a cap, redeemed concurrently by many different customers.
export async function promoCap(pool, { customers = 1000, maxUses = 100, code = 'CAP' } = {}) {
  await pool.query('insert into promotions (code, max_uses, used, per_customer_limit) values ($1, $2, 0, 1000)', [code, maxUses]);
  const outcomes = await Promise.all(
    Array.from({ length: customers }, () => redeemPromotion(pool, { code, customerId: randomUUID(), cartId: randomUUID() }))
  );
  const redemptions = await scalar(pool, 'select count(*) from promotion_redemptions where code = $1', [code]);
  const used = await scalar(pool, 'select used from promotions where code = $1', [code]);
  return {
    attempts: customers,
    redemptions,
    over_redemptions: Math.max(0, redemptions - maxUses) + Math.abs(used - redemptions),
    refused: outcomes.filter((o) => o !== 'ok').length
  };
}

// A per-customer limit of one, with several concurrent attempts per customer.
export async function promoPerCustomer(pool, { customers = 300, attempts = 5, code = 'ONE_EACH' } = {}) {
  await pool.query('insert into promotions (code, max_uses, used, per_customer_limit) values ($1, $2, 0, 1)', [code, customers * attempts]);
  const ids = Array.from({ length: customers }, () => randomUUID());
  const calls = [];
  for (const customerId of ids) {
    for (let i = 0; i < attempts; i += 1) calls.push(redeemPromotion(pool, { code, customerId, cartId: randomUUID() }));
  }
  await Promise.all(calls);
  const violations = await scalar(
    pool,
    'select count(*) from (select customer_id from promotion_redemptions where code = $1 group by customer_id having count(*) > 1) t',
    [code]
  );
  const redemptions = await scalar(pool, 'select count(*) from promotion_redemptions where code = $1', [code]);
  return { attempts: customers * attempts, redemptions, per_customer_violations: violations };
}