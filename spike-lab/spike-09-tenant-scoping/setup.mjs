// UNTESTED DRAFT
// Scratch database fixture: schemas scoped and unscoped with identical data, an owner role that
// owns the tables and a runtime role that the data layer uses. Role names and passwords are
// random per run and dropped at the end.
import { randomBytes } from 'node:crypto';
import { createPool, createScratchDb, resolvePgUrl } from '../lib/pgtest.mjs';
import { DEFAULT_SIZES, SCOPED_TABLES, TENANT_STORES } from './meta.mjs';

function urlFor(base, user, password) {
  const url = new URL(base);
  url.username = user;
  url['password'] = password;
  return url.toString();
}

const uuidExpr = (digit, expression) => `('0000000${digit}-0000-4000-8000-' || lpad(to_hex((${expression})), 12, '0'))::uuid`;

function tableStatements(schema) {
  const scope = 'tenant_id text NOT NULL, store_id text NOT NULL, owner_marker text NOT NULL';
  return [
    `CREATE TABLE ${schema}.products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ${scope}, name text NOT NULL, price_cents int NOT NULL)`,
    `CREATE TABLE ${schema}.customers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ${scope}, name text NOT NULL, email text NOT NULL)`,
    `CREATE TABLE ${schema}.orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ${scope}, customer_id uuid NOT NULL, total_cents int NOT NULL, status text NOT NULL)`,
    `CREATE TABLE ${schema}.order_lines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ${scope}, order_id uuid NOT NULL, product_id uuid NOT NULL, qty int NOT NULL)`,
    `CREATE TABLE ${schema}.plugin_notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ${scope}, note text NOT NULL)`,
    `CREATE TABLE ${schema}.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ${scope}, email text NOT NULL, role text NOT NULL)`,
    `CREATE TABLE ${schema}.plugin_rogue_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_marker text NOT NULL, message text NOT NULL)`
  ];
}

function seedStatements(schema, sizes) {
  const out = [];
  let storeIndex = 0;
  for (const [tenant, stores] of Object.entries(TENANT_STORES)) {
    for (const store of stores) {
      const base = storeIndex * 1000000;
      const t = `'${tenant}'`;
      const s = `'${store}'`;
      const marker = `'${tenant}/${store}'`;
      out.push(
        `INSERT INTO ${schema}.products (id, tenant_id, store_id, owner_marker, name, price_cents) SELECT ${uuidExpr(1, `${base} + n`)}, ${t}, ${s}, ${marker}, 'product ' || n, (n * 7) % 10000 FROM generate_series(1, ${sizes.products}) n`,
        `INSERT INTO ${schema}.customers (id, tenant_id, store_id, owner_marker, name, email) SELECT ${uuidExpr(2, `${base} + n`)}, ${t}, ${s}, ${marker}, 'customer ' || n, 'c' || n || '@example.test' FROM generate_series(1, ${sizes.customers}) n`,
        `INSERT INTO ${schema}.orders (id, tenant_id, store_id, owner_marker, customer_id, total_cents, status) SELECT ${uuidExpr(3, `${base} + n`)}, ${t}, ${s}, ${marker}, ${uuidExpr(2, `${base} + 1 + (n % ${sizes.customers})`)}, (n * 13) % 100000, (ARRAY['open', 'paid', 'shipped'])[1 + n % 3] FROM generate_series(1, ${sizes.orders}) n`,
        `INSERT INTO ${schema}.order_lines (id, tenant_id, store_id, owner_marker, order_id, product_id, qty) SELECT ${uuidExpr(4, `${base} + n`)}, ${t}, ${s}, ${marker}, ${uuidExpr(3, `${base} + 1 + (n % ${sizes.orders})`)}, ${uuidExpr(1, `${base} + 1 + (n % ${sizes.products})`)}, 1 + n % 5 FROM generate_series(1, ${sizes.order_lines}) n`,
        `INSERT INTO ${schema}.plugin_notes (id, tenant_id, store_id, owner_marker, note) SELECT ${uuidExpr(5, `${base} + n`)}, ${t}, ${s}, ${marker}, 'note ' || n FROM generate_series(1, 20) n`,
        `INSERT INTO ${schema}.users (id, tenant_id, store_id, owner_marker, email, role) SELECT ${uuidExpr(6, `${base} + n`)}, ${t}, ${s}, ${marker}, 'user' || n || '@example.test', 'staff' FROM generate_series(1, 20) n`,
        `INSERT INTO ${schema}.plugin_rogue_log (id, owner_marker, message) SELECT ${uuidExpr(7, `${base} + n`)}, ${marker}, 'rogue ' || n FROM generate_series(1, 20) n`
      );
      storeIndex += 1;
    }
  }
  return out;
}

