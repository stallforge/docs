// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildResults, writeResults } from '../lib/results.mjs';

const toolsDir = path.dirname(fileURLToPath(import.meta.url));

const THR = {
  schema_version: 1,
  note: 'fixture thresholds',
  spikes: {
    '01': {
      title: 'Fixture one',
      folder: 'spike-01-fixture',
      checks: [
        { id: 's01.a', kind: 'threshold', op: 'eq', value: true, unit: 'bool' },
        { id: 's01.v', kind: 'validity', op: 'gte', value: 5, unit: 'cases' },
        { id: 's01.i', kind: 'informational', op: 'record', unit: 'ms' }
      ]
    },
    '02': {
      title: 'Fixture two',
      folder: 'spike-02-fixture',
      checks: [{ id: 's02.a', kind: 'threshold', op: 'lte', value: 10, unit: 'ms' }]
    }
  }
};

const README = [
  '# Fixture',
  '',
  '## Hypothesis',
  'Something holds.',
  '',
  '## Threshold',
  '- s01.a',
  '',
  '## Method',
  'Run it.',
  '',
  '## How to run',
  'node run.mjs',
  '',
  '## Fallback',
  'Rework it.',
  ''
].join('\n');

function run(name, args, env = {}) {
  const result = spawnSync(process.execPath, [path.join(toolsDir, `${name}.mjs`), ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env }
  });
  return { status: result.status, text: `${result.stdout}${result.stderr}` };
}

function makeLab() {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'spike-tools-'));
  const source = path.join(lab, 'source-thresholds.json');
  fs.writeFileSync(source, `${JSON.stringify(THR, null, 2)}\n`);
  const locked = run('lock-thresholds', ['--lab', lab, '--source', source]);
  assert.equal(locked.status, 0, locked.text);
  return { lab, source };
}

const GOOD_METRICS = {
  '01': { 's01.a': { value: true, unit: 'bool' }, 's01.v': { value: 6, unit: 'cases' }, 's01.i': { value: 12, unit: 'ms' } },
  '02': { 's02.a': { value: 5, unit: 'ms' } }
};

function makeSpike(lab, id, { metrics = GOOD_METRICS[id], notRun = [], quick = false, verdict = true } = {}) {
  const section = THR.spikes[id];
  const dir = path.join(lab, section.folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'README.md'), README);
  const results = buildResults({
    spike: id,
    section,
    metrics,
    notRun,
    environment: { cpu_cores: 4, node_version: 'v26.0.0' },
    seed: 1,
    quick
  });
  writeResults(path.join(dir, 'results.json'), results, { force: true });
  if (verdict) {
    const written = run('write-verdict', ['--spike', id, '--lab', lab]);
    assert.equal(written.status, 0, written.text);
  }
  return dir;
}

function mutateText(file, change) {
  const before = fs.readFileSync(file, 'utf8');
  const after = change(before);
  assert.notEqual(after, before, 'the mutation did not change the file');
  fs.writeFileSync(file, after);
}

function mutateJson(file, change) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  change(data);
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

const verify = (lab, id, extra = []) => run('verify-verdicts', ['--spike', id, '--lab', lab, ...extra]);

