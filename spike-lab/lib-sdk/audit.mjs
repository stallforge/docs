// UNTESTED DRAFT
import { DatabaseSync } from 'node:sqlite';

export function createAuditStore() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(`CREATE TABLE audit_entries (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    plugin TEXT NOT NULL,
    capability TEXT NOT NULL,
    outcome TEXT NOT NULL
  ) STRICT`);
  const insert = db.prepare('INSERT INTO audit_entries (at, plugin, capability, outcome) VALUES (?, ?, ?, ?)');
  const select = db.prepare('SELECT id, at, plugin, capability, outcome FROM audit_entries ORDER BY id');

  return {
    record({ plugin, capability, outcome = 'denied' }) {
      insert.run(new Date().toISOString(), String(plugin), String(capability), String(outcome));
    },
    rows() {
      return select.all().map((row) => ({ ...row }));
    },
    close() {
      db.close();
    }
  };
}