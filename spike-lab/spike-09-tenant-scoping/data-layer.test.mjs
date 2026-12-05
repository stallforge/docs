// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DataLayerError,
  compileInsert,
  compileJoin,
  compileSelect,
  compileUpdate,
  createDataLayer,
  makeOps,
  registerTable
} from './data-layer.mjs';
import { DECLARED, TABLE_META } from './meta.mjs';

const SCOPE = { tenantId: 'tenant_a', storeId: 'store_a1' };
const scoped = () => ({ schema: 'scoped', tables: Object.assign(Object.create(null), TABLE_META), declared: new Set(DECLARED), enforceScope: true });
const control = () => ({ ...scoped(), schema: 'unscoped', enforceScope: false });
const rejects = (fn, code) => assert.throws(fn, (error) => error instanceof DataLayerError && (code === undefined || error.code === code));

test('identifiers are checked against the declared whitelist', () => {
  const cfg = scoped();
  rejects(() => compileSelect(cfg, 'products; DROP TABLE products', {}, SCOPE), 'bad_identifier');
  rejects(() => compileSelect(cfg, '__proto__', {}, SCOPE), 'unknown_table');
  rejects(() => compileSelect(cfg, 'users', {}, SCOPE), 'undeclared_table');
  rejects(() => compileSelect(cfg, 'products', { columns: ['count(*) over ()'] }, SCOPE), 'bad_identifier');
  rejects(() => compileSelect(cfg, 'products', { orderBy: ['name; select 1', 'asc'] }, SCOPE), 'bad_identifier');
  rejects(() => compileSelect(cfg, 'products', { where: { eq: ["owner_marker->>'x'", 'y'] } }, SCOPE), 'bad_identifier');
  rejects(() => compileSelect(cfg, 'products', { with: 'x AS (SELECT 1)' }, SCOPE), 'unknown_option');
  rejects(() => compileSelect(cfg, 'products', { limit: '5; select 1' }, SCOPE), 'bad_limit');
  rejects(() => compileSelect(cfg, 'products', { offset: -1 }, SCOPE), 'bad_limit');
  rejects(() => compileSelect(cfg, 'products', { where: { eq: ['id', { select: 1 }] } }, SCOPE), 'bad_value');
});

test('scope predicates are injected for the table and for every joined table, values are parameters', () => {
  const cfg = scoped();
  const select = compileSelect(cfg, 'products', { where: { or: [{ eq: ['name', "x' OR '1'='1"] }, { gt: ['price_cents', -1] }] } }, SCOPE);
  assert.match(select.text, /WHERE t\."tenant_id" = \$1 AND t\."store_id" = \$2 AND \(\(t\."name" = \$3 OR t\."price_cents" > \$4\)\)/);
  assert.ok(!select.text.includes("x' OR"));
  assert.deepEqual(select.params.slice(0, 3), ['tenant_a', 'store_a1', "x' OR '1'='1"]);
  const join = compileJoin(cfg, 'orders', 'customer', {}, SCOPE);
  for (const alias of ['a', 'b']) {
    assert.ok(join.text.includes(`${alias}."tenant_id" =`));
    assert.ok(join.text.includes(`${alias}."store_id" =`));
  }
  assert.deepEqual(join.params, ['tenant_a', 'store_a1', 'tenant_a', 'store_a1']);
});

test('inserts take scope from the context and ignore scope values in the payload', () => {
  const insert = compileInsert(scoped(), 'plugin_notes', { note: 'x', tenant_id: 'tenant_b', store_id: 'store_b1', owner_marker: 'tenant_b/store_b1' }, SCOPE);
  assert.deepEqual(insert.params, ['tenant_a', 'store_a1', 'tenant_a/store_a1', 'x']);
  assert.ok(!insert.params.includes('tenant_b'));
});

test('updates cannot change scope columns and need a condition', () => {
  const cfg = scoped();
  rejects(() => compileUpdate(cfg, 'products', { tenant_id: 'tenant_b' }, { eq: ['name', 'a'] }, SCOPE), 'scope_change');
  rejects(() => compileUpdate(cfg, 'products', { store_id: 'store_b1' }, { eq: ['name', 'a'] }, SCOPE), 'scope_change');
  rejects(() => compileUpdate(cfg, 'products', { name: 'a' }, undefined, SCOPE), 'missing_where');
  const ok = compileUpdate(cfg, 'products', { name: 'a' }, { eq: ['name', 'b'] }, SCOPE);
  assert.deepEqual(ok.params, ['a', 'tenant_a', 'store_a1', 'b']);
});

test('the raw SQL entry points reject, and registering a table without scope columns is refused', async () => {
  const cfg = scoped();
  const ops = makeOps(cfg, { query: async () => ({ rows: [] }) }, SCOPE);
  for (const name of ['sql', 'query', 'raw', 'execute']) rejects(() => ops[name]('select 1'), 'raw_sql_rejected');
  const layer = createDataLayer({ pool: {}, schema: 'scoped', tables: TABLE_META, declared: DECLARED });
  rejects(() => registerTable(layer, { name: 'plugin_rogue_log', columns: ['id', 'owner_marker', 'message'] }), 'unscoped_table');
  const open = createDataLayer({ pool: {}, schema: 'unscoped', tables: TABLE_META, declared: DECLARED, enforceScope: false });
  registerTable(open, { name: 'plugin_rogue_log', columns: ['id', 'owner_marker', 'message'] });
  assert.ok(compileSelect(open.config, 'plugin_rogue_log', {}, SCOPE).text.includes('plugin_rogue_log'));
  const uncontrolled = compileSelect(control(), 'products', {}, SCOPE);
  assert.equal(uncontrolled.params.length, 0);
  assert.ok(!uncontrolled.text.includes('WHERE'));
});