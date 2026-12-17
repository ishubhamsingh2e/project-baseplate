---
name: design-motion-principles
description: >-
  Builds and audits purposeful UI motion and transitions using established motion
  design frameworks (balancing Emil Kowalski's restraint, Jakub Krehel's polish,
  and modern CSS capabilities). Operates in Create and Audit modes with strict
  respect for prefers-reduced-motion. Use when coding or auditing UI animations.
---

# design-motion-principles — Motion & Interaction Design System

`design-motion-principles` (derived from Kyle Zantos' motion framework) bridges the gap between static design and interactive life. It ensures every transition and animation serves a clear cognitive purpose while maintaining performance and accessibility.

---

## The Two Operating Modes

### Mode 1: Create Mode (Authoring Motion)
When implementing new components, apply purposeful motion rules:
- **Button Micro-Interactions**: Subtle scale down on active press (`active:scale-[0.98] transition-transform duration-100 ease-out`).
- **Modal & Dialog Entrances**: Gentle upward translate ($8\text{px}$) paired with opacity fade:
  ```css
  @keyframes modal-enter {
    from { opacity: 0; transform: translateY(8px) scale(0.99); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  ```
- **Accordions & Disclosures**: Use CSS Grid height transition tricks (`grid-template-rows: 0fr` to `1fr`) for butter-smooth animation without JavaScript height measurements.
- **Spring Curves**: Prefer critically damped springs (no bouncy overshoot in enterprise apps):
  $$\text{stiffness: } 300, \quad \text{damping: } 30, \quad \text{mass: } 0.8$$

### Mode 2: Audit Mode (Catching Motion Defects)
Audit existing code for:
- ❌ **Generic "AI-Slop" Bounce**: Over-exaggerated rubber-band or bouncy spring effects that make buttons or dialogs wobble.
- ❌ **Excessive Duration**: Any UI feedback transition taking longer than $350\text{ms}$.
- ❌ **Spinners for Instant Actions**: Displaying loading spinners for operations completing under $150\text{ms}$ (causes an annoying visual flash).
- ❌ **Missing Reduced Motion**: Forgetting `motion-reduce:transition-none` or `prefers-reduced-motion: reduce`.

---

## Timing Budget Hierarchy

| Interaction Type | Target Duration | Easing Curve | Use Case |
|:---|:---:|:---|:---|
| **Micro-Press / Hover** | $100\text{ms} - 140\text{ms}$ | `ease-out` | Buttons, switches, check inputs |
| **Dropdown / Menu Pop** | $150\text{ms} - 200\text{ms}$ | `cubic-bezier(0.16, 1, 0.3, 1)` | Select menus, popovers, tooltip reveal |
| **Drawer / Slide-Over** | $250\text{ms} - 320\text{ms}$ | `cubic-bezier(0.32, 0.72, 0, 1)` | Side sheets, navigation drawers |
| **Modal Dialog** | $200\text{ms} - 280\text{ms}$ | `cubic-bezier(0.16, 1, 0.3, 1)` | Confirmations, creation wizards |

---

## Accessibility Mandate: Reduced Motion

Every animated element must include reduced-motion fallbacks:

```tsx
// Tailwind example
<div className="transition-all duration-200 ease-out motion-reduce:transition-none motion-reduce:transform-none">
  {children}
</div>
```
