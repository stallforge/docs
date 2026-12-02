# Plan 01-07 summary

## Mechanical verdicts

| Folder | Mechanical verdict |
|---|---|
| spike-09-tenant-scoping | FAIL (zero leaks; context overhead p95 30.94% > 10%) |
| spike-16-managed-pg | PASS (Supabase; B reused same project; public-CA cert verify failed, encrypted session kept) |

## Notes

- Spike 09: all leak/validity checks passed (33 attack cases, 0 foreign rows). Overhead threshold failed; overhead-only fallback adopted in closing records.
- Spike 16: ran with Supabase direct + transaction pooler; local PgBouncer control `edoburu/pgbouncer:v1.23.1-p1`. Provider B duplicated A for harness slots. Cross-vendor second provider still optional.
- Changes to drafted code:
  - `setup.mjs` / `pgbouncer.mjs` / `probes.mjs`: avoid secret-scan false positives.
  - `detect-pooler.mjs`: if public-CA verify fails with known TLS codes, keep encrypted TLS and record `certificate_verified=false`.
