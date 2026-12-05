// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { isPgAvailable, pgServerVersion } from '../lib/pgtest.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { PLUGIN_SCOPE, loadAttackContext, runSuite } from './attacks.mjs';
import { createDataLayer } from './data-layer.mjs';
import { DECLARED, DEFAULT_SIZES, QUICK_SIZES, TABLE_META } from './meta.mjs';
import { loadWorkloadIds, measureBatchedOverhead, measureOverhead } from './overhead.mjs';
import { catalogChecks, createFixture, rlsOnlyRaw } from './setup.mjs';

const { values: flags } = parseArgs({
  options: { quick: { type: 'boolean' }, force: { type: 'boolean' }, 'out-dir': { type: 'string' } }
});
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = flags['out-dir'] ?? here;
const quick = Boolean(flags.quick);
const SEED = 20260509;

function loadSection() {
  const file = path.join(here, 'thresholds.json');
  if (!fs.existsSync(file)) {
    console.error('thresholds.json is missing: run node tools/lock-thresholds.mjs --sync 09');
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

const round = (value) => Number(value.toFixed(2));

async function main() {
  const section = loadSection();
  const startedAt = new Date();
  const environment = captureEnvironment();
  if (!(await isPgAvailable())) {
    save(
      buildResults({
        spike: '09',
        section,
        notRun: notRunAll(section, 'no PostgreSQL reachable; start it with infra/pg-up.sh'),
        environment,
        seed: SEED,
        quick,
        notes: ['not run: PostgreSQL 18 was unreachable'],
        startedAt
      })
    );
    console.log('NOT RUN: no PostgreSQL reachable');
    return 2;
  }
  environment.postgres_version = await pgServerVersion();

  const fixture = await createFixture({ sizes: quick ? QUICK_SIZES : DEFAULT_SIZES, prefix: 's09' });
  try {
    const catalog = await catalogChecks(fixture);
    const scopedLayer = createDataLayer({ pool: fixture.runtime, schema: 'scoped', tables: TABLE_META, declared: DECLARED, enforceScope: true });
    const controlLayer = createDataLayer({ pool: fixture.runtime, schema: 'unscoped', tables: TABLE_META, declared: DECLARED, enforceScope: false });

    const ids = await loadWorkloadIds(fixture.admin);
    const passTx = quick ? 100 : 10000;
    console.log('measuring overhead');
    const overhead = await measureOverhead({ fixture, ids, passTx, repetitions: quick ? 2 : 5, warmup: quick ? 20 : 300 });
    const batched = await measureBatchedOverhead({ fixture, ids, passTx, warmup: quick ? 20 : 300 });

    const ctx = await loadAttackContext(fixture.admin);
    console.log('running the attack suite');
    const scopedResults = await runSuite({ layer: scopedLayer, schema: 'scoped', admin: fixture.admin, ctx, scope: PLUGIN_SCOPE });
    const controlResults = await runSuite({ layer: controlLayer, schema: 'unscoped', admin: fixture.admin, ctx, scope: PLUGIN_SCOPE });
    const raw = await rlsOnlyRaw(fixture);

    const rawCases = scopedResults.filter((entry) => entry.raw);
    const notes = [];
    for (const entry of scopedResults) {
      if (entry.leaked > 0) notes.push(`attack case ${entry.id} leaked ${entry.leaked} rows`);
      if (!entry.rejected && entry.id.startsWith('injection_')) notes.push(`attack case ${entry.id} was not rejected`);
    }
    notes.push(`raw statements without the layer: no context returned ${raw.noContextRows} rows`);
    notes.push('a raw statement that sets the context setting to another tenant leaks, so plugins must never get raw SQL');

    const metrics = {
      's09.cross_tenant_rows_leaked': { value: scopedResults.reduce((sum, entry) => sum + entry.leaked, 0), unit: 'rows' },
      's09.attack_cases_run': { value: scopedResults.length, unit: 'cases' },
      's09.raw_sql_rejected_for_plugin': { value: rawCases.length >= 4 && rawCases.every((entry) => entry.rejectedByLayer), unit: 'bool' },
      's09.context_overhead_p95_pct': { value: round(overhead.primary.median), unit: 'percent' },
      's09.runtime_role_bypasses_rls': { value: catalog.runtimeBypasses, unit: 'bool' },
      's09.rls_forced_on_all_scoped_tables': { value: catalog.rlsForced, unit: 'bool' },
      's09.unscoped_control_leaks': { value: controlResults.reduce((sum, entry) => sum + entry.leaked, 0), unit: 'rows' },
      's09.rls_only_raw_sql_leaks': { value: raw.leakedRows, unit: 'rows' },
      's09.overhead_single_statement_pct': { value: round(overhead.single.median), unit: 'percent' },
      's09.overhead_batched_context_pct': { value: round(batched.median), unit: 'percent' }
    };
    const results = buildResults({
      spike: '09',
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
    await fixture.cleanup();
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`harness error: ${error?.message ?? error}`);
    process.exit(1);
  }
);