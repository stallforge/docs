// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { captureEnvironment } from './env.mjs';

const FIELDS = [
  'cpu_model',
  'cpu_cores',
  'memory_total_mb',
  'os_name',
  'os_release',
  'kernel',
  'arch',
  'node_version',
  'in_container',
  'cgroup_memory_limit_mb',
  'cgroup_cpu_max',
  'cgroup_cpu_quota_cores',
  'fs_type',
  'fs_free_mb',
  'docker_version',
  'git_commit'
];

test('returns every required field with sane types', () => {
  const env = captureEnvironment();
  for (const field of FIELDS) assert.ok(field in env, `missing ${field}`);
  assert.equal(typeof env.node_version, 'string');
  assert.ok(env.node_version.startsWith('v'));
  assert.ok(Number.isInteger(env.cpu_cores) && env.cpu_cores >= 1);
  assert.ok(env.memory_total_mb > 0);
  assert.equal(typeof env.in_container, 'boolean');
  assert.ok(env.docker_version === null || typeof env.docker_version === 'string');
});

test('cgroup memory limit is a positive number or null', () => {
  const { cgroup_memory_limit_mb: limit } = captureEnvironment();
  assert.ok(limit === null || (typeof limit === 'number' && limit > 0));
});

test('does not throw when the working folder does not exist', () => {
  const missing = path.join(os.tmpdir(), 'spike-lab-no-such-folder');
  const env = captureEnvironment({ cwd: missing });
  assert.equal(env.fs_type, null);
  assert.equal(env.git_commit, null);
});

test('the result survives a JSON round trip unchanged', () => {
  const env = captureEnvironment();
  assert.deepEqual(JSON.parse(JSON.stringify(env)), env);
});
