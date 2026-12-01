// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const defaultLab = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Forbidden literals (case-insensitive), joined from pieces so that this file does not contain them.
const FORBIDDEN = [
  ['stall', 'forge'],
  ['commerce', '-', 'os'],
  ['commerce', ' ', 'os'],
  ['commerce', 'os']
].map((pieces) => pieces.join(''));

const SKIPPED_FOLDERS = new Set(['node_modules', '.git']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_FOLDERS.has(entry.name)) walk(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

const { values } = parseArgs({ options: { lab: { type: 'string' } } });
const lab = path.resolve(values.lab ?? defaultLab);
let hits = 0;

for (const file of walk(lab)) {
  const buffer = fs.readFileSync(file);
  if (buffer.subarray(0, 8000).includes(0)) continue;
  const lines = buffer.toString('utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    const lower = line.toLowerCase();
    if (FORBIDDEN.some((literal) => lower.includes(literal))) {
      hits += 1;
      console.log(`${path.relative(lab, file)}:${index + 1}: forbidden brand literal`);
    }
  });
}

if (hits > 0) {
  console.error(`check-no-brand: ${hits} forbidden literal(s) found`);
  process.exitCode = 1;
} else {
  console.log('check-no-brand: clean');
  process.exitCode = 0;
}