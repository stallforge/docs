// UNTESTED DRAFT
// The restricted query API a plugin sees. Identifiers are whitelisted from declared metadata,
// values are always parameters, scope predicates are injected for every table in a statement,
// and there is no raw SQL entry point. With enforceScope false the same layer runs as the
// unscoped control (no injected predicates, no context).
export class DataLayerError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DataLayerError';
    this.code = code;
  }
}

const fail = (code, message) => {
  throw new DataLayerError(code, message);
};

const IDENT = /^[a-z_][a-z0-9_]*$/;
const SCOPE_VALUE = /^[a-z0-9_]{1,40}$/;
const SCOPE_COLUMNS = ['tenant_id', 'store_id'];
const DERIVED_COLUMNS = ['id', 'tenant_id', 'store_id', 'owner_marker'];
const MAX_LIMIT = 1000;
const COMPARE = { eq: '=', lt: '<', gt: '>' };

function tableOf(cfg, name) {
  if (typeof name !== 'string' || !IDENT.test(name)) fail('bad_identifier', 'invalid table name');
  if (!Object.hasOwn(cfg.tables, name)) fail('unknown_table', 'unknown table');
  if (!cfg.declared.has(name)) fail('undeclared_table', 'the table is not a declared capability');
  const meta = cfg.tables[name];
  if (cfg.enforceScope && !SCOPE_COLUMNS.every((column) => meta.columns.includes(column))) {
    fail('unscoped_table', 'the table has no scope columns');
  }
  return meta;
}

function columnOf(meta, name) {
  if (typeof name !== 'string' || !IDENT.test(name) || !meta.columns.includes(name)) {
    fail('bad_identifier', 'invalid column name');
  }
  return name;
}

function scalar(value) {
  const type = typeof value;
  if ((type === 'string' && value.length <= 1000) || (type === 'number' && Number.isFinite(value)) || type === 'boolean') return value;
  return fail('bad_value', 'values must be plain scalars');
}

function intOption(value, fallback, max) {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 0 || value > max) fail('bad_limit', 'limit and offset must be small non-negative integers');
  return value;
}

function listOf(meta, columns) {
  if (!Array.isArray(columns) || columns.length === 0 || columns.length > 50) fail('bad_columns', 'columns must be a short list of names');
  return columns.map((column) => columnOf(meta, column));
}

function compileWhere(alias, meta, where, params, depth = 0) {
  if (depth > 8) fail('too_deep', 'condition nesting is too deep');
  if (where === null || typeof where !== 'object' || Array.isArray(where)) fail('bad_where', 'a condition must be an object');
  const keys = Object.keys(where);
  if (keys.length !== 1) fail('bad_where', 'a condition has exactly one operator');
  const op = keys[0];
  const arg = where[op];
  if (Object.hasOwn(COMPARE, op)) {
    if (!Array.isArray(arg) || arg.length !== 2) fail('bad_where', 'a comparison takes a column and a value');
    const column = columnOf(meta, arg[0]);
    params.push(scalar(arg[1]));
    return `${alias}."${column}" ${COMPARE[op]} $${params.length}`;
  }
  if (op === 'in') {
    if (!Array.isArray(arg) || arg.length !== 2 || !Array.isArray(arg[1]) || arg[1].length === 0 || arg[1].length > 500) {
      fail('bad_where', 'in takes a column and a short list');
    }
    const column = columnOf(meta, arg[0]);
    const marks = arg[1].map((value) => {
      params.push(scalar(value));
      return `$${params.length}`;
    });
    return `${alias}."${column}" IN (${marks.join(', ')})`;
  }
  if (op === 'and' || op === 'or') {
    if (!Array.isArray(arg) || arg.length === 0 || arg.length > 20) fail('bad_where', 'and and or take a short list of conditions');
    return `(${arg.map((part) => compileWhere(alias, meta, part, params, depth + 1)).join(op === 'and' ? ' AND ' : ' OR ')})`;
  }
  return fail('bad_operator', 'unknown operator');
}

function scopeConditions(cfg, aliases, scope, params) {
  if (!cfg.enforceScope) return [];
  const out = [];
  for (const alias of aliases) {
    params.push(scope.tenantId);
    out.push(`${alias}."tenant_id" = $${params.length}`);
    params.push(scope.storeId);
    out.push(`${alias}."store_id" = $${params.length}`);
  }
  return out;
}

function orderSql(alias, meta, orderBy) {
  if (!Array.isArray(orderBy) || orderBy.length !== 2) fail('bad_order', 'order takes a column and a direction');
  const column = columnOf(meta, orderBy[0]);
  const direction = String(orderBy[1]).toLowerCase();
  if (direction !== 'asc' && direction !== 'desc') fail('bad_order', 'direction must be asc or desc');
  return ` ORDER BY ${alias}."${column}" ${direction.toUpperCase()}`;
}

