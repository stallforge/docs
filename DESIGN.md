---
name: Stallforge
description: Quiet clothing-store commerce UI — cool operator admin, warm storefront paper, equal light and dark.
colors:
  accent: "#245b8a"
  accent-hover: "#1e4d78"
  accent-pressed: "#184060"
  accent-text: "#1f5280"
  accent-tint: "#e4eef7"
  on-accent: "#ffffff"
  focus: "#1f5280"
  bg: "#ffffff"
  bg-panel: "#f5f5f3"
  bg-hover: "#ebebe8"
  bg-raised: "#ffffff"
  text: "#1a1a19"
  text-muted: "#52524d"
  text-subtle: "#64645e"
  border: "#dededa"
  border-control: "#7e7e78"
  success: "#17663a"
  success-bg: "#e6f4ea"
  warning: "#7a4b00"
  warning-bg: "#fff1d6"
  danger: "#b3261e"
  danger-bg: "#fdecea"
  danger-fill: "#b3261e"
  on-danger: "#ffffff"
  storefront-bg: "#fbf8f3"
  storefront-panel: "#f3eee6"
  storefront-text: "#231f1a"
  dark-bg: "#121211"
  dark-panel: "#1a1a19"
  dark-text: "#ececea"
  dark-accent: "#5b9bd5"
typography:
  display:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, Helvetica Neue, Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
  headline:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, Helvetica Neue, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.5
  meta:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.5
  storefront-display:
    fontFamily: "Georgia, Times New Roman, serif"
    fontSize: "2.5rem"
    fontWeight: 600
    lineHeight: 1.2
rounded:
  sm: "0.25rem"
  md: "0.5rem"
  lg: "0.75rem"
  pill: "9999px"
spacing:
  "1": "0.25rem"
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "5": "1.5rem"
  "6": "2rem"
  "7": "3rem"
  "8": "4rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.sm}"
    padding: "0 0.75rem"
    height: "1.75rem"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.on-accent}"
  button-default:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "0 0.75rem"
    height: "1.75rem"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
  button-danger:
    backgroundColor: "{colors.danger-fill}"
    textColor: "{colors.on-danger}"
    rounded: "{rounded.sm}"
  input:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "0 0.75rem"
    height: "1.75rem"
  badge:
    backgroundColor: "{colors.bg-panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.pill}"
    padding: "0 0.5rem"
  nav-item-current:
    backgroundColor: "{colors.accent-tint}"
    textColor: "{colors.accent-text}"
    rounded: "{rounded.sm}"
  dialog:
    backgroundColor: "{colors.bg-raised}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "1rem"
---

# Design System: Stallforge

## Overview

**Creative North Star: "StallForge"**

StallForge is a quiet clothing-store commerce interface: the calm of a well-run shop floor, translated into operator tools and a shopper-facing starter. Density stays compact-operator—enough chrome to work quickly, with status chips and floating detail cards when the task needs them—never a dashboard carnival. Light and dark are first-class peers: both schemes aim for the finished, matte depth quality of a polished ops shell (near-black canvas, raised trays, clear focus), without copying foreign product chrome or accents.

Admin stays cool and exact (cool whites, **Harbor Steel** accent only—no yellow action accent). The storefront keeps a separate warm-paper family so the shop feels like retail fabric and daylight, not a control panel. Type is system UI for work; Georgia serif leads storefront display so merchandise pages can feel boutique without inventing a locked brand font. Admin navigation is **hybrid**: icons plus labels (not icon-rail-only, not text-only).

Anti-references: not neon SaaS glow, not purple-on-white marketing chrome, not a generic “admin template” card wall, not yellow/amber as brand accent (even when a craft reference uses it). Brand name remains provisional; do not treat Stallforge lettering as final consumer identity.

**Craft reference (mood only):** `.impeccable/references/ops-dashboard-dark-craft.png` — borrow dark/light finish, floating detail cards over a workspace, compact status pills, and hybrid rail energy. Do not borrow logistics domain, map-as-home, or yellow primary accent.

**Key Characteristics:**
- Quiet clothing-store mood; tactile shop-counter controls
- Equal light and dark themes (finished matte depth in both)
- Cool admin vs warm storefront paper (deliberate split)
- Harbor Steel accent only; used sparingly for action and focus
- Hybrid admin nav (icon + label); floating detail cards + status density where useful
- Tokens live in `@stallforge/design-tokens` (`--ds-*`); kit styles in admin `kit.css`

## Colors

A restrained steel accent on cool neutrals (admin) and warm paper neutrals (storefront), with full semantic success / warning / danger sets and mirrored dark ramps.

