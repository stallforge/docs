// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const ID = '[A-Z]{2,5}-\\d{2}';
const FILES = {
  catalog: '10-requirements-catalog.md',
  requirements: '.planning/REQUIREMENTS.md',
  roadmap: '.planning/ROADMAP.md',
  decisions: '09-decision-log.md',
  risks: '08-roadmap-risks-and-open-items.md'
};

function stop(message) {
  console.error(`check-consistency: ${message}`);
  process.exit(2);
}

const { values } = parseArgs({
  options: {
    root: { type: 'string' },
    config: { type: 'string' },
    json: { type: 'boolean', default: false },
    'tier-summary': { type: 'boolean', default: false }
  }
});
if (!values.root) stop('--root is required');
const root = path.resolve(values.root);
const configPath = path.resolve(values.config ?? path.join(scriptDir, 'consistency.config.json'));
let config;
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
} catch {
  stop('cannot read the configuration file');
}

function readLines(rel) {
  try {
    return fs.readFileSync(path.join(root, rel), 'utf8').split(/\r?\n/);
  } catch {
    return null;
  }
}

const docs = {};
for (const [key, rel] of Object.entries(FILES)) {
  const lines = readLines(rel);
  if (lines === null) stop(`unreadable required file ${rel}`);
  docs[key] = lines;
}

const idList = (text) => [...text.matchAll(new RegExp(`\\b${ID}\\b`, 'g'))].map((match) => match[0]);
const groupOf = (id) => id.split('-')[0];

function parseCatalog(lines) {
  const entries = [];
  const pattern = new RegExp(`^- \\*\\*(${ID})\\*\\*(.*)$`);
  lines.forEach((text, index) => {
    const match = pattern.exec(text);
    if (match) entries.push({ id: match[1], line: index + 1, text: match[2] });
  });
  return entries;
}

function parseRequirements(lines) {
  const v1Pattern = new RegExp(`^- \\[[ xX]\\] \\*\\*(${ID})\\*\\*(.*)$`);
  const v2Pattern = new RegExp(`^- \\*\\*(${ID})\\*\\*(.*)$`);
  const tracePattern = new RegExp(`^\\|\\s*(${ID})\\s*\\|\\s*Phase\\s+(\\d+)\\b`);
  const coveragePattern = /v1 requirements:\s*(\d+) total \(alpha:\s*(\d+),\s*1\.0:\s*(\d+)\)/;
  const parsed = { v1: [], v2: [], trace: [], coverage: null };
  lines.forEach((text, index) => {
    const line = index + 1;
    let match = v1Pattern.exec(text);
    if (match) {
      const tags = [...match[2].matchAll(/\[(alpha|1\.0)\]/g)].map((tag) => tag[1]);
      parsed.v1.push({ id: match[1], line, tags, text: match[2] });
      return;
    }
    match = v2Pattern.exec(text);
    if (match && match[2].includes('[post-1.0]')) {
      parsed.v2.push({ id: match[1], line, text: match[2] });
      return;
    }
    match = tracePattern.exec(text);
    if (match) {
      parsed.trace.push({ id: match[1], line, phase: Number(match[2]) });
      return;
    }
    match = coveragePattern.exec(text);
    if (match) {
      parsed.coverage = { line, total: Number(match[1]), alpha: Number(match[2]), one: Number(match[3]) };
    }
  });
  return parsed;
}

function parseRoadmap(lines) {
  const entries = [];
  let phase = null;
  lines.forEach((text, index) => {
    const heading = /^###\s+Phase\s+(\d+)\b/.exec(text);
    if (heading) {
      phase = Number(heading[1]);
      return;
    }
    const listed = /\*\*Requirements:?\*\*:?\s*(.*)$/.exec(text);
    if (listed) {
      for (const id of idList(listed[1])) entries.push({ id, line: index + 1, phase });
    }
  });
  return entries;
}

function firstById(entries) {
  const map = new Map();
  for (const entry of entries) if (!map.has(entry.id)) map.set(entry.id, entry);
  return map;
}

function allById(entries) {
  const map = new Map();
  for (const entry of entries) {
    if (!map.has(entry.id)) map.set(entry.id, []);
    map.get(entry.id).push(entry);
  }
  return map;
}

