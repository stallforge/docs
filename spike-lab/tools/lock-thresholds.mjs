// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { canonicalJson, sha256Hex } from '../lib/results.mjs';

const defaultLab = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(`lock-thresholds: ${message}`);
  process.exit(1);
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fail(`cannot read ${label}`);
  }
}

function computeLock(thresholds) {
  if (!thresholds || typeof thresholds.spikes !== 'object' || thresholds.spikes === null) {
    fail('the thresholds file has no spikes object');
  }
  const sections = {};
  for (const [id, section] of Object.entries(thresholds.spikes)) {
    if (typeof section.folder !== 'string' || !Array.isArray(section.checks)) {
      fail(`section ${id} needs a folder and a checks array`);
    }
    sections[id] = { folder: section.folder, sha256: sha256Hex(canonicalJson(section)) };
  }
  return { schema_version: 1, file_sha256: sha256Hex(canonicalJson(thresholds)), sections };
}

function lockProblems(thresholds, lock) {
  const fresh = computeLock(thresholds);
  const problems = [];
  if (lock.file_sha256 !== fresh.file_sha256) problems.push('the whole-file hash differs from the lock');
  const ids = new Set([...Object.keys(fresh.sections), ...Object.keys(lock.sections ?? {})]);
  for (const id of [...ids].sort()) {
    if (fresh.sections[id]?.sha256 !== lock.sections?.[id]?.sha256) {
      problems.push(`section ${id} differs from the lock`);
    }
  }
  return problems;
}

function evidenceExists(lab, folders) {
  return folders.some((folder) => {
    const file = path.join(lab, folder, 'results.json');
    if (!fs.existsSync(file)) return false;
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')).quick === false;
    } catch {
      return true;
    }
  });
}

const { values } = parseArgs({
  options: {
    lab: { type: 'string' },
    source: { type: 'string' },
    check: { type: 'boolean', default: false },
    sync: { type: 'string' },
    force: { type: 'boolean', default: false }
  }
});

const lab = path.resolve(values.lab ?? defaultLab);
const thresholdsPath = path.join(lab, 'THRESHOLDS.json');
const lockPath = path.join(lab, 'THRESHOLDS.lock.json');

if (values.check || values.sync !== undefined) {
  const thresholds = readJson(thresholdsPath, 'THRESHOLDS.json');
  const lock = readJson(lockPath, 'THRESHOLDS.lock.json');
  const problems = lockProblems(thresholds, lock);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`lock-thresholds: ${problem}`);
    process.exit(1);
  }
  if (values.sync !== undefined) {
    const section = thresholds.spikes[values.sync];
    if (!section) fail(`unknown spike ${values.sync}`);
    const dir = path.join(lab, section.folder);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'thresholds.json'), `${JSON.stringify(section, null, 2)}\n`);
    console.log(`wrote ${path.join(section.folder, 'thresholds.json')}`);
  } else {
    console.log('thresholds match the lock');
  }
} else {
  const source = values.source ?? (process.env.PHASE ? path.join(process.env.PHASE, 'specs', 'thresholds.json') : null);
  if (!source) fail('set PHASE (or pass --source FILE) so the authoritative thresholds file can be found');
  const thresholds = readJson(source, 'the authoritative thresholds file');
  const fresh = computeLock(thresholds);
  if (fs.existsSync(lockPath) && !values.force) {
    const existing = readJson(lockPath, 'THRESHOLDS.lock.json');
    const changed = lockProblems(thresholds, existing).length > 0;
    const folders = Object.values({ ...existing.sections, ...fresh.sections }).map((entry) => entry.folder);
    if (changed && evidenceExists(lab, folders)) {
      fail('results already exist and the thresholds differ from the lock; thresholds must not change after results exist (use --force only on the owner\'s instruction)');
    }
  }
  fs.mkdirSync(lab, { recursive: true });
  fs.copyFileSync(source, thresholdsPath);
  fs.writeFileSync(lockPath, `${JSON.stringify(fresh, null, 2)}\n`);
  console.log(`locked ${Object.keys(fresh.sections).length} sections`);
}