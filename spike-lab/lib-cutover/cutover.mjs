// UNTESTED DRAFT
// The eight-step migrate-and-swap. onStep(name, phase, context) is the hook used for failure
// and kill injection; it may throw, block, or mutate the context.
import { randomUUID } from 'node:crypto';
import { setImmediate as yieldLoop } from 'node:timers/promises';
import { sha256Hex, canonicalJson } from '../lib/results.mjs';
import { COPY_TABLES, insertSql, pgDdl, toPgValue } from './schema.mjs';
import { diffChecksums, pgChecksums, sqliteChecksums } from './serialize.mjs';

export class CutoverFailed extends Error {
  constructor(message, cause, rolledBack) {
    super(message, { cause });
    this.name = 'CutoverFailed';
    this.rolledBack = rolledBack;
  }
}

const noop = async () => {};

export async function inspectPgTarget(pool) {
  const registered = await pool.query(`SELECT to_regclass('public.cutover_marker') AS marker`);
  const markerTable = Boolean(registered.rows[0].marker);
  let marker = null;
  if (markerTable) {
    const found = await pool.query('SELECT instance_id, generation, state FROM cutover_marker ORDER BY generation DESC LIMIT 1');
    marker = found.rows[0] ?? null;
  }
  const tables = await pool.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
    [COPY_TABLES.map((table) => table.name)]
  );
  const existing = tables.rows.map((row) => row.tablename);
  const withRows = [];
  for (const name of existing) {
    const counted = await pool.query(`SELECT count(*)::int AS n FROM "${name}"`);
    if (counted.rows[0].n > 0) withRows.push(name);
  }
  return { markerTable, marker, existing, withRows };
}

export async function dropPgTarget(pool, onStep = noop) {
  let first = true;
  for (const table of [...COPY_TABLES].reverse()) {
    await pool.query(`DROP TABLE IF EXISTS "${table.name}" CASCADE`);
    if (first) {
      first = false;
      await onStep('rollback', 'after_first_drop', { pool });
    }
  }
  await pool.query('DROP TABLE IF EXISTS cutover_marker');
}

export function restoreSqliteActive(store) {
  store.bootWrite((tx) => {
    tx.run(
      'UPDATE "boot_record" SET "state" = ?, "migration_id" = NULL, "source_checksum" = NULL, "target_checksum" = NULL WHERE "id" = 1',
      'active'
    );
  });
  store.setQueryOnly(false);
  store.openGate();
}

export async function rollbackCutover({ store, pool, onStep = noop }) {
  await dropPgTarget(pool, onStep);
  restoreSqliteActive(store);
}

async function createPgSchema(pool, instanceId, generation, onStep) {
  await pool.query('CREATE TABLE IF NOT EXISTS cutover_marker (instance_id uuid NOT NULL, generation integer NOT NULL, state text NOT NULL)');
  await pool.query(`INSERT INTO cutover_marker (instance_id, generation, state) VALUES ($1, $2, 'preparing')`, [instanceId, generation]);
  const half = Math.floor(COPY_TABLES.length / 2);
  for (let index = 0; index < COPY_TABLES.length; index += 1) {
    await pool.query(pgDdl(COPY_TABLES[index]));
    if (index === half - 1) await onStep('schema', 'mid', { pool });
  }
  await onStep('schema', 'after', { pool });
}

async function copyTable({ table, store, client, copyPid, pool, chunkSize, onStep }) {
  let after = null;
  let chunkNumber = 0;
  for (;;) {
    const rows = store.readPage(table.name, after, chunkSize);
    if (rows.length === 0) break;
    chunkNumber += 1;
    const values = rows.map((row) => table.cols.map((column) => toPgValue(column.type, row[column.name])));
    const context = { table: table.name, columns: table.cols.map((column) => column.name), rows: values, copyPid, pool };
    await onStep('copy', `before_chunk:${table.name}:${chunkNumber}`, context);
    await client.query(insertSql(table, values.length), values.flat());
    await onStep('copy', `chunk:${table.name}:${chunkNumber}`, context);
    after = table.pk.map((name) => rows[rows.length - 1][name]);
    if (rows.length < chunkSize) break;
    await yieldLoop();
  }
}

