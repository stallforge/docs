// UNTESTED DRAFT
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlugin } from '../lib-sdk/loader.mjs';
import { assertPlain } from '../lib-sdk/plain.mjs';
import { createFixture } from '../lib-sdk/test-fixture.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const NOTES_DIR = path.join(here, 'core-stand-in');

const errInfo = (error) => ({ code: error.code, message: error.message });

async function failure(promise) {
  try {
    await promise;
  } catch (error) {
    return errInfo(error);
  }
  throw new Error('expected the call to fail');
}

// The suite is written once against an abstract sdk. Each case gets a fresh host.
export const CASES = [
  {
    id: 'insert-and-get',
    run: async ({ sdk, api }) => {
      const note = await api.createNote(sdk, { title: 'first' });
      const got = await api.getNote(sdk, note.id);
      assert.deepEqual(got, note);
      return got;
    }
  },
  {
    id: 'insert-assigns-id',
    run: async ({ sdk, api }) => {
      const note = await api.createNote(sdk, { title: 'x' });
      assert.match(note.id, /^r\d+$/);
      return { id: note.id };
    }
  },
  {
    id: 'list-with-filter',
    run: async ({ sdk, api }) => {
      await api.createNote(sdk, { id: 'a', title: 'a' });
      await api.createNote(sdk, { id: 'b', title: 'b', archived: true });
      await api.createNote(sdk, { id: 'c', title: 'c', archived: true });
      const page = await api.listNotes(sdk, { where: { archived: true } });
      assert.deepEqual(page.items.map((item) => item.id), ['b', 'c']);
      return page.items.map((item) => item.id);
    }
  },
  {
    id: 'update-merges',
    run: async ({ sdk, api }) => {
      const note = await api.createNote(sdk, { title: 'old', body: 'keep' });
      const updated = await api.updateNote(sdk, note.id, { title: 'new' });
      assert.equal(updated.title, 'new');
      assert.equal(updated.body, 'keep');
      return updated;
    }
  },
  {
    id: 'delete-removes',
    run: async ({ sdk, api }) => {
      const note = await api.createNote(sdk, { title: 'gone' });
      assert.deepEqual(await api.deleteNote(sdk, note.id), { deleted: true });
      const info = await failure(api.getNote(sdk, note.id));
      assert.equal(info.code, 'not_found');
      return info;
    }
  },
  {
    id: 'scope-injection',
    run: async ({ sdk, api, host }) => {
      host.setScope('tenant-a');
      await api.createNote(sdk, { title: 'A' });
      host.setScope('tenant-b');
      const listB = await api.listNotes(sdk, {});
      assert.equal(listB.items.length, 0);
      host.setScope('tenant-a');
      const listA = await api.listNotes(sdk, {});
      assert.equal(listA.items.length, 1);
      return { a: listA.items.length, b: listB.items.length };
    }
  },
  {
    id: 'settings-default',
    run: async ({ sdk }) => {
      const result = {
        pageSize: await sdk.settings.get('page_size'),
        label: await sdk.settings.get('label'),
        missing: await sdk.settings.get('not_declared')
      };
      assert.deepEqual(result, { pageSize: 25, label: 'notes', missing: null });
      return result;
    }
  },
  {
    id: 'settings-override',
    run: async ({ sdk, host }) => {
      host.setSetting('notes', 'page_size', 10);
      assert.equal(await sdk.settings.get('page_size'), 10);
      return { pageSize: 10 };
    }
  },
  {
    id: 'number-series',
    run: async ({ sdk }) => {
      const first = await sdk.numbers.next('invoice');
      const second = await sdk.numbers.next('invoice');
      const other = await sdk.numbers.next('order');
      assert.deepEqual([first.value, second.value, other.value], [1, 2, 1]);
      return { first, second, other };
    }
  },
  {
    id: 'event-emit-subscribe',
    run: async ({ sdk, api }) => {
      const note = await api.createNote(sdk, { title: 'evented' });
      const outcome = await api.announce(sdk, note);
      assert.deepEqual(outcome, { delivered: 1 });
      const row = await sdk.data.get('note_events', `ev-${note.id}`);
      assert.equal(row.note_id, note.id);
      return { delivered: outcome.delivered, noteId: row.note_id };
    }
  },
  {
    id: 'job-by-handler-name',
    run: async ({ sdk, api, host }) => {
      const job = host.listJobs().find((item) => item.plugin === 'notes' && item.id === 'cleanup');
      assert.equal(job.handler, 'nightlyCleanup');
      await api.createNote(sdk, { id: 'old', title: 'old', archived: true });
      const outcome = await host.runJob('notes', 'cleanup');
      assert.deepEqual(outcome, { removed: 1 });
      const left = await api.listNotes(sdk, {});
      assert.equal(left.items.length, 0);
      return { handler: job.handler, cron: job.cron, removed: outcome.removed };
    }
  },
  {
    id: 'logger-call',
    run: async ({ sdk, host }) => {
      assert.equal(await sdk.logger.info('hello', { a: 1 }), null);
      const messages = host.logs.map((entry) => entry.message);
      assert.deepEqual(messages, ['notes ready', 'hello']);
      return { messages };
    }
  },
  {
    id: 'error-not-found-is-plain',
    run: async ({ sdk, api }) => {
      const info = await failure(api.getNote(sdk, 'missing'));
      assert.deepEqual(info, { code: 'not_found', message: 'row missing not found' });
      return info;
    }
  },
  {
    id: 'error-conflict',
    run: async ({ sdk, api }) => {
      await api.createNote(sdk, { id: 'dup', title: 'one' });
      const info = await failure(api.createNote(sdk, { id: 'dup', title: 'two' }));
      assert.equal(info.code, 'conflict');
      return info;
    }
  },
  {
    id: 'update-missing',
    run: async ({ sdk, api }) => {
      const info = await failure(api.updateNote(sdk, 'missing', { title: 'x' }));
      assert.equal(info.code, 'not_found');
      return info;
    }
  },
  {
    id: 'pagination-cursor-round-trip',
    run: async ({ sdk, api }) => {
      for (let i = 1; i <= 5; i += 1) await api.createNote(sdk, { id: `n${i}`, title: `n${i}` });
      const first = await api.listNotes(sdk, { limit: 2 });
      const second = await api.listNotes(sdk, { limit: 2, cursor: first.nextCursor });
      const third = await api.listNotes(sdk, { limit: 2, cursor: second.nextCursor });
      assert.equal(third.nextCursor, null);
      const ids = [first, second, third].map((page) => page.items.map((item) => item.id));
      assert.deepEqual(ids, [['n1', 'n2'], ['n3', 'n4'], ['n5']]);
      return { ids, cursors: [first.nextCursor, second.nextCursor, third.nextCursor] };
    }
  },
  {
    id: 'money-stays-a-string',
    run: async ({ sdk, api }) => {
      const note = await api.createNote(sdk, { title: 'priced', price: '12.50' });
      const got = await api.getNote(sdk, note.id);
      assert.equal(typeof got.price, 'string');
      assert.equal(got.price, '12.50');
      return { price: got.price };
    }
  },
  {
    id: 'nested-and-unicode-payload',
    run: async ({ sdk }) => {
      const payload = { title: 'café', tags: ['a', 'b'], nested: { deep: { n: 1, ok: true, none: null } } };
      const stored = await sdk.data.insert('misc', payload);
      const got = await sdk.data.get('misc', stored.id);
      assert.deepEqual(got, { ...payload, id: stored.id });
      return got;
    }
  }
];

// Runs every case against a fresh host and the chosen transport ('direct' or 'loopback').
export async function runSuite(kind) {
  const outcomes = [];
  for (const testCase of CASES) {
    const fixture = createFixture({ transport: kind });
    try {
      const loaded = await loadPlugin({ dir: NOTES_DIR, ...fixture });
      assert.equal(loaded.state, 'active', loaded.errors.join('; '));
      const result = await testCase.run({
        sdk: loaded.plugin.sdk,
        host: fixture.host,
        api: loaded.plugin.module.api
      });
      assertPlain(result);
      outcomes.push({ id: testCase.id, ok: true, result });
    } catch (error) {
      outcomes.push({ id: testCase.id, ok: false, error: String(error?.message ?? error).slice(0, 200) });
    } finally {
      fixture.auditStore.close();
    }
  }
  return outcomes;
}