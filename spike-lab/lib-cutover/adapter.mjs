// UNTESTED DRAFT
// The only module that holds a SQLite handle. The raw handle is never exported and never stored
// on the returned object. Every write goes through systemWrite (gate-aware) or bootWrite
// (restricted to the boot record).
import { DatabaseSync } from 'node:sqlite';
import { setImmediate as yieldLoop } from 'node:timers/promises';
import { pageSql, sqliteDdl, tableByName } from './schema.mjs';

export class GateClosed extends Error {
  constructor() {
    super('the write gate is closed');
    this.name = 'GateClosed';
    this.code = 'GATE_CLOSED';
  }
}

const BOOT_STATEMENT = /^\s*(UPDATE|INSERT\s+INTO|INSERT\s+OR\s+REPLACE\s+INTO)\s+"?boot_record"?[\s(]/i;
const READ_STATEMENT = /^\s*(SELECT|WITH)\b/i;

function configure(handle) {
  handle.exec('PRAGMA journal_mode = WAL');
  handle.exec('PRAGMA foreign_keys = ON');
  handle.exec('PRAGMA busy_timeout = 5000');
  handle.exec('PRAGMA synchronous = FULL');
}

export function openStore(filePath, { gate = 'open', init = false } = {}) {
  const db = new DatabaseSync(filePath);
  const bootDb = new DatabaseSync(filePath);
  configure(db);
  configure(bootDb);
  if (init) {
    for (const statement of sqliteDdl()) db.exec(statement);
  }

  const caches = new Map();
  const prepared = (handle, sql) => {
    let cache = caches.get(handle);
    if (!cache) {
      cache = new Map();
      caches.set(handle, cache);
    }
    let statement = cache.get(sql);
    if (!statement) {
      statement = handle.prepare(sql);
      cache.set(sql, statement);
    }
    return statement;
  };

  const state = { gateClosed: gate === 'closed', inflight: 0, closed: false };

  try {
    const boot = prepared(db, 'SELECT "provider" FROM "boot_record" WHERE "id" = 1').get();
    if (boot && boot.provider !== 'sqlite') db.exec('PRAGMA query_only = ON');
  } catch {
    // a fresh file has no boot record table yet
  }

  const writerFor = (handle, allow) => ({
    run(sql, ...params) {
      allow(sql);
      return prepared(handle, sql).run(...params);
    },
    get(sql, ...params) {
      allow(sql);
      return prepared(handle, sql).get(...params);
    }
  });
  const allowAny = () => {};
  const allowBoot = (sql) => {
    if (!BOOT_STATEMENT.test(sql) || sql.replace(/;\s*$/, '').includes(';')) {
      throw new Error('the boot connection may only write the boot record');
    }
  };

  function transact(handle, allow, fn) {
    handle.exec('BEGIN IMMEDIATE');
    let out;
    try {
      out = fn(writerFor(handle, allow));
      if (out && typeof out.then === 'function') throw new TypeError('write callbacks must be synchronous');
      handle.exec('COMMIT');
    } catch (error) {
      try {
        handle.exec('ROLLBACK');
      } catch {
        // already rolled back
      }
      throw error;
    }
    return out;
  }

  function systemWrite(fn) {
    if (state.gateClosed) throw new GateClosed();
    state.inflight += 1;
    try {
      return transact(db, allowAny, fn);
    } finally {
      state.inflight -= 1;
    }
  }

  function bootWrite(fn) {
    return transact(bootDb, allowBoot, fn);
  }

  const pragmas = (handle) => ({
    foreign_keys: handle.prepare('PRAGMA foreign_keys').get().foreign_keys,
    query_only: handle.prepare('PRAGMA query_only').get().query_only
  });

  const store = {
    systemWrite,
    bootWrite,
    read(sql, params = []) {
      if (!READ_STATEMENT.test(sql)) throw new Error('read accepts only SELECT statements');
      return prepared(db, sql).all(...params);
    },
    readBoot() {
      return prepared(db, 'SELECT * FROM "boot_record" WHERE "id" = 1').get() ?? null;
    },
    readPage(tableName, after, limit) {
      const table = tableByName(tableName);
      const sql = pageSql(table, 'sqlite', { hasAfter: after !== null && after !== undefined, limit });
      return prepared(db, sql).all(...(after ?? []));
    },
    count(tableName) {
      tableByName(tableName);
      return Number(prepared(db, `SELECT count(*) AS n FROM "${tableName}"`).get().n);
    },
    closeGate() {
      state.gateClosed = true;
    },
    openGate() {
      state.gateClosed = false;
    },
    isGateClosed() {
      return state.gateClosed;
    },
    async drain() {
      while (state.inflight > 0) await yieldLoop();
    },
    setQueryOnly(on) {
      db.exec(`PRAGMA query_only = ${on ? 'ON' : 'OFF'}`);
    },
    connectionSettings() {
      return { main: pragmas(db), boot: pragmas(bootDb) };
    },
    checkpoint() {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    },
    close() {
      if (state.closed) return;
      state.closed = true;
      caches.clear();
      db.close();
      bootDb.close();
    }
  };
  return Object.freeze(store);
}