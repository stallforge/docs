// UNTESTED DRAFT
// Virtual time lives in the `runs` table so it survives a killed process. Nothing in a run reads the real clock.
export const MIN = 60_000;

export async function createRun(db, runId) {
  await db.query('insert into runs (run_id, now_ms) values ($1, 0)', [runId]);
}

export async function vnow(db, runId) {
  const result = await db.query('select now_ms from runs where run_id = $1', [runId]);
  if (result.rowCount === 0) throw new Error('unknown run');
  return Number(result.rows[0].now_ms);
}

export async function advanceTo(db, runId, ms) {
  await db.query('update runs set now_ms = greatest(now_ms, $2::bigint) where run_id = $1', [runId, ms]);
}