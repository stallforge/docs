// UNTESTED DRAFT
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { CALLBACK_REDESIGNS } from '../lib-sdk/facade.mjs';
import { countRejections } from './adversarial.mjs';
import { runSuite } from './suite.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = path.join(here, 'results.json');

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

// One line each; the SDK v0 plan imports this list through the verdict notes.
const PLAIN_DATA_CHANGES = [
  'Callbacks: events.on and jobs.register take a handler name that the plugin exports; functions are rejected.',
  'Dates: cross as ISO 8601 strings; a Date object is rejected.',
  'Binary: cross as base64 text; Buffer and typed arrays are rejected.',
  'Streams and iterators: not offered; data.list returns a page and a cursor string.',
  'Errors: cross as a plain object with code, message and details; Error instances are not kept.',
  'Optional values: undefined is rejected; omit the field or send null.',
  'Network: network.fetch returns status, headers and the body as text.',
  'Money: amounts cross as strings; numbers are only for counts and sequences.'
];

async function main() {
  const startedAt = new Date();
  const direct = await runSuite('direct');
  const loopback = await runSuite('loopback');
  const passed = loopback.filter((outcome) => outcome.ok).length;
  let differences = 0;
  for (let i = 0; i < loopback.length; i += 1) {
    if (!isDeepStrictEqual(direct[i], loopback[i])) differences += 1;
  }
  const { total, rejected } = await countRejections('loopback');

  const results = buildResults({
    spike: '18',
    section,
    metrics: {
      's18.suite_pass_ratio_loopback': { value: passed / loopback.length, unit: 'ratio' },
      's18.non_plain_rejection_ratio': { value: rejected / total, unit: 'ratio' },
      's18.direct_vs_loopback_result_differences': { value: differences, unit: 'cases' },
      's18.suite_cases_total': { value: loopback.length, unit: 'cases' },
      's18.rejection_cases_total': { value: total, unit: 'cases' },
      's18.callback_apis_redesigned': { value: CALLBACK_REDESIGNS.length, unit: 'apis' }
    },
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes: PLAIN_DATA_CHANGES
  });
  save(results);
  console.log(`loopback: ${results.mechanical_verdict}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});