test('lock-thresholds copies the file byte for byte and writes one hash per section', () => {
  const { lab, source } = makeLab();
  assert.deepEqual(fs.readFileSync(path.join(lab, 'THRESHOLDS.json')), fs.readFileSync(source));
  const lock = JSON.parse(fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json'), 'utf8'));
  assert.deepEqual(Object.keys(lock.sections).sort(), ['01', '02']);
  assert.match(lock.file_sha256, /^[0-9a-f]{64}$/);
  assert.equal(run('lock-thresholds', ['--check', '--lab', lab]).status, 0);
});

test('lock-thresholds --check exits 1 after a value is changed', () => {
  const { lab } = makeLab();
  mutateText(path.join(lab, 'THRESHOLDS.json'), (text) => text.replace('"value": 10', '"value": 11'));
  const checked = run('lock-thresholds', ['--check', '--lab', lab]);
  assert.equal(checked.status, 1);
  assert.match(checked.text, /section 02 differs/);
});

test('lock-thresholds --sync writes the section to its folder and refuses after tampering', () => {
  const { lab } = makeLab();
  assert.equal(run('lock-thresholds', ['--sync', '01', '--lab', lab]).status, 0);
  const written = JSON.parse(fs.readFileSync(path.join(lab, 'spike-01-fixture', 'thresholds.json'), 'utf8'));
  assert.deepEqual(written, THR.spikes['01']);
  mutateText(path.join(lab, 'THRESHOLDS.json'), (text) => text.replace('"value": 5', '"value": 4'));
  assert.equal(run('lock-thresholds', ['--sync', '01', '--lab', lab]).status, 1);
});

test('lock-thresholds refuses to re-lock different numbers once evidence exists, unless forced', () => {
  const { lab, source } = makeLab();
  makeSpike(lab, '01');
  const changed = JSON.parse(JSON.stringify(THR));
  changed.spikes['01'].checks[1].value = 4;
  fs.writeFileSync(source, `${JSON.stringify(changed, null, 2)}\n`);
  assert.equal(run('lock-thresholds', ['--lab', lab, '--source', source]).status, 1);
  assert.equal(run('lock-thresholds', ['--lab', lab, '--source', source, '--force']).status, 0);
});

test('write-verdict output passes verify-verdicts and holds the required lines', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  const text = fs.readFileSync(path.join(dir, 'VERDICT.md'), 'utf8');
  assert.match(text, /^# Verdict: spike 01 Fixture one$/m);
  assert.match(text, /^Mechanical verdict: PASS$/m);
  assert.match(text, /^Judged verdict: PENDING JUDGE$/m);
  assert.match(text, /^Retry: none$/m);
  assert.match(text, /D-25/);
  const checked = verify(lab, '01');
  assert.equal(checked.status, 0, checked.text);
});

test('write-verdict refuses a missing or quick results file and an existing verdict', () => {
  const { lab } = makeLab();
  const dir = path.join(lab, 'spike-01-fixture');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'README.md'), README);
  const missing = run('write-verdict', ['--spike', '01', '--lab', lab]);
  assert.equal(missing.status, 1);
  assert.match(missing.text, /results\.json/);
  makeSpike(lab, '01', { quick: true, verdict: false });
  const quick = run('write-verdict', ['--spike', '01', '--lab', lab]);
  assert.equal(quick.status, 1);
  assert.match(quick.text, /quick/);
  makeSpike(lab, '01');
  assert.equal(run('write-verdict', ['--spike', '01', '--lab', lab]).status, 1);
});

test('verify-verdicts rejects a missing file', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  fs.rmSync(path.join(dir, 'README.md'));
  const checked = verify(lab, '01');
  assert.equal(checked.status, 1);
  assert.match(checked.text, /missing file README\.md/);
});

test('verify-verdicts rejects quick results', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  mutateJson(path.join(dir, 'results.json'), (data) => {
    data.quick = true;
  });
  const checked = verify(lab, '01');
  assert.equal(checked.status, 1);
  assert.match(checked.text, /quick results are not evidence/);
});

test('verify-verdicts rejects a thresholds hash that differs from the lock', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  mutateJson(path.join(dir, 'results.json'), (data) => {
    data.thresholds_sha256 = '0'.repeat(64);
  });
  const checked = verify(lab, '01');
  assert.equal(checked.status, 1);
  assert.match(checked.text, /thresholds hash differs from the lock/);
});

test('verify-verdicts rejects stored checks that differ from a recomputation', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  mutateJson(path.join(dir, 'results.json'), (data) => {
    data.checks[0].pass = !data.checks[0].pass;
  });
  const checked = verify(lab, '01');
  assert.equal(checked.status, 1);
  assert.match(checked.text, /stored checks differ from recomputation/);
});

test('verify-verdicts rejects a stored mechanical verdict that differs from the recomputed one', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  mutateJson(path.join(dir, 'results.json'), (data) => {
    data.mechanical_verdict = 'FAIL';
  });
  const checked = verify(lab, '01');
  assert.equal(checked.status, 1);
  assert.match(checked.text, /stored mechanical verdict differs from recomputation/);
});

test('verify-verdicts rejects headings that are missing or out of order', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  mutateText(path.join(dir, 'VERDICT.md'), (text) => text.replace('## Method', '## Approach'));
  const checked = verify(lab, '01');
  assert.equal(checked.status, 1);
  assert.match(checked.text, /VERDICT headings missing or out of order/);
});

test('verify-verdicts rejects a check id or an observed value missing from the table', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  const file = path.join(dir, 'VERDICT.md');
  mutateText(file, (text) => text.replace('| 6 |', '| 7 |'));
  const wrongValue = verify(lab, '01');
  assert.equal(wrongValue.status, 1);
  assert.match(wrongValue.text, /observed value for s01\.v differs/);
  const second = makeSpike(lab, '02');
  mutateText(path.join(second, 'VERDICT.md'), (text) =>
    text
      .split('\n')
      .filter((line) => !line.startsWith('| s02.a |'))
      .join('\n')
  );
  const missingRow = verify(lab, '02');
  assert.equal(missingRow.status, 1);
  assert.match(missingRow.text, /check id s02\.a missing from the measured-result table/);
});

test('verify-verdicts rejects TBD and TODO text', () => {
  for (const word of ['TBD', 'TODO']) {
    const { lab } = makeLab();
    const dir = makeSpike(lab, '01');
    mutateText(path.join(dir, 'VERDICT.md'), (text) => `${text}\nstill ${word} here\n`);
    const checked = verify(lab, '01');
    assert.equal(checked.status, 1);
    assert.match(checked.text, /TBD or TODO text found/);
  }
});

