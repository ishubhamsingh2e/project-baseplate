---
name: frontend-design
description: >-
  Creates distinctive, production-grade frontend user interfaces with high visual
  craft. Prevents generic "AI slop" patterns by enforcing intentional aesthetic
  commitment, refined typography scales, bespoke color palettes, and deliberate
  spatial composition. Use when designing or coding UI components, pages, or layouts.
---

# frontend-design — Anti-Slop Frontend Craft

`frontend-design` elevates web interfaces from generic, AI-generated cookie-cutter templates to thoughtful, distinctive, production-ready frontend implementations. It enforces deliberate design engineering before writing frontend code.

---

## The Anti-Slop Mandate

AI models often default to a statistical average of the internet:
- ❌ Cliché purple-to-indigo gradients on soft white cards.
- ❌ Identical 3-column feature cards with centered rounded icons.
- ❌ Predictable system font soup without typographic hierarchy.
- ❌ Floating ungrounded shadows with low-contrast gray text.
- ❌ Gratuitous animations that add lag without communicating system state.

`frontend-design` bans these defaults in favor of intentional craft, domain-appropriate density, and high visual hierarchy.

---

## Core Pillars of Distinctive Frontend Craft

### 1. Aesthetic Thesis & Identity
Before creating a component or screen, declare a concrete aesthetic direction tailored to the business domain:
- **Enterprise Utilitarian**: High data density, crisp borders, compact padding, muted slate surfaces, monospace financial figures, clear status pills.
- **Modern Editorial**: Generous whitespace, asymmetric layouts, bold typographic contrast, subtle tinted backgrounds.
- **Technical Precision**: Geometric layout grids, hairline dividers, mono tags, structural headers, high-contrast indicators.

### 2. Typographic Craft
- **Distinct Pairing**: Pair a crisp, legible body font with an authoritative heading face.
- **Tabular Numerals**: Enforce `font-variant-numeric: tabular-nums` or `tabular-nums` on all currencies, percentages, quantities, and dates so numerical columns scan vertically without horizontal jitter.
- **Strict Scale Hierarchy**: Use deliberate type jumps (e.g. `11px`, `13px`, `15px`, `20px`, `28px`) rather than slight incremental steps.
- **Label Discipline**: Avoid all-caps tracked-out labels everywhere; reserve uppercase strictly for short status tags or acronyms.

### 3. Deliberate Spatial Composition
- **Break Generic Grids**: Use asymmetric layouts, split hero rows, full-bleed header bars, and multi-tier summary rows rather than identical 3-card rows.
- **Concentric Padding**: Ensure outer container padding is strictly larger than inner element spacing.
- **Density Dial**: In ERP and back-office tooling, users prefer high-density interfaces that minimize scrolling. Keep vertical padding compact (`py-1.5` to `py-2.5`) on data tables and form rows.

### 4. Surface & Palette Architecture
- **Semantic Token Usage**: Always build with theme tokens (`bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`).
- **Layered Elevation**: For popovers, dropdowns, and dialogs, combine a hairline border (`border border-border/80`) with a subtle multi-stop box shadow (`shadow-md` or `shadow-lg`) rather than heavy dark shadows.
- **Surface Toning**: In dark mode, ensure backgrounds vary subtly (`zinc-950` root, `zinc-900` card, `zinc-800` hover) rather than pure solid black.

### 5. Interaction & Feedback
- **State Completeness**: Every button, input, tab, and row must have distinct styles for `:hover`, `:active`, `:focus-visible`, and `:disabled`.
- **Skeleton Fidelity**: Loading skeletons should mirror the exact dimensions and layout of the incoming data, preventing layout shifts (CLS).
- **Subtle Feedback**: Button click micro-transitions should be fast ($\le 120$ms) with scale adjustments (e.g., `active:scale-[0.98]`).