### Primary
- **Harbor Steel** (`#245b8a` / `--ds-accent`): Primary actions, key links, progress fills. Hover `#1e4d78`, pressed `#184060`. On-accent text is white (`#ffffff`). Accent text/links use `#1f5280`; tint `#e4eef7` for current nav and soft chips. Focus ring matches accent-text (`#1f5280`). Dark theme lifts the accent to `#5b9bd5` with darker on-accent ink.

### Neutral
- **Canvas White** (`#ffffff` / `--ds-bg`): Admin page canvas.
- **Panel Mist** (`#f5f5f3` / `--ds-bg-panel`): Side panels, sticky table heads, badge default.
- **Hover Ash** (`#ebebe8` / `--ds-bg-hover`): Hover fills and skeleton tracks.
- **Ink** (`#1a1a19` / `--ds-text`): Primary text; muted `#52524d`, subtle `#64645e`.
- **Hairline** (`#dededa` / `--ds-border`): Structural borders; control stroke `#7e7e78` for inputs and default buttons.
- **Storefront Paper** (`#fbf8f3` / `--ds-bg` under `[data-surface="storefront"]`): Warm shop canvas; panel `#f3eee6`, text `#231f1a`. Do not cool this down to match admin.
- **Dark Forge** (`#121211` / `--ds-bg` in dark): Near-black warm-neutral canvas; panel `#1a1a19`, text `#ececea`.

### Named Rules
**The Harbor Rare Rule.** Harbor Steel is for action, focus, and current-location cues—not large decorative fills. Tint backgrounds stay pale; solid accent fills stay on controls. Never substitute yellow/amber as the primary action accent.

**The Two Climate Rule.** Admin stays cool; storefront stays warm paper. Never unify them into one neutral family without an explicit redesign.

**The Twin Theme Rule.** Light and dark are peers. New UI must define both (or inherit from `--ds-*` theme blocks); do not ship light-only chrome. Dark must feel as intentional as a finished ops canvas (matte panels, clear raised trays)—not an inverted light theme.

## Typography

**Display Font (admin):** system-ui stack (`--ds-font-sans`)
**Display Font (storefront):** Georgia, Times New Roman, serif (`--ds-font-display` override)
**Body Font:** system-ui stack
**Mono Font:** ui-monospace / SFMono / Menlo / Consolas (`--ds-font-mono`)

**Character:** Workwear sans for the operator bench; a quiet serif only on the shop floor for merchandise voice. No display font theatrics in admin.

### Hierarchy
- **Display** (600, `1.25rem` / 1.2): Page titles (`.ds-page-title`). Storefront display scales to `2.5rem` serif.
- **Headline** (600, `1rem` / 1.2): Section headings (`--ds-text-heading`).
- **Title / Label** (600, `0.875rem` / 1.5): Control labels, nav group triggers, button text.
- **Body** (400, `0.875rem` / 1.5): Default reading and field values. Measure guidance: prose max ~720px (`.ds-prose-measure`).
- **Meta** (400, `0.75rem` / 1.5): Help, errors, breadcrumbs, table headers, badges.

### Named Rules
**The Serif Shop Rule.** Georgia (or successor Newsreader) is storefront-display only. Admin display stays sans.

## Layout

Spacing scale is `--ds-space-1` … `--ds-space-8` (`0.25rem` → `4rem`). Form max width `45rem`; content wrap `75rem`. Admin sidebar `15rem` (hybrid icon+label column); topbar `3rem` (storefront topbar `3.5rem`). Control height `1.75rem`; touch target `2.75rem` under coarse pointer. Kit layout primitives: `.ds-stack`, `.ds-inline`, `.ds-grid` with `.ds-cols-*` and `.ds-gap-*` / `.ds-p-*`. Home widgets use a responsive auto-fit grid (`minmax(20rem, 1fr)`, 24px gap). Density is compact-operator in **both** light and dark: allow a status-pill row and filter chips under the page header when scanning many entities; keep primary content as a clear workspace with optional floating detail cards—not airy marketing whitespace.

## Elevation & Depth

Philosophy: panels may sit slightly lifted so the UI feels like a shop counter with trays—not a flat wireframe. Prefer floating **detail cards** over the main workspace when inspecting one entity (order, product, plugin) while the list/canvas stays visible—Tray or Counter shadow, raised background, hairline border. Incumbent tokens paint resting surfaces with tonal layers (bg / panel / hover / raised); structural shadows appear on popovers, dialogs, toasts, menus, and those detail cards.

### Shadow Vocabulary
- **Tray** (`--ds-shadow-1`: `0 4px 12px rgb(26 26 25 / 0.1), 0 1px 3px rgb(26 26 25 / 0.08)`): Popovers, menus, toasts, lightly lifted panels and floating detail cards.
- **Counter** (`--ds-shadow-2`: `0 16px 40px rgb(26 26 25 / 0.18), 0 2px 6px rgb(26 26 25 / 0.1)`): Dialogs and side panels.
- Dark theme deepens both shadows (higher opacity black). Scrim: `rgb(0 0 0 / 0.45)` light, `0.6` dark.

