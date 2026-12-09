# Deferred items

## Closed for Phase 7

- Spike-04 brand literal in `results.json` notes path: redacted to `/tmp/spike-lab/...`; `check-no-brand` is clean.
- Spikes 06/07/08/11 judged verdicts: recorded as pass (mechanical PASS held).
- CLI build scratch under denied TMPDIR: keep the current workaround (point `TMPDIR` at the child's writable folder) through Phase 7 close. Alternatives (read grant on the output folder, or a temp-folder option in the CLI build) stay available for a later change if the owner wants them.
- Entry-versus-manifest check on the staged copy: keep current install behavior for Phase 7 close. Moving the check before staging remains an install-code change for a later owner-approved plan.

## Still noted (not Phase 7 blockers)

- [ ] admin `importmap.test.mjs` / `ImportMeta.env` typecheck noise (pre-existing; unrelated storefront-starter `brand:check` failures may also remain)
