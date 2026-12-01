// UNTESTED DRAFT
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
// Exit codes: 0 completed, 1 harness error, 2 Bun not available (not run entries are written).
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
const script = path.join(here, 'argon2.mjs');
const bunPath = path.resolve(here, '..', '.local', 'bun', 'bun');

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

function runScript(binary) {
  const child = spawnSync(binary, [script], { encoding: 'utf8' });
  const lastLine = `${child.stdout}`.trim().split('\n').pop() ?? '';
  try {
    return { status: child.status, info: JSON.parse(lastLine) };
  } catch {
    return { status: child.status, info: null, stderr: `${child.stderr}`.slice(0, 200) };
  }
}

function main() {
  const startedAt = new Date();
  const notes = [];
  const nodeRun = runScript(process.execPath);
  const metrics = { 'pc.node_vector_match': { value: nodeRun.info?.match === true, unit: 'bool' } };
  notes.push(`Node ${nodeRun.info?.version ?? 'unknown'}: argon2 available ${nodeRun.info?.available === true}.`);

  const notRun = [];
  if (!fs.existsSync(bunPath)) {
    const reason = 'Bun is not installed in the lab (run probe-c-bun-argon2/fetch-bun.sh, which verifies the checksum)';
    notRun.push({ id: 'pc.bun_argon2_available', reason }, { id: 'pc.bun_vector_match', reason });
    metrics['pc.bun_version'] = { value: 'not run', unit: 'version' };
    notes.push('The Bun checks were not run.');
  } else {
    const bunRun = runScript(bunPath);
    metrics['pc.bun_argon2_available'] = { value: bunRun.info?.available === true, unit: 'bool' };
    metrics['pc.bun_vector_match'] = { value: bunRun.info?.match === true, unit: 'bool' };
    metrics['pc.bun_version'] = { value: String(bunRun.info?.version ?? 'unknown').slice(0, 40), unit: 'version' };
    if (bunRun.info?.error) notes.push(`Bun reported: ${String(bunRun.info.error).slice(0, 100)}`);
    if (bunRun.info === null) notes.push(`Bun produced no result: ${bunRun.stderr ?? ''}`.slice(0, 290));
  }

  const results = buildResults({
    spike: 'probe-c',
    section,
    metrics,
    notRun,
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes
  });
  save(results);
  console.log(`probe-c: ${results.mechanical_verdict}`);
  process.exit(notRun.length > 0 ? 2 : 0);
}

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}