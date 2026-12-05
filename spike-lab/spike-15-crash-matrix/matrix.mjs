// UNTESTED DRAFT
// One kill-point run: copy the seeded store, fork the cutover child, SIGKILL it at the point,
// recover in a fresh process, then check every outcome.
import { execFile, fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createPool, createScratchDb } from '../lib/pgtest.mjs';
import { openStore } from '../lib-cutover/adapter.mjs';
import { inspectPgTarget } from '../lib-cutover/cutover.mjs';
import { copyDatabase } from '../lib-cutover/seed.mjs';
import { COPY_TABLES, STATIC_TABLES, tableByName } from '../lib-cutover/schema.mjs';
import { diffChecksums, pgChecksums, sqliteChecksums } from '../lib-cutover/serialize.mjs';

const execFileP = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));

export const KILL_POINTS = [
  { id: 'K1', killAt: 'schema:mid' },
  { id: 'K2', killAt: 'gate:after' },
  { id: 'K3', killAt: 'drain:during' },
  { id: 'K4', killAt: 'copy:chunk:audit_entries:10' },
  { id: 'K5', killAt: 'verify:mid' },
  { id: 'K6', killAt: 'identifiers:before' },
  { id: 'K7a', killAt: 'swap:before_commit' },
  { id: 'K7b', killAt: 'swap:after_commit' },
  { id: 'K8', failAt: 'verify:mid', killAt: 'rollback:after_first_drop' }
];

export function parseExpectedOutcomes(markdown) {
  const map = new Map();
  for (const line of markdown.split('\n')) {
    if (!/^\|\s*K\d/.test(line)) continue;
    const cells = line.split('|').map((cell) => cell.trim());
    const authority = cells[5] ?? '';
    map.set(cells[1], /^postgres/i.test(authority) ? 'postgres' : 'sqlite');
  }
  return map;
}

export function loadExpectedOutcomes() {
  return parseExpectedOutcomes(fs.readFileSync(path.join(here, 'expected-outcomes.md'), 'utf8'));
}

const toPg = (sql) => {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
};

async function countLost(acks, query) {
  let lost = 0;
  const sessions = new Map();
  const rates = new Map();
  const byTable = { lockout: [], audit_rejected: [], scheduler_tick: [] };
  const tables = { lockout: 'lockouts', audit_rejected: 'audit_entries', scheduler_tick: 'scheduler_ticks' };
  for (const ack of acks) {
    if (ack.kind === 'session_last_seen') {
      const current = sessions.get(ack.id);
      if (!current || ack.at > current) sessions.set(ack.id, ack.at);
    } else if (ack.kind === 'rate_limit') {
      rates.set(ack.key, (rates.get(ack.key) ?? 0) + 1);
    } else if (byTable[ack.kind]) {
      byTable[ack.kind].push(ack.id);
    }
  }
  for (const [id, at] of sessions) {
    const rows = await query('SELECT "last_seen_at" AS v FROM "sessions" WHERE "id" = ?', [id]);
    if (rows.length === 0 || new Date(rows[0].v).getTime() < new Date(at).getTime()) lost += 1;
  }
  for (const [key, expected] of rates) {
    const rows = await query('SELECT "count" AS v FROM "rate_limit_counters" WHERE "key" = ?', [key]);
    const actual = rows.length === 0 ? 0 : Number(rows[0].v);
    if (actual < expected) lost += expected - actual;
  }
  for (const [kind, ids] of Object.entries(byTable)) {
    for (let start = 0; start < ids.length; start += 500) {
      const batch = ids.slice(start, start + 500);
      const marks = batch.map(() => '?').join(', ');
      const rows = await query(`SELECT "id" FROM "${tables[kind]}" WHERE "id" IN (${marks})`, batch);
      lost += batch.length - rows.length;
    }
  }
  return lost;
}

async function tryWrite(fn) {
  try {
    await fn();
    return true;
  } catch {
    return false;
  }
}

async function recoverFresh({ sqlitePath, pgUrl }) {
  const { stdout } = await execFileP(process.execPath, [path.join(here, 'recover-cli.mjs')], {
    env: { ...process.env, CHILD_PG_URL: pgUrl, CHILD_SQLITE_PATH: sqlitePath },
    timeout: 600000
  });
  return JSON.parse(stdout.trim().split('\n').pop());
}

