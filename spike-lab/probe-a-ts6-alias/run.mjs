// UNTESTED DRAFT
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = path.join(here, 'results.json');
const generatedDir = path.join(here, 'generated');

function save(results) {
  let force = false;
  try {
    const previous = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
    force = previous.quick === false && ['NOT_RUN', 'INVALID_HARNESS'].includes(previous.mechanical_verdict);
  } catch {
    force = false;
  }
  writeResults(resultsFile, results, { force });
}

const run = (command, args, cwd) => spawnSync(command, args, { cwd, encoding: 'utf8' });
const shortText = (text) => String(text).replace(/\s+/g, ' ').replace(/:\/\//g, ':').trim().slice(0, 120);
const binOf = (dir, name) => path.join(dir, 'node_modules', '.bin', name);

function generate(dir, inputName, outputName) {
  return run(binOf(dir, 'openapi-typescript'), [path.join(here, inputName), '-o', path.join(generatedDir, outputName)], dir);
}

function main() {
  const startedAt = new Date();
  fs.mkdirSync(generatedDir, { recursive: true });
  const notes = [];

  const layouts = [
    ['separate_package_dir', path.join(here, 'generator')],
    ['overrides', path.join(here, 'overrides-layout')]
  ].filter(([, dir]) => fs.existsSync(binOf(dir, 'openapi-typescript')));

  const tsc = binOf(here, 'tsc');
  if (layouts.length === 0 || !fs.existsSync(tsc)) {
    const reason = 'generator or root TypeScript is not installed (run npm install --ignore-scripts --save-exact in each package folder)';
    const results = buildResults({
      spike: 'probe-a',
      section,
      notRun: [
        { id: 'pa.generation_exit_code', reason },
        { id: 'pa.generated_types_typecheck_errors_ts7', reason },
        { id: 'pa.ts7_is_default_tsc', reason }
      ],
      environment: captureEnvironment({ cwd: here }),
      quick,
      startedAt,
      finishedAt: new Date(),
      notes: ['Nothing was run.']
    });
    save(results);
    console.log('probe-a: NOT_RUN');
    process.exit(2);
  }

  let layout = 'none';
  let workingDir = null;
  let generationExit = 1;
  for (const [name, dir] of layouts) {
    const result = generate(dir, 'openapi.json', 'schema.d.ts');
    generationExit = result.status ?? 1;
    if (generationExit === 0) {
      layout = name;
      workingDir = dir;
      break;
    }
    notes.push(`Layout ${name} failed: ${shortText(result.stderr || result.stdout)}`);
  }

  const version = run(tsc, ['--version'], here);
  const ts7IsDefault = /Version 7\./.test(`${version.stdout}`);

  let typeErrors = 1;
  if (generationExit === 0) {
    const check = run(tsc, ['-p', 'tsconfig.json'], here);
    const counted = (`${check.stdout}${check.stderr}`.match(/error TS\d+/g) ?? []).length;
    typeErrors = counted === 0 && check.status !== 0 ? 1 : counted;
    if (typeErrors > 0) notes.push(`Type check output: ${shortText(`${check.stdout}${check.stderr}`)}`);
  } else {
    notes.push('Type check skipped because generation failed; counted as one error.');
  }

  let result32 = 'not tried';
  const dir32 = workingDir ?? layouts[0][1];
  const second = generate(dir32, 'openapi-32.json', 'schema-32.d.ts');
  result32 = second.status === 0 ? 'ok' : `error: ${shortText(second.stderr || second.stdout)}`;

  try {
    const aliasDir = workingDir ?? layouts[0][1];
    const aliasVersion = JSON.parse(fs.readFileSync(path.join(aliasDir, 'node_modules', 'typescript', 'package.json'), 'utf8')).version;
    notes.push(`TypeScript inside the generator layout: ${aliasVersion}`);
  } catch {
    notes.push('Could not read the TypeScript version inside the generator layout.');
  }
  notes.push(`Root tsc version output: ${shortText(version.stdout)}`);

  const results = buildResults({
    spike: 'probe-a',
    section,
    metrics: {
      'pa.generation_exit_code': { value: generationExit, unit: 'exit code' },
      'pa.generated_types_typecheck_errors_ts7': { value: typeErrors, unit: 'errors' },
      'pa.ts7_is_default_tsc': { value: ts7IsDefault, unit: 'bool' },
      'pa.openapi_32_document_result': { value: result32, unit: 'ok or error text' },
      'pa.working_layout': { value: layout, unit: 'separate_package_dir or overrides' }
    },
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes: notes.map((note) => note.slice(0, 290))
  });
  save(results);
  console.log(`probe-a: ${results.mechanical_verdict}`);
  process.exit(0);
}

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}