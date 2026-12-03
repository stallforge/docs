---
schema_version: 1
open_count: 2
waived_count: 0
fixed_count: 0
total_count: 2
last_updated: 2026-12-03T03:25:20.170Z
---

# Broken Windows Ledger

> Cross-phase defect register. With `workflow.windows_enforce` enabled, `/gsd-ship` blocks while `open_count > 0`.
> Waive with `gsd-tools windows waive <id> "<reason>"` (reason required).
> Mark fixed with `gsd-tools windows fixed <id>`.

| id | phase | kind | file | line | description | status | reason | recorded_at | resolved_at |
|----|-------|------|------|------|-------------|--------|--------|-------------|-------------|
| 1 | 4 | unrun-verify | runtime/package.json |  | check:all typecheck / test:pg worker — typecheck and main test:pg green locally 2026-12-03; worker suite and CI push still pending | open |  | 2026-12-03T03:25:20.030Z |  |
| 2 | 4 | deviation | tools/outbox-soak.mjs |  | outbox soak exit 1 with skipped rows under concurrent writers — fixed in runtime@1001a16 (300s soak skipped=0); awaiting formal window close after ship | open |  | 2026-12-03T03:25:20.170Z |  |

````json
[
  {
    "id": 1,
    "kind": "unrun-verify",
    "phase": "4",
    "file": "runtime/package.json",
    "line": null,
    "description": "check:all typecheck / test:pg worker — typecheck and main test:pg green locally 2026-12-03; worker suite and CI push still pending",
    "status": "open",
    "reason": "",
    "recorded_at": "2026-12-03T03:25:20.030Z",
    "resolved_at": null,
    "milestone": null
  },
  {
    "id": 2,
    "kind": "deviation",
    "phase": "4",
    "file": "tools/outbox-soak.mjs",
    "line": null,
    "description": "outbox soak skipped rows under concurrent writers — fixed runtime@1001a16 (300s skipped=0); formal window close after ship",
    "status": "open",
    "reason": "",
    "recorded_at": "2026-12-03T03:25:20.170Z",
    "resolved_at": null,
    "milestone": null
  }
]
````