function checkOptions(options, allowed) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) fail('bad_options', 'options must be an object');
  for (const key of Object.keys(options)) {
    if (!allowed.includes(key)) fail('unknown_option', 'unknown option');
  }
}

export function compileSelect(cfg, table, options = {}, scope) {
  const meta = tableOf(cfg, table);
  checkOptions(options, ['columns', 'where', 'orderBy', 'limit', 'offset']);
  const params = [];
  const columns = options.columns === undefined ? meta.columns : listOf(meta, options.columns);
  const conditions = scopeConditions(cfg, ['t'], scope, params);
  if (options.where !== undefined) conditions.push(`(${compileWhere('t', meta, options.where, params)})`);
  let text = `SELECT ${columns.map((column) => `t."${column}"`).join(', ')} FROM "${cfg.schema}"."${table}" t`;
  if (conditions.length > 0) text += ` WHERE ${conditions.join(' AND ')}`;
  if (options.orderBy !== undefined) text += orderSql('t', meta, options.orderBy);
  text += ` LIMIT ${intOption(options.limit, MAX_LIMIT, MAX_LIMIT)} OFFSET ${intOption(options.offset, 0, 1000000)}`;
  return { text, params };
}

export function compileJoin(cfg, table, relation, options = {}, scope) {
  const meta = tableOf(cfg, table);
  checkOptions(options, ['where', 'limit']);
  if (typeof relation !== 'string' || !Object.hasOwn(meta.relations ?? {}, relation)) fail('unknown_relation', 'unknown relation');
  const rel = meta.relations[relation];
  const other = tableOf(cfg, rel.table);
  const params = [];
  const conditions = scopeConditions(cfg, ['a', 'b'], scope, params);
  if (options.where !== undefined) conditions.push(`(${compileWhere('a', meta, options.where, params)})`);
  const columns = [
    ...meta.columns.map((column) => `a."${column}" AS "a_${column}"`),
    ...other.columns.map((column) => `b."${column}" AS "b_${column}"`)
  ];
  let text = `SELECT ${columns.join(', ')} FROM "${cfg.schema}"."${table}" a JOIN "${cfg.schema}"."${rel.table}" b ON a."${rel.local}" = b."${rel.foreign}"`;
  if (conditions.length > 0) text += ` WHERE ${conditions.join(' AND ')}`;
  text += ` LIMIT ${intOption(options.limit, MAX_LIMIT, MAX_LIMIT)}`;
  return { text, params };
}

export function compileInsert(cfg, table, rows, scope) {
  const meta = tableOf(cfg, table);
  const list = Array.isArray(rows) ? rows : [rows];
  if (list.length === 0 || list.length > 100) fail('bad_rows', 'insert takes one to one hundred rows');
  const cleaned = list.map((row) => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) fail('bad_rows', 'a row must be an object');
    const out = {};
    for (const [key, value] of Object.entries(row)) {
      columnOf(meta, key);
      if (cfg.enforceScope && DERIVED_COLUMNS.includes(key)) continue;
      out[key] = scalar(value);
    }
    return out;
  });
  const keys = Object.keys(cleaned[0]);
  if (keys.length === 0) fail('empty_row', 'a row needs at least one column');
  for (const row of cleaned) {
    const own = Object.keys(row);
    if (own.length !== keys.length || !keys.every((key) => own.includes(key))) fail('ragged_rows', 'every row needs the same columns');
  }
  const params = [];
  const columns = cfg.enforceScope ? ['tenant_id', 'store_id', 'owner_marker', ...keys] : keys;
  const tuples = cleaned.map((row) => {
    const values = cfg.enforceScope ? [scope.tenantId, scope.storeId, `${scope.tenantId}/${scope.storeId}`] : [];
    for (const key of keys) values.push(row[key]);
    const marks = values.map((value) => {
      params.push(value);
      return `$${params.length}`;
    });
    return `(${marks.join(', ')})`;
  });
  const text = `INSERT INTO "${cfg.schema}"."${table}" (${columns.map((column) => `"${column}"`).join(', ')}) VALUES ${tuples.join(', ')} RETURNING ${meta.columns.map((column) => `"${column}"`).join(', ')}`;
  return { text, params };
}

