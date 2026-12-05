// UNTESTED DRAFT
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const NAME_PATTERN = /^spike_[a-z0-9_]{1,50}$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const DEFAULT_ENV_FILE = fileURLToPath(new URL('../.local/pg.env', import.meta.url));

export function parsePgEnv(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (match) values[match[1]] = match[2].trim();
  }
  return values;
}

export function resolvePgUrl({ env = process.env, envFile = DEFAULT_ENV_FILE } = {}) {
  if (typeof env.SPIKE_PG_URL === 'string' && env.SPIKE_PG_URL !== '') return env.SPIKE_PG_URL;
  try {
    const parsed = parsePgEnv(fs.readFileSync(envFile, 'utf8'));
    return parsed.SPIKE_PG_URL ? parsed.SPIKE_PG_URL : null;
  } catch {
    return null;
  }
}

export function assertScratchName(name) {
  if (typeof name !== 'string' || !NAME_PATTERN.test(name)) {
    throw new Error('refusing: a database name must start with spike_ and use only lowercase letters, digits and underscores');
  }
}

function assertHostAllowed(url, allowRemote) {
  let hostname;
  try {
    hostname = new URL(url).hostname;
  } catch {
    throw new Error('invalid connection setting');
  }
  if (!allowRemote && !LOOPBACK_HOSTS.has(hostname)) {
    throw new Error('refusing a non-loopback host without allowRemote');
  }
}

function withDatabase(url, name) {
  const next = new URL(url);
  next.pathname = `/${name}`;
  return next.toString();
}

async function adminExec(url, sql) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  let connected = false;
  try {
    await client.connect();
    connected = true;
    return await client.query(sql);
  } catch (error) {
    throw new Error(`database operation failed (${error?.code ?? error?.name ?? 'error'})`);
  } finally {
    if (connected) await client.end().catch(() => {});
  }
}

export async function isPgAvailable(url = resolvePgUrl()) {
  if (!url) return false;
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 2000 });
  let connected = false;
  try {
    await client.connect();
    connected = true;
    await client.query('select 1');
    return true;
  } catch {
    return false;
  } finally {
    if (connected) await client.end().catch(() => {});
  }
}

export async function pgServerVersion(url = resolvePgUrl()) {
  if (!url) return null;
  try {
    const result = await adminExec(url, 'show server_version');
    return String(result.rows[0].server_version);
  } catch {
    return null;
  }
}

export function createPool(url, max = 4) {
  const pool = new pg.Pool({ connectionString: url, max, connectionTimeoutMillis: 5000 });
  pool.on('error', () => {});
  return pool;
}

export async function dropScratchDb(name, { url = resolvePgUrl(), allowRemote = false } = {}) {
  assertScratchName(name);
  if (!url) {
    const error = new Error('no PostgreSQL setting: set SPIKE_PG_URL or run infra/pg-up.sh');
    error.code = 'SPIKE_NO_PG';
    throw error;
  }
  assertHostAllowed(url, allowRemote);
  await adminExec(url, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
}

export async function createScratchDb(prefix = 'run', { url = resolvePgUrl(), allowRemote = false } = {}) {
  if (!url) {
    const error = new Error('no PostgreSQL setting: set SPIKE_PG_URL or run infra/pg-up.sh');
    error.code = 'SPIKE_NO_PG';
    throw error;
  }
  let clean = String(prefix).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 24);
  if (clean === '') clean = 'run';
  const name = `spike_${clean}_${randomBytes(5).toString('hex')}`;
  assertScratchName(name);
  assertHostAllowed(url, allowRemote);
  await adminExec(url, `CREATE DATABASE "${name}"`);
  return {
    name,
    url: withDatabase(url, name),
    drop: () => dropScratchDb(name, { url, allowRemote })
  };
}
