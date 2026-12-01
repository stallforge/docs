// UNTESTED DRAFT
import assert from 'node:assert/strict';
import { loadPlugin } from '../lib-sdk/loader.mjs';
import { createFixture } from '../lib-sdk/test-fixture.mjs';
import { NOTES_DIR } from './suite.mjs';

class Widget {}
const circular = {};
circular.me = circular;

// One call per rejected kind. Each passes a value that is not plain data to an sdk method.
export const ADVERSARIAL = [
  { id: 'function', call: (sdk) => sdk.logger.info('adv', () => 1) },
  { id: 'class-instance', call: (sdk) => sdk.logger.info('adv', new Widget()) },
  { id: 'date', call: (sdk) => sdk.logger.info('adv', new Date()) },
  { id: 'map', call: (sdk) => sdk.logger.info('adv', new Map()) },
  { id: 'set', call: (sdk) => sdk.logger.info('adv', new Set()) },
  { id: 'typed-array', call: (sdk) => sdk.logger.info('adv', new Uint8Array(4)) },
  { id: 'buffer', call: (sdk) => sdk.logger.info('adv', Buffer.from('abc')) },
  { id: 'bigint', call: (sdk) => sdk.logger.info('adv', 10n) },
  { id: 'symbol', call: (sdk) => sdk.logger.info('adv', Symbol('s')) },
  { id: 'undefined-value', call: (sdk) => sdk.logger.info('adv', { a: undefined }) },
  { id: 'promise', call: (sdk) => sdk.logger.info('adv', Promise.resolve(1)) },
  { id: 'error-instance', call: (sdk) => sdk.logger.info('adv', new Error('x')) },
  { id: 'circular', call: (sdk) => sdk.logger.info('adv', circular) },
  { id: 'accessor', call: (sdk) => sdk.logger.info('adv', { get a() { return 1; } }) },
  { id: 'not-finite-number', call: (sdk) => sdk.logger.info('adv', { n: Number.NaN }) },
  { id: 'callback-registration', call: (sdk) => sdk.events.on('note.created', () => {}) }
];

// Returns { total, rejected } for the chosen transport. A call counts as rejected only
// when it fails with the plain-data error code.
export async function countRejections(kind) {
  const fixture = createFixture({ transport: kind });
  const loaded = await loadPlugin({ dir: NOTES_DIR, ...fixture });
  assert.equal(loaded.state, 'active', loaded.errors.join('; '));
  let rejected = 0;
  for (const item of ADVERSARIAL) {
    try {
      await item.call(loaded.plugin.sdk);
    } catch (error) {
      if (error?.code === 'not_plain') rejected += 1;
    }
  }
  fixture.auditStore.close();
  return { total: ADVERSARIAL.length, rejected };
}