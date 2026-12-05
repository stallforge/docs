---
title: "Root-anchor the .cursor and .claude ignores in `.gitignore` so `.cursor/rules/common-testing.mdc` still commits"
author: Jeenlabs
date: 2026-12-05
branch: main
cost: { minutes: 1, tokens: 1892 }
id: l-3fdff355
scope: repo
status: active
src: agent
---

## Decided
Tool folders are ignored by root-anchored patterns: .claude/* and .cursor/*, with !.claude/rules/ and !.cursor/rules/ re-including the rule folders. Only the trail rule file is excluded from the rules folder.

## Tried and ruled out
Unanchored .cursor/ and .claude/ entries. Git matched them at any depth, so the rule files under the rule folders were silently left out of the commit.

## Watch out
In the code: .gitignore (.claude/*, .cursor/*, !.cursor/rules/, .cursor/rules/trail.mdc); .cursor/rules/common-testing.mdc; .claude/rules/common-testing.md. Before committing, run git check-ignore -q on one rule file in each folder; it must exit 1.
.trail/ is also ignored in .gitignore, so learnings saved under .trail/learnings/ are not committed with the change unless that entry is changed.