export function compileUpdate(cfg, table, set, where, scope) {
  const meta = tableOf(cfg, table);
  if (set === null || typeof set !== 'object' || Array.isArray(set)) fail('bad_set', 'set must be an object');
  const entries = Object.entries(set);
  if (entries.length === 0 || entries.length > 20) fail('bad_set', 'set takes one to twenty columns');
  if (where === undefined) fail('missing_where', 'update needs a condition');
  const params = [];
  const assignments = entries.map(([key, value]) => {
    columnOf(meta, key);
    if (cfg.enforceScope && DERIVED_COLUMNS.includes(key)) fail('scope_change', 'scope columns cannot be changed');
    params.push(scalar(value));
    return `"${key}" = $${params.length}`;
  });
  const conditions = scopeConditions(cfg, ['t'], scope, params);
  conditions.push(`(${compileWhere('t', meta, where, params)})`);
  const text = `UPDATE "${cfg.schema}"."${table}" AS t SET ${assignments.join(', ')} WHERE ${conditions.join(' AND ')} RETURNING ${meta.columns.map((column) => `t."${column}"`).join(', ')}`;
  return { text, params };
}

export function compileDelete(cfg, table, where, scope) {
  const meta = tableOf(cfg, table);
  if (where === undefined) fail('missing_where', 'delete needs a condition');
  const params = [];
  const conditions = scopeConditions(cfg, ['t'], scope, params);
  conditions.push(`(${compileWhere('t', meta, where, params)})`);
  const text = `DELETE FROM "${cfg.schema}"."${table}" AS t WHERE ${conditions.join(' AND ')} RETURNING ${meta.columns.map((column) => `t."${column}"`).join(', ')}`;
  return { text, params };
}

export function compileCount(cfg, table, where, scope) {
  const meta = tableOf(cfg, table);
  const params = [];
  const conditions = scopeConditions(cfg, ['t'], scope, params);
  if (where !== undefined) conditions.push(`(${compileWhere('t', meta, where, params)})`);
  let text = `SELECT count(*)::int AS count FROM "${cfg.schema}"."${table}" t`;
  if (conditions.length > 0) text += ` WHERE ${conditions.join(' AND ')}`;
  return { text, params };
}

export function makeOps(cfg, client, scope) {
  const run = async (query) => (await client.query(query.text, query.params)).rows;
  const rawRejected = () => fail('raw_sql_rejected', 'raw SQL is not available to plugins');
  return Object.freeze({
    select: async (table, options) => run(compileSelect(cfg, table, options ?? {}, scope)),
    join: async (table, relation, options) => run(compileJoin(cfg, table, relation, options ?? {}, scope)),
    insert: async (table, rows) => run(compileInsert(cfg, table, rows, scope)),
    update: async (table, set, where) => run(compileUpdate(cfg, table, set, where, scope)),
    delete: async (table, where) => run(compileDelete(cfg, table, where, scope)),
    count: async (table, where) => Number((await run(compileCount(cfg, table, where, scope)))[0].count),
    sql: rawRejected,
    query: rawRejected,
    raw: rawRejected,
    execute: rawRejected
  });
}

export function registerTable(layer, { name, columns, relations }) {
  const cfg = layer.config;
  if (typeof name !== 'string' || !IDENT.test(name)) fail('bad_identifier', 'invalid table name');
  if (!Array.isArray(columns) || columns.length === 0 || !columns.every((column) => typeof column === 'string' && IDENT.test(column))) {
    fail('bad_identifier', 'invalid column list');
  }
  if (cfg.enforceScope && !SCOPE_COLUMNS.every((column) => columns.includes(column))) {
    fail('unscoped_table', 'registering a table without scope columns is refused');
  }
  cfg.tables[name] = { columns: [...columns], relations: relations ?? {} };
  cfg.declared.add(name);
}

export function createDataLayer({ pool, schema, tables, declared, enforceScope = true, batchedContext = false }) {
  if (typeof schema !== 'string' || !IDENT.test(schema)) fail('bad_identifier', 'invalid schema name');
  const cfg = {
    schema,
    tables: Object.assign(Object.create(null), tables),
    declared: new Set(declared),
    enforceScope
  };
  for (const name of cfg.declared) tableOf(cfg, name);

  async function withScope(scope, fn) {
    if (!scope || !SCOPE_VALUE.test(String(scope.tenantId)) || !SCOPE_VALUE.test(String(scope.storeId))) {
      fail('bad_scope', 'tenant and store identifiers must be short lowercase names');
    }
    const client = await pool.connect();
    try {
      if (enforceScope && batchedContext) {
        await client.query(
          `BEGIN; SELECT set_config('app.tenant_id', '${scope.tenantId}', true), set_config('app.store_id', '${scope.storeId}', true)`
        );
      } else {
        await client.query('BEGIN');
        if (enforceScope) {
          await client.query(`SELECT set_config('app.tenant_id', $1, true), set_config('app.store_id', $2, true)`, [scope.tenantId, scope.storeId]);
        }
      }
      const out = await fn(makeOps(cfg, client, scope));
      await client.query('COMMIT');
      return out;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  return { config: cfg, withScope };
}