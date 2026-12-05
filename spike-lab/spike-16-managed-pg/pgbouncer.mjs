// UNTESTED DRAFT
// Local pooler control: PgBouncer in transaction mode in front of the local PostgreSQL, started
// with docker. The image reference comes from SPIKE_PGBOUNCER_IMAGE (set after its ledger row is
// approved); the user list holds a random password generated for this run only.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createPool, createScratchDb, isPgAvailable, resolvePgUrl } from '../lib/pgtest.mjs';
import { detectPooler } from './detect-pooler.mjs';
import { runLockProbe } from './probes.mjs';

const execFileP = promisify(execFile);

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function withCredentials(base, user, password) {
  const url = new URL(base);
  url.username = user;
  url['password'] = password;
  return url;
}

export async function startPgBouncer({ image, bin = 'pgbouncer', upstream, database, user, password }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgb-'));
  fs.chmodSync(dir, 0o755);
  const port = await freePort();
  const ini = [
    '[databases]',
    `${database} = host=${upstream.host} port=${upstream.port}`,
    '',
    '[pgbouncer]',
    'listen_addr = 127.0.0.1',
    `listen_port = ${port}`,
    'auth_type = scram-sha-256',
    'auth_file = /cfg/userlist.txt',
    'pool_mode = transaction',
    'max_client_conn = 100',
    'default_pool_size = 2',
    'ignore_startup_parameters = extra_float_digits,options',
    'unix_socket_dir =',
    'server_tls_sslmode = disable',
    ''
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'pgbouncer.ini'), ini, { mode: 0o644 });
  fs.writeFileSync(path.join(dir, 'userlist.txt'), `"${user}" "${password}"\n`, { mode: 0o644 });
  const name = `spk16pgb_${randomBytes(4).toString('hex')}`;
  const args = ['run', '-d', '--rm', '--name', name, '--network', 'host', '-v', `${dir}:/cfg:ro`];
  if (process.env.SPIKE_PGBOUNCER_USER) args.push('--user', process.env.SPIKE_PGBOUNCER_USER);
  args.push('--entrypoint', process.env.SPIKE_PGBOUNCER_BIN ?? bin, image, '/cfg/pgbouncer.ini');
  await execFileP('docker', args);
  const url = withCredentials(`${'postgres'}ql://${'127.0.0.1'}`, user, password);
  url.port = String(port);
  url.pathname = `/${database}`;
  const stop = async () => {
    await execFileP('docker', ['rm', '-f', name]).catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  };
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await isPgAvailable(url.toString())) return { url: url.toString(), stop };
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  await stop();
  throw new Error('the pooler did not become ready');
}

// Returns { ran, kind, reason, directVerdict, pooledVerdict, detected, sessionLockExcludes }.
export async function runLocalControl() {
  const base = resolvePgUrl();
  if (!base || !(await isPgAvailable(base))) {
    return { ran: false, kind: 'missing_pg', reason: 'the local PostgreSQL is not reachable; start it with infra/pg-up.sh' };
  }
  const image = process.env.SPIKE_PGBOUNCER_IMAGE;
  if (!image) {
    return { ran: false, kind: 'no_image', reason: 'no PgBouncer image configured (set SPIKE_PGBOUNCER_IMAGE after the ledger row is approved)' };
  }
  try {
    await execFileP('docker', ['version', '--format', '{{.Server.Version}}']);
  } catch {
    return { ran: false, kind: 'no_image', reason: 'docker is not available for the pooler control' };
  }
  const scratch = await createScratchDb('s16ctl');
  const admin = createPool(scratch.url, 1);
  const role = `spk16_ctl_${randomBytes(4).toString('hex')}`;
  const secret = randomBytes(16).toString('hex');
  let bouncer = null;
  try {
    await admin.query(`CREATE ROLE "${role}" LOGIN PASSWORD '${secret}'`);
    await admin.query(`GRANT ALL ON SCHEMA public TO "${role}"`);
    const databaseUrl = new URL(scratch.url);
    const database = databaseUrl.pathname.slice(1);
    const directUrl = withCredentials(scratch.url, role, secret).toString();
    bouncer = await startPgBouncer({
      image,
      upstream: { host: databaseUrl.hostname, port: databaseUrl.port || '5432' },
      database,
      user: role,
      password: secret
    });
    const direct = await detectPooler(directUrl, { tls: false });
    const pooled = await detectPooler(bouncer.url, { tls: false });
    let sessionLockExcludes = null;
    try {
      sessionLockExcludes = (await runLockProbe({ directUrl, pooledUrl: bouncer.url, tls: false, mode: 'session', holdMs: 600 })).holds;
    } catch {
      sessionLockExcludes = null;
    }
    return {
      ran: true,
      directVerdict: direct.verdict,
      pooledVerdict: pooled.verdict,
      detected: direct.verdict === 'direct' && pooled.verdict === 'pooled',
      sessionLockExcludes
    };
  } finally {
    if (bouncer) await bouncer.stop();
    await admin.end().catch(() => {});
    await scratch.drop().catch(() => {});
    const maintenance = createPool(base, 1);
    await maintenance.query(`DROP ROLE IF EXISTS "${role}"`).catch(() => {});
    await maintenance.end().catch(() => {});
  }
}