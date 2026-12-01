// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BYPASS_FIXTURE, NEW_WRITER_FIXTURE, scanConsumers, scanSource } from './scan.mjs';

const labRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the real adapter consumers pass the scan', () => {
  assert.deepEqual(scanConsumers(labRoot), []);
});

test('a deliberately ungated write path using a raw handle is caught', () => {
  const found = scanSource(BYPASS_FIXTURE, { file: 'fixture', writer: true });
  assert.ok(found.some((entry) => entry.rule === 'raw_handle'));
});

test('a new writer added without systemWrite fails the scan', () => {
  const found = scanSource(NEW_WRITER_FIXTURE, { file: 'fixture', writer: true });
  assert.ok(found.filter((entry) => entry.rule === 'ungated_write').length >= 2);
});

test('the real writers module keeps every write inside systemWrite', () => {
  const source = fs.readFileSync(path.join(labRoot, 'spike-15-crash-matrix', 'writers.mjs'), 'utf8');
  assert.deepEqual(scanSource(source, { file: 'writers.mjs', writer: true }), []);
  const broken = source.replace('store.systemWrite((tx) => {', 'store.run((tx) => {');
  assert.notEqual(broken, source);
  assert.ok(scanSource(broken, { file: 'writers.mjs', writer: true }).length > 0);
});