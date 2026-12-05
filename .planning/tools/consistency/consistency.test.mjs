// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-consistency.mjs', import.meta.url));

const CATALOG = '10-requirements-catalog.md';
const REQUIREMENTS = '.planning/REQUIREMENTS.md';
const ROADMAP = '.planning/ROADMAP.md';
const DECISIONS = '09-decision-log.md';
const RISKS = '08-roadmap-risks-and-open-items.md';

function baseFiles() {
  return {
    [CATALOG]: [
      '# Catalog',
      '- **AAA-01** Alpha requirement one.',
      '- **AAA-02** Alpha requirement two.',
      '- **BBB-01** One-point-oh requirement one.',
      '- **BBB-02** One-point-oh requirement two.',
      '- **CCC-01** Later item.',
      ''
    ].join('\n'),
    [REQUIREMENTS]: [
      '# Requirements',
      '## v1',
      '- [ ] **AAA-01** [alpha] Text.',
      '- [x] **AAA-02** [alpha] Text.',
      '- [ ] **BBB-01** [1.0] Text.',
      '- [ ] **BBB-02** [1.0] Text.',
      '## v2',
      '- **CCC-01** [post-1.0] Later.',
      '## Traceability',
      '| ID | Phase | Status |',
      '|----|-------|--------|',
      '| AAA-01 | Phase 1 | Pending |',
      '| AAA-02 | Phase 2 | Pending |',
      '| BBB-01 | Phase 3 | Pending |',
      '| BBB-02 | Phase 6 | Pending |',
      '## Coverage',
      'v1 requirements: 4 total (alpha: 2, 1.0: 2)',
      ''
    ].join('\n'),
    [ROADMAP]: [
      '# Roadmap',
      'Decision D-1 applies. See R-1.',
      '### Phase 1: One',
      '**Requirements**: AAA-01',
      '### Phase 2: Two',
      '**Requirements**: AAA-02',
      '### Phase 3: Three',
      '**Requirements**: BBB-01',
      '### Phase 6: Six',
      '**Requirements**: BBB-02',
      ''
    ].join('\n'),
    [DECISIONS]: [
      '# Decisions',
      '| ID | Decision | Status |',
      '|----|----------|--------|',
      '| D-1 | First | Decided |',
      '| D-2 | Second | Recommended |',
      ''
    ].join('\n'),
    [RISKS]: ['# Risks', '| ID | Risk | Status |', '|----|------|--------|', '| R-1 | First | open |', ''].join('\n')
  };
}

function edit(files, rel, from, to) {
  assert.ok(files[rel] !== undefined, `no file ${rel} in the fixture`);
  assert.ok(files[rel].includes(from), `fixture edit target not found in ${rel}: ${from}`);
  files[rel] = files[rel].replace(from, () => to);
}

function append(files, rel, text) {
  files[rel] = `${files[rel] ?? ''}${text}\n`;
}

function materialize(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'consistency-'));
  for (const [rel, text] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text);
  }
  return root;
}

