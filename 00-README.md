# Commerce OS: project documentation

Purpose: the entry point to the document set for a new open-source commerce platform (working name "Commerce OS", a placeholder). It says what the project is, lists every document, and explains how to use them.

Status: draft, current as of decision D-92

Related documents: 01-vision-scope-and-principles.md, 08-roadmap-risks-and-open-items.md, 09-decision-log.md, 10-requirements-catalog.md, 11-discussion-history.md

## The project in one paragraph

Commerce OS is a headless, developer-first, open-source commerce platform rebuilt from scratch around a small kernel. Required core plugins (catalog, pricing, inventory, cart and checkout, orders, and so on) are built on the same plugin SDK as community plugins, so a store works on install. Everything else (payments, shipping, tax, search, email, cloud storage, CDN, subscriptions) is a community plugin created from a template, installed from a signed plugin directory with one click, and attached or detached without touching base code. RBAC is built in and denies by default. The project starts in setup mode on SQLite, switches to PostgreSQL through an official plugin without a restart, and is deployed as one container with a plain compose recipe. Source control is one Stallforge monorepo for core (community plugins live in their own repositories), and the team is one developer.

## Document set

| File | What it contains |
|---|---|
| 00-README.md | This file: the project summary, the document list, reading order, and how to start the GSD project later |
| 01-vision-scope-and-principles.md | Summary, goals, audience, scope in and out, the three layers, guiding principles, non-goals, and the glossary |
| 02-architecture.md | The layered architecture, how plugins reach the runtime, capability enforcement, the request path, and how the repositories depend on each other |
| 03-core-scope-and-data-model.md | What the kernel and the required core plugins contain, the data model rules that must be fixed on day one, multi-tenant and multi-store modes, retention and privacy, and the storefront legal scope |
| 04-plugin-system.md | The manifest, the SDK, the plugin lifecycle and types, hot activation, the plugin directory and registry, trust tiers, and plugin UI |
| 05-security-rbac-and-auth.md | The RBAC model, built-in authentication, secrets, checkout correctness, plugin trust and supply-chain controls, and the security baselines |
| 06-setup-database-and-deployment.md | Setup mode, the SQLite to PostgreSQL switch, the boot record, hot activation, deployment neutrality, the quickstart, upgrades, caching and the CDN plugin type, the performance and scaling plan, and observability, backup and restore |
| 07-tech-stack-and-repositories.md | The technology choices and their status, the dependency budget, the repositories and how they relate, and licensing |
| 08-roadmap-risks-and-open-items.md | Phase sequence, milestones, deferrals, the spikes, all risks, all open questions, and the pre-launch checklist |
| 09-decision-log.md | Every decision D-1 to D-92 with its final wording, status, reason, and rejected alternatives |
| 10-requirements-catalog.md | The 328 numbered requirements by group, with stable ids |
| 11-discussion-history.md | How the direction was reached, in order |
| .planning/ | The GSD planning project (since D-86): PROJECT.md, tiered REQUIREMENTS.md, an eight-phase ROADMAP.md, and the research files in .planning/research/ |
| research/medusa-analysis-and-license.md | What the Medusa codebase teaches, its concerns, and the license findings |
| research/extensibility-patterns-and-hot-loading.md | How other platforms extend without core changes, architecture patterns, plugin UI, and loading without a restart |
| research/isolation-setup-and-database-switch.md | Isolation options, the plugin host process, first-run setup, the live database switch, and swapping the auth provider |
| research/core-features-and-pain-points.md | What belongs in the core, foundations that are hard to retrofit, and complaints about other platforms |

## Reading order

1. 01-vision-scope-and-principles.md for the whole picture.
2. 09-decision-log.md for what was decided and why.
3. 02 to 07 for the detailed design.
4. 10-requirements-catalog.md for the numbered requirements.
5. 08-roadmap-risks-and-open-items.md for the plan.
6. The research folder and 11-discussion-history.md for background.

If two documents disagree, 09-decision-log.md and 10-requirements-catalog.md win.

## Conventions

- Decision statuses: Decided (chosen by the project owner), Decided in principle (the direction is chosen and details remain), Recommended (a proposal not yet explicitly confirmed), and Superseded by D-xx. A status may carry a qualifier in brackets, for example (delegated), meaning the project owner delegated the question and the decision was made on their behalf, or (legal check pending).
- Ids are stable: decisions D-n, risks R-n, open questions OQ-n, and requirement ids by group (KRN, RBC, COR, PLG, ADM, PRF, SEC, DEP, SYS, HOT, EXT, AUT, DEPB, TRU, LAY, MTS, CDM, RET, UPG, PLD, LEG, NUM, API, CUR, NTF, DX, BKP, MED, TAX, SHP, CUS, CAT, ORD, FUL, PRM, INV, DMO, TST, WHK, HDR, HKP, STG, PRD, MFA, OPS, RT, PAY).
- "Commerce OS" is a placeholder name.
- The Medusa platform is referenced only through https://github.com/medusajs/medusa.

## The GSD planning project

A GSD planning project was started in this folder on 2026-11-30. It is planning and documentation only; no code exists. Coding starts later, in one Stallforge monorepo (D-104).

1. `.planning/PROJECT.md` is the project context, `.planning/REQUIREMENTS.md` lists every requirement with an alpha, 1.0 or post-1.0 tier, and `.planning/ROADMAP.md` holds the eight-phase plan (D-86). The research behind the changes is in `.planning/research/`.
2. If two documents disagree, 09-decision-log.md and 10-requirements-catalog.md win (D-85 to D-90 record the changes made by the research and planning pass).
3. Phase 1 (spikes and spec hardening) comes first. The project name must be decided in Phase 1, before the manifest schema and SDK specifier freeze (D-88); it is the name gate of D-59 brought forward (done: the GitHub organization `stallforge` and the npm scope `@stallforge` are registered; no domain, D-98).
4. Stallforge core is one monorepo (D-104, supersedes the polyrepo of D-11, D-52, D-90, D-97): `packages/` (contracts, plugin-sdk, runtime, cli), `plugins/` (database-postgres and later core plugins), `templates/plugin-template`, and shared root config. Community plugins live in their own repositories, created from the template. The seven built repositories are reference only.

## Caveats

- Load figures and targets are guesses, and no time or effort estimates are given. Nothing has been measured, load tested, or benchmarked by us.
- The research evidence is uneven. Each research document marks what was verified in a source and what is general knowledge or an unconfirmed search result.
- The license and legal notes are research, not legal advice. A lawyer's one-time check is on the pre-launch checklist in 08-roadmap-risks-and-open-items.md.
- Nothing may be copied from Medusa's three proprietary Enterprise packages (RBAC, audit log, OIDC single sign-on). RBAC, audit, and SSO in this project are designed independently.
- Several technical choices are marked Recommended because they have not been explicitly confirmed. They are listed with that status in 09-decision-log.md.
