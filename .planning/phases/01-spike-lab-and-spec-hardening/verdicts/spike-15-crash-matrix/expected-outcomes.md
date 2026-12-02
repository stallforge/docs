# Expected outcomes per kill point (written before any code; never edited afterwards)

The cutover runs in a child process. At each kill point the child announces the point and blocks; the parent sends SIGKILL; a fresh process runs the boot recovery; then the state below is checked. The SQLite boot record is the single commit point of the switch: until its transaction commits, SQLite stays authoritative.

| Kill point | Where the child is stopped | Expected state found at boot | Recovery action | Authoritative database after recovery |
|---|---|---|---|---|
| K1 | Schema half created on PostgreSQL (a `preparing` marker with generation plus one exists) | SQLite boot record `active` at generation n | Orphan marker with a higher generation and state `preparing`: drop the partial PostgreSQL schema and marker | SQLite, writable |
| K2 | Gate closed, boot record `migrating` written | `migrating` at generation n | Roll back: drop PostgreSQL data and marker, set `active`, lift gate | SQLite |
| K3 | During drain | `migrating` | Same as K2 | SQLite |
| K4 | After chunk 10 of the audit table was copied | `migrating`, partial PostgreSQL data | Same as K2 | SQLite |
| K5 | After the copy, before verification finished | `migrating`, full copy unverified | Same as K2 (an unverified copy is never trusted) | SQLite |
| K6 | After verification, before the identifier step | `migrating` | Same as K2 | SQLite |
| K7a | Swap started, before the SQLite boot-record transaction commits | `migrating`, PostgreSQL marker `pending` | Same as K2 (the SQLite boot record is the commit point) | SQLite |
| K7b | After the boot-record transaction committed, before the gate lifted | provider PostgreSQL, generation n plus one, `active`, marker `pending` | Promote the marker to `active`; set SQLite `query_only` except the boot record; lift gate | PostgreSQL, writable |
| K8 | Rollback after one PostgreSQL table was dropped (the cutover was failing for another reason) | `migrating` with partial data | Finish the rollback: drop the rest, set `active`, lift gate | SQLite |

## Detail added to the table (the outcomes above are unchanged)

- Checks after every recovery: exactly one database accepts a write and the other refuses it; no acknowledged background write is missing from the authoritative database; the SQLite boot record is `active` at generation n (SQLite outcomes) or provider `postgres`, generation n plus one, state `active` with the PostgreSQL marker `active` (K7b); a second recovery run changes nothing.
- SQLite outcomes: PostgreSQL holds no marker and no rows in any copied table; the tables that background writers never touch have the same checksums as before the run.
- K7b outcome: every table checksum on PostgreSQL equals the SQLite source checksum; SQLite refuses writes to every table except the boot record.
- K4 is run once more on the 1,000,000-row audit seed.
- The harness reads the last column of this table to decide which database must be authoritative, so a changed outcome here would change the check; do not edit it.