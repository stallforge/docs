// UNTESTED DRAFT
// System schema for both engines, plus the page and insert SQL builders shared by the adapter,
// the checksum code and the cutover. Identifiers are always double-quoted.
const col = (name, type, options = {}) => ({
  name,
  type,
  nullable: Boolean(options.nullable),
  ref: options.ref ?? null
});

export const TABLES = [
  {
    name: 'users',
    pk: ['id'],
    cols: [col('id', 'uuid'), col('email', 'text'), col('display_name', 'text'), col('active', 'bool'), col('created_at', 'ts'), col('profile_json', 'json')]
  },
  {
    name: 'roles',
    pk: ['id'],
    cols: [col('id', 'uuid'), col('name', 'text'), col('created_at', 'ts')]
  },
  {
    name: 'policies',
    pk: ['id'],
    cols: [col('id', 'uuid'), col('role_id', 'uuid', { ref: 'roles' }), col('rule_json', 'json'), col('created_at', 'ts')]
  },
  {
    name: 'role_assignments',
    pk: ['user_id', 'role_id'],
    cols: [col('user_id', 'uuid', { ref: 'users' }), col('role_id', 'uuid', { ref: 'roles' }), col('assigned_at', 'ts')]
  },
  {
    name: 'sessions',
    pk: ['id'],
    cols: [
      col('id', 'uuid'),
      col('user_id', 'uuid', { ref: 'users' }),
      col('token_hash', 'text'),
      col('created_at', 'ts'),
      col('last_seen_at', 'ts'),
      col('revoked', 'bool')
    ]
  },
  {
    name: 'settings',
    pk: ['key'],
    cols: [col('key', 'text'), col('value_json', 'json'), col('updated_at', 'ts')]
  },
  {
    name: 'secrets',
    pk: ['id'],
    cols: [col('id', 'uuid'), col('name', 'text'), col('nonce', 'bytes'), col('ciphertext', 'bytes'), col('created_at', 'ts')]
  },
  {
    name: 'plugin_registry',
    pk: ['id'],
    cols: [col('id', 'uuid'), col('name', 'text'), col('version', 'text'), col('enabled', 'bool'), col('manifest_json', 'json'), col('installed_at', 'ts')]
  },
  {
    name: 'audit_entries',
    pk: ['id'],
    cols: [
      col('id', 'uuid'),
      col('at', 'ts'),
      col('actor', 'text'),
      col('action', 'text'),
      col('target', 'text'),
      col('before_json', 'json', { nullable: true }),
      col('after_json', 'json', { nullable: true }),
      col('store_id', 'uuid', { nullable: true })
    ]
  },
  {
    name: 'rate_limit_counters',
    pk: ['key'],
    cols: [col('key', 'text'), col('count', 'int'), col('window_start', 'ts')]
  },
  {
    name: 'lockouts',
    pk: ['id'],
    cols: [col('id', 'uuid'), col('subject', 'text'), col('reason', 'text'), col('locked_at', 'ts'), col('until', 'ts')]
  },
  {
    name: 'scheduler_ticks',
    pk: ['id'],
    cols: [col('id', 'uuid'), col('job', 'text'), col('ticked_at', 'ts')]
  },
  {
    name: 'boot_record',
    pk: ['id'],
    copy: false,
    checks: ['"id" = 1', `"state" IN ('active', 'migrating', 'retired')`],
    cols: [
      col('id', 'int'),
      col('provider', 'text'),
      col('connection_ref', 'text'),
      col('generation', 'int'),
      col('state', 'text'),
      col('migration_id', 'text', { nullable: true }),
      col('source_checksum', 'text', { nullable: true }),
      col('target_checksum', 'text', { nullable: true })
    ]
  }
];

export const COPY_TABLES = TABLES.filter((table) => table.copy !== false);
export const STATIC_TABLES = ['users', 'roles', 'policies', 'role_assignments', 'settings', 'secrets', 'plugin_registry'];

const BY_NAME = new Map(TABLES.map((table) => [table.name, table]));

