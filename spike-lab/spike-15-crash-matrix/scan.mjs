// UNTESTED DRAFT
// Static scan for ungated writers. Two rules: (1) no consumer may touch the SQLite module or a
// raw handle; (2) in a writer module every write statement must sit inside a systemWrite call
// (or inside a bootWrite call when it targets the boot record).
import fs from 'node:fs';
import path from 'node:path';

const WRITE_SQL = /\b(insert\s+(?:or\s+\w+\s+)?into|update\s+"?[a-z_]+"?\s+(?:as\s+\w+\s+)?set|delete\s+from)\b/gi;
const RAW_HANDLE = /node:sqlite|DatabaseSync/;

function matchParen(source, open) {
  let depth = 0;
  let quote = null;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return source.length;
}

function callRanges(source, name) {
  const ranges = [];
  const pattern = new RegExp(`\\b${name}\\s*\\(`, 'g');
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const open = match.index + match[0].length - 1;
    ranges.push([open, matchParen(source, open)]);
  }
  return ranges;
}

const inside = (ranges, index) => ranges.some(([start, end]) => index > start && index < end);

export function scanSource(source, { file = 'source', writer = false, adapter = false } = {}) {
  const violations = [];
  if (!adapter && RAW_HANDLE.test(source)) {
    violations.push({ file, rule: 'raw_handle', detail: 'uses the SQLite module or a raw handle' });
  }
  if (writer) {
    const gated = callRanges(source, 'systemWrite');
    const boot = callRanges(source, 'bootWrite');
    WRITE_SQL.lastIndex = 0;
    let match;
    while ((match = WRITE_SQL.exec(source)) !== null) {
      const statement = source.slice(match.index, match.index + 120);
      if (inside(gated, match.index)) continue;
      if (inside(boot, match.index) && /boot_record/.test(statement)) continue;
      violations.push({ file, rule: 'ungated_write', detail: statement.split('\n')[0].slice(0, 80) });
    }
  }
  return violations;
}

export function consumerFiles(labRoot) {
  const folders = ['lib-cutover', 'spike-05-cutover', 'spike-15-crash-matrix'];
  const files = [];
  for (const folder of folders) {
    for (const name of fs.readdirSync(path.join(labRoot, folder))) {
      if (!name.endsWith('.mjs') || name.endsWith('.test.mjs') || name === 'scan.mjs') continue;
      files.push(path.join(labRoot, folder, name));
    }
  }
  return files;
}

export function scanConsumers(labRoot) {
  const violations = [];
  for (const file of consumerFiles(labRoot)) {
    const base = path.basename(file);
    violations.push(
      ...scanSource(fs.readFileSync(file, 'utf8'), {
        file: path.relative(labRoot, file),
        writer: /writers?\.mjs$/.test(base),
        adapter: base === 'adapter.mjs'
      })
    );
  }
  return violations;
}

export const BYPASS_FIXTURE = `
import { DatabaseSync } from 'node:sqlite';
export function sneaky(file) {
  const db = new DatabaseSync(file);
  db.exec("INSERT INTO sessions VALUES (1)");
}
`;

export const NEW_WRITER_FIXTURE = `
export async function newWriter(store) {
  store.bootWrite((tx) => {
    tx.run('INSERT INTO "audit_entries" ("id") VALUES (?)', 'x');
  });
  store.read('DELETE FROM "sessions"');
}
`;