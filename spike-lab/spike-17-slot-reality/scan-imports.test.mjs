// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanPluginDir } from './scan-imports.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

test('the real plugin has no violations and at least one scanned file', () => {
  const { files, violations } = scanPluginDir(path.join(here, 'plugin-fake-pay'));
  assert.ok(files >= 1);
  assert.deepEqual(violations, []);
});

const BAD = [
  ['sqlite import', "import { DatabaseSync } from 'node:sqlite';\n", ['import', 'sqlite']],
  ['postgres driver', "import pg from 'pg';\n", ['import', 'pg']],
  ['file system', "import fs from 'node:fs';\n", ['import', 'fs']],
  ['child process', "import { exec } from 'node:child_process';\n", ['import', 'child_process']],
  ['process env', 'const x = process.env.HOME;\n', ['env']],
  ['raw sql', "const q = 'SELECT id FROM items';\n", ['sql']],
  ['dynamic import', "const m = await import('node:os');\n", ['dynamic-import']],
  ['require call', "const r = require('fs');\n", ['require']],
  ['import outside the folder', "import x from '../outside.mjs';\n", ['import']]
];

for (const [name, source, kinds] of BAD) {
  test(`the scan catches: ${name}`, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-bad-'));
    fs.writeFileSync(path.join(dir, 'index.mjs'), source);
    const found = new Set(scanPluginDir(dir).violations.map((violation) => violation.kind));
    for (const kind of kinds) assert.ok(found.has(kind), `expected ${kind}, found ${[...found].join(',')}`);
  });
}

test('an import of the sdk entry point and of an own file is allowed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-ok-'));
  fs.writeFileSync(path.join(dir, 'index.mjs'), "import { a } from './helper.mjs';\nimport s from 'plugin-sdk';\n");
  fs.writeFileSync(path.join(dir, 'helper.mjs'), 'export const a = 1;\n');
  assert.deepEqual(scanPluginDir(dir).violations, []);
});