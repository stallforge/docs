# Phase 4 discussion log

**Date:** 2026-12-03
**Mode:** YOLO. The owner delegated all decisions; no questions were asked. This is an audit trail, not a transcript.

## Evidence used

- Roadmap Phase 4 (goal, 32 ids, five success criteria) and each id's requirement text.
- Phase 1 verdicts: spike 05 (cutover, 20 of 20 forced failures safe), 15 (nine kill points passed), 14 (outbox, zero skips), 10 (guarded update needed in the data API), 09 (failed on overhead only, so app-layer injection plus RLS backup), 03 and 04 (swap passes), 02 (modules never evicted, restart notice), 16 (one vendor, certificate chain error).
- Phase 3 code: store and boot record, portable-SQL checker, data backend seam, `database` slot shape (three handlers), stage file (refuses `commerce`), worker stub, compose file.
- Decision log D-9, D-24, D-36, D-56, D-97, D-100, D-101; Technology Stack pins.

## Gray areas and choices

| Area | Chosen | Alternative rejected |
|---|---|---|
| Plugin home | new `database-postgres` repo | code inside runtime (breaks the driver budget) |
| System store on Postgres | slot handlers wrapped into the existing store interface | separate Postgres-only system code |
| Boot anchor | SQLite boot record and encrypted connection row stay for ever | secrets in Postgres (circular) |
| Flip safety | marker row in Postgres, then boot record flip; roll forward or back at boot | single-step flip |
| Rollback | automatic before the flip only | reverse migration (deferred) |
| Scope backup | RLS on by default, batched context | off by default (weaker), separate statement (212 percent) |
| Stock primitive | one guarded `adjust` operation | private database access |
| Shared invalidation | polled table plus TTL | LISTEN/NOTIFY (unsafe under pooling) |
| TLS | verify-full default, pinned CA, explicit acknowledged unverified mode | silent downgrade |
| Hot swap | default, `restart` as configured fallback | restart only |

## Owner decisions obeyed

One vendor in planning; second-vendor checkpoint after 04-09; worker role in this phase; features method and translation files deferred; no child-process path.

## Flagged for the owner

RLS default on (16 percent overhead measured on a micro test); no reverse migration; LAY-04 only hash-pinned; `adjust` guards one field; seven repositories touches the D-97 tally.