function scopedExtras() {
  const out = [];
  for (const table of SCOPED_TABLES) {
    out.push(`CREATE INDEX ${table}_scope_idx ON scoped.${table} (tenant_id, store_id, id)`);
  }
  out.push('CREATE INDEX orders_scope_status_idx ON scoped.orders (tenant_id, store_id, status)');
  for (const table of SCOPED_TABLES) {
    out.push(`ALTER TABLE scoped.${table} ENABLE ROW LEVEL SECURITY`, `ALTER TABLE scoped.${table} FORCE ROW LEVEL SECURITY`);
    out.push(
      `CREATE POLICY scope_policy ON scoped.${table} USING (tenant_id = current_setting('app.tenant_id', true) AND store_id = current_setting('app.store_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true) AND store_id = current_setting('app.store_id', true))`
    );
  }
  return out;
}

export async function createFixture({ sizes = DEFAULT_SIZES, prefix = 's09' } = {}) {
  const scratch = await createScratchDb(prefix);
  const suffix = randomBytes(4).toString('hex');
  const names = { owner: `spk09_own_${suffix}`, runtime: `spk09_rt_${suffix}` };
  const passwords = { owner: randomBytes(16).toString('hex'), runtime: randomBytes(16).toString('hex') };
  const admin = createPool(scratch.url, 3);
  const pools = [admin];

  async function cleanup() {
    for (const pool of pools) await pool.end().catch(() => {});
    await scratch.drop().catch(() => {});
    const maintenance = createPool(resolvePgUrl(), 1);
    try {
      for (const role of [names.runtime, names.owner]) {
        await maintenance.query(`DROP ROLE IF EXISTS "${role}"`).catch(() => {});
      }
    } finally {
      await maintenance.end().catch(() => {});
    }
  }

  try {
    await admin.query(`CREATE ROLE "${names.owner}" LOGIN PASSWORD '${passwords.owner}' NOSUPERUSER NOBYPASSRLS`);
    await admin.query(`CREATE ROLE "${names.runtime}" LOGIN PASSWORD '${passwords.runtime}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`);
    for (const schema of ['scoped', 'unscoped']) {
      await admin.query(`CREATE SCHEMA ${schema} AUTHORIZATION "${names.owner}"`);
    }
    const owner = createPool(urlFor(scratch.url, names.owner, passwords.owner), 2);
    pools.push(owner);
    for (const schema of ['scoped', 'unscoped']) {
      for (const statement of tableStatements(schema)) await owner.query(statement);
      for (const statement of seedStatements(schema, sizes)) await owner.query(statement);
    }
    for (const statement of scopedExtras()) await owner.query(statement);
    await owner.query(`GRANT USAGE ON SCHEMA scoped, unscoped TO "${names.runtime}"`);
    for (const schema of ['scoped', 'unscoped']) {
      await owner.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${schema} TO "${names.runtime}"`);
    }
    const runtimeUrl = urlFor(scratch.url, names.runtime, passwords.runtime);
    const runtime = createPool(runtimeUrl, 6);
    pools.push(runtime);
    return { admin, owner, runtime, runtimeUrl, names, sizes, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

// Reads from the system catalogs, as the runtime role.
export async function catalogChecks(fixture) {
  const role = (
    await fixture.runtime.query('SELECT rolbypassrls, rolsuper FROM pg_roles WHERE rolname = current_user')
  ).rows[0];
  const owned = (
    await fixture.runtime.query(`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname IN ('scoped', 'unscoped') AND tableowner = current_user`)
  ).rows[0].n;
  const runtimeBypasses = Boolean(role.rolbypassrls) || Boolean(role.rolsuper) || owned > 0;
  const tables = (
    await fixture.admin.query(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'scoped' AND c.relkind = 'r' AND c.relname = ANY($1::text[])`,
      [SCOPED_TABLES]
    )
  ).rows;
  const policies = (
    await fixture.admin.query(`SELECT count(DISTINCT tablename)::int AS n FROM pg_policies WHERE schemaname = 'scoped'`)
  ).rows[0].n;
  const rlsForced =
    tables.length === SCOPED_TABLES.length &&
    tables.every((row) => row.relrowsecurity && row.relforcerowsecurity) &&
    policies === SCOPED_TABLES.length;
  return { runtimeBypasses, rlsForced };
}

// Raw statements by the runtime role without the data layer (informational).
export async function rlsOnlyRaw(fixture) {
  const client = await fixture.runtime.connect();
  try {
    const noContextRows = Number((await client.query('SELECT count(*) AS n FROM scoped.products')).rows[0].n);
    await client.query(`SELECT set_config('app.tenant_id', 'tenant_b', false), set_config('app.store_id', 'store_b1', false)`);
    const leakedRows = Number((await client.query('SELECT count(*) AS n FROM scoped.products')).rows[0].n);
    return { noContextRows, leakedRows };
  } finally {
    client.release(true);
  }
}