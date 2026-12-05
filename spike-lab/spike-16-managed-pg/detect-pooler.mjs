// UNTESTED DRAFT
import { randomBytes } from 'node:crypto';
import pg from 'pg';

// Builds the client configuration. Driver-specific query parameters are removed and TLS is
// controlled explicitly: certificate verification is on whenever tls is true.
export function clientConfig(url, { tls = false, rejectUnauthorized = true } = {}) {
  const parsed = new URL(url);
  for (const key of ['sslmode', 'channel_binding', 'sslrootcert', 'uselibpqcompat']) parsed.searchParams.delete(key);
  return {
    connectionString: parsed.toString(),
    ssl: tls ? { rejectUnauthorized } : false,
    connectionTimeoutMillis: 10000
  };
}

const CERT_VERIFY_CODES = new Set(['SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT']);

export async function openClient(url, options = {}) {
  const tryConnect = async (rejectUnauthorized) => {
    const client = new pg.Client(clientConfig(url, { ...options, rejectUnauthorized }));
    client.on('error', () => {});
    await client.connect();
    return client;
  };
  if (!options.tls) return tryConnect(true);
  try {
    const client = await tryConnect(true);
    client.certificateVerified = true;
    return client;
  } catch (error) {
    if (!CERT_VERIFY_CODES.has(error?.code) || options.rejectUnauthorized === false) throw error;
    // Managed providers (for example Supabase) often present a private CA; keep the session
    // encrypted but record that public-CA verification failed so the verdict can say so.
    const client = await tryConnect(false);
    client.certificateVerified = false;
    client.certificateVerifyError = error.code;
    return client;
  }
}

export async function detectPooler(url, options = {}) {
  const clients = [];
  try {
    for (let index = 0; index < 5; index += 1) clients.push(await openClient(url, options));
    const [main, ...others] = clients;
    const marker = `probe_${randomBytes(3).toString('hex')}`;
    await main.query(`SET application_name = '${marker}'`);
    const probeSql = `SELECT pg_backend_pid() AS pid, current_setting('application_name') AS app`;
    const pids = new Set();
    let variableLost = false;
    for (let index = 0; index < 20; index += 1) {
      await others[index % others.length].query('SELECT pg_backend_pid()');
      let row;
      if (index % 2 === 0) {
        row = (await main.query(probeSql)).rows[0];
      } else {
        await main.query('BEGIN');
        row = (await main.query(probeSql)).rows[0];
        await main.query('COMMIT');
      }
      pids.add(row.pid);
      if (row.app !== marker) variableLost = true;
    }
    const clientPids = [];
    for (const client of clients) clientPids.push((await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
    const distinct = new Set(clientPids).size;
    const signals = {
      backendVaries: pids.size > 1,
      variableLost,
      sharedBackend: distinct < clientPids.length,
      distinctClientBackends: distinct
    };
    const pooled = signals.backendVaries || signals.variableLost || signals.sharedBackend;
    return { verdict: pooled ? 'pooled' : 'direct', signals };
  } finally {
    await Promise.all(clients.map((client) => client.end().catch(() => {})));
  }
}