// UNTESTED DRAFT
// Forced-failure kinds and the assertions for the failure runs and the success run.
import fs from 'node:fs';
import path from 'node:path';
import { createPool, createScratchDb } from '../lib/pgtest.mjs';
import { openStore } from '../lib-cutover/adapter.mjs';
import { CutoverFailed, inspectPgTarget, runCutover } from '../lib-cutover/cutover.mjs';
import { copyDatabase } from '../lib-cutover/seed.mjs';
import { COPY_TABLES } from '../lib-cutover/schema.mjs';
import { diffChecksums, pgChecksums, sqliteChecksums } from '../lib-cutover/serialize.mjs';

export const FAILURE_KINDS = [
  {
    id: 'tamper_row',
    inject: (variant) => async (name, phase, context) => {
      if (name === 'copy' && phase === 'after') {
        await context.pool.query(
          `UPDATE "users" SET "display_name" = "display_name" || ' tampered' WHERE "id" = (SELECT "id" FROM "users" ORDER BY "id" OFFSET ${Number(variant)} LIMIT 1)`
        );
      }
    }
  },
  {
    id: 'delete_row',
    inject: (variant) => async (name, phase, context) => {
      if (name === 'copy' && phase === 'after') {
        await context.pool.query(
          `DELETE FROM "audit_entries" WHERE "id" = (SELECT "id" FROM "audit_entries" ORDER BY "id" OFFSET ${Number(variant)} LIMIT 1)`
        );
      }
    }
  },
  {
    id: 'type_violation',
    inject: (variant) => async (name, phase, context) => {
      if (name === 'copy' && phase === `before_chunk:audit_entries:${variant}`) {
        context.rows[0][context.columns.indexOf('at')] = 'not-a-timestamp';
      }
    }
  },
  {
    id: 'terminate_backend',
    inject: (variant) => async (name, phase, context) => {
      if (name === 'copy' && phase === `chunk:audit_entries:${variant}`) {
        await context.pool.query('SELECT pg_terminate_backend($1)', [context.copyPid]);
      }
    }
  },
  {
    id: 'verify_throws',
    inject: () => async (name, phase) => {
      if (name === 'verify' && phase === 'before') throw new Error('injected verify failure');
    }
  }
];

const PROBE_TS = '2026-01-01T00:00:00.000Z';

async function withRun(workDir, template, label, fn) {
  const file = path.join(workDir, `${label}.db`);
  copyDatabase(template, file);
  const store = openStore(file);
  const scratch = await createScratchDb('s05');
  const pool = createPool(scratch.url, 4);
  try {
    return await fn({ store, pool });
  } finally {
    store.close();
    await pool.end();
    await scratch.drop();
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${file}${suffix}`, { force: true });
  }
}

export async function runForcedFailure({ kind, variant, template, workDir, chunkSize, label }) {
  return withRun(workDir, template, label, async ({ store, pool }) => {
    const before = await sqliteChecksums(store);
    const bootBefore = JSON.stringify({ ...store.readBoot() });
    const problems = [];
    let failure = null;
    try {
      await runCutover({ store, pool, chunkSize, onStep: kind.inject(variant) });
    } catch (error) {
      failure = error;
    }
    if (!failure) problems.push('the cutover did not fail');
    else if (!(failure instanceof CutoverFailed) || !failure.rolledBack) problems.push('the failure was not rolled back');
    const changed = diffChecksums(before, await sqliteChecksums(store));
    if (changed.length > 0) problems.push(`sqlite checksums changed: ${changed.join(',')}`);
    if (JSON.stringify({ ...store.readBoot() }) !== bootBefore) problems.push('boot record changed');
    const residue = await inspectPgTarget(pool);
    if (residue.markerTable) problems.push('marker left on the target');
    if (residue.withRows.length > 0) problems.push(`rows left on the target: ${residue.withRows.join(',')}`);
    if (store.isGateClosed()) problems.push('write gate still closed');
    try {
      store.systemWrite((tx) => {
        tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', `probe.${label}`, '{}', PROBE_TS);
      });
    } catch {
      problems.push('a write was refused after the rollback');
    }
    return { kind: kind.id, pass: problems.length === 0, problems };
  });
}

export async function runSuccessRun({ template, workDir, chunkSize }) {
  return withRun(workDir, template, 'success', async ({ store, pool }) => {
    const problems = [];
    const generationBefore = Number(store.readBoot().generation);
    const result = await runCutover({ store, pool, chunkSize });
    const source = await sqliteChecksums(store);
    const target = await pgChecksums(pool);
    const mismatchedTables = diffChecksums(source, target);
    const boot = store.readBoot();
    if (boot.provider !== 'postgres' || Number(boot.generation) !== generationBefore + 1 || boot.state !== 'active') {
      problems.push('boot record does not show the next generation on the target');
    }
    const sessionId = store.read('SELECT "id" FROM "sessions" ORDER BY "id" LIMIT 1')[0].id;
    const found = await pool.query('SELECT 1 FROM "sessions" WHERE "id" = $1', [sessionId]);
    if (found.rowCount !== 1) problems.push('a copied session is not readable from the target');
    let rejected = false;
    try {
      store.systemWrite((tx) => {
        tx.run('INSERT INTO "settings" ("key", "value_json", "updated_at") VALUES (?, ?, ?)', 'probe.after.swap', '{}', PROBE_TS);
      });
    } catch {
      rejected = true;
    }
    if (!rejected) problems.push('a write to a non-boot table was accepted after the swap');
    try {
      store.bootWrite((tx) => {
        tx.run('UPDATE "boot_record" SET "connection_ref" = ? WHERE "id" = 1', 'managed-target');
      });
    } catch {
      problems.push('a boot-record write was refused');
    }
    return {
      mismatchedTables,
      problems,
      mismatches: mismatchedTables.length + problems.length,
      copySeconds: result.copySeconds,
      gateClosedSeconds: result.gateClosedSeconds,
      tableCount: COPY_TABLES.length
    };
  });
}

export function checkStoreRules(store) {
  let strict = false;
  try {
    store.systemWrite((tx) => {
      tx.run('INSERT INTO "rate_limit_counters" ("key", "count", "window_start") VALUES (?, ?, ?)', 'strict.probe', 'not-a-number', PROBE_TS);
    });
  } catch {
    strict = true;
  }
  let foreignKeys = false;
  try {
    store.systemWrite((tx) => {
      tx.run('INSERT INTO "policies" ("id", "role_id", "rule_json", "created_at") VALUES (?, ?, ?, ?)', 'ffffffff-0000-7000-8000-000000000001', 'ffffffff-0000-7000-8000-0000000000aa', '{}', PROBE_TS);
    });
  } catch {
    foreignKeys = true;
  }
  return { strictRejectsWrongType: strict, foreignKeysEnforced: foreignKeys };
}