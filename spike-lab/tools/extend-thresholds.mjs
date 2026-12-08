// Adds sections to the locked thresholds without changing any existing section, then rewrites the lock to match.
// Without --apply it only reports. It refuses when an existing section differs from its lock hash, when a new section
// id already exists, or when a check is malformed. After writing it runs lock-thresholds --check and restores both
// files when that check fails.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { canonicalJson, sha256Hex } from '../lib/results.mjs';

const defaultLab = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KINDS = new Set(['threshold', 'validity', 'informational']);
const OPS = new Set(['eq', 'lt', 'lte', 'gt', 'gte', 'record']);

function fail(message) {
  console.error(`extend-thresholds: ${message}`);
  process.exit(1);
}

const readJson = (file, label) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fail(`cannot read ${label}`);
  }
};

function sectionProblems(id, section, seen) {
  const problems = [];
  if (typeof section.folder !== 'string' || !Array.isArray(section.checks)) {
    return [`section ${id} needs a folder and a checks array`];
  }
  for (const check of section.checks) {
    if (!String(check.id).startsWith(`s${id}.`)) problems.push(`check ${check.id} must start with s${id}.`);
    if (seen.has(check.id)) problems.push(`check id ${check.id} is used twice`);
    seen.add(check.id);
    if (!KINDS.has(check.kind) || !OPS.has(check.op)) problems.push(`check ${check.id} has an unknown kind or op`);
    if (check.kind !== 'informational' && check.op !== 'record' && check.value === undefined) {
      problems.push(`check ${check.id} has no value`);
    }
  }
  return problems;
}

function computeLock(thresholds) {
  const sections = {};
  for (const [id, section] of Object.entries(thresholds.spikes)) {
    sections[id] = { folder: section.folder, sha256: sha256Hex(canonicalJson(section)) };
  }
  return { schema_version: 1, file_sha256: sha256Hex(canonicalJson(thresholds)), sections };
}

const { values } = parseArgs({
  options: {
    lab: { type: 'string' },
    extension: { type: 'string' },
    apply: { type: 'boolean', default: false },
  },
});

if (!values.extension) fail('pass --extension FILE with the addendum thresholds');

const lab = path.resolve(values.lab ?? defaultLab);
const thresholdsPath = path.join(lab, 'THRESHOLDS.json');
const lockPath = path.join(lab, 'THRESHOLDS.lock.json');
const extensionPath = path.resolve(values.extension);

const base = readJson(thresholdsPath, 'THRESHOLDS.json');
const lock = readJson(lockPath, 'THRESHOLDS.lock.json');
const extension = readJson(extensionPath, 'the extension file');

if (!extension?.spikes || typeof extension.spikes !== 'object') fail('the extension file has no spikes object');

const drift = [];
for (const [id, section] of Object.entries(base.spikes ?? {})) {
  const expected = lock.sections?.[id]?.sha256;
  const actual = sha256Hex(canonicalJson(section));
  if (expected !== actual) drift.push(id);
}
if (drift.length > 0) fail(`base sections differ from the lock: ${drift.join(', ')}`);

const overlap = Object.keys(extension.spikes).filter((id) => base.spikes?.[id]);
if (overlap.length > 0) fail(`extension repeats existing section ids: ${overlap.join(', ')}`);

const seen = new Set();
for (const section of Object.values(base.spikes ?? {})) {
  for (const check of section.checks ?? []) seen.add(check.id);
}

const problems = [];
for (const [id, section] of Object.entries(extension.spikes)) {
  problems.push(...sectionProblems(id, section, seen));
}
if (problems.length > 0) {
  for (const problem of problems) console.error(`extend-thresholds: ${problem}`);
  process.exit(1);
}

const newIds = Object.keys(extension.spikes).sort();
const merged = {
  ...base,
  spikes: { ...base.spikes, ...extension.spikes },
};

if (!values.apply) {
  console.log(`extend-thresholds: ${newIds.length} section(s) valid (${newIds.join(', ')}); nothing written (pass --apply to lock)`);
  process.exit(0);
}

const beforeThresholds = fs.readFileSync(thresholdsPath);
const beforeLock = fs.readFileSync(lockPath);
const freshLock = computeLock(merged);

try {
  fs.writeFileSync(thresholdsPath, `${JSON.stringify(merged, null, 2)}\n`);
  fs.writeFileSync(lockPath, `${JSON.stringify(freshLock, null, 2)}\n`);
  const lockTool = path.join(path.dirname(fileURLToPath(import.meta.url)), 'lock-thresholds.mjs');
  const check = spawnSync(process.execPath, [lockTool, '--lab', lab, '--check'], {
    encoding: 'utf8',
  });
  if (check.status !== 0) {
    fs.writeFileSync(thresholdsPath, beforeThresholds);
    fs.writeFileSync(lockPath, beforeLock);
    fail(`lock-thresholds --check failed after write; restored previous files\n${check.stdout}${check.stderr}`);
  }
} catch (error) {
  fs.writeFileSync(thresholdsPath, beforeThresholds);
  fs.writeFileSync(lockPath, beforeLock);
  fail(`write failed and previous files were restored: ${error.message}`);
}

console.log(`extend-thresholds: locked ${newIds.length} new section(s) (${newIds.join(', ')}); earlier sections unchanged`);
