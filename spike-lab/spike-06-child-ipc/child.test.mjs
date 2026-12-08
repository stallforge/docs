import assert from 'node:assert/strict';
import test from 'node:test';
import { countLostFromSettled, rewriteLossySend } from './run.mjs';

const hasRuntime = typeof process.env.RUNTIME_SRC === 'string' && process.env.RUNTIME_SRC !== '';

test('countLostFromSettled counts rejects and wrong values', { skip: !hasRuntime }, () => {
  const settled = [
    { status: 'fulfilled', value: { seed: 1, rows: Array(20).fill(0) } },
    { status: 'rejected', reason: new Error('gone') },
    { status: 'fulfilled', value: { seed: 2, rows: [] } },
  ];
  const lost = countLostFromSettled(
    settled,
    (value) => value?.seed !== undefined && Array.isArray(value.rows) && value.rows.length === 20,
  );
  assert.equal(lost, 2);
});

test('rewriteLossySend replaces the send line', { skip: !hasRuntime }, () => {
  const source = `// header\nconst send = (message) => process.send(message);\n// rest\n`;
  const out = rewriteLossySend(source);
  assert.ok(out.includes('__spikeDrop'));
  assert.ok(!out.includes('const send = (message) => process.send(message);'));
});

test('rewriteLossySend throws when the send line is missing', { skip: !hasRuntime }, () => {
  assert.throws(() => rewriteLossySend('const send = (m) => process.send(m);\n'), /send line missing/);
});
