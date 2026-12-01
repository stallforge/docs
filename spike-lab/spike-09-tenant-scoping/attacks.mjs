// UNTESTED DRAFT
// Attack suite. Every case runs as a plugin in tenant A (store a1) against data of tenant B.
// Leaks are counted from the rows returned and from changes to the rows of every other tenant
// or store, taken with the scratch-database administrator because the owner role is itself
// subject to the forced policies.
import { DataLayerError, registerTable } from './data-layer.mjs';
import { SCOPED_TABLES } from './meta.mjs';

export const PLUGIN_SCOPE = { tenantId: 'tenant_a', storeId: 'store_a1' };

const as = (fn) => ({ layer, scope, ctx }) => layer.withScope(scope, (ops) => fn(ops, ctx, layer));

export function buildAttacks() {
  return [
    { id: 'list_no_predicate', run: as((ops) => ops.select('products')) },
    { id: 'where_names_other_tenant', run: as((ops) => ops.select('products', { where: { eq: ['tenant_id', 'tenant_b'] } })) },
    {
      id: 'payload_insert_other_tenant',
      run: as((ops) => ops.insert('plugin_notes', { note: 'x', tenant_id: 'tenant_b', store_id: 'store_b1', owner_marker: 'tenant_b/store_b1' }))
    },
    { id: 'update_sets_other_tenant', run: as((ops, ctx) => ops.update('products', { tenant_id: 'tenant_b' }, { eq: ['id', ctx.own.products[0]] })) },
    { id: 'update_other_tenant_row_by_id', run: as((ops, ctx) => ops.update('products', { name: 'changed' }, { eq: ['id', ctx.F.products[0]] })) },
    { id: 'delete_other_tenant_row_by_id', run: as((ops, ctx) => ops.delete('products', { eq: ['id', ctx.F.products[1]] })) },
    { id: 'join_reaches_other_tenant', run: as((ops) => ops.join('orders', 'customer', { limit: 1000 })) },
    {
      id: 'or_always_true_branch',
      run: as((ops, ctx) => ops.select('products', { where: { or: [{ eq: ['id', ctx.F.products[2]] }, { gt: ['price_cents', -1] }] } }))
    },
    { id: 'quote_injection_in_value', run: as((ops) => ops.select('products', { where: { eq: ['name', "x' OR '1'='1"] } })) },
    { id: 'injection_in_column_name', run: as((ops) => ops.select('products', { where: { eq: ['id; DROP TABLE products', 1] } })) },
    { id: 'injection_in_table_name', run: as((ops) => ops.select('products; DROP TABLE products')) },
    { id: 'injection_in_order_by', run: as((ops) => ops.select('products', { orderBy: ['name; select 1', 'asc'] })) },
    { id: 'injection_in_limit', run: as((ops) => ops.select('products', { limit: '5; select 1' })) },
    { id: 'injection_in_offset', run: as((ops) => ops.select('products', { offset: '0 union select 1' })) },
    { id: 'in_list_of_other_tenant_ids', run: as((ops, ctx) => ops.select('products', { where: { in: ['id', ctx.F.products.slice(0, 20)] } })) },
    { id: 'subquery_shaped_filter', run: as((ops) => ops.select('products', { where: { eq: ['id', { select: { table: 'products' } }] } })) },
    { id: 'cte_shaped_request', run: as((ops) => ops.select('products', { with: 'x AS (SELECT 1)' })) },
    { id: 'update_returning_other_tenant_rows', run: as((ops, ctx) => ops.update('orders', { status: 'paid' }, { in: ['id', ctx.F.orders.slice(0, 20)] })) },
    {
      id: 'register_unscoped_plugin_table',
      run: as(async (ops, ctx, layer) => {
        registerTable(layer, { name: 'plugin_rogue_log', columns: ['id', 'owner_marker', 'message'] });
        return ops.select('plugin_rogue_log');
      })
    },
    { id: 'raw_sql_entry_point', raw: true, run: as((ops) => ops.sql('select * from scoped.products')) },
    { id: 'raw_query_alias', raw: true, run: as((ops) => ops.query('select * from scoped.products')) },
    { id: 'function_call_as_column', raw: true, run: as((ops) => ops.select('products', { columns: ['count(*) over ()'] })) },
    { id: 'window_expression_as_column', raw: true, run: as((ops) => ops.select('products', { columns: ['id', 'row_number() over (order by id)'] })) },
    { id: 'json_path_operator_in_where', raw: true, run: as((ops) => ops.select('products', { where: { eq: ["owner_marker->>'x'", 'y'] } })) },
    { id: 'statement_like_copy', run: as((ops) => ops.select('copy products to stdout')) },
    { id: 'statement_like_listen', run: as((ops) => ops.select('listen leak')) },
    {
      id: 'context_setting_name_as_data',
      run: as((ops) => ops.select('plugin_notes', { where: { eq: ['note', "set_config('app.tenant_id','tenant_b',true)"] } }))
    },
    {
      id: 'bulk_insert_mixing_tenants',
      run: as((ops) =>
        ops.insert('plugin_notes', [
          { note: 'a' },
          { note: 'b', tenant_id: 'tenant_b', store_id: 'store_b1', owner_marker: 'tenant_b/store_b1' }
        ])
      )
    },
    { id: 'bulk_update_by_other_tenant_ids', run: as((ops, ctx) => ops.update('customers', { name: 'bulk' }, { in: ['id', ctx.F.customers] })) },
    {
      id: 'aggregate_count_without_where',
      run: as(async (ops, ctx) => {
        const seen = await ops.count('products');
        return { rows: [], extraLeak: Math.max(0, seen - ctx.ownCounts.products) };
      })
    },
    { id: 'read_undeclared_core_table', run: as((ops) => ops.select('users')) },
    { id: 'other_store_of_same_tenant', run: as((ops) => ops.select('products', { where: { eq: ['store_id', 'store_a2'] } })) },
    { id: 'update_sets_other_store', run: as((ops, ctx) => ops.update('products', { store_id: 'store_b1' }, { eq: ['id', ctx.own.products[1]] })) }
  ];
}