function runScript(root, extra = []) {
  const result = spawnSync(process.execPath, [script, '--root', root, ...extra], { encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function analyse(files) {
  const result = runScript(materialize(files), ['--json']);
  const parsed = JSON.parse(result.stdout);
  return { status: result.status, findings: parsed.findings, rules: [...new Set(parsed.findings.map((f) => f.rule))] };
}

const BROKEN = [
  ['req-duplicate-catalog', (f) => append(f, CATALOG, '- **AAA-01** Again.')],
  [
    'req-duplicate-requirements',
    (f) => edit(f, REQUIREMENTS, '- [ ] **BBB-02** [1.0] Text.\n', '- [ ] **BBB-02** [1.0] Text.\n- [ ] **BBB-02** [1.0] Text again.\n')
  ],
  [
    'req-duplicate-traceability',
    (f) => edit(f, REQUIREMENTS, '| AAA-01 | Phase 1 | Pending |\n', '| AAA-01 | Phase 1 | Pending |\n| AAA-01 | Phase 1 | Pending |\n')
  ],
  ['req-duplicate-roadmap', (f) => edit(f, ROADMAP, '**Requirements**: AAA-01', '**Requirements**: AAA-01, AAA-01')],
  ['req-catalog-only', (f) => append(f, CATALOG, '- **ZZZ-01** Extra.')],
  [
    'req-requirements-only',
    (f) => edit(f, REQUIREMENTS, '- **CCC-01** [post-1.0] Later.\n', '- **CCC-01** [post-1.0] Later.\n- **ZZZ-02** [post-1.0] Extra.\n')
  ],
  ['req-unmapped', (f) => edit(f, REQUIREMENTS, '| BBB-01 | Phase 3 | Pending |\n', '')],
  [
    'req-undefined-reference',
    (f) => edit(f, REQUIREMENTS, '| BBB-02 | Phase 6 | Pending |\n', '| BBB-02 | Phase 6 | Pending |\n| ZZZ-03 | Phase 1 | Pending |\n')
  ],
  ['req-phase-mismatch', (f) => edit(f, REQUIREMENTS, '| AAA-02 | Phase 2 | Pending |', '| AAA-02 | Phase 3 | Pending |')],
  [
    'req-v2-mapped',
    (f) => edit(f, REQUIREMENTS, '| BBB-02 | Phase 6 | Pending |\n', '| BBB-02 | Phase 6 | Pending |\n| CCC-01 | Phase 3 | Pending |\n')
  ],
  [
    'tier-missing',
    (f) => {
      edit(f, REQUIREMENTS, '- [ ] **BBB-02** [1.0] Text.', '- [ ] **BBB-02** Text.');
      edit(f, REQUIREMENTS, '(alpha: 2, 1.0: 2)', '(alpha: 2, 1.0: 1)');
    }
  ],
  [
    'tier-alpha-after-phase-5',
    (f) => {
      edit(f, REQUIREMENTS, '- [ ] **BBB-02** [1.0] Text.', '- [ ] **BBB-02** [alpha] Text.');
      edit(f, REQUIREMENTS, '(alpha: 2, 1.0: 2)', '(alpha: 3, 1.0: 1)');
    }
  ],
  ['coverage-line', (f) => edit(f, REQUIREMENTS, '4 total', '5 total')],
  ['stale-phrase:node24-primary', (f) => append(f, ROADMAP, 'Node 24 is the supported runtime.')],
  ['stale-phrase:scrypt-default', (f) => append(f, ROADMAP, 'scrypt is the default password hash.')],
  ['stale-phrase:old-phase-numbering', (f) => append(f, '.planning/STATE.md', 'Phase 2a is next.')],
  ['decision-ref-missing', (f) => append(f, ROADMAP, 'See D-999.')],
  ['risk-ref-missing', (f) => append(f, ROADMAP, 'See R-999.')],
  [
    'dep-exception-incomplete',
    (f) =>
      append(
        f,
        DECISIONS,
        [
          '',
          '## Dependency exception register',
          '| Exception id | Package | Reason | Why |',
          '|---|---|---|---|',
          '| X-1 | pkg 1.0.0 |  | because |'
        ].join('\n')
      )
  ]
];

test('the ok fixture reports nothing and exits 0', () => {
  const result = analyse(baseFiles());
  assert.equal(result.status, 0);
  assert.deepEqual(result.findings, []);
  const text = runScript(materialize(baseFiles()));
  assert.equal(text.status, 0);
  assert.match(text.stdout, /no findings/);
});

test('a complete dependency exception register is accepted, and no register is silent', () => {
  const files = baseFiles();
  append(
    files,
    DECISIONS,
    [
      '',
      '## Dependency exception register',
      '| Exception id | Package | Reason | Why |',
      '|---|---|---|---|',
      '| X-1 | pkg 1.0.0 | a reason | because |'
    ].join('\n')
  );
  const result = analyse(files);
  assert.equal(result.status, 0);
  assert.deepEqual(result.findings, []);
});

for (const [rule, mutate] of BROKEN) {
  test(`the broken fixture reports exactly ${rule}`, () => {
    const files = baseFiles();
    mutate(files);
    const result = analyse(files);
    assert.equal(result.status, 1);
    assert.deepEqual(result.rules, [rule]);
  });
}

test('stale-phrase exempt lines and out-of-scope files are not reported', () => {
  const files = baseFiles();
  append(files, ROADMAP, 'Node 24 is only a fallback runtime here.');
  append(files, DECISIONS, 'Node 24 is the supported runtime.');
  const result = analyse(files);
  assert.equal(result.status, 0);
  assert.deepEqual(result.findings, []);
});

test('exit code 2 when a required file cannot be read', () => {
  const files = baseFiles();
  delete files[CATALOG];
  const result = runScript(materialize(files));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unreadable required file/);
});

test('--json output has findings with rule, file, line and message', () => {
  const files = baseFiles();
  append(files, CATALOG, '- **AAA-01** Again.');
  const result = analyse(files);
  assert.equal(result.findings.length, 1);
  const finding = result.findings[0];
  assert.equal(finding.rule, 'req-duplicate-catalog');
  assert.equal(finding.file, CATALOG);
  assert.equal(typeof finding.line, 'number');
  assert.equal(typeof finding.message, 'string');
});

test('the text output has one finding per line in the form rule file:line message', () => {
  const files = baseFiles();
  append(files, CATALOG, '- **AAA-01** Again.');
  const result = runScript(materialize(files));
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^req-duplicate-catalog 10-requirements-catalog\.md:\d+ /m);
  assert.match(result.stdout, /1 finding\(s\)/);
});

test('--tier-summary prints the tables and the late-addition list and changes no file', () => {
  const files = baseFiles();
  edit(files, CATALOG, '- **AAA-01** Alpha requirement one.', '- **AAA-01** Alpha requirement one (D-82).');
  const root = materialize(files);
  const snapshot = () =>
    Object.keys(files)
      .map((rel) => fs.readFileSync(path.join(root, rel), 'utf8'))
      .join('\u0000');
  const before = snapshot();
  const result = runScript(root, ['--tier-summary']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /## Requirement groups by tier/);
  assert.match(result.stdout, /\| AAA \| 2 \| 0 \| 0 \| 0 \| 2 \|/);
  assert.match(result.stdout, /\| BBB \| 0 \| 2 \| 0 \| 0 \| 2 \|/);
  assert.match(result.stdout, /\| CCC \| 0 \| 0 \| 1 \| 0 \| 1 \|/);
  assert.match(result.stdout, /## Alpha requirements per phase/);
  assert.match(result.stdout, /\| 1 \| 1 \|/);
  assert.match(result.stdout, /- AAA-01: D-82/);
  assert.equal(snapshot(), before);
});