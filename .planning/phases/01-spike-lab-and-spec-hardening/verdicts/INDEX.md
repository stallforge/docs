# Verdict index

Judged on: 2026-12-02. Judge: Claude (via Cursor agent), with the owner's spot-check recorded in `spike-12-money-vectors/spot-check-result.md` (owner-delegated independent recompute, 2026-12-02).

Validator: `node "$LAB/tools/verify-verdicts.mjs" --all --root "$PHASE/verdicts"` exited 0 on 2026-12-02.

| Spike or probe | Folder | Mechanical verdict | Judged verdict | Key measured numbers | Decisions it changes | Fallback triggered |
|---|---|---|---|---|---|---|
| 01 plugin load | [spike-01-plugin-load](spike-01-plugin-load/VERDICT.md) | PASS | pass | s01.hello_plugin_loaded=True; s01.undeclared_call_rejected=True; s01.undeclared_call_audited=True | D-25, D-26, SDK facade (R-4) | no |
| 02 bundle memory | [spike-02-bundle-memory](spike-02-bundle-memory/VERDICT.md) | FAIL | fail | s02.rss_growth_pct_of_limit=18.28; s02.live_handles_after_dispose_max=1 | D-9, HOT-04, R-15 | yes |
| 03 app rebuild | [spike-03-app-rebuild](spike-03-app-rebuild/VERDICT.md) | PASS | pass | s03.rebuild_p95_ms_at_2000=74.13; s03.rebuild_p95_ms_at_5000=142.67; s03.loop_stall_p95_ms_at_2000=74.3 | D-9, D-4, R-3, P-23 | no |
| 04 drain swap | [spike-04-drain-swap](spike-04-drain-swap/VERDICT.md) | PASS | pass | s04.live_handles_old_plugin_after_swap=0; s04.raw_timer_leak_detected=1; s04.handle_vs_baseline_max=1 | D-9, D-4, HOT-02, P-9 | no |
| 05 cutover | [spike-05-cutover](spike-05-cutover/VERDICT.md) | PASS | pass | s05.forced_failure_runs_passed=20; s05.success_run_table_checksum_mismatches=0; s05.forced_failure_runs_total=20 | D-24, SYS-07, R-16 | no |
| 09 tenant scoping | [spike-09-tenant-scoping](spike-09-tenant-scoping/VERDICT.md) | FAIL | fail | s09.context_overhead_p95_pct=30.94 | R-22, MTS-03, SDK data API shape | yes |
| 10 stock reservation | [spike-10-stock-reservation](spike-10-stock-reservation/VERDICT.md) | PASS | pass | s10.units_reserved_stock_100=100; s10.oversell_units=0; s10.unresolved_deadlocks=0 | CDM-05, COR-11, SDK data API shape | no |
| 12 money vectors | [spike-12-money-vectors](spike-12-money-vectors/VERDICT.md) | PASS | pass | s12.vector_mismatches_bigint=0; s12.vector_mismatches_decimal_reference=0; s12.worked_vs_implementation_disagreements=0 | CDM-01, CDM-04, P-4 | no |
| 13 checkout races | [spike-13-checkout-races](spike-13-checkout-races/VERDICT.md) | PASS | pass | s13.duplicate_orders=0; s13.double_charges=0; s13.paid_without_order_unresolved=0 | D-17, ORD-04, D-76, P-3 | no |
| 14 outbox | [spike-14-outbox](spike-14-outbox/VERDICT.md) | PASS | pass | s14.skipped_events=0; s14.entity_order_violations=0; s14.dispatcher_lag_p95_ms=70.6 | D-17, KRN-07, P-5 | no |
| 15 crash matrix | [spike-15-crash-matrix](spike-15-crash-matrix/VERDICT.md) | PASS | pass | s15.kill_points_passed=9; s15.data_loss_events=0; s15.event_loop_lag_p99_ms=25.04 | D-24, SYS-07, SYS-08, P-7 | no |
| 16 managed PostgreSQL | [spike-16-managed-pg](spike-16-managed-pg/VERDICT.md) | PASS | pass | s16.providers_probed=2 (Supabase+Neon); s16.pooler_detected_correctly_providers=2; s16.migration_lock_holds_pooled_providers=2; s16.local_pooler_control_detected=true | R-14, KRN-12, P-8 | no |
| 17 slot reality | [spike-17-slot-reality](spike-17-slot-reality/VERDICT.md) | PASS | pass | s17.private_db_access_paths=0; s17.scenario_pass_ratio=1; s17.forced_changes_documented=True | D-25, PLG-06, P-1 | no |
| 18 loopback | [spike-18-loopback](spike-18-loopback/VERDICT.md) | PASS | pass | s18.suite_pass_ratio_loopback=1; s18.non_plain_rejection_ratio=1; s18.direct_vs_loopback_result_differences=0 | D-25, D-37, P-15 | no |
| probe a (TS 6 alias) | [probe-a-ts6-alias](probe-a-ts6-alias/VERDICT.md) | PASS | pass | pa.generation_exit_code=0; pa.generated_types_typecheck_errors_ts7=0; pa.ts7_is_default_tsc=True | D-2, D-14 | no |
| probe b (Rolldown) | [probe-b-rolldown](probe-b-rolldown/VERDICT.md) | PASS | pass | pb.rebuild_hash_identical=True; pb.clean_rebuilds=3; pb.different_absolute_path_included=True | D-49, plugin template bundler | no |
| probe c (Bun argon2) | [probe-c-bun-argon2](probe-c-bun-argon2/VERDICT.md) | PASS | pass | pc.node_vector_match=True; pc.bun_argon2_available=True; pc.bun_vector_match=True | SYS-10, AUT-01, D-85 | no |

## Triggered fallbacks (recommendation for the owner)

- Spike 02: s02.rss_growth_pct_of_limit=18.28, s02.live_handles_after_dispose_max=1. Recommend adopting the pre-agreed fallback: Lower the restart-recommended threshold; the real risk is live handles, not module bytes. Memory growth is real (about 2 MB per loaded version), so plugin enables/upgrades recommend a restart after about 10 versions (doctor).
- Spike 09: s09.context_overhead_p95_pct=30.94. Recommend adopting the pre-agreed fallback: Overhead only: keep app-layer predicate injection as the enforcement, with row-level security as a CI-verified backup.

## Spikes judged revised

- None.

## Open items

- Spike 12 spot-check: recorded 2026-12-02 (checked, no differences) via owner-delegated independent recompute.
- Spike 16: two-vendor PASS (Supabase + Neon, 2026-12-02); Supabase public-CA verify still fails (encrypted session kept); Neon TLS verified.
- DX-09: trademark search skipped; GitHub organization registered (2FA on); dedicated `stallforge.dev` and `@stallforge` npm org deferred — interim public base `https://jeenlabs.com/stallforge`; interim npm via jeenlabs/`@jeenlabs`.
- Spike 02/09 fallbacks: owner delegated adopt (2026-12-02). Spike 04 re-run PASS (2026-12-02): earlier handle fail was a harness fault; no restart-to-activate fallback.
