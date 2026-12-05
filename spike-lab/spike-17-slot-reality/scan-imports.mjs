// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SDK_ENTRY = 'plugin-sdk';
const CODE_FILE = /\.(mjs|js|cjs|ts)$/;

const IMPORT_FROM = /\bimport\s+(?:[\w*\s{},$]+?\s+from\s+)?['"]([^'"]+)['"]/g;
const EXPORT_FROM = /\bexport\s+(?:\*|\{[^}]*\})\s+from\s+['"]([^'"]+)['"]/g;
const DYNAMIC_IMPORT = /\bimport\s*\(/g;
const REQUIRE_CALL = /\brequire\s*\(/g;

const TOKEN_RULES = [
  { kind: 'sqlite', pattern: /node:sqlite/g },
  { kind: 'pg', pattern: /['"]pg['"]|['"]pg\//g },
  { kind: 'fs', pattern: /node:fs|['"]fs['"]|['"]fs\/promises['"]/g },
  { kind: 'child_process', pattern: /child_process/g },
  { kind: 'env', pattern: /process\.env/g },
  {
    kind: 'sql',
    pattern:
      /\bselect\s+(\*|[\w."]+(\s*,\s*[\w."]+)*)\s+from\s+[\w."]+|\binsert\s+into\s+[\w."]+|\bupdate\s+[\w."]+\s+set\s+\w+\s*=|\bdelete\s+from\s+[\w."]+|\bcreate\s+table\b|\bdrop\s+table\b|\balter\s+table\b/gi
  }
];

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

function allowedSpecifier(spec, fileDir, rootDir) {
  if (spec === SDK_ENTRY) return true;
  if (spec.startsWith('./') || spec.startsWith('../')) {
    const resolved = path.resolve(fileDir, spec);
    return resolved === rootDir || resolved.startsWith(rootDir + path.sep);
  }
  return false;
}

export function scanSource(text, file, rootDir) {
  const violations = [];
  const fileDir = path.dirname(path.resolve(rootDir, file));
  const add = (kind, index, snippet) => violations.push({ file, line: lineOf(text, index), kind, text: snippet.slice(0, 80) });

  for (const pattern of [IMPORT_FROM, EXPORT_FROM]) {
    for (const match of text.matchAll(pattern)) {
      if (!allowedSpecifier(match[1], fileDir, path.resolve(rootDir))) add('import', match.index, match[0]);
    }
  }
  for (const match of text.matchAll(DYNAMIC_IMPORT)) add('dynamic-import', match.index, match[0]);
  for (const match of text.matchAll(REQUIRE_CALL)) add('require', match.index, match[0]);
  for (const rule of TOKEN_RULES) {
    for (const match of text.matchAll(rule.pattern)) add(rule.kind, match.index, match[0]);
  }
  return violations;
}

function collect(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (CODE_FILE.test(entry.name)) out.push(full);
  }
  return out;
}

export function scanPluginDir(dir) {
  const root = path.resolve(dir);
  const files = collect(root);
  const violations = [];
  for (const file of files) {
    violations.push(...scanSource(fs.readFileSync(file, 'utf8'), path.relative(root, file), root));
  }
  return { files: files.length, violations };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), 'plugin-fake-pay');
  const { files, violations } = scanPluginDir(dir);
  for (const violation of violations) console.error(`${violation.file}:${violation.line} ${violation.kind} ${violation.text}`);
  console.log(`scanned ${files} files, ${violations.length} violations`);
  process.exit(violations.length === 0 ? 0 : 1);
}