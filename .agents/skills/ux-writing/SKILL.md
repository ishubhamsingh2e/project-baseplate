---
name: ux-writing
description: >-
  Drafts, reviews, and refines user interface copy, including button microcopy,
  form labels, validation errors, empty states, confirmation dialogs, and tooltips.
  Enforces clarity, conciseness, and human-centered guidance. Use when writing or
  auditing UI text, error messages, modal dialogues, or form labels.
---

# ux-writing — Enterprise Interface Copy & Content Design

`ux-writing` ensures every piece of text across the user interface informs, reassures, and guides users without friction. In enterprise ERP systems, precise language prevents costly operational mistakes and reduces user cognitive fatigue.

---

## The Five Writing Principles

1. **Clear Over Clever**: Prioritize unambiguous clarity over witty or playful idioms. In an accounting or inventory system, precision is empathy.
2. **Concise Over Comprehensive**: Cut unnecessary filler words. State the core message in as few words as possible.
3. **Helpful Over Promotional**: Guide the user toward task completion; never market to an active user inside their operational tool.
4. **Action-Oriented (Frontload the Verb)**: Start buttons and instructional titles with strong imperative verbs describing the exact outcome.
5. **Human & Non-Blaming**: Frame errors as system conditions to be resolved rather than blaming the operator.

---

## Enterprise UI Copy Categories

### 1. Button & CTA Microcopy
- **Rule**: Start with a specific verb describing the tangible outcome.
- ❌ *"Submit"* $\longrightarrow$ ✅ *"Post Journal Entry"*
- ❌ *"Save"* $\longrightarrow$ ✅ *"Save Purchase Order"*
- ❌ *"OK"* $\longrightarrow$ ✅ *"Confirm Settlement"*
- ❌ *"Cancel"* vs *"Delete"* $\longrightarrow$ In destructive dialogs, the primary action button must explicitly state the consequence: *"Permanently Delete Batch"*.

### 2. Error Messages
Every error message must answer three questions:
1. **What happened?** (Plain language, no raw SQL/GraphQL error stack traces).
2. **Why did it happen?** (Brief contextual cause).
3. **How to fix it?** (Direct actionable step).

```text
❌ Error: 0x8004100E Cedar ABAC Scope Violation on ModAcct.
✅ You do not have permission to post entries to Fiscal Year 2025. Contact your financial controller to request ledger write access.
```

```text
❌ Invalid quantity entered.
✅ Quantity must be a positive integer greater than zero. Enter a valid count for SKU-904.
```

### 3. Empty States
An empty state must never leave the user staring at a blank void. It must:
- State what belongs here: *"No Purchase Orders found"*.
- Explain why it is empty: *"No orders have been drafted or submitted for this vendor"*.
- Provide an immediate action: Primary button: *"+ Create Purchase Order"*.

### 4. Confirmation Modals (Destructive & Irreversible Actions)
- **Title**: Clearly name the destructive action (e.g. *"Void Tax Invoice #INV-2026-089?"*).
- **Body**: Explicitly state the business consequence and whether it can be undone:
  *"Voiding this invoice will reverse corresponding General Ledger entries and cancel pending payments. This action cannot be undone."*
- **Buttons**:
  - Cancel: *"Keep Invoice"* (Default focus to prevent accidental enter-key confirmation).
  - Destructive: *"Void Invoice"* (Destructive variant: `bg-destructive text-destructive-foreground`).

### 5. Tooltips & Helper Text
- **Form Labels**: Concise nouns (e.g., *"Tax Identification Number"*).
- **Helper Text**: Placed below the input with the expected format: *"Enter 9-digit EIN without dashes (e.g. 123456789)"*.
- **Tooltips**: Explain complex regulatory or domain mechanics without cluttering the main screen.

---

## Terminology Consistency Table

| Concept | Use This | Avoid | Rationale |
|:---|:---|:---|:---|
| Removal of record | **Archive** or **Delete** | Kill, Drop, Purge | "Archive" for soft-delete; "Delete" for permanent |
| Saving unsubmitted data | **Save Draft** | Temp Save, Stash | Standard enterprise document convention |
| Applying changes | **Save Changes** | Update, Apply | Unambiguous user intent |
| Multi-step forms | **Step 2 of 4: Billing** | Next, Part 2 | Clear mental progress model |
