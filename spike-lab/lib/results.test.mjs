// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildResults, canonicalJson, sha256Hex, writeResults } from './results.mjs';

const section = {
  title: 'Fixture',
  folder: 'spike-00-fixture',
  checks: [
    { id: 'x.a', kind: 'threshold', op: 'eq', value: true, unit: 'bool' },
    { id: 'x.v', kind: 'validity', op: 'gte', value: 5, unit: 'cases' },
    { id: 'x.i', kind: 'informational', op: 'record', unit: 'ms' }
  ]
};

const metrics = () => ({
  'x.a': { value: true, unit: 'bool' },
  'x.v': { value: 6, unit: 'cases' },
  'x.i': { value: 12, unit: 'ms' }
});

function tempFile(name) {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'results-test-')), name);
}

test('canonical JSON ignores key order and whitespace', () => {
  const one = { b: 1, a: { d: [1, { z: 1, y: 2 }], c: 'x' } };
  const two = { a: { c: 'x', d: [1, { y: 2, z: 1 }] }, b: 1 };
  assert.equal(canonicalJson(one), canonicalJson(two));
  assert.equal(sha256Hex(canonicalJson(one)), sha256Hex(canonicalJson(two)));
  assert.equal(canonicalJson({ a: 1, b: [1, 2] }), '{"a":1,"b":[1,2]}');
});

test('canonical JSON changes when a value changes', () => {
  assert.notEqual(canonicalJson({ a: 1 }), canonicalJson({ a: 2 }));
});

test('buildResults fills the schema and computes the section hash and the verdict', () => {
  const results = buildResults({
    spike: '00',
    section,
    metrics: metrics(),
    environment: { cpu_cores: 4 },
    seed: 7,
    notes: ['smoke note']
  });
  assert.equal(results.schema_version, 1);
  assert.equal(results.spike, '00');
  assert.equal(results.quick, false);
  assert.equal(results.seed, 7);
  assert.equal(results.thresholds_sha256, sha256Hex(canonicalJson(section)));
  assert.equal(results.mechanical_verdict, 'PASS');
  assert.equal(results.checks.length, 3);
  assert.deepEqual(results.not_run, []);
  assert.deepEqual(results.notes, ['smoke note']);
  assert.match(results.run_id, /^\d{8}T\d{6}Z-[0-9a-f]{8}$/);
  assert.ok(!Number.isNaN(Date.parse(results.started_at)));
});

test('buildResults reports NOT_RUN for a missing metric and keeps not_run entries', () => {
  const partial = metrics();
  delete partial['x.a'];
  const results = buildResults({
    spike: '00',
    section,
    metrics: partial,
    notRun: [{ id: 'x.a', reason: 'tool missing' }]
  });
  assert.equal(results.mechanical_verdict, 'NOT_RUN');
  assert.deepEqual(results.not_run, [{ id: 'x.a', reason: 'tool missing' }]);
});

test('buildResults refuses an unknown metric id', () => {
  assert.throws(() => buildResults({ spike: '00', section, metrics: { 'x.nope': { value: 1 } } }), /not in the thresholds/);
});

test('buildResults refuses values that are not a number, boolean or short string', () => {
  assert.throws(() => buildResults({ spike: '00', section, metrics: { 'x.i': { value: { a: 1 } } } }));
  assert.throws(() => buildResults({ spike: '00', section, metrics: { 'x.i': { value: [1] } } }));
  assert.throws(() => buildResults({ spike: '00', section, metrics: { 'x.i': { value: NaN } } }));
  assert.throws(() => buildResults({ spike: '00', section, metrics: { 'x.i': { value: 'y'.repeat(121) } } }));
  assert.throws(() => buildResults({ spike: '00', section, metrics: { 'x.i': { value: 'a://b' } } }));
  assert.throws(() => buildResults({ spike: '00', section, metrics: { 'x.i': 5 } }));
});

test('writeResults writes pretty JSON that reads back identically', () => {
  const file = tempFile('results.json');
  const results = buildResults({ spike: '00', section, metrics: metrics(), quick: true });
  writeResults(file, results);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), results);
});

test('writeResults refuses to overwrite non-quick evidence without force', () => {
  const file = tempFile('results.json');
  writeResults(file, buildResults({ spike: '00', section, metrics: metrics(), quick: false }));
  const second = buildResults({ spike: '00', section, metrics: metrics(), quick: true });
  assert.throws(() => writeResults(file, second), /refusing to overwrite/);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).quick, false);
  writeResults(file, second, { force: true });
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).quick, true);
});

test('writeResults may overwrite a quick smoke result', () => {
  const file = tempFile('results.json');
  writeResults(file, buildResults({ spike: '00', section, metrics: metrics(), quick: true }));
  writeResults(file, buildResults({ spike: '00', section, metrics: metrics(), quick: false }));
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).quick, false);
});
