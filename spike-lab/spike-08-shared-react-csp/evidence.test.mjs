import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const lab = path.join(here, '..');
const runScript = path.join(here, 'run.mjs');
const fixture = JSON.parse(fs.readFileSync(path.join(lab, 'lib/fixtures/evidence-08-good.json'), 'utf8'));
const realResults = path.join(here, 'results.json');

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeEvidence(dir, body) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'spike-08.json'), `${JSON.stringify(body, null, 2)}\n`);
}

function runHarness({ evidenceDir, resultsFile, extraArgs = [] }) {
  const env = { ...process.env };
  if (evidenceDir === null) delete env.EVIDENCE_DIR;
  else env.EVIDENCE_DIR = evidenceDir;
  env.RESULTS_FILE = resultsFile;
  return spawnSync(process.execPath, [runScript, ...extraArgs], {
    cwd: here,
    env,
    encoding: 'utf8',
  });
}

function readResults(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

test('exits 2 and writes NOT_RUN when EVIDENCE_DIR is unset', () => {
  const resultsFile = path.join(tempDir('s08-missing-'), 'results.json');
  const child = runHarness({ evidenceDir: null, resultsFile });
  assert.equal(child.status, 2);
  const results = readResults(resultsFile);
  assert.equal(results.mechanical_verdict, 'NOT_RUN');
  assert.ok(results.not_run.length >= 10);
});

test('exits 2 and writes NOT_RUN when the evidence file is missing', () => {
  const evidenceDir = tempDir('s08-empty-');
  const resultsFile = path.join(tempDir('s08-missfile-'), 'results.json');
  const child = runHarness({ evidenceDir, resultsFile });
  assert.equal(child.status, 2);
  assert.equal(readResults(resultsFile).mechanical_verdict, 'NOT_RUN');
});

test('exits 1 and writes INVALID_HARNESS when the file breaks the contract', () => {
  const evidenceDir = tempDir('s08-bad-');
  writeEvidence(evidenceDir, { ...fixture, kit_ratio: 1 });
  const resultsFile = path.join(tempDir('s08-badres-'), 'results.json');
  const child = runHarness({ evidenceDir, resultsFile });
  assert.equal(child.status, 1);
  const results = readResults(resultsFile);
  assert.equal(results.mechanical_verdict, 'INVALID_HARNESS');
  assert.ok(results.notes.some((note) => /unknown key|contract/i.test(note)));
});

test('good fixture yields PASS with recomputed metrics', () => {
  const evidenceDir = tempDir('s08-good-');
  writeEvidence(evidenceDir, fixture);
  const resultsFile = path.join(tempDir('s08-goodres-'), 'results.json');
  const child = runHarness({ evidenceDir, resultsFile });
  assert.equal(child.status, 0);
  const results = readResults(resultsFile);
  assert.equal(results.mechanical_verdict, 'PASS');
  assert.equal(results.metrics['s08.csp_violations'].value, 0);
  assert.equal(results.metrics['s08.react_instances'].value, 1);
  assert.equal(results.metrics['s08.kit_components_without_violation_ratio'].value, 1);
});

test('control that did not fire yields INVALID_HARNESS', () => {
  const evidenceDir = tempDir('s08-nocontrol-');
  const body = structuredClone(fixture);
  body.control.violations = 0;
  writeEvidence(evidenceDir, body);
  const resultsFile = path.join(tempDir('s08-nocontrolres-'), 'results.json');
  const child = runHarness({ evidenceDir, resultsFile });
  assert.equal(child.status, 0);
  assert.equal(readResults(resultsFile).mechanical_verdict, 'INVALID_HARNESS');
});

test('bundled React control miss yields INVALID_HARNESS', () => {
  const evidenceDir = tempDir('s08-onereact-');
  const body = structuredClone(fixture);
  body.control.bundled_react_instances = 1;
  writeEvidence(evidenceDir, body);
  const resultsFile = path.join(tempDir('s08-onereactres-'), 'results.json');
  const child = runHarness({ evidenceDir, resultsFile });
  assert.equal(child.status, 0);
  assert.equal(readResults(resultsFile).mechanical_verdict, 'INVALID_HARNESS');
});

test('a threshold miss yields FAIL with exit 0', () => {
  const evidenceDir = tempDir('s08-fail-');
  const body = structuredClone(fixture);
  body.kit.components[0].violations = 1;
  writeEvidence(evidenceDir, body);
  const resultsFile = path.join(tempDir('s08-failres-'), 'results.json');
  const child = runHarness({ evidenceDir, resultsFile });
  assert.equal(child.status, 0);
  assert.equal(readResults(resultsFile).mechanical_verdict, 'FAIL');
});

test('--quick is refused', () => {
  const resultsFile = path.join(tempDir('s08-quick-'), 'results.json');
  const child = runHarness({ evidenceDir: null, resultsFile, extraArgs: ['--quick'] });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /quick|refused/i);
  assert.equal(fs.existsSync(resultsFile), false);
});

test('real results.json in the spike folder was not written', () => {
  assert.equal(fs.existsSync(realResults), false);
});
