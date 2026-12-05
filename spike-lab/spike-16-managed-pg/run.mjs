// UNTESTED DRAFT
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';
import { runLocalControl } from './pgbouncer.mjs';
import { EXTENSIONS, probeProvider, readProviders } from './probes.mjs';

const { values: flags } = parseArgs({
  options: { quick: { type: 'boolean' }, force: { type: 'boolean' }, 'out-dir': { type: 'string' } }
});
const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = flags['out-dir'] ?? here;
const quick = Boolean(flags.quick);

function loadSection() {
  const file = path.join(here, 'thresholds.json');
  if (!fs.existsSync(file)) {
    console.error('thresholds.json is missing: run node tools/lock-thresholds.mjs --sync 16');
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

const yesNo = (value) => (value ? 'yes' : 'no');

function summaryLine(record) {
  const available = Object.values(record.extensions).filter((entry) => entry.available).length;
  const roles = record.roles_ok ? 'created' : `failed ${record.roles_sqlstate ?? 'see errors'}`;
  return `${record.label}: server ${record.server_version}, pooled url detected ${record.pooled_detected}, direct url detected ${record.direct_detected}, lock holds ${yesNo(record.lock_holds)}, roles ${roles}, extensions ${available} of ${EXTENSIONS.length} available, uuidv7 ${yesNo(record.uuidv7)}`.slice(0, 290);
}

async function main() {
  const section = loadSection();
  const startedAt = new Date();
  const environment = captureEnvironment();
  const { providers, missing } = readProviders(process.env);
  if (missing.length > 0) {
    save(
      buildResults({
        spike: '16',
        section,
        notRun: notRunAll(section, `missing environment variables: ${missing.join(', ')}`.slice(0, 280)),
        environment,
        quick,
        notes: ['not run: provider credentials were not loaded into the environment'],
        startedAt
      })
    );
    console.log('NOT RUN: provider environment variables are missing');
    return 2;
  }

  const control = await runLocalControl();
  const notRun = [];
  const notes = [];
  if (control.ran) {
    notes.push(`local control: direct url classified ${control.directVerdict}, pooled url classified ${control.pooledVerdict}`);
  } else if (control.kind === 'missing_pg') {
    notRun.push({ id: 's16.local_pooler_control_detected', reason: control.reason });
  } else {
    notes.push(`control not run: ${control.reason}`.slice(0, 290));
  }

  const records = [];
  for (const provider of providers) {
    console.log(`probing provider ${provider.label}`);
    const record = await probeProvider({ ...provider, tls: true, holdMs: quick ? 600 : 1500 });
    records.push(record);
    notes.push(summaryLine(record));
    const info = record.info ?? {};
    notes.push(
      `${record.label}: prepared statements across transactions ${yesNo(info.preparedAcrossTransactions)}, listen and notify ${yesNo(info.listenNotify)}, per-transaction timeouts ${yesNo(info.perTransactionTimeouts)}, encrypted ${yesNo(record.encrypted)}`.slice(0, 290)
    );
    if (record.errors.length > 0) notes.push(`${record.label}: probe errors ${record.errors.join('; ')}`.slice(0, 290));
  }

  const count = (predicate) => records.filter(predicate).length;
  const metrics = {
    's16.providers_probed': { value: count((record) => record.reachable), unit: 'providers' },
    's16.pooler_detected_correctly_providers': { value: count((record) => record.pooler_correct), unit: 'providers' },
    's16.migration_lock_holds_pooled_providers': { value: count((record) => record.lock_holds), unit: 'providers' },
    's16.owner_and_runtime_roles_created_providers': { value: count((record) => record.roles_ok), unit: 'providers' },
    's16.extension_availability_recorded_providers': { value: count((record) => record.extensions_recorded), unit: 'providers' },
    's16.session_lock_fails_on_pooled_providers': { value: count((record) => record.session_lock_excludes === false), unit: 'providers' }
  };
  if (!notRun.some((entry) => entry.id === 's16.local_pooler_control_detected')) {
    metrics['s16.local_pooler_control_detected'] = { value: control.ran && control.detected === true, unit: 'bool' };
  }

  fs.writeFileSync(path.join(outDir, 'providers.json'), `${JSON.stringify({ providers: records }, null, 2)}\n`);
  const results = buildResults({ spike: '16', section, metrics, notRun, environment, quick, notes: notes.slice(0, 24), startedAt, finishedAt: new Date() });
  save(results);
  console.log(`mechanical verdict: ${results.mechanical_verdict}`);
  return results.mechanical_verdict === 'NOT_RUN' ? 2 : 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`harness error: ${String(error?.code ?? error?.name ?? 'error')}`);
    process.exit(1);
  }
);