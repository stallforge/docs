// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const toolDir = path.dirname(fileURLToPath(import.meta.url));
const defaultLab = path.resolve(toolDir, '..');
const FENCE = '`'.repeat(3);

function fail(message) {
  console.error(`write-verdict: ${message}`);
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

function parseSections(text) {
  const sections = new Map();
  let current = null;
  let fenced = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith(FENCE)) fenced = !fenced;
    const match = fenced ? null : /^##\s+(.*?)\s*$/.exec(line);
    if (match) {
      current = match[1];
      sections.set(current, []);
      continue;
    }
    if (current !== null) sections.get(current).push(line);
  }
  return sections;
}

function demote(lines) {
  let fenced = false;
  return lines.map((line) => {
    if (line.startsWith(FENCE)) {
      fenced = !fenced;
      return line;
    }
    if (!fenced && /^#{1,2}\s/.test(line)) return `###${line.replace(/^#+/, '')}`;
    return line;
  });
}

const { values } = parseArgs({
  options: {
    spike: { type: 'string' },
    lab: { type: 'string' },
    'retry-reason': { type: 'string' },
    force: { type: 'boolean', default: false }
  }
});

if (values.spike === undefined) fail('--spike is required');
const id = values.spike;
const lab = path.resolve(values.lab ?? defaultLab);
const thresholds = readJson(path.join(lab, 'THRESHOLDS.json'));
const section = thresholds?.spikes?.[id];
if (!section) fail(`unknown spike ${id}`);

const dir = path.join(lab, section.folder);
const readmePath = path.join(dir, 'README.md');
const resultsPath = path.join(dir, 'results.json');
const outPath = path.join(dir, 'VERDICT.md');
if (!fs.existsSync(readmePath)) fail('README.md is missing');
if (!fs.existsSync(resultsPath)) fail('results.json is missing');
const results = readJson(resultsPath);
if (results === null) fail('results.json is not valid JSON');
if (results.quick !== false) fail('results.json is a quick run or has no quick flag; a verdict needs a full run');
if (fs.existsSync(outPath) && !values.force) {
  fail('VERDICT.md already exists; pass --force to regenerate it (this discards any notes)');
}

const readme = parseSections(fs.readFileSync(readmePath, 'utf8'));
function needSection(name) {
  const lines = readme.get(name);
  if (lines === undefined) fail(`README.md has no "${name}" section`);
  const text = demote(lines).join('\n').trim();
  if (text === '') fail(`README.md section "${name}" is empty`);
  return text;
}
const hypothesis = needSection('Hypothesis');
const threshold = needSection('Threshold');
const method = needSection('Method');
const fallback = needSection('Fallback');

const map = readJson(path.join(toolDir, 'decisions-map.json')) ?? {};
const decisionItems = Array.isArray(map[id]) ? map[id] : [];
const decisions =
  decisionItems.length > 0
    ? `Decisions and items this spike informs (the final status is set by the judge):\n\n${decisionItems.map((item) => `- ${item}`).join('\n')}`
    : 'none yet, pending judge';

const environmentEntries = Object.entries(results.environment ?? {});
const environment =
  environmentEntries.length > 0
    ? environmentEntries.map(([key, value]) => `- ${key}: ${cellText(value)}`).join('\n')
    : '- no environment values were recorded';

const unitOf = (checkId) =>
  results.metrics?.[checkId]?.unit ?? section.checks.find((check) => check.id === checkId)?.unit ?? '';
const tableRows = results.checks.map(
  (check) =>
    `| ${[
      check.id,
      check.kind,
      check.op,
      cellText(check.expected),
      cellText(check.observed),
      cellText(unitOf(check.id)),
      cellText(check.pass)
    ].join(' | ')} |`
);
const table = [
  '| check id | kind | op | expected | observed | unit | pass |',
  '|---|---|---|---|---|---|---|',
  ...tableRows
].join('\n');

const verdict = results.mechanical_verdict;
let triggered = `Fallback triggered: not decided (mechanical verdict ${verdict}; the judge decides)`;
if (verdict === 'FAIL') triggered = 'Fallback triggered: yes, because a threshold failed (the judge confirms)';
if (verdict === 'PASS') triggered = 'Fallback triggered: no';

const retryReason = values['retry-reason'];
const retry =
  retryReason !== undefined && retryReason.trim() !== ''
    ? `Retry: used, reason: ${retryReason.replace(/\s+/g, ' ').trim()}`
    : 'Retry: none';

const document = [
  `# Verdict: spike ${id} ${section.title}`,
  '',
  '## Hypothesis',
  hypothesis,
  '',
  '## Threshold',
  threshold,
  '',
  '## Method',
  method,
  '',
  '## Environment',
  environment,
  '',
  '## Measured result',
  table,
  '',
  '## Verdict',
  `Mechanical verdict: ${verdict}`,
  'Judged verdict: PENDING JUDGE',
  retry,
  '',
  '## Decisions this changes',
  decisions,
  '',
  '## Fallback',
  fallback,
  '',
  triggered,
  '',
  '## Notes',
  ''
].join('\n');

fs.writeFileSync(outPath, document);
console.log(`wrote ${path.join(section.folder, 'VERDICT.md')}`);