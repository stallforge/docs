import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { sha256Hex, canonicalJson } from '../lib/results.mjs';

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
        { id: 's01.i', kind: 'informational', op: 'record', unit: 'ms' },
      ],
    },
    '02': {
      title: 'Fixture two',
      folder: 'spike-02-fixture',
      checks: [{ id: 's02.a', kind: 'threshold', op: 'lte', value: 10, unit: 'ms' }],
    },
  },
};

const EXT = {
  schema_version: 1,
  note: 'fixture extension',
  spikes: {
    '06': {
      title: 'Fixture six',
      folder: 'spike-06-fixture',
      checks: [
        { id: 's06.a', kind: 'threshold', op: 'eq', value: true, unit: 'bool' },
        { id: 's06.v', kind: 'validity', op: 'gte', value: 1, unit: 'cases' },
        { id: 's06.i', kind: 'informational', op: 'record', unit: 'ms' },
      ],
    },
  },
};

function run(name, args) {
  const result = spawnSync(process.execPath, [path.join(toolsDir, `${name}.mjs`), ...args], {
    encoding: 'utf8',
  });
  return { status: result.status, text: `${result.stdout}${result.stderr}` };
}

function makeLab() {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), 'spike-extend-'));
  const source = path.join(lab, 'source-thresholds.json');
  fs.writeFileSync(source, `${JSON.stringify(THR, null, 2)}\n`);
  const locked = run('lock-thresholds', ['--lab', lab, '--source', source]);
  assert.equal(locked.status, 0, locked.text);
  return lab;
}

test('applying a valid extension keeps old section hashes and passes lock check', () => {
  const lab = makeLab();
  const before = JSON.parse(fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json'), 'utf8'));
  const extension = path.join(lab, 'extension.json');
  fs.writeFileSync(extension, `${JSON.stringify(EXT, null, 2)}\n`);
  const applied = run('extend-thresholds', ['--lab', lab, '--extension', extension, '--apply']);
  assert.equal(applied.status, 0, applied.text);
  assert.equal(run('lock-thresholds', ['--lab', lab, '--check']).status, 0);
  const after = JSON.parse(fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json'), 'utf8'));
  assert.equal(after.sections['01'].sha256, before.sections['01'].sha256);
  assert.equal(after.sections['02'].sha256, before.sections['02'].sha256);
  assert.ok(after.sections['06']);
});

test('an extension that repeats an existing id exits 1 and changes no file', () => {
  const lab = makeLab();
  const beforeT = fs.readFileSync(path.join(lab, 'THRESHOLDS.json'));
  const beforeL = fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json'));
  const extension = path.join(lab, 'extension.json');
  fs.writeFileSync(
    extension,
    `${JSON.stringify({ schema_version: 1, spikes: { '01': EXT.spikes['06'] } }, null, 2)}\n`,
  );
  const result = run('extend-thresholds', ['--lab', lab, '--extension', extension, '--apply']);
  assert.equal(result.status, 1, result.text);
  assert.deepEqual(fs.readFileSync(path.join(lab, 'THRESHOLDS.json')), beforeT);
  assert.deepEqual(fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json')), beforeL);
});

test('a check id outside its section prefix exits 1', () => {
  const lab = makeLab();
  const extension = path.join(lab, 'extension.json');
  const bad = structuredClone(EXT);
  bad.spikes['06'].checks[0].id = 's99.wrong';
  fs.writeFileSync(extension, `${JSON.stringify(bad, null, 2)}\n`);
  const result = run('extend-thresholds', ['--lab', lab, '--extension', extension]);
  assert.equal(result.status, 1, result.text);
});

test('a base section that differs from the lock exits 1 before any write', () => {
  const lab = makeLab();
  const thresholdsPath = path.join(lab, 'THRESHOLDS.json');
  const beforeL = fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json'));
  const data = JSON.parse(fs.readFileSync(thresholdsPath, 'utf8'));
  data.spikes['01'].checks[0].value = false;
  fs.writeFileSync(thresholdsPath, `${JSON.stringify(data, null, 2)}\n`);
  const extension = path.join(lab, 'extension.json');
  fs.writeFileSync(extension, `${JSON.stringify(EXT, null, 2)}\n`);
  const result = run('extend-thresholds', ['--lab', lab, '--extension', extension, '--apply']);
  assert.equal(result.status, 1, result.text);
  assert.deepEqual(fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json')), beforeL);
  assert.notEqual(sha256Hex(canonicalJson(data.spikes['01'])), JSON.parse(beforeL).sections['01'].sha256);
});

test('without --apply nothing is written when the extension is valid', () => {
  const lab = makeLab();
  const beforeT = fs.readFileSync(path.join(lab, 'THRESHOLDS.json'));
  const beforeL = fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json'));
  const extension = path.join(lab, 'extension.json');
  fs.writeFileSync(extension, `${JSON.stringify(EXT, null, 2)}\n`);
  const result = run('extend-thresholds', ['--lab', lab, '--extension', extension]);
  assert.equal(result.status, 0, result.text);
  assert.match(result.text, /nothing written/);
  assert.deepEqual(fs.readFileSync(path.join(lab, 'THRESHOLDS.json')), beforeT);
  assert.deepEqual(fs.readFileSync(path.join(lab, 'THRESHOLDS.lock.json')), beforeL);
});
