// UNTESTED DRAFT
// Child process: runs the cutover with background writers. At the configured kill point it
// announces the point over IPC and blocks forever; the parent sends SIGKILL.
import { setTimeout as sleep } from 'node:timers/promises';
import { createPool } from '../lib/pgtest.mjs';
import { openStore } from '../lib-cutover/adapter.mjs';
import { runCutover } from '../lib-cutover/cutover.mjs';
import { startWriters } from './writers.mjs';

const config = JSON.parse(process.env.CHILD_CONFIG ?? '{}');
const send = (message) => process.send(message);

const store = openStore(config.sqlitePath);
const pool = createPool(process.env.CHILD_PG_URL, 4);
const sessionIds = store.read('SELECT "id" FROM "sessions" ORDER BY "id" LIMIT 200').map((row) => row.id);
const writers = startWriters({ store, send, seed: config.seed ?? 1, sessionIds });
send({ type: 'ready' });
await sleep(config.warmupMs ?? 400);

const onStep = async (name, phase) => {
  const key = `${name}:${phase}`;
  if (config.failAt === key) throw new Error('injected failure');
  if (config.killAt === key) {
    send({ type: 'at', point: config.point });
    await new Promise(() => {});
  }
};

let outcome;
try {
  const result = await runCutover({ store, pool, onStep, chunkSize: config.chunkSize ?? 2000 });
  outcome = { type: 'done', ok: true, generation: result.generation };
} catch (error) {
  outcome = { type: 'done', ok: false, message: String(error?.message).slice(0, 160) };
}
const counts = await writers.stop();
send({ ...outcome, counts });
await pool.end().catch(() => {});
store.close();
process.exit(0);