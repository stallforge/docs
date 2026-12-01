// UNTESTED DRAFT
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { evaluate } from './evaluate.mjs';

const MAX_STRING = 120;

export function canonicalJson(value) {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return JSON.stringify(value);
    case 'number':
      return Number.isFinite(value) ? JSON.stringify(value) : 'null';
    case 'object':
      break;
    default:
      throw new TypeError(`cannot serialise a value of type ${typeof value}`);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalJson(item))).join(',')}]`;
  }
  const keys = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

export function sha256Hex(text) {
  return createHash('sha256').update(text).digest('hex');
}

function assertPlainValue(id, value) {
  const type = typeof value;
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new Error(`metric ${id} must be a finite number`);
    return;
  }
  if (type === 'boolean') return;
  if (type === 'string') {
    if (value.length > MAX_STRING) throw new Error(`metric ${id} string is longer than ${MAX_STRING} characters`);
    if (value.includes('://')) throw new Error(`metric ${id} must not contain a URL`);
    return;
  }
  throw new Error(`metric ${id} must be a number, a boolean or a short string`);
}

function assertShortText(label, text) {
  if (typeof text !== 'string' || text.length === 0 || text.length > 300) {
    throw new Error(`${label} must be a non-empty string of at most 300 characters`);
  }
  if (text.includes('://')) throw new Error(`${label} must not contain a URL`);
}

function toIso(input) {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) throw new Error('invalid timestamp');
  return date.toISOString();
}

function compactStamp(iso) {
  return iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

export function buildResults({
  spike,
  section,
  metrics = {},
  notRun = [],
  environment = {},
  seed = null,
  quick = false,
  notes = [],
  startedAt,
  finishedAt
} = {}) {
  if (typeof spike !== 'string' || spike === '') throw new Error('spike id is required');
  if (!section || !Array.isArray(section.checks)) throw new Error('section with a checks array is required');

  const known = new Set(section.checks.map((check) => check.id));
  const cleanMetrics = {};
  for (const [id, entry] of Object.entries(metrics)) {
    if (!known.has(id)) throw new Error(`metric ${id} is not in the thresholds section`);
    if (entry === null || typeof entry !== 'object' || !('value' in entry)) {
      throw new Error(`metric ${id} must be an object with a value`);
    }
    assertPlainValue(id, entry.value);
    const clean = { value: entry.value };
    if (entry.unit !== undefined) {
      if (typeof entry.unit !== 'string' || entry.unit.length > 80) {
        throw new Error(`metric ${id} unit must be a string of at most 80 characters`);
      }
      clean.unit = entry.unit;
    }
    cleanMetrics[id] = clean;
  }

  const cleanNotRun = notRun.map((entry) => {
    assertShortText('not_run id', entry?.id);
    assertShortText('not_run reason', entry?.reason);
    return { id: entry.id, reason: entry.reason };
  });
  for (const note of notes) assertShortText('note', note);

  const { checks, mechanical_verdict: mechanicalVerdict } = evaluate(section, cleanMetrics, cleanNotRun);
  const started = toIso(startedAt ?? new Date());
  const finished = toIso(finishedAt ?? new Date());

  return {
    schema_version: 1,
    spike,
    quick: Boolean(quick),
    run_id: `${compactStamp(finished)}-${randomBytes(4).toString('hex')}`,
    started_at: started,
    finished_at: finished,
    seed,
    thresholds_sha256: sha256Hex(canonicalJson(section)),
    environment,
    metrics: cleanMetrics,
    checks,
    not_run: cleanNotRun,
    mechanical_verdict: mechanicalVerdict,
    notes: [...notes]
  };
}

export function writeResults(filePath, results, { force = false } = {}) {
  if (!force && fs.existsSync(filePath)) {
    let existing;
    try {
      existing = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      existing = undefined;
    }
    if (existing === undefined || (existing !== null && existing.quick === false)) {
      throw new Error('refusing to overwrite existing evidence; pass { force: true } to replace it');
    }
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(results, null, 2)}\n`);
}