export function tableByName(name) {
  const table = BY_NAME.get(name);
  if (!table) throw new Error(`unknown table ${name}`);
  return table;
}

const SQLITE_TYPE = { uuid: 'TEXT', text: 'TEXT', bool: 'INTEGER', ts: 'TEXT', json: 'TEXT', bytes: 'BLOB', int: 'INTEGER' };
const PG_TYPE = { uuid: 'uuid', text: 'text', bool: 'boolean', ts: 'timestamptz', json: 'jsonb', bytes: 'bytea', int: 'integer' };
const PG_CAST = { uuid: '::uuid', text: '::text', bool: '::boolean', ts: '::timestamptz', json: '::jsonb', bytes: '::bytea', int: '::integer' };

function columnDdl(column, engine) {
  const type = engine === 'sqlite' ? SQLITE_TYPE[column.type] : PG_TYPE[column.type];
  const parts = [`"${column.name}"`, type];
  if (!column.nullable) parts.push('NOT NULL');
  if (engine === 'sqlite' && column.type === 'bool') parts.push(`CHECK ("${column.name}" IN (0, 1))`);
  return parts.join(' ');
}

function tableDdl(table, engine) {
  const lines = table.cols.map((column) => columnDdl(column, engine));
  lines.push(`PRIMARY KEY (${table.pk.map((name) => `"${name}"`).join(', ')})`);
  for (const column of table.cols) {
    if (column.ref) {
      const target = tableByName(column.ref);
      lines.push(`FOREIGN KEY ("${column.name}") REFERENCES "${column.ref}" ("${target.pk[0]}")`);
    }
  }
  for (const check of table.checks ?? []) lines.push(`CHECK (${check})`);
  const tail = engine === 'sqlite' ? ' STRICT' : '';
  return `CREATE TABLE "${table.name}" (\n  ${lines.join(',\n  ')}\n)${tail}`;
}

export function sqliteDdl() {
  return TABLES.map((table) => tableDdl(table, 'sqlite'));
}

export function pgDdl(table) {
  return tableDdl(table, 'pg');
}

export function pageSql(table, engine, { hasAfter, limit }) {
  const columns = table.cols.map((column) => `"${column.name}"`).join(', ');
  const keyExpr = table.pk.map((name) => {
    const column = table.cols.find((candidate) => candidate.name === name);
    return engine === 'pg' && column.type === 'text' ? `"${name}" COLLATE "C"` : `"${name}"`;
  });
  let text = `SELECT ${columns} FROM "${table.name}"`;
  if (hasAfter) {
    const marks = table.pk.map((name, index) => {
      if (engine !== 'pg') return '?';
      const column = table.cols.find((candidate) => candidate.name === name);
      return `$${index + 1}${PG_CAST[column.type]}`;
    });
    text += ` WHERE (${keyExpr.join(', ')}) > (${marks.join(', ')})`;
  }
  text += ` ORDER BY ${keyExpr.join(', ')} LIMIT ${Number(limit)}`;
  return text;
}

const insertCache = new Map();

export function insertSql(table, rowCount) {
  const cacheKey = `${table.name}:${rowCount}`;
  const cached = insertCache.get(cacheKey);
  if (cached) return cached;
  const names = table.cols.map((column) => `"${column.name}"`).join(', ');
  const width = table.cols.length;
  const rows = [];
  for (let row = 0; row < rowCount; row += 1) {
    const marks = table.cols.map((column, index) => `$${row * width + index + 1}${PG_CAST[column.type]}`);
    rows.push(`(${marks.join(', ')})`);
  }
  const text = `INSERT INTO "${table.name}" (${names}) VALUES ${rows.join(', ')}`;
  insertCache.set(cacheKey, text);
  return text;
}

// Explicit type map, SQLite value to PostgreSQL parameter (no generic converter).
export function toPgValue(type, value) {
  if (value === null || value === undefined) return null;
  switch (type) {
    case 'bool':
      return value === 1 || value === true;
    case 'bytes':
      return Buffer.from(value);
    default:
      return value;
  }
}