function runRules() {
  const findings = [];
  const add = (rule, file, line, message) => findings.push({ rule, file, line, message });
  const catalog = parseCatalog(docs.catalog);
  const req = parseRequirements(docs.requirements);
  const roadmap = parseRoadmap(docs.roadmap);

  const duplicates = (entries, rule, file, what) => {
    const first = new Map();
    for (const entry of entries) {
      if (first.has(entry.id)) {
        add(rule, file, entry.line, `${entry.id} ${what} more than once (first at line ${first.get(entry.id)})`);
      } else {
        first.set(entry.id, entry.line);
      }
    }
  };
  duplicates(catalog, 'req-duplicate-catalog', FILES.catalog, 'is defined');
  duplicates([...req.v1, ...req.v2], 'req-duplicate-requirements', FILES.requirements, 'is defined');
  duplicates(req.trace, 'req-duplicate-traceability', FILES.requirements, 'has a traceability row');
  duplicates(roadmap, 'req-duplicate-roadmap', FILES.roadmap, 'is listed');

  const catalogFirst = firstById(catalog);
  const v1First = firstById(req.v1);
  const v2First = firstById(req.v2);
  const reqFirst = new Map([...v2First, ...v1First]);
  const traceAll = allById(req.trace);
  const roadmapAll = allById(roadmap);

  for (const entry of catalogFirst.values()) {
    if (!reqFirst.has(entry.id)) {
      add('req-catalog-only', FILES.catalog, entry.line, `${entry.id} is in the catalog but not in REQUIREMENTS.md`);
    }
  }
  for (const entry of reqFirst.values()) {
    if (!catalogFirst.has(entry.id)) {
      add('req-requirements-only', FILES.requirements, entry.line, `${entry.id} is in REQUIREMENTS.md but not in the catalog`);
    }
  }

  for (const entry of v1First.values()) {
    if (!traceAll.has(entry.id)) {
      add('req-unmapped', FILES.requirements, entry.line, `${entry.id} has no traceability row`);
    }
    if (!roadmapAll.has(entry.id)) {
      add('req-unmapped', FILES.requirements, entry.line, `${entry.id} is not listed in the roadmap`);
    }
  }
  const defined = new Set([...catalogFirst.keys(), ...reqFirst.keys()]);
  for (const entry of req.trace) {
    if (!defined.has(entry.id)) {
      add('req-undefined-reference', FILES.requirements, entry.line, `${entry.id} is in traceability but defined nowhere`);
    }
  }
  for (const entry of roadmap) {
    if (!defined.has(entry.id)) {
      add('req-undefined-reference', FILES.roadmap, entry.line, `${entry.id} is in the roadmap but defined nowhere`);
    }
  }
  for (const [id, rows] of traceAll) {
    const listed = roadmapAll.get(id);
    if (listed && !listed.some((item) => item.phase === rows[0].phase)) {
      add('req-phase-mismatch', FILES.requirements, rows[0].line, `${id} is Phase ${rows[0].phase} in traceability but Phase ${listed[0].phase} in the roadmap`);
    }
  }
  for (const entry of v2First.values()) {
    for (const row of traceAll.get(entry.id) ?? []) {
      add('req-v2-mapped', FILES.requirements, row.line, `${entry.id} is post-1.0 but has a traceability row`);
    }
    for (const row of roadmapAll.get(entry.id) ?? []) {
      add('req-v2-mapped', FILES.roadmap, row.line, `${entry.id} is post-1.0 but is listed in the roadmap`);
    }
  }

  const phaseOf = (id) => traceAll.get(id)?.[0].phase ?? roadmapAll.get(id)?.[0].phase ?? null;
  for (const entry of v1First.values()) {
    if (entry.tags.length !== 1) {
      add('tier-missing', FILES.requirements, entry.line, `${entry.id} needs exactly one of [alpha] or [1.0]`);
    }
    if (entry.tags.includes('alpha')) {
      const phase = phaseOf(entry.id);
      if (phase !== null && phase > 5) {
        add('tier-alpha-after-phase-5', FILES.requirements, entry.line, `${entry.id} is tagged alpha but mapped to Phase ${phase}`);
      }
    }
  }

  const alphaCount = [...v1First.values()].filter((entry) => entry.tags.includes('alpha')).length;
  const oneCount = [...v1First.values()].filter((entry) => entry.tags.includes('1.0')).length;
  if (req.coverage === null) {
    add('coverage-line', FILES.requirements, 1, 'the coverage line "v1 requirements: N total (alpha: A, 1.0: B)" was not found');
  } else if (
    req.coverage.total !== v1First.size ||
    req.coverage.alpha !== alphaCount ||
    req.coverage.one !== oneCount
  ) {
    add(
      'coverage-line',
      FILES.requirements,
      req.coverage.line,
      `the coverage line says ${req.coverage.total} total, alpha ${req.coverage.alpha}, 1.0 ${req.coverage.one}; computed ${v1First.size} total, alpha ${alphaCount}, 1.0 ${oneCount}`
    );
  }

  for (const rule of config.stale_phrases ?? []) {
    const pattern = new RegExp(rule.regex, rule.flags ?? 'i');
    const exempt = rule.exempt_line_regex ? new RegExp(rule.exempt_line_regex, 'i') : null;
    for (const rel of rule.scope ?? []) {
      const lines = readLines(rel);
      if (lines === null) continue;
      lines.forEach((text, index) => {
        if (pattern.test(text) && !(exempt && exempt.test(text))) {
          add(`stale-phrase:${rule.name}`, rel, index + 1, `stale phrase matched rule ${rule.name}`);
        }
      });
    }
  }

  const decisionDefs = new Set();
  for (const text of docs.decisions) {
    const match = /^\|\s*D-(\d+)\s*\|/.exec(text);
    if (match) decisionDefs.add(match[1]);
  }
  const riskDefs = new Set();
  for (const text of docs.risks) {
    const match = /^\|\s*R-(\d+)\s*\|/.exec(text);
    if (match) riskDefs.add(match[1]);
  }
  const liveDocuments = new Set([...(config.live_documents ?? []), ...Object.values(FILES)]);
  for (const rel of liveDocuments) {
    const lines = readLines(rel);
    if (lines === null) continue;
    lines.forEach((text, index) => {
      for (const found of new Set([...text.matchAll(/\bD-(\d+)\b/g)].map((match) => match[1]))) {
        if (!decisionDefs.has(found)) add('decision-ref-missing', rel, index + 1, `D-${found} has no defining row in the decision log`);
      }
      for (const found of new Set([...text.matchAll(/\bR-(\d+)\b/g)].map((match) => match[1]))) {
        if (!riskDefs.has(found)) add('risk-ref-missing', rel, index + 1, `R-${found} has no defining row in the risk list`);
      }
    });
  }

  const registerStart = docs.decisions.findIndex((text) => /^##\s+Dependency exception register\s*$/.test(text));
  if (registerStart >= 0) {
    let header = null;
    for (let index = registerStart + 1; index < docs.decisions.length; index += 1) {
      const text = docs.decisions[index];
      if (/^#{1,6}\s/.test(text)) break;
      if (!text.trim().startsWith('|')) continue;
      const cells = text
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((cell) => cell.trim());
      if (header === null) {
        header = cells;
        continue;
      }
      if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
      header.forEach((column, position) => {
        if ((cells[position] ?? '') === '') {
          add('dep-exception-incomplete', FILES.decisions, index + 1, `the column "${column}" is empty`);
        }
      });
    }
  }

  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule));
  return findings;
}

