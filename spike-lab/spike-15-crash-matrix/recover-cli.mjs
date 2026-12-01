// UNTESTED DRAFT
// Fresh process entry point for the boot recovery. Prints one JSON line.
import { createPool } from '../lib/pgtest.mjs';
import { bootRecover } from '../lib-cutover/recover.mjs';

const pool = createPool(process.env.CHILD_PG_URL, 2);
try {
  const { authority, action, store } = await bootRecover({ sqlitePath: process.env.CHILD_SQLITE_PATH, pool });
  store.close();
  process.stdout.write(`${JSON.stringify({ authority, action })}\n`);
} catch (error) {
  process.stderr.write(`recovery failed: ${String(error?.message).slice(0, 200)}\n`);
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => {});
}