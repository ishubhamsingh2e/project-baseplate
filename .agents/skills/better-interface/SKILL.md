---
name: better-interface
description: >-
  Conducts a comprehensive, ranked UI/UX review of screens, components, or user
  flows across six foundational domains: Accessibility, Layout, Writing, Typography,
  Colors, and UI Polish. Use when the user asks to review, polish, critique, or
  improve frontend interfaces, components, or screens.
---

# better-interface — Holistic Interface Review

`better-interface` coordinates an evidence-based, ranked review of screens, dialogs, data tables, and user flows. It systematically evaluates interfaces across six specialized domains to elevate software from functional to world-class.

---

## Core Operational Rules

1. **Evidence Over Taste**: Personal stylistic preferences (e.g., custom border radius, preferred density) are not findings unless they violate accessibility, visual hierarchy, or design system tokens. Cite specific file and line numbers.
2. **Resolve Scope First**: Identify whether the target is a discrete component, a modal dialog, a full page layout, or an end-to-end user flow.
3. **Inspect Edge States**: Always audit across:
   - **Empty States**: No data, zero search results, unconfigured workspace.
   - **Loading States**: Skeletons, spinners, disabled action buttons.
   - **Error States**: Inline field validation, server errors, network retry prompts.
   - **Responsive Breakpoints**: 320px mobile viewport, 200% browser zoom, widescreen data grids.
4. **Execution Order**:
   $$\text{Accessibility} \longrightarrow \text{Layout} \longrightarrow \text{Writing} \longrightarrow \text{Typography} \longrightarrow \text{Colors} \longrightarrow \text{UI Polish}$$
5. **Output Cap**: Consolidate findings to a maximum of 15 high-impact items, grouped by severity.

---

## The Six Review Domains

### 1. Accessibility (`better-accessibility`)
- **Keyboard Traversal**: Every interactive control must be reachable and operable via Tab, Enter, Space, and Arrow keys.
- **Focus Rings**: Never remove `outline: none` without providing an explicit, high-contrast `:focus-visible` ring.
- **Accessible Names**: All icon-only buttons (`lucide-react`) must have an `aria-label` or `sr-only` text.
- **Hit Targets**: Minimum clickable/tappable area must be $\ge 44 \times 44$ CSS pixels.
- **Motion Reduction**: All transitions and animations must honor `@media (prefers-reduced-motion: reduce)`.

### 2. Layout (`better-layout`)
- **Visual Hierarchy**: Primary actions dominate; secondary actions are subdued; destructive actions are clearly partitioned.
- **Concentric Radii**: Maintain geometric harmony where outer border radius equals inner radius plus padding:
  $$R_{\text{outer}} = R_{\text{inner}} + \text{Padding}$$
- **Proximity & Grouping**: Items that relate belong together with tight spacing; distinct sections use generous whitespace.
- **Data Density**: Balance dense business tables with adequate line heights ($\ge 1.35$) and consistent cell padding.

### 3. Writing (`better-writing`)
- **Actionable Microcopy**: CTAs start with imperative verbs describing the direct outcome (e.g., "Post Journal Entry", not "Submit").
- **Clear Error Messages**: Explain what happened, why it occurred, and the exact step to resolve it without technical jargon.
- **Helpful Empty States**: Describe what belongs here and offer a primary action button to create or import the first record.

### 4. Typography (`better-typography`)
- **Tabular Figures**: Always apply `tabular-nums` / `font-variant-numeric: tabular-nums` to financial amounts, inventory quantities, dates, and order numbers to maintain vertical alignment in tables.
- **Hierarchy Scale**: Strictly enforce 4–5 type steps (e.g., `text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl`).
- **Truncation Safety**: Provide tooltips for text with `truncate` or `line-clamp` so truncated information remains readable.

### 5. Colors (`better-colors`)
- **Semantic Tokens**: Only use semantic CSS tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-card`). Never hardcode raw hex values.
- **Contrast Ratios**: Body copy must meet $\ge 4.5:1$; large headers and UI controls must meet $\ge 3:1$.
- **Dark Mode Fidelity**: Ensure borders and dividers maintain subtle contrast without harsh white lines in dark mode.

### 6. UI Polish (`better-ui`)
- **Layered Elevation**: Use multi-stop transparent shadows (`rgba(0,0,0,0.06)`) instead of flat thick borders for elevation.
- **Icon Consistency**: Standardize icon size (`h-4 w-4` or `h-5 w-5`) and stroke width (1.5px–2px) across cards and tables.
- **State Feedback**: Hover, active, focus, and disabled states must provide immediate visual feedback.

---

## Escalation Triggers (Immediate `HIGH` Severity)
- Missing accessible names on primary buttons or icon triggers.
- Missing focus rings on keyboard navigation.
- Unhandled overflow/clipping at 320px viewport width or 200% zoom.
- Interactive status communicated *only* via color without icons or text labels.

---

## Findings Table Format

```markdown
| Severity | Domain | Location | Finding & Impact | Recommended Fix |
|:---:|:---|:---|:---|:---|
| **HIGH** | Accessibility | `src/components/DataTable.tsx#L45` | Filter trigger lacks `aria-label` | Add `aria-label="Filter records"` |
| **MEDIUM** | Typography | `src/modules/accounting/Ledger.tsx#L112` | Monetary columns misaligned | Add `font-mono tabular-nums text-right` |
| **LOW** | UI Polish | `src/components/Card.tsx#L22` | Shadow uses harsh black border | Replace with subtle layered shadow |

**Verdict**: [APPROVE / ACTION REQUIRED]
```