function tierSummary() {
  const req = parseRequirements(docs.requirements);
  const catalog = parseCatalog(docs.catalog);
  const roadmap = parseRoadmap(docs.roadmap);
  const traceFirst = firstById(req.trace);
  const roadmapFirst = firstById(roadmap);

  const groups = new Map();
  const seen = new Set();
  const bump = (group, tier) => {
    const row = groups.get(group) ?? { alpha: 0, '1.0': 0, 'post-1.0': 0, untiered: 0 };
    row[tier] += 1;
    groups.set(group, row);
  };
  const alphaPerPhase = new Map();
  for (const entry of req.v1) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const tier = entry.tags.length === 1 ? entry.tags[0] : 'untiered';
    bump(groupOf(entry.id), tier);
    if (tier === 'alpha') {
      const phase = traceFirst.get(entry.id)?.phase ?? roadmapFirst.get(entry.id)?.phase ?? 'unmapped';
      alphaPerPhase.set(phase, (alphaPerPhase.get(phase) ?? 0) + 1);
    }
  }
  for (const entry of req.v2) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    bump(groupOf(entry.id), 'post-1.0');
  }

  const late = new Map();
  for (const entry of [...catalog, ...req.v1, ...req.v2]) {
    for (const match of entry.text.matchAll(/\bD-(82|83|84)\b/g)) {
      if (!late.has(entry.id)) late.set(entry.id, new Set());
      late.get(entry.id).add(`D-${match[1]}`);
    }
  }

  const out = ['## Requirement groups by tier', '', '| Group | alpha | 1.0 | post-1.0 | untiered | total |', '|---|---|---|---|---|---|'];
  for (const group of [...groups.keys()].sort()) {
    const row = groups.get(group);
    out.push(`| ${group} | ${row.alpha} | ${row['1.0']} | ${row['post-1.0']} | ${row.untiered} | ${row.alpha + row['1.0'] + row['post-1.0'] + row.untiered} |`);
  }
  out.push('', '## Alpha requirements per phase', '', '| Phase | alpha |', '|---|---|');
  const phases = [...alphaPerPhase.keys()].sort((a, b) => (typeof a === 'number' ? a : Infinity) - (typeof b === 'number' ? b : Infinity));
  for (const phase of phases) out.push(`| ${phase} | ${alphaPerPhase.get(phase)} |`);
  out.push('', '## Requirements citing D-82, D-83 or D-84', '');
  if (late.size === 0) out.push('- none found');
  for (const id of [...late.keys()].sort()) out.push(`- ${id}: ${[...late.get(id)].sort().join(', ')}`);
  return out.join('\n');
}

if (values['tier-summary']) {
  console.log(tierSummary());
  process.exitCode = 0;
} else {
  const findings = runRules();
  if (values.json) {
    console.log(JSON.stringify({ findings, summary: { count: findings.length } }, null, 2));
  } else {
    for (const finding of findings) console.log(`${finding.rule} ${finding.file}:${finding.line} ${finding.message}`);
    console.log(findings.length === 0 ? 'no findings' : `${findings.length} finding(s)`);
  }
  process.exitCode = findings.length > 0 ? 1 : 0;
}