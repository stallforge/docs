---
title: "Remaining core plugins: email providers are plugins, secrets go in headers only, erasure is an event flow"
author: Jeenlabs
date: 2026-12-07
branch: active-dev
cost: { minutes: 1, tokens: 7205 }
id: l-7fd305e1
scope: repo
status: active
replaces: l-220f7b92
src: agent
touches:
  - ".planning/ROADMAP.md"
---

## Decided
- Email goes out through a provider plugin that fills the notification slot and keeps its own credentials in its own secret settings. Core ships no mail library and no nodemailer exception was granted (this replaces the earlier choice to ship nodemailer as a core plugin). The notification core renders per-store templates and hands the provider a finished message. One HTTP-API reference provider ships.
- The host fills secret placeholders in request headers only, never in bodies or URLs, so customer text cannot carry the placeholder and leak a key.
- Webhook delivery to per-store URLs needs a new host-checked egress capability: only the host can pin the connection address, so a plugin cannot defend against DNS rebinding itself.
- Customer passwords and sessions are runtime-owned through new SDK methods, with httpOnly cookies. Discount redemption stays an atomic conditional update.
- Erasure is an event flow: each plugin anonymizes only its own tables and a request completes when every listed plugin has reported. No cross-table walk.
- Unclaimed requirements became plans: cart email and tax customer fields, allocation slot, invoice records only (no PDF, no tax recomputation), returns workflow.
## Tried and ruled out
- Plugin-side SSRF or rebinding protection, and a cross-plugin table walk for erasure.
- Using trail for the monorepo: that directory is git-ignored, so agents fall back to grep.
## Watch out
- Early plan checks failed because planners invented SDK calls; check every plan against the real facade and manifest schema.
In the code:
- .planning/phases/06-remaining-core-plugins-3b/06-REVISION-4-BRIEF.md (shared rules and owner decisions)
- .planning/phases/06-remaining-core-plugins-3b/06-19-PLAN.md, 06-17-PLAN.md, 06-18-PLAN.md, 06-15-PLAN.md
- .planning/ROADMAP.md
