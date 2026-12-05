// UNTESTED DRAFT
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, canonicalJson, writeResults } from '../lib/results.mjs';
import { mulberry32 } from '../lib/rng.mjs';
import { evaluateCart } from './money.mjs';
import { REQUIRED_CATEGORIES, runProperty } from './property.mjs';
import { spotCheckRecorded, writeSpotCheck } from './spot-check.mjs';

const { values } = parseArgs({
  options: { quick: { type: 'boolean', default: false }, force: { type: 'boolean', default: false } }
});
const folder = path.dirname(fileURLToPath(import.meta.url));
const section = JSON.parse(fs.readFileSync(path.join(folder, 'thresholds.json'), 'utf8'));
const resultsPath = path.join(folder, 'results.json');
const vectorsPath = path.join(folder, 'vectors.json');
const referencePath = path.join(folder, 'reference_decimal.py');
const SEED = 20261212;
const PROPERTY_CASES = values.quick ? 300 : 10000;
const PYTHON_CASES = values.quick ? 40 : 1000;

function fail(message) {
  console.error(`harness error: ${message}`);
  process.exit(1);
}

function safeEvaluate(cart) {
  try {
    return evaluateCart(cart);
  } catch (error) {
    return { error: `${error?.name ?? 'Error'}: ${error?.message ?? ''}` };
  }
}

function pythonAvailable() {
  const probe = spawnSync('python3', ['--version'], { encoding: 'utf8' });
  return !probe.error && probe.status === 0;
}

function pythonCalc(file) {
  const run = spawnSync('python3', [referencePath, '--calc', file], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
  if (run.error || run.status !== 0) fail('the Python reference failed to run');
  return JSON.parse(run.stdout);
}

function main() {
  const startedAt = new Date();
  if (!fs.existsSync(vectorsPath)) fail('vectors.json is missing');
  const vectors = JSON.parse(fs.readFileSync(vectorsPath, 'utf8'));

  // Evidence order: the expected values must be older than the implementation unless a correction was logged.
  const moneyStat = fs.statSync(path.join(folder, 'money.mjs'));
  const vectorsStat = fs.statSync(vectorsPath);
  const hasCorrections = fs.existsSync(path.join(folder, 'corrections.md'));
  if (vectorsStat.mtimeMs > moneyStat.mtimeMs && !hasCorrections) {
    fail('vectors.json is newer than money.mjs and there is no corrections.md; expected values may have been produced after the implementation');
  }

  const jsResults = vectors.map((v) => safeEvaluate(v));
  const bigintMismatches = vectors.filter((v, i) => canonicalJson(jsResults[i]) !== canonicalJson(v.expected)).map((v) => v.id);

  const counts = {};
  for (const v of vectors) for (const c of v.categories) counts[c] = (counts[c] ?? 0) + 1;
  const missingCategories = REQUIRED_CATEGORIES.filter((c) => (counts[c] ?? 0) < 3);

  const property = runProperty(mulberry32(SEED), PROPERTY_CASES);

  writeSpotCheck(folder);
  const recorded = spotCheckRecorded(folder);

  const metrics = {
    's12.vector_mismatches_bigint': { value: bigintMismatches.length, unit: 'vectors' },
    's12.allocation_sum_violations': { value: property.allocation_sum_violations, unit: 'cases' },
    's12.refund_over_paid_violations': { value: property.refund_over_paid_violations, unit: 'cases' },
    's12.vector_count_min': { value: vectors.length, unit: 'vectors' },
    's12.vector_count_max': { value: vectors.length, unit: 'vectors' },
    's12.category_coverage_missing': { value: missingCategories.length, unit: 'categories' },
    's12.property_cases_run': { value: property.carts.length, unit: 'cases' },
    's12.owner_spot_check_recorded': { value: recorded, unit: 'bool' }
  };
  const notes = [`vector files: ${vectors.length} vectors; bigint mismatches: ${bigintMismatches.join(',') || 'none'}`];
  const notRun = [];

  if (!pythonAvailable()) {
    notRun.push({ id: 's12.vector_mismatches_decimal_reference', reason: 'python3 is not available' });
    notRun.push({ id: 's12.worked_vs_implementation_disagreements', reason: 'python3 is not available' });
  } else {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'money-'));
    try {
      const pyVectors = pythonCalc(vectorsPath);
      const decimalMismatches = vectors.filter((v, i) => canonicalJson(pyVectors[i].result) !== canonicalJson(v.expected)).map((v) => v.id);
      let disagreements = vectors.filter((v, i) => canonicalJson(pyVectors[i].result) !== canonicalJson(jsResults[i])).length;

      const sample = property.carts.slice(0, PYTHON_CASES);
      const sampleFile = path.join(scratch, 'carts.json');
      fs.writeFileSync(sampleFile, JSON.stringify(sample));
      const pySample = pythonCalc(sampleFile);
      const sampleDisagreements = sample.filter((cart, i) => canonicalJson(pySample[i].result) !== canonicalJson(safeEvaluate(cart))).length;
      disagreements += sampleDisagreements;

      metrics['s12.vector_mismatches_decimal_reference'] = { value: decimalMismatches.length, unit: 'vectors' };
      metrics['s12.worked_vs_implementation_disagreements'] = { value: disagreements, unit: 'vectors' };
      notes.push(`decimal mismatches: ${decimalMismatches.join(',') || 'none'}; random carts compared with the reference: ${sample.length}, differing: ${sampleDisagreements}`);
    } finally {
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  }

  const results = buildResults({
    spike: '12', section, metrics, notRun, environment: captureEnvironment({ cwd: process.cwd() }),
    seed: SEED, quick: values.quick, notes, startedAt, finishedAt: new Date()
  });
  writeResults(resultsPath, results, { force: values.quick || values.force });
  console.log(JSON.stringify({ mechanical_verdict: results.mechanical_verdict, quick: results.quick }));
  if (notRun.length > 0) process.exit(2);
}

try {
  main();
} catch (error) {
  fail(error?.message ?? 'unknown');
}