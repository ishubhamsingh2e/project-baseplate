---
name: dimensional-drawing
description: >-
  Generates Apple-style technical dimensional drawing sheets and layout blueprints
  for UI components. Details paddings, gaps, radii, layer depths, and token
  formulas in calm, monochrome architectural specification sheets. Use when
  documenting component geometries, layout variables, or design system tokens.
---

# dimensional-drawing — Apple-Style UI Technical Blueprints

`dimensional-drawing` converts complex UI components (cards, dialogs, filter bars, table headers) into monochrome, high-precision technical specification sheets reminiscent of Apple's hardware accessory dimension drawings.

---

## Blueprint Philosophy

1. **Architecture Over Content**: Strip out placeholder text and volatile copy. The drawing must remain mathematically valid regardless of language or data changes.
2. **Strictly Monochrome**: Use black, white, neutral grays, varying stroke weights, dashed reference lines, and hatching. Never rely on decorative colors.
3. **Symbolic Formulas Over Raw Numbers**: Express dimensions through variable tokens and relationships (e.g., $W_{\text{card}} = W_{\text{viewport}} - 2 \cdot P_1$, $R_2 = R_1 - \text{Padding}$).
4. **Structural Sizing Labels**:
   - `HUG`: Sized strictly by internal content.
   - `FILL`: Expands to fill available parent container width.
   - `FLEX`: Participates in flexbox space distribution.
   - `[TBD]`: Explicitly marks unknown or dynamic measurements.

---

## Specification Drawing Structure

Each generated blueprint contains five structured sections:

### 1. Header Block & Metadata
- **Identifier**: `UI-COMP-TABLE-ROW-004`
- **Revision**: `1.2`
- **Subsystem**: `Kumasoft Design System (Data Grid)`
- **Status**: `Approved / Active`
- **Scale**: `1:1 Pixel Specification`
- **Date**: `2026-11-02`

### 2. Plan View (Dimensioned Layout)
A schematic showing component boundaries, measurement callout lines with extension ticks, and token labels:
- $P_X, P_Y$: Horizontal and vertical padding.
- $G_1, G_2$: Inter-element gaps.
- $H_1, W_1$: Total element heights and widths.
- $R_1, R_2$: Corner border radii.

### 3. Exploded Layer Diagram (Z-Index & Elevation)
Breaks down compound components into stacked planes:
- Layer 0 (Base Container / Card Surface)
- Layer 1 (Dividers, Borders, Internal Hairlines)
- Layer 2 (Content Elements: Typography, Lucide Icons, Status Badges)
- Layer 3 (Overlay Trigger / Focus-Visible Ring: $2\text{px}$ offset, $2\text{px}$ ring)

### 4. Detail Breakouts (Detail Circles)
Zoomed callouts for intricate corner details:
- Concentric corner curve continuity ($R_{\text{inner}} = R_{\text{outer}} - P$).
- Optical vertical alignment between icon center and font baseline.

### 5. Variable Reference & Token Table

```markdown
| Symbol | Value / Formula | CSS / Tailwind Token | Description |
|:---:|:---|:---|:---|
| $P_1$ | `16px` | `p-4` (`var(--spacing-4)`) | Card horizontal & vertical internal padding |
| $G_1$ | `12px` | `gap-3` (`var(--spacing-3)`) | Gap between metric value and sparkline |
| $R_1$ | `12px` | `rounded-xl` (`var(--radius)`) | Outer card border radius |
| $R_2$ | $R_1 - P_1$ ($0\text{px}$) | `rounded-none` | Inner element radius when flush with padding |
| $H_1$ | $2 \cdot P_1 + H_{\text{content}}$ | `min-h-[140px]` | Total card minimum height |
```
