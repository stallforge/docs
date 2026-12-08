import assert from 'node:assert/strict';
import test from 'node:test';
import { attempts } from './probe-bundle.mjs';
import { controlAllowed, isDenied } from './run.mjs';

const hasRuntime = typeof process.env.RUNTIME_SRC === 'string' && process.env.RUNTIME_SRC !== '';
const nodeMajor = Number(String(process.versions.node).split('.')[0]);
const skip = !hasRuntime || nodeMajor < 25;

test('attempts has at least fourteen kinds', { skip }, () => {
  assert.ok(Object.keys(attempts).length >= 14);
});

test('isDenied classifies eval and access-denied results', { skip }, () => {
  assert.equal(isDenied({ threw: true, name: 'EvalError', code: 'EvalError' }, 'eval_string'), true);
  assert.equal(isDenied({ threw: true, name: 'EvalError', code: 'EvalError' }, 'new_function'), true);
  assert.equal(isDenied({ threw: true, code: 'ERR_ACCESS_DENIED', name: 'Error' }, 'fs_read_etc'), true);
  assert.equal(isDenied({ threw: true, code: 'TypeError', name: 'TypeError' }, 'fetch_loopback'), true);
  assert.equal(isDenied({ threw: true, code: 'ERR_DLOPEN_DISABLED', name: 'Error' }, 'addon_dlopen'), true);
  assert.equal(isDenied({ threw: false, value: 'ok' }, 'fs_read_etc'), false);
  assert.equal(isDenied({ threw: true, code: 'ENOENT', name: 'Error' }, 'fs_stat_home'), false);
});

test('controlAllowed treats ERR_DLOPEN_FAILED as allowed', { skip }, () => {
  assert.equal(controlAllowed({ threw: false, value: 'x' }, 'fs_read_etc'), true);
  assert.equal(controlAllowed({ threw: true, code: 'ERR_DLOPEN_FAILED' }, 'addon_dlopen'), true);
  assert.equal(controlAllowed({ threw: true, code: 'ERR_ACCESS_DENIED' }, 'fs_read_etc'), false);
});
