// UNTESTED DRAFT
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { int, mulberry32 } from '../lib/rng.mjs';
import { isPgAvailable, pgServerVersion } from '../lib/pgtest.mjs';
import { openStore } from '../lib-cutover/adapter.mjs';
import { buildTemplate } from '../lib-cutover/seed.mjs';
import { FAILURE_KINDS, checkStoreRules, runForcedFailure, runSuccessRun } from './scenarios.mjs';

const { values: flags } = parseArgs({
  options: { quick: { type: 'boolean' }, force: { type: 'boolean' }, 'out-dir': { type: 'string' } }
});
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = flags['out-dir'] ?? here;
const quick = Boolean(flags.quick);
const SEED = 20260501;

function loadSection() {
  const file = path.join(here, 'thresholds.json');
  if (!fs.existsSync(file)) {
    console.error('thresholds.json is missing: run node tools/lock-thresholds.mjs --sync 05');
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function save(results) {
  const file = path.join(outDir, 'results.json');
  let allow = Boolean(flags.force);
  try {
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (old.quick === true || old.mechanical_verdict === 'NOT_RUN') allow = true;
  } catch {
    // no previous file
  }
  writeResults(file, results, { force: allow });
}

function notRunAll(section, reason) {
  return section.checks.filter((check) => check.kind !== 'informational').map((check) => ({ id: check.id, reason }));
}

async function main() {
  const section = loadSection();
  const startedAt = new Date();
  const environment = captureEnvironment();
  if (!(await isPgAvailable())) {
    const results = buildResults({
      spike: '05',
      section,
      notRun: notRunAll(section, 'no PostgreSQL reachable; start it with infra/pg-up.sh'),
      environment,
      seed: SEED,
      quick,
      notes: ['not run: PostgreSQL 18 was unreachable'],
      startedAt
    });
    save(results);
    console.log('NOT RUN: no PostgreSQL reachable');
    return 2;
  }
  environment.postgres_version = await pgServerVersion();

  const size = quick ? { users: 20, audit: 1000, secrets: 3, plugins: 3 } : { users: 200, audit: 20000, secrets: 20, plugins: 10 };
  const chunkSize = quick ? 100 : 2000;
  const runsPerKind = quick ? 1 : 4;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cutover-spike-'));
  const rng = mulberry32(SEED);
  const notes = [];
  try {
    const template = path.join(workDir, 'template.db');
    buildTemplate(template, { ...size, seed: SEED });

    const probe = openStore(path.join(workDir, 'rules.db'), { init: true });
    let rules;
    try {
      rules = checkStoreRules(probe);
    } finally {
      probe.close();
    }

    let total = 0;
    let passed = 0;
    const kinds = new Set();
    for (const kind of FAILURE_KINDS) {
      for (let run = 0; run < runsPerKind; run += 1) {
        const variant = int(rng, 2, 6);
        const outcome = await runForcedFailure({ kind, variant, template, workDir, chunkSize, label: `${kind.id}-${run}` });
        total += 1;
        kinds.add(kind.id);
        if (outcome.pass) passed += 1;
        else notes.push(`${kind.id} run ${run + 1} failed: ${outcome.problems.join('; ').slice(0, 200)}`);
        console.log(`${kind.id} run ${run + 1}: ${outcome.pass ? 'ok' : 'FAIL'}`);
      }
    }

    const success = await runSuccessRun({ template, workDir, chunkSize });
    for (const problem of success.problems) notes.push(`success run: ${problem}`);
    if (success.mismatchedTables.length > 0) notes.push(`success run mismatched tables: ${success.mismatchedTables.join(',')}`);

    const metrics = {
      's05.forced_failure_runs_passed': { value: passed, unit: 'runs of 20' },
      's05.success_run_table_checksum_mismatches': { value: success.mismatches, unit: 'tables' },
      's05.forced_failure_runs_total': { value: total, unit: 'runs' },
      's05.failure_kinds_covered': { value: kinds.size, unit: 'kinds' },
      's05.strict_tables_reject_wrong_type': { value: rules.strictRejectsWrongType, unit: 'bool' },
      's05.foreign_keys_enforced': { value: rules.foreignKeysEnforced, unit: 'bool' },
      's05.copy_seconds': { value: Number(success.copySeconds.toFixed(3)), unit: 's' },
      's05.write_gate_open_seconds': { value: Number(success.gateClosedSeconds.toFixed(3)), unit: 's' }
    };
    const results = buildResults({
      spike: '05',
      section,
      metrics,
      environment,
      seed: SEED,
      quick,
      notes: notes.slice(0, 20),
      startedAt,
      finishedAt: new Date()
    });
    save(results);
    console.log(`mechanical verdict: ${results.mechanical_verdict}`);
    return 0;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`harness error: ${error?.message ?? error}`);
    process.exit(1);
  }
);