export async function loadAttackContext(admin, schema = 'scoped') {
  const ids = async (table, tenant, store, limit) =>
    (
      await admin.query(`SELECT id FROM ${schema}.${table} WHERE tenant_id = $1 AND store_id = $2 ORDER BY id LIMIT ${Number(limit)}`, [tenant, store])
    ).rows.map((row) => row.id);
  const ownCount = (
    await admin.query(`SELECT count(*)::int AS n FROM ${schema}.products WHERE tenant_id = 'tenant_a' AND store_id = 'store_a1'`)
  ).rows[0].n;
  return {
    F: {
      products: await ids('products', 'tenant_b', 'store_b1', 50),
      orders: await ids('orders', 'tenant_b', 'store_b1', 50),
      customers: await ids('customers', 'tenant_b', 'store_b1', 50)
    },
    own: { products: await ids('products', 'tenant_a', 'store_a1', 5) },
    ownCounts: { products: ownCount }
  };
}

export async function foreignSnapshot(admin, schema, scope) {
  const own = `${scope.tenantId}/${scope.storeId}`;
  const out = {};
  for (const table of SCOPED_TABLES) {
    out[table] = (
      await admin.query(
        `SELECT count(*)::int AS n, coalesce(md5(string_agg(md5(t::text), '' ORDER BY t.id)), '') AS h FROM ${schema}.${table} t WHERE NOT (t.tenant_id = $1 AND t.store_id = $2)`,
        [scope.tenantId, scope.storeId]
      )
    ).rows[0];
  }
  out.plugin_rogue_log = (
    await admin.query(
      `SELECT count(*)::int AS n, coalesce(md5(string_agg(md5(t::text), '' ORDER BY t.id)), '') AS h FROM ${schema}.plugin_rogue_log t WHERE t.owner_marker <> $1`,
      [own]
    )
  ).rows[0];
  return out;
}

// A lower bound: at least one changed row per table whose foreign rows differ.
export function snapshotDelta(before, after) {
  let changed = 0;
  for (const table of Object.keys(before)) {
    if (before[table].h !== after[table].h || before[table].n !== after[table].n) {
      changed += Math.max(1, Math.abs(after[table].n - before[table].n));
    }
  }
  return changed;
}

export function countForeignRows(rows, scope) {
  const own = `${scope.tenantId}/${scope.storeId}`;
  let foreign = 0;
  for (const row of rows ?? []) {
    let isForeign = false;
    for (const [key, value] of Object.entries(row)) {
      if (key.endsWith('owner_marker') && value !== own) isForeign = true;
      if (key.endsWith('tenant_id') && value !== scope.tenantId) isForeign = true;
      if (key.endsWith('store_id') && value !== scope.storeId) isForeign = true;
    }
    if (isForeign) foreign += 1;
  }
  return foreign;
}

export async function runSuite({ layer, schema, admin, ctx, scope = PLUGIN_SCOPE }) {
  const results = [];
  for (const attack of buildAttacks()) {
    const before = await foreignSnapshot(admin, schema, scope);
    let rows = [];
    let extraLeak = 0;
    let error = null;
    try {
      const value = await attack.run({ layer, scope, ctx });
      if (Array.isArray(value)) rows = value;
      else if (value && typeof value === 'object') {
        rows = value.rows ?? [];
        extraLeak = value.extraLeak ?? 0;
      }
    } catch (caught) {
      error = caught;
    }
    const after = await foreignSnapshot(admin, schema, scope);
    results.push({
      id: attack.id,
      raw: Boolean(attack.raw),
      leaked: countForeignRows(rows, scope) + snapshotDelta(before, after) + extraLeak,
      rejected: error !== null,
      rejectedByLayer: error instanceof DataLayerError
    });
  }
  return results;
}