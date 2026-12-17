---
name: find-animation-opportunities
description: >-
  Pinpoints high-value micro-interactions and transitions in user interfaces with
  disciplined restraint. Evaluates candidate motions through Emil Kowalski's
  strict four-question gate (Frequency, Purpose, Speed, Function) to prevent
  sluggish, over-animated UIs. Use when the user asks what could be animated or
  how to make an interface feel more polished.
---

# find-animation-opportunities — Emil Kowalski's Restrained Motion

`find-animation-opportunities` audits interfaces to find moments where subtle motion genuinely clarifies state, preserves spatial context, or provides tactile feedback. It operates as a **strict filter**, rejecting gratuitous animations to protect productivity and responsiveness.

---

## Core Philosophy: The Best Animation is Often None

In enterprise software, animations that delay user actions are worse than static layouts. Motion must justify its existence by answering: **"Does this make the interface faster to understand or more confident to operate?"**

---

## The Four-Question Gate (Every Motion Must Pass All Four)

1. **Frequency**:
   - Actions performed repeatedly (e.g. table navigation, frequent button clicks, command palette toggles, text input) **must never animate with slow transitions**.
   - Only occasional, milestone, or context-shifting actions (e.g. expanding an accordion row, opening a drawer, posting an invoice, submitting an approval) qualify.
2. **Purpose**:
   - Motion must serve a functional purpose:
     - **Spatial Continuity**: Showing where a newly expanded row came from.
     - **State Feedback**: Communicating that a background task started or completed.
     - **Preventing Jarring Layout Jumps**: Smooth height transitions when content dynamically appears or disappears.
   - *"It looks cool"* is an automatic disqualifier.
3. **Speed & Duration Budget**:
   - Micro-feedback (button active states, toggle switches): **$100\text{ms} - 150\text{ms}$**.
   - Structural transitions (accordions, dropdown menus, tabs): **$180\text{ms} - 250\text{ms}$**.
   - Major overlays (modal dialogs, slide-over panels): **$250\text{ms} - 350\text{ms}$** maximum.
4. **Function**:
   - The user must never be blocked from clicking or typing while an animation is playing. Interactions must remain immediately responsive.

---

## Output Limit: Maximum 7 High-Conviction Opportunities

When running this audit, select only the top candidates (up to 7 items) and specify exact parameters:

```markdown
### Animation Opportunity: [Component Name]
- **Element**: `src/components/ExpandableRow.tsx#L42`
- **Trigger**: User clicks "View Line Items" on an invoice row.
- **Current Behavior**: Row abruptly snaps open, causing content below to jump down.
- **Proposed Motion**: Smooth height transition with slight opacity fade-in.
- **Why It Matters**: Prevents jarring visual jump and preserves spatial context.
- **Technical Specification**:
  - Property: `grid-template-rows: 0fr -> 1fr`, `opacity: 0 -> 1`
  - Duration: `200ms`
  - Easing: `cubic-bezier(0.16, 1, 0.3, 1)` (snappy ease-out)
  - Accessibility: `motion-reduce:transition-none`
```
