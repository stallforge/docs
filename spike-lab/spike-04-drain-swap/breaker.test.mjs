// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCallWrapper } from './breaker.mjs';

function makePlugin(hook) {
  return { name: 'p', state: 'active', failures: 0, hooks: new Map([['order.before', hook]]), disabled_reason: null, disabled_at: null };
}

test('three consecutive synchronous throws disable the plugin and the hook is not called again', () => {
  let calls = 0;
  const plugin = makePlugin(() => {
    calls += 1;
    throw new Error('boom');
  });
  const wrapper = createCallWrapper();
  for (let i = 0; i < 3; i += 1) assert.equal(wrapper.callPlugin(plugin, 'order.before', {}), undefined);
  assert.equal(plugin.state, 'disabled');
  assert.equal(plugin.disabled_reason, 'repeated_failure');
  wrapper.callPlugin(plugin, 'order.before', {});
  assert.equal(calls, 3);
});

test('a success between failures resets the count', () => {
  let n = 0;
  const plugin = makePlugin(() => {
    n += 1;
    if (n % 2 === 1) throw new Error('odd');
    return 'fine';
  });
  const wrapper = createCallWrapper();
  for (let i = 0; i < 6; i += 1) wrapper.callPlugin(plugin, 'order.before', {});
  assert.equal(plugin.state, 'active');
});

test('a single call longer than the limit disables the plugin even when it returns', () => {
  const plugin = makePlugin(() => {
    const end = Date.now() + 80;
    while (Date.now() < end) {
      // busy loop
    }
    return 'late';
  });
  const wrapper = createCallWrapper({ slowMs: 50 });
  assert.equal(wrapper.callPlugin(plugin, 'order.before', {}), 'late');
  assert.equal(plugin.state, 'disabled');
  assert.equal(plugin.disabled_reason, 'slow_call');
});

test('the wrapper reports the plugin that is currently running', () => {
  let seen = null;
  const wrapper = createCallWrapper();
  const plugin = makePlugin(() => {
    seen = wrapper.currentPlugin();
  });
  wrapper.callPlugin(plugin, 'order.before', {});
  assert.equal(seen, 'p');
  assert.equal(wrapper.currentPlugin(), null);
});