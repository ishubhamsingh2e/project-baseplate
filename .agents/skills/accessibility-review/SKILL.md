---
name: accessibility-review
description: >-
  Audits web interfaces, components, and design systems against WCAG 2.1 AA and
  Section 508 standards. Evaluates keyboard navigation, contrast ratios, focus
  traps, screen reader compatibility, and ARIA roles. Use when the user asks to
  audit or verify accessibility (a11y) compliance.
---

# accessibility-review — WCAG 2.1 AA Enterprise Audit

`accessibility-review` ensures that enterprise web interfaces, forms, and data grids comply with **WCAG 2.1 Level AA** standards. In enterprise software (ERP, HR, Finance, Compliance), accessibility is an essential operational and legal requirement.

---

## WCAG 2.1 AA Quick Reference & Checklist

### 1. Perceivable
- **1.1.1 Non-text Content**:
  - All icons (`lucide-react`) used as buttons or links must have `aria-label` or visually hidden text (`<span className="sr-only">`).
  - Decorative icons must use `aria-hidden="true"`.
- **1.3.1 Info and Relationships**:
  - Tables must use semantic `<thead>`, `<tbody>`, `<th>` (with `scope="col"` or `scope="row"`), and `<td>`.
  - Form controls must be explicitly associated with `<label htmlFor="...">`.
  - Grouped controls (e.g., radio sets, checkbox filters) must use `<fieldset>` and `<legend>` or `role="group"` with `aria-labelledby`.
- **1.4.3 Contrast (Minimum)**:
  - Normal text ($< 18$pt or $< 14$pt bold): $\ge 4.5:1$ contrast against background.
  - Large text ($\ge 18$pt or $\ge 14$pt bold): $\ge 3.0:1$ contrast against background.
- **1.4.11 Non-text Contrast**:
  - Form input borders, active toggles, checkboxes, and focus indicators must maintain $\ge 3.0:1$ contrast against adjacent background colors.
- **1.4.12 Text Spacing**:
  - Ensure UI does not clip or overflow when users override line height to $1.5\times$, letter spacing to $0.12\times$, or word spacing to $0.16\times$.

### 2. Operable
- **2.1.1 Keyboard Navigation**:
  - Every action possible with a mouse must be executable via keyboard alone.
  - Custom controls (dropdowns, tabs, datepickers) must implement standard ARIA keyboard design patterns (Arrow keys, Home, End, Escape).
- **2.1.2 No Keyboard Trap**:
  - Modal dialogs and slide-over drawers must trap focus within the container while open and release/restore focus to the triggering element upon closing (press `Escape`).
- **2.4.3 Focus Order**:
  - Tab order must match the natural reading order (left-to-right, top-to-bottom). Avoid positive `tabindex` values.
- **2.4.7 Focus Visible**:
  - Interactive elements must display an unmistakable focus indicator (e.g., `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`).
- **2.5.5 Target Size**:
  - Clickable/tappable elements must measure at least $44 \times 44$ CSS pixels, or provide sufficient spacing to prevent accidental clicks.

### 3. Understandable
- **3.2.1 On Focus & 3.2.2 On Input**:
  - Moving focus or entering data into a field must never cause automatic form submission or unexpected modal launches.
- **3.3.1 Error Identification & 3.3.2 Labels**:
  - Validation errors must be announced to assistive tech using `aria-invalid="true"` and `aria-describedby="error-message-id"`.
  - Error messages must describe the specific failure and actionable resolution.

### 4. Robust
- **4.1.2 Name, Role, Value**:
  - Every custom component must expose a recognized ARIA role (e.g., `role="dialog"`, `role="combobox"`, `role="tab"`) and valid state (`aria-expanded`, `aria-selected`, `aria-checked`).

---

## High-Risk Areas in Enterprise ERP Systems

1. **Complex DataGrids / Tables**:
   - Custom sorting headers must communicate sorted state (`aria-sort="ascending|descending|none"`).
   - Sticky header tables must not obscure focused inputs when scrolling with Tab.
2. **Form Engine & Modals**:
   - In Multi-Tab forms (Zustand + React Hook Form), validation errors hidden on inactive tabs must be signaled with an error badge on the tab title.
   - Confirmation dialogs for destructive actions (e.g. deleting invoices, posting journals) must focus the "Cancel" action by default to prevent accidental confirmations.
3. **Real-time Notifications / Badges**:
   - Live updates (GraphQL subscriptions, toast alerts) must use `aria-live="polite"` or `role="status"` to avoid interrupting screen readers.

---

## Audit Output Structure

```markdown
### Accessibility Findings Summary
- **Compliance Status**: [Pass / Fail / Requires Remediation]
- **Tested Scope**: [Component / Page Name]

| WCAG Criteria | Severity | Element / Path | Issue Description | Required Code Fix |
|:---:|:---:|:---|:---|:---|
| 2.1.1 Keyboard | CRITICAL | `src/components/DataGrid.tsx#L88` | Row actions inaccessible via Tab | Add `tabIndex={0}` and `onKeyDown` handlers |
| 1.4.3 Contrast | HIGH | `src/modules/billing/InvoiceBadge.tsx#L14` | Status badge text contrast is 2.8:1 | Update badge class to `text-amber-900 bg-amber-100` |
| 4.1.2 Name/Role | MEDIUM | `src/components/Dropdown.tsx#L32` | Trigger button missing `aria-expanded` | Bind `aria-expanded={isOpen}` |
```
