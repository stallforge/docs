// UNTESTED DRAFT
// Probes run against one provider. Results hold only booleans, counts, SQLSTATE codes and the
// provider label: never a URL, host name or user name.
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { detectPooler, openClient } from './detect-pooler.mjs';

export const EXTENSIONS = ['citext', 'pg_trgm', 'pgcrypto', 'uuid-ossp', 'btree_gin'];

export const safeCode = (error) =>
  typeof error?.code === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(error.code) ? error.code.slice(0, 40) : 'ERROR';

const closeAll = (clients) => Promise.all(clients.map((client) => client.end().catch(() => {})));

function withTimeout(promise, ms) {
  let timer;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })), ms);
  });
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
}

export function sanitizeLabel(raw, fallbackKey) {
  const text = String(raw ?? '').trim();
  return /^[A-Za-z0-9 ._-]{1,24}$/.test(text) && !text.includes('://') ? text : `provider-${fallbackKey}`;
}

export function readProviders(env) {
  const missing = [];
  const providers = [];
  for (const key of ['A', 'B']) {
    const names = ['LABEL', 'DIRECT_URL', 'POOLED_URL'].map((suffix) => `SPIKE16_${key}_${suffix}`);
    for (const name of names) {
      if (!env[name]) missing.push(name);
    }
    if (names.every((name) => env[name])) {
      providers.push({ key, label: sanitizeLabel(env[names[0]], key), directUrl: env[names[1]], pooledUrl: env[names[2]] });
    }
  }
  return { providers, missing };
}

