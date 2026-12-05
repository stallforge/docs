// UNTESTED DRAFT
// Computes metrics only. Pass or fail is decided by lib/evaluate.mjs inside buildResults.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { captureEnvironment } from '../lib/env.mjs';
import { buildResults, writeResults } from '../lib/results.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const labRoot = path.resolve(here, '..');
const quick = process.argv.includes('--quick');
const section = JSON.parse(fs.readFileSync(path.join(here, 'thresholds.json'), 'utf8'));
const resultsFile = path.join(here, 'results.json');
const OUTPUT_NAME = 'dist-run';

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

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

function differingBytes(a, b) {
  const shared = Math.min(a.length, b.length);
  let count = Math.abs(a.length - b.length);
  for (let i = 0; i < shared; i += 1) if (a[i] !== b[i]) count += 1;
  return count;
}

// A clean rebuild in a folder: removes the output folder first, then builds.
function build(dir, env, extraArgs = []) {
  const child = spawnSync(process.execPath, ['build.mjs', '--out', OUTPUT_NAME, ...extraArgs], {
    cwd: dir,
    env,
    encoding: 'utf8'
  });
  const file = path.join(dir, OUTPUT_NAME, 'index.mjs');
  if (child.status !== 0 || !fs.existsSync(file)) {
    return { ok: false, error: `${child.stderr}`.slice(0, 200) };
  }
  const bytes = fs.readFileSync(file);
  const mapFile = `${file}.map`;
  return { ok: true, bytes, hash: sha256(bytes), map: fs.existsSync(mapFile) ? fs.readFileSync(mapFile) : null };
}

function resetTimes(dir) {
  const epoch = new Date('2000-01-01T00:00:00Z');
  const walk = (target) => {
    const stat = fs.statSync(target);
    if (stat.isDirectory()) for (const name of fs.readdirSync(target)) walk(path.join(target, name));
    fs.utimesSync(target, epoch, epoch);
  };
  for (const name of ['src', 'vendor', 'build.mjs', 'package.json', 'package-lock.json']) {
    if (fs.existsSync(path.join(dir, name))) walk(path.join(dir, name));
  }
}

function main() {
  const startedAt = new Date();
  const notes = [];
  if (!fs.existsSync(path.join(here, 'node_modules', 'rolldown'))) {
    const results = buildResults({
      spike: 'probe-b',
      section,
      notRun: [
        { id: 'pb.rebuild_hash_identical', reason: 'rolldown is not installed (run npm install --ignore-scripts --save-exact here)' },
        { id: 'pb.clean_rebuilds', reason: 'rolldown is not installed' },
        { id: 'pb.different_absolute_path_included', reason: 'rolldown is not installed' }
      ],
      environment: captureEnvironment({ cwd: here }),
      quick,
      startedAt,
      finishedAt: new Date(),
      notes: ['Nothing was run.']
    });
    save(results);
    console.log('probe-b: NOT_RUN');
    process.exit(2);
  }

  const work = path.join(labRoot, '.local', 'probe-b');
  fs.rmSync(work, { recursive: true, force: true });

  // Rebuild 1: the original folder.
  const first = build(here, process.env);

  // Rebuild 2: a fresh copy at a different, longer absolute path.
  const copyDir = path.join(work, 'a-much-longer-checkout-directory-name-0123456789', 'nested-level-two', 'checkout');
  fs.mkdirSync(copyDir, { recursive: true });
  for (const name of ['package.json', 'package-lock.json', 'build.mjs', 'src', 'vendor', 'node_modules']) {
    if (fs.existsSync(path.join(here, name))) {
      fs.cpSync(path.join(here, name), path.join(copyDir, name), { recursive: true, verbatimSymlinks: true });
    }
  }
  const second = build(copyDir, process.env);
  const differentPath = copyDir.length > here.length && copyDir !== here;

  // Rebuild 3: original folder, node_modules deleted and reinstalled, other TZ and LC_ALL, file times reset.
  const changedEnv = { ...process.env, TZ: 'Pacific/Auckland', LC_ALL: 'tr_TR.UTF-8' };
  fs.rmSync(path.join(here, 'node_modules'), { recursive: true, force: true });
  const install = spawnSync('npm', ['ci', '--ignore-scripts'], { cwd: here, env: changedEnv, encoding: 'utf8' });
  if (install.status !== 0) throw new Error(`npm ci failed: ${`${install.stderr}`.slice(0, 200)}`);
  resetTimes(here);
  const third = build(here, changedEnv);

  const builds = [first, second, third];
  const succeeded = builds.filter((item) => item.ok);
  const identical = succeeded.length === 3 && first.hash === second.hash && first.hash === third.hash;
  let differing = 0;
  if (succeeded.length === 3) {
    differing = Math.max(differingBytes(first.bytes, second.bytes), differingBytes(first.bytes, third.bytes));
  }
  notes.push(`Hashes: ${succeeded.map((item) => item.hash.slice(0, 12)).join(', ')}`);

  // Informational: the same comparison with source maps on.
  const mapFirst = build(here, process.env, ['--sourcemap']);
  const mapSecond = build(copyDir, process.env, ['--sourcemap']);
  if (mapFirst.ok && mapSecond.ok) {
    const sameCode = mapFirst.hash === mapSecond.hash;
    const sameMap = mapFirst.map !== null && mapSecond.map !== null && sha256(mapFirst.map) === sha256(mapSecond.map);
    notes.push(`Source maps on: code ${sameCode ? 'identical' : 'different'}, map ${sameMap ? 'identical' : 'different'}.`);
  } else {
    notes.push('Source map comparison could not be built.');
  }
  for (const item of builds) if (!item.ok) notes.push(`A build failed: ${item.error}`);

  const results = buildResults({
    spike: 'probe-b',
    section,
    metrics: {
      'pb.rebuild_hash_identical': { value: identical, unit: 'bool' },
      'pb.clean_rebuilds': { value: succeeded.length, unit: 'rebuilds' },
      'pb.different_absolute_path_included': { value: differentPath && second.ok, unit: 'bool' },
      'pb.differing_bytes': { value: differing, unit: 'bytes' }
    },
    environment: captureEnvironment({ cwd: here }),
    seed: null,
    quick,
    startedAt,
    finishedAt: new Date(),
    notes: notes.map((note) => note.slice(0, 290))
  });
  save(results);
  console.log(`probe-b: ${results.mechanical_verdict}`);
  process.exit(0);
}

try {
  main();
} catch (error) {
  console.error(error);
  process.exit(1);
}