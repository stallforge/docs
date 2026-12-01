// UNTESTED DRAFT
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { checkForcedChanges } from './forced-changes-check.mjs';
import { runScenarios } from './scenarios.mjs';
import { scanPluginDir } from './scan-imports.mjs';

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

async function main() {
  const startedAt = new Date();
  const outcomes = await runScenarios();
  const passed = outcomes.filter((outcome) => outcome.ok).length;
  const failedIds = outcomes.filter((outcome) => !outcome.ok).map((outcome) => outcome.id);

  const scan = scanPluginDir(path.join(here, 'plugin-fake-pay'));
  const importKinds = new Set(['import', 'dynamic-import', 'require']);
  const importViolations = scan.violations.filter((violation) => importKinds.has(violation.kind)).length;

  let forced = { ok: false, count: 0, problems: ['forced-changes.md is missing'] };
  try {
    forced = checkForcedChanges(fs.readFileSync(path.join(here, 'forced-changes.md'), 'utf8'));
  } catch {
    // keep the not-documented result
  }

  const notes = [`Scenarios run: ${outcomes.length}; scan scanned ${scan.files} files.`];
  if (failedIds.length > 0) notes.push(`Failed scenarios: ${failedIds.join(', ').slice(0, 200)}`);
  for (const problem of forced.problems.slice(0, 3)) notes.push(`forced-changes: ${problem}`);

  const results = buildResults({
    spike: '17',
    section,
    metrics: {
      's17.private_db_access_paths': { value: scan.violations.length, unit: 'paths' },
      's17.scenario_pass_ratio': { value: outcomes.length === 0 ? 0 : passed / outcomes.length, unit: 'ratio' },
      's17.forced_changes_documented': { value: forced.ok, unit: 'bool' },
      's17.scenarios_total': { value: outcomes.length, unit: 'scenarios' },
      's17.plugin_imports_only_sdk': { value: importViolations === 0, unit: 'bool' },
      's17.forced_changes_count': { value: forced.count, unit: 'changes' }
    },
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes
  });
  save(results);
  console.log(`slot-reality: ${results.mechanical_verdict}`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});