async function verify({ store, pool, onStep }) {
  await onStep('verify', 'before', { pool });
  for (const table of COPY_TABLES) {
    const source = store.count(table.name);
    const target = Number((await pool.query(`SELECT count(*) AS n FROM "${table.name}"`)).rows[0].n);
    if (source !== target) throw new Error(`row count mismatch in ${table.name}`);
  }
  const source = {};
  const target = {};
  const half = Math.floor(COPY_TABLES.length / 2);
  const sourceAll = await sqliteChecksums(store, COPY_TABLES.slice(0, half));
  const targetAll = await pgChecksums(pool, COPY_TABLES.slice(0, half));
  Object.assign(source, sourceAll);
  Object.assign(target, targetAll);
  await onStep('verify', 'mid', { pool });
  Object.assign(source, await sqliteChecksums(store, COPY_TABLES.slice(half)));
  Object.assign(target, await pgChecksums(pool, COPY_TABLES.slice(half)));
  const mismatched = diffChecksums(source, target);
  if (mismatched.length > 0) throw new Error(`checksum mismatch in ${mismatched.join(', ')}`);
  await onStep('verify', 'after', { pool });
  return { source, target };
}

export async function runCutover({ store, pool, onStep = noop, chunkSize = 2000, instanceId = randomUUID() }) {
  const boot = store.readBoot();
  if (!boot || boot.provider !== 'sqlite' || boot.state !== 'active') {
    throw new Error('the cutover needs an active SQLite store');
  }
  const migrationId = randomUUID();
  const nextGeneration = Number(boot.generation) + 1;
  let gateClosedAt = null;
  let committed = false;
  try {
    // step 1: schema on the target
    await createPgSchema(pool, instanceId, nextGeneration, onStep);

    // step 2: write gate
    store.closeGate();
    gateClosedAt = performance.now();
    store.bootWrite((tx) => {
      tx.run('UPDATE "boot_record" SET "state" = ?, "migration_id" = ? WHERE "id" = 1', 'migrating', migrationId);
    });
    await onStep('gate', 'after', { pool });

    // step 3: drain in-flight writes
    await onStep('drain', 'during', { pool });
    await store.drain();

    // step 4: copy in chunks
    const copyStarted = performance.now();
    const client = await pool.connect();
    client.on('error', () => {});
    let broken = false;
    try {
      const copyPid = Number((await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
      for (const table of COPY_TABLES) {
        await copyTable({ table, store, client, copyPid, pool, chunkSize, onStep });
      }
    } catch (error) {
      broken = true;
      throw error;
    } finally {
      client.release(broken);
    }
    const copySeconds = (performance.now() - copyStarted) / 1000;
    await onStep('copy', 'after', { pool });

    // step 5: verify counts and checksums
    const { source, target } = await verify({ store, pool, onStep });
    const sourceChecksum = sha256Hex(canonicalJson(source));
    const targetChecksum = sha256Hex(canonicalJson(target));

    // step 6: identifiers (all keys are UUIDs, so no sequence may exist)
    await onStep('identifiers', 'before', { pool });
    const sequences = await pool.query(`SELECT count(*)::int AS n FROM pg_class WHERE relkind = 'S' AND relnamespace = 'public'::regnamespace`);
    if (sequences.rows[0].n !== 0) throw new Error('unexpected sequences on the target');
    await onStep('identifiers', 'after', { pool });

    // step 7: swap. The SQLite boot record transaction is the commit point.
    await onStep('swap', 'before', { pool });
    await pool.query(`UPDATE cutover_marker SET state = 'pending' WHERE instance_id = $1`, [instanceId]);
    await onStep('swap', 'before_commit', { pool });
    store.bootWrite((tx) => {
      tx.run(
        'UPDATE "boot_record" SET "provider" = ?, "connection_ref" = ?, "generation" = ?, "state" = ?, "source_checksum" = ?, "target_checksum" = ? WHERE "id" = 1',
        'postgres',
        'managed-target',
        nextGeneration,
        'active',
        sourceChecksum,
        targetChecksum
      );
    });
    committed = true;
    await onStep('swap', 'after_commit', { pool });
    await pool.query(`UPDATE cutover_marker SET state = 'active' WHERE instance_id = $1`, [instanceId]);
    store.setQueryOnly(true);
    store.openGate();
    const gateClosedSeconds = (performance.now() - gateClosedAt) / 1000;
    await onStep('swap', 'after', { pool });

    return { copySeconds, gateClosedSeconds, generation: nextGeneration, migrationId, sourceChecksums: source, targetChecksums: target };
  } catch (error) {
    if (committed) throw new CutoverFailed('failed after the commit point; boot recovery finishes the switch', error, false);
    // step 8: rollback
    await rollbackCutover({ store, pool, onStep });
    throw new CutoverFailed('the cutover failed and was rolled back', error, true);
  }
}