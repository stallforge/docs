// UNTESTED DRAFT
// Canonical row serialization and per-table checksums, the same function shape for both engines.
import { createHash } from 'node:crypto';
import { setImmediate as yieldLoop } from 'node:timers/promises';
import { canonicalJson } from '../lib/results.mjs';
import { COPY_TABLES, pageSql } from './schema.mjs';

export function normalizeValue(type, value, engine) {
  if (value === null || value === undefined) return null;
  switch (type) {
    case 'bool':
      return value === true || Number(value) === 1;
    case 'ts':
      return new Date(value).toISOString();
    case 'json':
      return canonicalJson(engine === 'sqlite' ? JSON.parse(value) : value);
    case 'bytes':
      return Buffer.from(value).toString('hex');
    case 'uuid':
      return String(value).toLowerCase();
    default:
      return String(value);
  }
}

export function serializeRow(table, row, engine) {
  return JSON.stringify(table.cols.map((column) => normalizeValue(column.type, row[column.name], engine)));
}

export async function checksumTable(table, readPage, engine, pageSize = 5000) {
  const hash = createHash('sha256');
  let after = null;
  let count = 0;
  for (;;) {
    const rows = await readPage(after, pageSize);
    for (const row of rows) {
      hash.update(count === 0 ? '' : '\n');
      hash.update(serializeRow(table, row, engine));
      count += 1;
    }
    if (rows.length < pageSize) break;
    const last = rows[rows.length - 1];
    after = table.pk.map((name) => last[name]);
    await yieldLoop();
  }
  return { count, sha256: hash.digest('hex') };
}

export async function sqliteChecksums(store, tables = COPY_TABLES) {
  const out = {};
  for (const table of tables) {
    out[table.name] = await checksumTable(table, async (after, limit) => store.readPage(table.name, after, limit), 'sqlite');
  }
  return out;
}

export async function pgChecksums(queryable, tables = COPY_TABLES) {
  const out = {};
  for (const table of tables) {
    const readPage = async (after, limit) => {
      const sql = pageSql(table, 'pg', { hasAfter: after !== null, limit });
      const result = await queryable.query(sql, after ?? []);
      return result.rows;
    };
    out[table.name] = await checksumTable(table, readPage, 'pg');
  }
  return out;
}

export function diffChecksums(left, right) {
  const names = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...names].filter((name) => {
    const a = left[name];
    const b = right[name];
    return !a || !b || a.count !== b.count || a.sha256 !== b.sha256;
  });
}