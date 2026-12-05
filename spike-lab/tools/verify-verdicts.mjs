// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { evaluate } from '../lib/evaluate.mjs';
import { canonicalJson, sha256Hex } from '../lib/results.mjs';

const defaultLab = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FENCE = '`'.repeat(3);
const REQUIRED_FILES = ['README.md', 'results.json', 'VERDICT.md'];
const HEADINGS = [
  'Hypothesis',
  'Threshold',
  'Method',
  'Environment',
  'Measured result',
  'Verdict',
  'Decisions this changes',
  'Fallback',
  'Notes'
];
const MAX_SCAN_BYTES = 100 * 1024 * 1024;
const DID_NOT_RUN = new Set(['NOT_RUN', 'INVALID_HARNESS']);

function usage(message) {
  console.error(`verify-verdicts: ${message}`);
  process.exit(1);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function cellText(value) {
  const text = value === null || value === undefined ? 'null' : String(value);
  return text.replace(/\|/g, '/').replace(/\r?\n/g, ' ');
}

function headingsOf(text) {
  const found = [];
  let fenced = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith(FENCE)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const match = /^(#{1,2})\s+(.*?)\s*$/.exec(line);
    if (match) found.push({ level: match[1].length, title: match[2] });
  }
  return found;
}

function sectionBody(text, title) {
  const body = [];
  let inside = false;
  for (const line of text.split(/\r?\n/)) {
    const match = /^##\s+(.*?)\s*$/.exec(line);
    if (match) {
      if (inside) break;
      inside = match[1] === title;
      continue;
    }
    if (inside) body.push(line);
  }
  return body;
}

function listFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.local') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function secretProblems(dir, env) {
  const problems = [];
  const secretValues = Object.entries(env)
    .filter(([name, value]) => /URL|PASS|SECRET|TOKEN/.test(name) && typeof value === 'string' && value.length >= 8)
    .map(([, value]) => value);
  for (const file of listFiles(dir)) {
    const rel = path.relative(dir, file);
    if (fs.statSync(file).size > MAX_SCAN_BYTES) {
      problems.push(`secret-scan ${rel}: file too large to scan`);
      continue;
    }
    const text = fs.readFileSync(file).toString('utf8');
    if (/postgres(?:ql)?:\/\//i.test(text)) problems.push(`secret-scan ${rel}: connection string pattern`);
    if (/\bpassword\s*=/i.test(text)) problems.push(`secret-scan ${rel}: password assignment`);
    if (secretValues.some((value) => text.includes(value))) {
      problems.push(`secret-scan ${rel}: secret-named environment value`);
    }
  }
  return problems;
}

function verdictTextProblems(text, id, results, problems) {
  const headings = headingsOf(text);
  const titles = headings.filter((heading) => heading.level === 2).map((heading) => heading.title);
  const levelOne = headings.filter((heading) => heading.level === 1);
  const prefix = `Verdict: spike ${id} `;
  const titleOk =
    levelOne.length === 1 &&
    levelOne[0].title.startsWith(prefix) &&
    levelOne[0].title.length > prefix.length &&
    headings[0].level === 1;
  if (!titleOk || canonicalJson(titles) !== canonicalJson(HEADINGS)) {
    problems.push('VERDICT headings missing or out of order');
  }

  if (results !== null && Array.isArray(results.checks)) {
    const rows = sectionBody(text, 'Measured result')
      .filter((line) => line.startsWith('|'))
      .map((line) =>
        line
          .split('|')
          .slice(1, -1)
          .map((cell) => cell.trim())
      );
    for (const check of results.checks) {
      const row = rows.find((cells) => cells[0] === check.id);
      if (!row) problems.push(`check id ${check.id} missing from the measured-result table`);
      else if (row[4] !== cellText(check.observed)) {
        problems.push(`observed value for ${check.id} differs from the measured-result table`);
      }
    }
  }

  const mechanical = /^Mechanical verdict:\s*(\S+)\s*$/m.exec(text);
  if (!mechanical) problems.push('Mechanical verdict line missing');
  else if (results !== null && mechanical[1] !== results.mechanical_verdict) {
    problems.push('Mechanical verdict line differs from results.json');
  }
  if (!/^Judged verdict:\s*\S.*$/m.test(text)) problems.push('Judged verdict line missing');
  if (!/^Retry:\s*(?:none|used, reason: .+)\s*$/m.test(text)) problems.push('Retry line missing');
  if (/\b(?:TBD|TODO)\b/.test(text)) problems.push('TBD or TODO text found');
}

function validateFolder({ dir, id, section, lockEntry, thresholdsMatchLock, env }) {
  const problems = [];
  for (const name of REQUIRED_FILES) {
    if (!fs.existsSync(path.join(dir, name))) problems.push(`missing file ${name}`);
  }
  let results = null;
  const resultsPath = path.join(dir, 'results.json');
  if (fs.existsSync(resultsPath)) {
    results = readJson(resultsPath);
    if (results === null) problems.push('results.json is not valid JSON');
  }
  if (results !== null) {
    if (results.schema_version !== 1) problems.push('results.json schema_version is not 1');
    if (results.spike !== id) problems.push('results.json spike id differs from the folder');
    if (results.quick !== false) problems.push('quick results are not evidence');
    if (!thresholdsMatchLock) problems.push('THRESHOLDS.json differs from the lock');
    if (results.thresholds_sha256 !== lockEntry.sha256) problems.push('thresholds hash differs from the lock');
    try {
      const recomputed = evaluate(section, results.metrics ?? {}, results.not_run ?? []);
      if (canonicalJson(recomputed.checks) !== canonicalJson(results.checks ?? null)) {
        problems.push('stored checks differ from recomputation');
      }
      if (recomputed.mechanical_verdict !== results.mechanical_verdict) {
        problems.push('stored mechanical verdict differs from recomputation');
      }
    } catch {
      problems.push('results could not be recomputed');
    }
  }
  const verdictPath = path.join(dir, 'VERDICT.md');
  if (fs.existsSync(verdictPath)) {
    verdictTextProblems(fs.readFileSync(verdictPath, 'utf8'), id, results, problems);
  }
  problems.push(...secretProblems(dir, env));
  return { problems, verdict: results?.mechanical_verdict ?? null };
}

const { values } = parseArgs({
  options: {
    spike: { type: 'string' },
    all: { type: 'boolean', default: false },
    root: { type: 'string' },
    lab: { type: 'string' },
    'require-ran': { type: 'boolean', default: false }
  }
});

if (!values.all && values.spike === undefined) usage('pass --spike NN or --all');
const lab = path.resolve(values.lab ?? defaultLab);
const root = path.resolve(values.root ?? lab);
const thresholds = readJson(path.join(lab, 'THRESHOLDS.json'));
const lock = readJson(path.join(lab, 'THRESHOLDS.lock.json'));
if (thresholds === null || lock === null) usage('THRESHOLDS.json or THRESHOLDS.lock.json is missing; run lock-thresholds first');

function validateId(id) {
  const lockEntry = lock.sections?.[id];
  const section = thresholds.spikes?.[id];
  if (!lockEntry || !section) return { problems: [`unknown spike ${id}`], verdict: null };
  const dir = path.join(root, lockEntry.folder);
  if (!fs.existsSync(dir)) return { problems: ['folder is missing'], verdict: null, absent: true };
  const thresholdsMatchLock = sha256Hex(canonicalJson(section)) === lockEntry.sha256;
  return validateFolder({ dir, id, section, lockEntry, thresholdsMatchLock, env: process.env });
}

const requireRan = values['require-ran'];

if (values.all) {
  let absent = 0;
  let invalid = 0;
  let notRan = 0;
  for (const id of Object.keys(lock.sections)) {
    const folder = lock.sections[id].folder;
    const result = validateId(id);
    if (result.absent) {
      absent += 1;
      console.log(`NOT RUN ${id} ${folder}`);
    } else if (result.problems.length > 0) {
      invalid += 1;
      console.log(`INVALID ${id} ${folder}`);
      for (const problem of result.problems) console.log(`  - ${problem}`);
    } else {
      if (DID_NOT_RUN.has(result.verdict)) notRan += 1;
      console.log(`OK ${id} ${folder} (mechanical verdict ${result.verdict})`);
    }
  }
  if (absent > 0) process.exitCode = 3;
  else if (invalid > 0) process.exitCode = 1;
  else if (requireRan && notRan > 0) process.exitCode = 4;
  else process.exitCode = 0;
} else {
  const id = values.spike;
  const result = validateId(id);
  if (result.problems.length > 0) {
    console.log(`FAIL ${id}`);
    for (const problem of result.problems) console.log(`  - ${problem}`);
    process.exitCode = 1;
  } else if (requireRan && DID_NOT_RUN.has(result.verdict)) {
    console.log(`NOT RAN ${id} (mechanical verdict ${result.verdict})`);
    process.exitCode = 4;
  } else {
    console.log(`OK ${id} (mechanical verdict ${result.verdict})`);
    process.exitCode = 0;
  }
}