async function transactionMigrator(client, who, key, table, holdMs) {
  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock($1)', [key]);
    await client.query(`INSERT INTO ${table} (who, kind, at) VALUES ($1, 'start', clock_timestamp())`, [who]);
    await sleep(holdMs);
    await client.query(`INSERT INTO ${table} (who, kind, at) VALUES ($1, 'end', clock_timestamp())`, [who]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function sessionMigrator(client, who, key, table, holdMs) {
  await client.query('SELECT pg_advisory_lock($1)', [key]);
  await client.query('BEGIN');
  await client.query(`INSERT INTO ${table} (who, kind, at) VALUES ($1, 'start', clock_timestamp())`, [who]);
  await sleep(holdMs);
  await client.query(`INSERT INTO ${table} (who, kind, at) VALUES ($1, 'end', clock_timestamp())`, [who]);
  await client.query('COMMIT');
  await client.query('SELECT pg_advisory_unlock($1)', [key]);
}

export async function runLockProbe({ directUrl, pooledUrl, tls = false, mode = 'transaction', holdMs = 1500 }) {
  const table = `spk16_lock_${randomBytes(4).toString('hex')}`;
  const key = (randomBytes(4).readUInt32BE(0) % 1073741823) + 1;
  const direct = await openClient(directUrl, { tls });
  const migrators = [];
  try {
    await direct.query(`CREATE TABLE ${table} (who text NOT NULL, kind text NOT NULL, at timestamptz NOT NULL)`);
    migrators.push(await openClient(pooledUrl, { tls }), await openClient(pooledUrl, { tls }));
    const run = mode === 'session' ? sessionMigrator : transactionMigrator;
    let timedOut = false;
    try {
      await withTimeout(Promise.all(migrators.map((client, index) => run(client, `m${index}`, key, table, holdMs))), 20000);
    } catch (error) {
      if (error.code !== 'TIMEOUT') throw error;
      timedOut = true;
    }
    const rows = (
      await direct.query(
        `SELECT who, min(at) FILTER (WHERE kind = 'start') AS s, max(at) FILTER (WHERE kind = 'end') AS e FROM ${table} GROUP BY who`
      )
    ).rows;
    const complete = rows.length === 2 && rows.every((row) => row.s && row.e);
    let overlap = null;
    if (complete) {
      const [a, b] = rows;
      overlap = !(a.e <= b.s || b.e <= a.s);
    }
    return { completed: complete && !timedOut, overlap, holds: complete && !timedOut && overlap === false };
  } finally {
    try {
      await direct.query(
        'SELECT pg_terminate_backend(l.pid) FROM pg_locks l WHERE l.locktype = $1 AND l.classid = 0 AND l.objid = $2::oid AND l.objsubid = 1 AND l.pid <> pg_backend_pid()',
        ['advisory', key]
      );
    } catch {
      // nothing left to free
    }
    await closeAll(migrators);
    try {
      await direct.query(`DROP TABLE IF EXISTS ${table}`);
    } catch {
      // the table is dropped with the scratch objects of the provider run
    }
    await direct.end().catch(() => {});
  }
}

async function fails(client, sql) {
  try {
    await client.query(sql);
    return false;
  } catch (error) {
    return error.code === '42501';
  }
}

export async function runRoleProbe({ directUrl, tls = false, onStep = async () => {} }) {
  const suffix = randomBytes(4).toString('hex');
  const owner = `spk16_own_${suffix}`;
  const runtime = `spk16_rt_${suffix}`;
  const schema = `spk16_s_${suffix}`;
  const secrets = { owner: randomBytes(16).toString('hex'), runtime: randomBytes(16).toString('hex') };
  const result = {
    ownerCreated: false,
    runtimeCreated: false,
    runtimeReadWrite: false,
    runtimeCannotCreate: false,
    runtimeCannotDrop: false,
    sqlstate: null,
    ok: false,
    cleanedUp: false
  };
  const admin = await openClient(directUrl, { tls });
  const clients = [];
  const asRole = (role, secret) => {
    const url = new URL(directUrl);
    url.username = role;
    url['password'] = secret;
    return url.toString();
  };
  try {
    await admin.query(`CREATE ROLE "${owner}" LOGIN PASSWORD '${secrets.owner}'`);
    result.ownerCreated = true;
    await onStep('owner_created');
    await admin.query(`CREATE ROLE "${runtime}" LOGIN PASSWORD '${secrets.runtime}'`);
    result.runtimeCreated = true;
    await onStep('runtime_created');
    try {
      await admin.query(`GRANT "${owner}" TO CURRENT_USER`);
    } catch {
      // not needed for a superuser, and some providers refuse it
    }
    await admin.query(`CREATE SCHEMA "${schema}" AUTHORIZATION "${owner}"`);
    const ownerClient = await openClient(asRole(owner, secrets.owner), { tls });
    clients.push(ownerClient);
    await ownerClient.query(`CREATE TABLE "${schema}".items (id serial PRIMARY KEY, v text)`);
    await ownerClient.query(`GRANT USAGE ON SCHEMA "${schema}" TO "${runtime}"`);
    await ownerClient.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON "${schema}".items TO "${runtime}"`);
    await ownerClient.query(`GRANT USAGE ON ALL SEQUENCES IN SCHEMA "${schema}" TO "${runtime}"`);
    const runtimeClient = await openClient(asRole(runtime, secrets.runtime), { tls });
    clients.push(runtimeClient);
    await runtimeClient.query(`INSERT INTO "${schema}".items (v) VALUES ('x')`);
    const read = await runtimeClient.query(`SELECT count(*)::int AS n FROM "${schema}".items`);
    result.runtimeReadWrite = read.rows[0].n === 1;
    result.runtimeCannotCreate = await fails(runtimeClient, `CREATE TABLE "${schema}".nope (id int)`);
    result.runtimeCannotDrop = await fails(runtimeClient, `DROP TABLE "${schema}".items`);
    result.ok = result.ownerCreated && result.runtimeCreated && result.runtimeReadWrite && result.runtimeCannotCreate && result.runtimeCannotDrop;
  } catch (error) {
    result.sqlstate = safeCode(error);
  } finally {
    await closeAll(clients);
    for (const sql of [`DROP SCHEMA IF EXISTS "${schema}" CASCADE`, `DROP ROLE IF EXISTS "${runtime}"`, `DROP ROLE IF EXISTS "${owner}"`]) {
      try {
        await admin.query(sql);
      } catch {
        // checked below
      }
    }
    try {
      const roles = await admin.query('SELECT count(*)::int AS n FROM pg_roles WHERE rolname = ANY($1::text[])', [[owner, runtime]]);
      const schemas = await admin.query('SELECT count(*)::int AS n FROM pg_namespace WHERE nspname = $1', [schema]);
      result.cleanedUp = roles.rows[0].n === 0 && schemas.rows[0].n === 0;
    } catch {
      result.cleanedUp = false;
    }
    await admin.end().catch(() => {});
  }
  return result;
}

export async function runExtensionProbe({ directUrl, tls = false }) {
  const client = await openClient(directUrl, { tls });
  const table = {};
  let uuidv7 = null;
  let recorded = false;
  let sqlstate = null;
  try {
    const available = await client.query('SELECT name FROM pg_available_extensions WHERE name = ANY($1::text[])', [EXTENSIONS]);
    const names = new Set(available.rows.map((row) => row.name));
    await client.query('BEGIN');
    for (const name of EXTENSIONS) {
      table[name] = { available: names.has(name), creatable: false };
      if (!names.has(name)) continue;
      const had = (await client.query('SELECT 1 FROM pg_extension WHERE extname = $1', [name])).rowCount > 0;
      await client.query('SAVEPOINT probe');
      try {
        await client.query(`CREATE EXTENSION IF NOT EXISTS "${name}"`);
        table[name].creatable = true;
        if (!had) await client.query(`DROP EXTENSION "${name}"`);
        await client.query('RELEASE SAVEPOINT probe');
      } catch {
        await client.query('ROLLBACK TO SAVEPOINT probe');
      }
    }
    uuidv7 = (await client.query(`SELECT to_regprocedure('uuidv7()') IS NOT NULL AS present`)).rows[0].present;
    recorded = true;
  } catch (error) {
    sqlstate = safeCode(error);
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    await client.end().catch(() => {});
  }
  return { table, uuidv7, recorded, sqlstate };
}

async function preparedProbe(url, tls) {
  const clients = [];
  try {
    clients.push(await openClient(url, { tls }), await openClient(url, { tls }));
    for (let index = 0; index < 10; index += 1) {
      await clients[1].query('SELECT pg_backend_pid()');
      await clients[0].query({ name: 'spk16_probe', text: 'SELECT 1 AS x' });
    }
    return true;
  } catch {
    return false;
  } finally {
    await closeAll(clients);
  }
}

async function listenProbe(url, tls) {
  const clients = [];
  try {
    const listener = await openClient(url, { tls });
    clients.push(listener);
    const sender = await openClient(url, { tls });
    clients.push(sender);
    const received = new Promise((resolve) => listener.on('notification', () => resolve(true)));
    await listener.query('LISTEN spk16_channel');
    await sender.query(`NOTIFY spk16_channel, 'x'`);
    return await Promise.race([received, sleep(3000).then(() => false)]);
  } catch {
    return false;
  } finally {
    await closeAll(clients);
  }
}

async function timeoutProbe(url, tls) {
  const client = await openClient(url, { tls });
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL statement_timeout = '5s'`);
    await client.query(`SET LOCAL lock_timeout = '3s'`);
    const shown = await client.query('SHOW statement_timeout');
    await client.query('COMMIT');
    return shown.rows[0].statement_timeout === '5s';
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

export async function runInfoProbes({ pooledUrl, tls = false }) {
  return {
    preparedAcrossTransactions: await preparedProbe(pooledUrl, tls),
    listenNotify: await listenProbe(pooledUrl, tls),
    perTransactionTimeouts: await timeoutProbe(pooledUrl, tls)
  };
}

export async function probeProvider({ key, label, directUrl, pooledUrl, tls = true, holdMs = 1500, onStep }) {
  const record = {
    key,
    label,
    reachable: false,
    server_version: null,
    max_connections: null,
    encrypted: null,
    certificate_verified: null,
    direct_detected: null,
    pooled_detected: null,
    pooler_correct: false,
    lock_holds: false,
    session_lock_excludes: null,
    roles_ok: false,
    roles_sqlstate: null,
    roles_cleaned_up: false,
    extensions: {},
    uuidv7: null,
    extensions_recorded: false,
    info: {},
    errors: []
  };
  try {
    const client = await openClient(directUrl, { tls });
    try {
      record.encrypted = client.connection?.stream?.encrypted === true;
      record.certificate_verified = client.certificateVerified !== false;
      if (client.certificateVerified === false) {
        record.errors.push(`cert_verify ${safeCode({ code: client.certificateVerifyError })}`);
      }
      record.server_version = String((await client.query('SHOW server_version')).rows[0].server_version).slice(0, 60);
      record.max_connections = Number((await client.query('SHOW max_connections')).rows[0].max_connections);
    } finally {
      await client.end().catch(() => {});
    }
    record.reachable = true;
  } catch (error) {
    record.errors.push(`connect ${safeCode(error)}`);
    return record;
  }
  const step = async (name, fn) => {
    try {
      await fn();
    } catch (error) {
      record.errors.push(`${name} ${safeCode(error)}`);
    }
  };
  await step('detect direct', async () => {
    record.direct_detected = (await detectPooler(directUrl, { tls })).verdict;
  });
  await step('detect pooled', async () => {
    record.pooled_detected = (await detectPooler(pooledUrl, { tls })).verdict;
  });
  record.pooler_correct = record.direct_detected === 'direct' && record.pooled_detected === 'pooled';
  await step('lock', async () => {
    record.lock_holds = (await runLockProbe({ directUrl, pooledUrl, tls, mode: 'transaction', holdMs })).holds;
  });
  await step('session lock', async () => {
    record.session_lock_excludes = (await runLockProbe({ directUrl, pooledUrl, tls, mode: 'session', holdMs })).holds;
  });
  await step('roles', async () => {
    const roles = await runRoleProbe({ directUrl, tls, onStep });
    record.roles_ok = roles.ok;
    record.roles_sqlstate = roles.sqlstate;
    record.roles_cleaned_up = roles.cleanedUp;
  });
  await step('extensions', async () => {
    const extensions = await runExtensionProbe({ directUrl, tls });
    record.extensions = extensions.table;
    record.uuidv7 = extensions.uuidv7;
    record.extensions_recorded = extensions.recorded;
  });
  await step('info', async () => {
    record.info = await runInfoProbes({ pooledUrl, tls });
  });
  return record;
}