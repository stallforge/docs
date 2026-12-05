// UNTESTED DRAFT
// Boot-time recovery. Written after spike-15-crash-matrix/expected-outcomes.md exists and
// implements exactly that table. The SQLite boot record is the single commit point.
import { openStore } from './adapter.mjs';
import { dropPgTarget, inspectPgTarget, restoreSqliteActive } from './cutover.mjs';

export async function bootRecover({ sqlitePath, pool }) {
  const store = openStore(sqlitePath, { gate: 'closed' });
  try {
    const boot = store.readBoot();
    if (!boot) throw new Error('no boot record found');
    const target = await inspectPgTarget(pool);
    const marker = target.marker;

    if (boot.provider === 'postgres') {
      if (!marker || Number(marker.generation) !== Number(boot.generation)) {
        throw new Error('inconsistent state: the boot record names the target but the marker does not match');
      }
      let action = 'none';
      if (marker.state !== 'active') {
        await pool.query(`UPDATE cutover_marker SET state = 'active' WHERE generation = $1`, [boot.generation]);
        action = 'promote_marker';
      }
      store.setQueryOnly(true);
      store.openGate();
      return { authority: 'postgres', action, store };
    }

    if (boot.state === 'migrating') {
      await dropPgTarget(pool);
      restoreSqliteActive(store);
      return { authority: 'sqlite', action: 'rollback', store };
    }

    if (boot.state === 'active') {
      let action = 'none';
      if (marker && Number(marker.generation) <= Number(boot.generation)) {
        throw new Error('inconsistent state: a marker does not carry a higher generation');
      }
      if (target.markerTable || target.existing.length > 0) {
        await dropPgTarget(pool);
        action = 'drop_orphan';
      }
      store.setQueryOnly(false);
      store.openGate();
      return { authority: 'sqlite', action, store };
    }

    throw new Error(`unexpected boot state ${boot.state}`);
  } catch (error) {
    store.close();
    throw error;
  }
}