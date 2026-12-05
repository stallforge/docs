<!-- UNTESTED DRAFT -->
# Consistency baseline

## Run of 2026-12-02

Command: `node .planning/tools/consistency/check-consistency.mjs --root "$DOCS"`

Exit code: 0

Summary line: no findings

Documents scanned as live documents: `00-README.md`, `01-vision-scope-and-principles.md`, `02-architecture.md`, `03-core-scope-and-data-model.md`, `04-plugin-system.md`, `05-security-rbac-and-auth.md`, `06-setup-database-and-deployment.md`, `07-tech-stack-and-repositories.md`, `08-roadmap-risks-and-open-items.md`, `09-decision-log.md`, `10-requirements-catalog.md`, `11-discussion-history.md`, `.planning/PROJECT.md`, `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md`, `.planning/STATE.md`.

Added to `live_documents` before this run (scope fix): `01-vision-scope-and-principles.md`, `02-architecture.md`, `05-security-rbac-and-auth.md`, `11-discussion-history.md` — present at documents root via `ls "$DOCS"/[0-9]*.md` and previously omitted from the config list.

### Findings

| Rule | Location | Short text | Classification |
|---|---|---|---|
| (none) | — | no findings | — |

### Count disagreements between documents

none found

## Tier summary

## Requirement groups by tier

| Group | alpha | 1.0 | post-1.0 | untiered | total |
|---|---|---|---|---|---|
| ADM | 0 | 14 | 0 | 0 | 14 |
| API | 4 | 1 | 0 | 0 | 5 |
| AUT | 4 | 2 | 0 | 0 | 6 |
| BKP | 0 | 5 | 0 | 0 | 5 |
| CAT | 3 | 2 | 0 | 0 | 5 |
| CDM | 14 | 1 | 0 | 0 | 15 |
| COR | 14 | 10 | 0 | 0 | 24 |
| CUR | 0 | 2 | 1 | 0 | 3 |
| CUS | 2 | 7 | 0 | 0 | 9 |
| DEP | 8 | 3 | 0 | 0 | 11 |
| DEPB | 4 | 0 | 0 | 0 | 4 |
| DMO | 0 | 1 | 0 | 0 | 1 |
| DX | 6 | 6 | 0 | 0 | 12 |
| EXT | 6 | 4 | 0 | 0 | 10 |
| FUL | 0 | 3 | 0 | 0 | 3 |
| HDR | 2 | 5 | 0 | 0 | 7 |
| HKP | 0 | 5 | 0 | 0 | 5 |
| HOT | 3 | 2 | 0 | 0 | 5 |
| INV | 3 | 2 | 0 | 0 | 5 |
| KRN | 12 | 0 | 0 | 0 | 12 |
| LAY | 4 | 0 | 0 | 0 | 4 |
| LEG | 0 | 5 | 0 | 0 | 5 |
| MED | 0 | 5 | 0 | 0 | 5 |
| MFA | 0 | 5 | 0 | 0 | 5 |
| MTS | 8 | 3 | 4 | 0 | 15 |
| NTF | 0 | 6 | 0 | 0 | 6 |
| NUM | 5 | 1 | 0 | 0 | 6 |
| OPS | 0 | 4 | 0 | 0 | 4 |
| ORD | 7 | 4 | 0 | 0 | 11 |
| PAY | 3 | 0 | 0 | 0 | 3 |
| PLD | 0 | 15 | 1 | 0 | 16 |
| PLG | 8 | 3 | 0 | 0 | 11 |
| PRD | 4 | 2 | 2 | 0 | 8 |
| PRF | 1 | 9 | 0 | 0 | 10 |
| PRM | 0 | 5 | 0 | 0 | 5 |
| RBC | 10 | 2 | 1 | 0 | 13 |
| RET | 0 | 6 | 1 | 0 | 7 |
| RT | 2 | 0 | 0 | 0 | 2 |
| SEC | 5 | 6 | 0 | 0 | 11 |
| SHP | 2 | 2 | 0 | 0 | 4 |
| STG | 0 | 6 | 0 | 0 | 6 |
| SYS | 12 | 0 | 0 | 0 | 12 |
| TAX | 3 | 1 | 0 | 0 | 4 |
| TRU | 4 | 2 | 0 | 0 | 6 |
| TST | 0 | 3 | 0 | 0 | 3 |
| UPG | 0 | 6 | 0 | 0 | 6 |
| WHK | 0 | 9 | 0 | 0 | 9 |

## Alpha requirements per phase

| Phase | alpha |
|---|---|
| 1 | 2 |
| 2 | 11 |
| 3 | 63 |
| 4 | 26 |
| 5 | 61 |

## Requirements citing D-82, D-83 or D-84

- AUT-04: D-83
- MFA-01: D-83
- OPS-01: D-83
- ORD-08: D-84
- ORD-10: D-84
- PRD-01: D-82
- PRD-08: D-84

## Resolution

Resolved on 2026-12-02 after the closing records of the previous plan were written.

Re-run before changes: `node .planning/tools/consistency/check-consistency.mjs --root "$DOCS" --json` reported 0 findings (baseline had 0; closing records introduced no new findings).

| Rule | Location (at the time of the finding) | Kind | Change made |
|---|---|---|---|
| (none) | — | — | No real document bugs; no exemptions added |

Final run: `node .planning/tools/consistency/check-consistency.mjs --root "$DOCS"` exited 0 on 2026-12-02. Verdict validator: `node "$LAB/tools/verify-verdicts.mjs" --all --root "$PHASE/verdicts"` exited 0.

Statement: no decision status and no measured number was changed while correcting text; exemptions exist only for lines that mark supersession.