### Named Rules
**The Counter Lift Rule.** Prefer tonal panel steps first; add Tray shadow when a surface should feel graspable (including floating detail cards). Reserve Counter shadow for interrupting chrome (dialog / side panel).

## Shapes

Tight shop hardware for controls; slightly softer shells for floating cards.
- **sm** (`0.25rem` / `--ds-radius-1`): Buttons, inputs, nav items, skip link.
- **md** (`0.5rem` / `--ds-radius-2`): Dialogs, banners, form error summary, select popup, floating detail cards.
- **lg** (`0.75rem` / `--ds-radius-3`): Rare larger shells when a card needs more softness.
- **pill** (`9999px`): Badges, status pills, and progress tracks only—not primary buttons.

Borders are 1px hairline (`--ds-border`) or stronger control stroke (`--ds-border-control`) on interactive fields.

## Components

Character: **tactile shop-counter**—clear fills, visible borders, confident primary actions; chrome stays quiet but graspable.

### Buttons
- **Shape:** Gently squared (`0.25rem`); min height `1.75rem`; inline padding `0.75rem`; label typography.
- **Primary:** Harbor Steel fill, white label, matching border; hover darkens to accent-hover.
- **Default:** Canvas fill, ink text, control border; hover uses bg-hover.
- **Ghost:** Transparent, no border; hover bg-hover.
- **Danger:** Danger-fill with on-danger text.
- **Focus:** 2px solid focus color, 2px offset. Respect `prefers-reduced-motion` and `forced-colors`.

### Badges
- **Style:** Pill radius, meta type, panel background by default; accent / success / warning / danger tones via `data-tone`.

### Cards / Containers
- **Corner Style:** md on dialogs, banners, and floating detail cards; panels may rely on background shift when flush.
- **Background:** bg-panel or bg-raised.
- **Shadow Strategy:** Counter Lift Rule; floating detail cards use Tray (or Counter if modal-weight).
- **Border:** 1px `--ds-border` on banners, dialogs, menus, detail cards.
- **Internal Padding:** typically `--ds-space-3`–`--ds-space-4`.
- **Status pills:** compact meta chips in a header row for live counts (orders open, stock alerts, etc.)—Harbor Steel / semantic tones only, never yellow brand fill.

### Inputs / Fields
- **Style:** Canvas fill, control border, sm radius, body type, control height.
- **Focus:** Same 2px focus ring as buttons.
- **Error:** Meta type in danger; form summary uses danger-bg + danger-border + md radius.
- **Password / OTP:** Inline kit patterns with accent-text toggle and fixed cell width.

### Navigation
- **Hybrid shell:** each nav item shows an icon and a text label (not icon-rail-only). Collapsed/rail-only is a responsive fallback, not the default desktop pattern.
- Sidebar width `15rem`; items use target-min height, sm radius, no underline.
- Current page: accent-tint background + accent-text (Harbor Steel tint—not a white disc with a foreign accent).
- Skip link: raised background, accent-text, slides in on focus.
- Optional command/search affordance in the top bar may show a keyboard hint (e.g. `K`) without copying third-party branding.

### Tables / Overlays
- Sticky header on panel background; numeric ends use tabular nums.
- Dialogs / side panels / menus: raised bg, border, md radius, shadow-1 or shadow-2; scrim behind dialogs.

## Do's and Don'ts

### Do:
- **Do** consume `@stallforge/design-tokens` (`--ds-*`) for admin and storefront; keep kit class prefixes `ds-`.
- **Do** design light and dark together to the same finish bar (matte panels, clear lift, compact status density).
- **Do** keep storefront on `[data-surface="storefront"]` warm paper and Georgia display.
- **Do** use Harbor Steel for primary actions and focus, not as a page wash.
- **Do** use hybrid nav (icon + label) and floating detail cards when inspecting one entity over a workspace.
- **Do** honor reduced motion and forced-colors branches already in the kit.
- **Do** treat `.impeccable/references/ops-dashboard-dark-craft.png` as craft mood only (depth, density, hybrid energy).

### Don't:
- **Don't** unify admin cool neutrals with storefront warm paper without an explicit redesign.
- **Don't** introduce yellow/amber (or a second accent family) as primary action color; no purple/neon SaaS gradients.
- **Don't** ship icon-rail-only as the default desktop admin shell.
- **Don't** pill-shape primary buttons or inflate control radii past the token scale.
- **Don't** invent display serif in admin or drop system sans for a trendy UI font without a brand decision.
- **Don't** treat the provisional Stallforge name as locked consumer branding in marketing chrome.
- **Don't** copy logistics/map product patterns from craft references into StallForge IA.
