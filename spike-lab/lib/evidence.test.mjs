import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { EvidenceError, metrics08, metrics11, readEvidence } from './evidence.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture08 = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/evidence-08-good.json'), 'utf8'));
const fixture11 = JSON.parse(fs.readFileSync(path.join(here, 'fixtures/evidence-11-good.json'), 'utf8'));
const thresholds08 = JSON.parse(
  fs.readFileSync(path.join(here, '../spike-08-shared-react-csp/thresholds.json'), 'utf8'),
);
const thresholds11 = JSON.parse(
  fs.readFileSync(path.join(here, '../spike-11-install-flow/thresholds.json'), 'utf8'),
);

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-'));
}

function writeEvidence(dir, name, body) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), `${JSON.stringify(body, null, 2)}\n`);
}

test('good spike 8 fixture recomputes the locked metrics', () => {
  const m = metrics08(fixture08);
  assert.equal(m['s08.csp_violations'], 0);
  assert.equal(m['s08.react_instances'], 1);
  assert.equal(m['s08.kit_components_without_violation_ratio'], 1);
  assert.equal(m['s08.control_violation_detected'], 2);
  assert.equal(m['s08.control_bundled_react_instances'], 2);
  assert.ok(m['s08.kit_components_loaded'] >= 10);
  const ids = thresholds08.checks.map((check) => check.id).sort();
  assert.deepEqual(Object.keys(m).sort(), ids);
});

test('good spike 11 fixture recomputes the locked metrics', () => {
  const m = metrics11(fixture11);
  assert.equal(m['s11.happy_steps_passed_ratio'], 1);
  assert.equal(m['s11.refusals_ratio'], 1);
  assert.equal(m['s11.happy_steps_total'], 7);
  assert.ok(m['s11.refusal_cases_total'] >= 7);
  assert.ok(m['s11.tamper_changed_bytes_cases'] >= 3);
  const ids = thresholds11.checks.map((check) => check.id).sort();
  assert.deepEqual(Object.keys(m).sort(), ids);
});

test('an asserted ratio key is refused as unknown', () => {
  const dir = tempDir();
  writeEvidence(dir, 'spike-08.json', { ...fixture08, kit_ratio: 1 });
  assert.throws(() => readEvidence('08', dir), (error) => error instanceof EvidenceError && /unknown key/.test(error.message));
});

test('a refused row with files_written above 0 is not counted as refused', () => {
  const body = structuredClone(fixture11);
  body.refusals[0] = { case: 'wrote', refused: true, files_written: 2, changed_bytes: false };
  const m = metrics11(body);
  assert.equal(m['s11.refusals_ratio'], 7 / 8);
});

test('duplicate happy step names are refused', () => {
  const body = structuredClone(fixture11);
  body.happy[1].step = body.happy[0].step;
  assert.throws(() => metrics11(body), /unique/);
});

test('duplicate refusal case names are refused', () => {
  const body = structuredClone(fixture11);
  body.refusals[1].case = body.refusals[0].case;
  assert.throws(() => metrics11(body), /unique/);
});

test('a URL string is refused', () => {
  const dir = tempDir();
  writeEvidence(dir, 'spike-08.json', { ...fixture08, producer: 'see https://example.test' });
  assert.throws(() => readEvidence('08', dir), /URL|long string/);
});

test('a string over 80 characters is refused', () => {
  const dir = tempDir();
  writeEvidence(dir, 'spike-11.json', { ...fixture11, producer: 'x'.repeat(81) });
  assert.throws(() => readEvidence('11', dir), /long string|URL/);
});

test('produced_at in the future is refused', () => {
  const dir = tempDir();
  const future = new Date(Date.now() + 3_600_000).toISOString();
  writeEvidence(dir, 'spike-08.json', { ...fixture08, produced_at: future });
  assert.throws(() => readEvidence('08', dir), /produced_at/);
});

test('missing folder, variable and file return status missing and never throw', () => {
  assert.deepEqual(readEvidence('08', undefined), { status: 'missing', reason: 'EVIDENCE_DIR is not set' });
  assert.equal(readEvidence('08', path.join(os.tmpdir(), 'no-such-evidence-dir-xyz')).status, 'missing');
  const empty = tempDir();
  assert.equal(readEvidence('11', empty).status, 'missing');
});

test('a good file reads as ok with a sha256', () => {
  const dir = tempDir();
  writeEvidence(dir, 'spike-08.json', fixture08);
  const read = readEvidence('08', dir);
  assert.equal(read.status, 'ok');
  assert.equal(read.evidence.spike, '08');
  assert.match(read.sha256, /^[0-9a-f]{64}$/);
});