test('verify-verdicts rejects a missing judged verdict line', () => {
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  mutateText(path.join(dir, 'VERDICT.md'), (text) =>
    text
      .split('\n')
      .filter((line) => !line.startsWith('Judged verdict:'))
      .join('\n')
  );
  const checked = verify(lab, '01');
  assert.equal(checked.status, 1);
  assert.match(checked.text, /Judged verdict line missing/);
});

test('verify-verdicts rejects secrets and never prints the value it found', () => {
  const connection = ['postgresql://', 'tester', ':', 'hunter22', '@', 'db.test/x'].join('');
  const { lab } = makeLab();
  const dir = makeSpike(lab, '01');
  fs.writeFileSync(path.join(dir, 'evidence.txt'), `connect with ${connection}\n`);
  const checked = verify(lab, '01');
  assert.equal(checked.status, 1);
  assert.match(checked.text, /connection string pattern/);
  assert.ok(!checked.text.includes('hunter22'));

  fs.writeFileSync(path.join(dir, 'evidence.txt'), 'pass' + 'word = something\n');
  const assignment = verify(lab, '01');
  assert.equal(assignment.status, 1);
  assert.match(assignment.text, /password assignment/);

  const secret = 'zz-fixture-secret-9981';
  fs.writeFileSync(path.join(dir, 'evidence.txt'), `value ${secret}\n`);
  const withEnv = run('verify-verdicts', ['--spike', '01', '--lab', lab], { SPIKE_FIXTURE_TOKEN: secret });
  assert.equal(withEnv.status, 1);
  assert.match(withEnv.text, /secret-named environment value/);
  assert.ok(!withEnv.text.includes(secret));
});

test('verify-verdicts --require-ran exits 4 for NOT_RUN and INVALID_HARNESS but accepts FAIL', () => {
  const notRunLab = makeLab().lab;
  makeSpike(notRunLab, '01', { metrics: { 's01.v': { value: 6 } } });
  assert.equal(verify(notRunLab, '01').status, 0);
  assert.equal(verify(notRunLab, '01', ['--require-ran']).status, 4);

  const invalidLab = makeLab().lab;
  makeSpike(invalidLab, '01', { metrics: { 's01.a': { value: true }, 's01.v': { value: 2 } } });
  assert.equal(verify(invalidLab, '01', ['--require-ran']).status, 4);

  const failLab = makeLab().lab;
  makeSpike(failLab, '01', { metrics: { 's01.a': { value: false }, 's01.v': { value: 6 } } });
  assert.equal(verify(failLab, '01', ['--require-ran']).status, 0);
});

test('verify-verdicts --all exits 3 for a missing folder, 1 for an invalid one and 0 only when all are valid', () => {
  const { lab } = makeLab();
  makeSpike(lab, '01');
  const partial = run('verify-verdicts', ['--all', '--lab', lab]);
  assert.equal(partial.status, 3);
  assert.match(partial.text, /NOT RUN 02 spike-02-fixture/);

  const second = makeSpike(lab, '02');
  const complete = run('verify-verdicts', ['--all', '--lab', lab]);
  assert.equal(complete.status, 0, complete.text);

  fs.rmSync(path.join(second, 'VERDICT.md'));
  const invalid = run('verify-verdicts', ['--all', '--lab', lab]);
  assert.equal(invalid.status, 1);
  assert.match(invalid.text, /INVALID 02/);
});

test('verify-verdicts --all reports every spike as NOT RUN when nothing has run', () => {
  const { lab } = makeLab();
  const none = run('verify-verdicts', ['--all', '--lab', lab]);
  assert.equal(none.status, 3);
  assert.match(none.text, /NOT RUN 01/);
  assert.match(none.text, /NOT RUN 02/);
});

test('check-no-brand names the file and line of a forbidden literal and ignores node_modules', () => {
  const forbidden = ['stall', 'forge'].join('');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-test-'));
  fs.writeFileSync(path.join(dir, 'clean.txt'), 'nothing to see\n');
  assert.equal(run('check-no-brand', ['--lab', dir]).status, 0);

  fs.mkdirSync(path.join(dir, 'node_modules'));
  fs.writeFileSync(path.join(dir, 'node_modules', 'ignored.txt'), `${forbidden}\n`);
  assert.equal(run('check-no-brand', ['--lab', dir]).status, 0);

  fs.writeFileSync(path.join(dir, 'dirty.txt'), `first line\nthe ${forbidden.toUpperCase()} name\n`);
  const dirty = run('check-no-brand', ['--lab', dir]);
  assert.equal(dirty.status, 1);
  assert.match(dirty.text, /dirty\.txt:2:/);

  const spaced = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-test-'));
  fs.writeFileSync(path.join(spaced, 'x.txt'), `${['commerce', ' ', 'os'].join('')}\n`);
  assert.equal(run('check-no-brand', ['--lab', spaced]).status, 1);
});