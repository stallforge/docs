// Reads producer evidence for spike 8 and turns recomputed metrics into results.
// Pass or fail is decided by lib/evaluate.mjs inside buildResults — this file only records numbers.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EvidenceError, metrics08, readEvidence } from '../lib/evidence.mjs';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';

const SPIKE = '08';
const here = path.dirname(fileURLToPath(import.meta.url));
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = process.env.RESULTS_FILE ? path.resolve(process.env.RESULTS_FILE) : path.join(here, 'results.json');
const unitById = Object.fromEntries(section.checks.map((check) => [check.id, check.unit]));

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

function notRunAll(reason) {
  return section.checks.map((check) => ({ id: check.id, reason }));
}

function wrapMetrics(raw) {
  const out = {};
  for (const [id, value] of Object.entries(raw)) {
    out[id] = { value, unit: unitById[id] };
  }
  return out;
}

/** Metrics that fail every validity check so the mechanical verdict is INVALID_HARNESS. */
function invalidHarnessMetrics() {
  const out = {};
  for (const check of section.checks) {
    let value = 0;
    if (check.kind === 'informational') value = 0;
    else if (typeof check.value === 'boolean') value = false;
    else if (typeof check.value === 'number') value = 0;
    out[check.id] = { value, unit: check.unit };
  }
  return out;
}

function main() {
  const startedAt = new Date();
  if (process.argv.includes('--quick')) {
    console.error('spike-08: --quick is refused; this harness only reads evidence');
    process.exit(1);
  }

  let read;
  try {
    read = readEvidence(SPIKE);
  } catch (error) {
    if (error instanceof EvidenceError) {
      const note = `contract: ${error.message}`.slice(0, 300);
      const results = buildResults({
        spike: SPIKE,
        section,
        metrics: invalidHarnessMetrics(),
        notRun: [],
        environment: captureEnvironment({ cwd: here }),
        seed: 0,
        quick: false,
        startedAt,
        finishedAt: new Date(),
        notes: [note],
      });
      save(results);
      console.log(`shared-react-csp: ${results.mechanical_verdict}`);
      process.exit(1);
    }
    throw error;
  }

  if (read.status === 'missing') {
    const results = buildResults({
      spike: SPIKE,
      section,
      metrics: {},
      notRun: notRunAll(read.reason),
      environment: captureEnvironment({ cwd: here }),
      seed: 0,
      quick: false,
      startedAt,
      finishedAt: new Date(),
      notes: [read.reason],
    });
    save(results);
    console.log(`shared-react-csp: ${results.mechanical_verdict}`);
    process.exit(2);
  }

  const metrics = wrapMetrics(metrics08(read.evidence));
  const results = buildResults({
    spike: SPIKE,
    section,
    metrics,
    notRun: [],
    environment: captureEnvironment({ cwd: here }),
    seed: 0,
    quick: false,
    startedAt,
    finishedAt: new Date(),
    notes: [`evidence sha256 ${read.sha256.slice(0, 16)}`, `producer ${read.evidence.producer}`],
  });
  save(results);
  console.log(`shared-react-csp: ${results.mechanical_verdict}`);
  process.exit(0);
}

const isDirect = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  try {
    main();
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}
