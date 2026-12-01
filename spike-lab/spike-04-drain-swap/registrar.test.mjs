// UNTESTED DRAFT
import test from 'node:test';
import assert from 'node:assert/strict';
import { rawTimerLeaker, wellBehaved } from './plugins.mjs';
import { activeTimeouts, createRegistrar } from './registrar.mjs';

const ctx = { recordJobRun() {}, recordEvent() {} };

test('a plugin that only uses registrars leaves no timer after dispose', () => {
  const baseline = activeTimeouts();
  const registrar = createRegistrar('t');
  wellBehaved().setup(registrar, ctx);
  registrar.start();
  assert.equal(registrar.ownedCount(), 2);
  assert.equal(activeTimeouts(), baseline + 2);
  registrar.dispose();
  assert.equal(registrar.ownedCount(), 0);
  assert.equal(activeTimeouts(), baseline);
});

test('negative control: a raw timer is detected by the handle check', () => {
  const baseline = activeTimeouts();
  const registrar = createRegistrar('raw');
  const leaker = rawTimerLeaker();
  leaker.setup(registrar, ctx);
  registrar.start();
  registrar.dispose();
  try {
    assert.equal(registrar.ownedCount(), 0);
    assert.ok(activeTimeouts() > baseline);
  } finally {
    leaker.cleanup();
  }
  assert.equal(activeTimeouts(), baseline);
});

test('start is idempotent and a disposed registrar cannot be started again', () => {
  const registrar = createRegistrar('once');
  wellBehaved().setup(registrar, ctx);
  registrar.start();
  registrar.start();
  assert.equal(registrar.ownedCount(), 2);
  registrar.dispose();
  registrar.start();
  assert.equal(registrar.ownedCount(), 0);
});