function runChild({ config, pgUrl, timeoutMs }) {
  return new Promise((resolve) => {
    const acks = [];
    const kinds = new Set();
    let reached = false;
    let settled = false;
    const child = fork(path.join(here, 'child.mjs'), [], {
      env: { ...process.env, CHILD_CONFIG: JSON.stringify(config), CHILD_PG_URL: pgUrl },
      stdio: ['ignore', 'inherit', 'inherit', 'ipc']
    });
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ...value, acks, writerKinds: kinds.size, reached });
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish({ error: 'timed out waiting for the kill point' });
    }, timeoutMs);
    child.on('message', (message) => {
      if (message.type === 'ack') {
        acks.push(message);
        kinds.add(message.kind);
      } else if (message.type === 'at') {
        reached = true;
        child.kill('SIGKILL');
      } else if (message.type === 'done' && !reached) {
        finish({ error: `the kill point was not reached (cutover ended: ${message.ok ? 'success' : message.message})` });
      }
    });
    child.on('exit', () => finish(reached ? {} : { error: 'the child exited before the kill point' }));
  });
}

export async function runKillPoint({ point, runIndex, templatePath, workDir, seed, chunkSize = 2000, timeoutMs = 600000, expected = loadExpectedOutcomes() }) {
  const problems = [];
  const label = `${point.id.toLowerCase()}-${runIndex}`;
  const sqlitePath = path.join(workDir, `${label}.db`);
  copyDatabase(templatePath, sqlitePath);
  const scratch = await createScratchDb(`k15_${point.id.toLowerCase()}`);
  const pool = createPool(scratch.url, 4);
  try {
    const pre = openStore(sqlitePath);
    let staticBefore;
    let generationBefore;
    try {
      staticBefore = await sqliteChecksums(pre, STATIC_TABLES.map(tableByName));
      generationBefore = Number(pre.readBoot().generation);
    } finally {
      pre.close();
    }

    const config = { sqlitePath, seed: seed + runIndex, killAt: point.killAt, failAt: point.failAt ?? null, point: point.id, chunkSize };
    const child = await runChild({ config, pgUrl: scratch.url, timeoutMs });
    if (child.error) problems.push(child.error);

    let recovery = null;
    let second = null;
    if (problems.length === 0) {
      recovery = await recoverFresh({ sqlitePath, pgUrl: scratch.url });
      second = await recoverFresh({ sqlitePath, pgUrl: scratch.url });
    }

    let lost = 0;
    if (recovery) {
      const wanted = expected.get(point.id);
      if (recovery.authority !== wanted) problems.push(`authority is ${recovery.authority}, expected ${wanted}`);
      if (second.action !== 'none' || second.authority !== recovery.authority) problems.push('a second recovery changed state');

      const store = openStore(sqlitePath);
      try {
        const boot = store.readBoot();
        const target = await inspectPgTarget(pool);
        if (recovery.authority === 'sqlite') {
          if (boot.provider !== 'sqlite' || boot.state !== 'active' || Number(boot.generation) !== generationBefore) problems.push('boot record is not active at the original generation');
          if (target.markerTable || target.withRows.length > 0) problems.push('the target still holds a marker or rows');
          const now = await sqliteChecksums(store, STATIC_TABLES.map(tableByName));
          const changed = diffChecksums(staticBefore, now);
          if (changed.length > 0) problems.push(`tables no writer touches changed: ${changed.join(',')}`);
          lost = await countLost(child.acks, async (sql, params) => store.read(sql, params));
        } else {
          if (boot.provider !== 'postgres' || boot.state !== 'active' || Number(boot.generation) !== generationBefore + 1) problems.push('boot record does not show the target as active');
          if (!target.marker || target.marker.state !== 'active') problems.push('the target marker is not active');
          const source = await sqliteChecksums(store);
          const targetSums = await pgChecksums(pool);
          const changed = diffChecksums(source, targetSums);
          if (changed.length > 0) problems.push(`target checksums differ from the source: ${changed.join(',')}`);
          lost = await countLost(child.acks, async (sql, params) => (await pool.query(toPg(sql), params)).rows);
        }

        const sqliteWritable = await tryWrite(() =>
          store.systemWrite((tx) => {
            tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', `probe.${label}`, '{}', '2026-01-01T00:00:00.000Z');
          })
        );
        const pgWritable = await tryWrite(() =>
          pool.query(`INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES ($1, '{}'::jsonb, now())`, [`probe.${label}`])
        );
        if (sqliteWritable !== (recovery.authority === 'sqlite')) problems.push(`sqlite write accepted is ${sqliteWritable}`);
        if (pgWritable !== (recovery.authority === 'postgres')) problems.push(`postgres write accepted is ${pgWritable}`);
      } finally {
        store.close();
      }
      if (lost > 0) problems.push(`${lost} acknowledged writes are missing`);
    }

    return {
      point: point.id,
      runIndex,
      pass: problems.length === 0,
      problems,
      lost,
      writerKinds: child.writerKinds ?? 0,
      acks: child.acks?.length ?? 0,
      action: recovery?.action ?? null
    };
  } finally {
    await pool.end().catch(() => {});
    await scratch.drop().catch(() => {});
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${sqlitePath}${suffix}`, { force: true });
  }
}

export { COPY_TABLES };