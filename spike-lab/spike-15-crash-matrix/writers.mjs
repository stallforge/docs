// UNTESTED DRAFT
// Five background writer loops. Every write goes through store.systemWrite; each acknowledged
// write is reported through send() after the commit.
import { setTimeout as sleep } from 'node:timers/promises';
import { int, mulberry32 } from '../lib/rng.mjs';
import { uuidv7 } from '../lib-cutover/seed.mjs';

const FUTURE_MS = Date.UTC(2030, 0, 1);
const iso = (ms) => new Date(ms).toISOString();

export const WRITER_KINDS = ['session_last_seen', 'rate_limit', 'lockout', 'audit_rejected', 'scheduler_tick'];

export function startWriters({ store, send, seed = 1, sessionIds }) {
  let stopped = false;
  const counts = Object.fromEntries(WRITER_KINDS.map((kind) => [kind, 0]));

  async function loop(kind, index) {
    const rng = mulberry32(seed * 100 + index + 1);
    let seq = 0;
    while (!stopped) {
      try {
        // the write statements sit lexically inside the systemWrite call so the static scan can see them
        const ack = store.systemWrite((tx) => {
          const at = iso(FUTURE_MS + seq);
          switch (kind) {
            case 'session_last_seen': {
              const id = sessionIds[seq % sessionIds.length];
              tx.run('UPDATE "sessions" SET "last_seen_at" = ? WHERE "id" = ?', at, id);
              return { kind, id, at };
            }
            case 'rate_limit': {
              const key = `rl.${seq % 20}`;
              tx.run(
                'INSERT INTO "rate_limit_counters" ("key", "count", "window_start") VALUES (?, 1, ?) ON CONFLICT ("key") DO UPDATE SET "count" = "count" + 1',
                key,
                at
              );
              return { kind, key };
            }
            case 'lockout': {
              const id = uuidv7(rng, FUTURE_MS + seq);
              tx.run('INSERT INTO "lockouts" ("id", "subject", "reason", "locked_at", "until") VALUES (?, ?, ?, ?, ?)', id, `subject-${seq}`, 'too many attempts', at, at);
              return { kind, id };
            }
            case 'audit_rejected': {
              const id = uuidv7(rng, FUTURE_MS + seq);
              tx.run(
                'INSERT INTO "audit_entries" ("id", "at", "actor", "action", "target", "before_json", "after_json", "store_id") VALUES (?, ?, ?, ?, ?, NULL, ?, NULL)',
                id,
                at,
                'anonymous',
                'request.rejected',
                `path/${seq}`,
                '{"status":429}'
              );
              return { kind, id };
            }
            default: {
              const id = uuidv7(rng, FUTURE_MS + seq);
              tx.run('INSERT INTO "scheduler_ticks" ("id", "job", "ticked_at") VALUES (?, ?, ?)', id, 'sweep', at);
              return { kind, id };
            }
          }
        });
        seq += 1;
        counts[kind] += 1;
        send({ type: 'ack', ...ack });
      } catch (error) {
        if (error?.name === 'GateClosed') {
          await sleep(5);
          continue;
        }
        if (/readonly/i.test(String(error?.message))) break;
        send({ type: 'writer_error', kind, message: String(error?.message).slice(0, 120) });
        break;
      }
      await sleep(int(rng, 2, 12));
    }
  }

  const loops = WRITER_KINDS.map((kind, index) => loop(kind, index));
  return {
    counts,
    async stop() {
      stopped = true;
      await Promise.all(loops);
      return counts;
    }
  };
}