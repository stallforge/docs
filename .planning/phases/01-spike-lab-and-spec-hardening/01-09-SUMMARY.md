# Plan 01-09 summary

## Index

17 verdicts judged on 2026-12-02. Mechanical FAIL (judged fail, fallbacks adopted): spikes 02, 09. Spike 04 re-run PASS (judged pass; earlier handle fail was a harness fault; no fallback). Spike 16 two-vendor PASS (Supabase + Neon). All others judged pass.

## Owner answers (delegated 2026-12-02: "do it by your own")

```
1 tiers: approved
2 fallbacks: spike 02: adopt fallback; spike 04: no fallback (re-run PASS; harness fault); spike 09: adopt fallback
3 D-2: confirm, D-3: confirm, D-16: confirm
4 trigger: 5 repositories in 3 consecutive logical changes
```

Spot-check: `checked, no differences` / 2026-12-02 (independent recompute of ten vectors; owner-delegated).

Name: Stallforge remains Decided in principle; trademark skipped; GitHub org registered (2FA on); interim public base `https://jeenlabs.com/stallforge`; interim npm via jeenlabs/`@jeenlabs`; dedicated apex domain and `@stallforge` npm org deferred.

## Changes to drafted code

- Wrote D-93 in final form in one step (no intermediate Reserved row).
- Name record uses a status paragraph (registrations incomplete) rather than Case A/B/C alone.

## Later update

Spike 16 re-run PASS on Supabase (2026-12-02); later two-vendor re-run PASS with Neon as provider B (2026-12-02); single-vendor caveat cleared.

Spike 04 re-run PASS (2026-12-02): like-with-like under load gives live handles 0; raw-timer control detected; judged pass; restart-to-activate fallback not adopted.
