---
title: "Developer documentation for the alpha is folded into existing requirements, not added as a new one"
author: Jeenlabs
date: 2026-12-05
branch: main
cost: { minutes: 6, tokens: 39743 }
id: l-495aaa5c
scope: repo
status: active
src: agent
touches:
  - ".planning/phases/05-checkout-skeleton-and-invite-only-alpha-3a/05-CONTEXT.md"
---

## Decided
Developer docs (start here, build a plugin, payment plugin guide, slot and API reference, concepts, contributing) are part of the checkout skeleton work. They count under the existing developer-experience and plugin-authoring requirements and under every plan's definition of done, plus one closing docs plan. The owner approved this on 2026-12-06 so outside developers can build plugins without reading the source.
The developer docs publish as a GitBook-style static site built with VitePress, served on GitHub Pages at the default project URL with no custom domain. While the hosted runner is exhausted, a local script builds the site and commits only the static output to a gh-pages branch with normal commits. A Pages workflow is written and linted for later but reported as not run. The owner approved this on 2026-12-06.

## Tried and ruled out
- A new alpha-tier documentation requirement: the tier freeze rule would need the owner to name a requirement it displaces and approve an exception.
- Docs per plan only, with no dedicated plan: risks an alpha that ships with scattered, unchecked pages.
- Docusaurus: heavier install and more dependencies; its built-in doc versioning is not needed yet.
- Starlight (Astro): adds a second toolchain for no needed feature.
- mdBook: not Node, weaker theme and plugin story.
- Pages workflow only: nothing would publish until runner capacity returns.

## Watch out
Docs must not contain plan, phase or requirement numbers, state each fact once and link to it, and carry the "About the name" note.

In the code: .planning/phases/05-checkout-skeleton-and-invite-only-alpha-3a/05-CONTEXT.md (decision D-18); docs go in stallforge-monorepo/docs/.
- gh-pages is an extra branch, so the project context rule line "extra branches: none" must be updated in the same change.
- GitHub Pages on a private repository may need a paid plan; not verified.
- The generator is a pinned dev-only workspace and must never enter a runtime package.

In the code: .planning/phases/05-checkout-skeleton-and-invite-only-alpha-3a/05-CONTEXT.md (decision D-19); site lives in stallforge-monorepo/docs/.
