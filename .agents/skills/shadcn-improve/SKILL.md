---
name: shadcn-improve
description: >-
  Audits codebases and writes structured, self-contained implementation specs
  and execution plans. Enforces the "Plan is the Product" split-labor methodology
  where high-level reasoning plans before execution. Use when the user asks to
  audit, improve, plan code refactoring, or runs /improve commands.
---

# shadcn/improve — The Plan is the Product

`shadcn-improve` establishes a disciplined, cost-effective two-tier division of labor for software development:
1. **The Advisor (High-Ceiling Model)**: Analyzes architecture, audits the codebase across key vectors, identifies root causes with exact file/line evidence, and writes self-contained implementation blueprints.
2. **The Executor (Sub-Agent / Worker)**: Consumes the discrete markdown plan and executes code changes, runs tests, and verifies correctness in isolation.

---

## Hard Operational Rules

1. **Strictly Read-Only During Planning**: When acting under `shadcn-improve`, never edit source code, modify configuration files, or mutate the git working tree directly.
2. **The Plan is the Deliverable**: The sole output is a modular, self-contained execution specification written to `plans/<NNN>-<short-description>.md`.
3. **Atomic & Self-Contained**: Each plan must be written so that an executor agent with zero prior context can execute it to completion without making architectural assumptions.
4. **Enforce Verification Gates**: Every plan must include the project's exact verification commands (e.g., `npm run dev`, `tsc -b && vite build`, `cargo check --workspace`, `cargo test`).

---

## Workflow & Commands

### 1. `/improve` (Standard Audit)
Performs a comprehensive audit across core categories, outputs a prioritized findings table, and prompts the user to select which items to plan:
- **Correctness & Robustness**: Null safety, unhandled edge cases, race conditions, stale cache state.
- **Performance & Efficiency**: Unnecessary re-renders, N+1 queries, oversized bundles, unmemoized calculations.
- **Security & Data Integrity**: Input validation, Cedar policy scope verification, sanitization, token handling.
- **Architecture & Maintainability**: Layer violations, leaky abstractions, dead code, duplicated logic.
- **Accessibility & UX**: Missing labels, broken keyboard flows, low contrast, ambiguous error states.
- **Developer Experience**: Build errors, type discrepancies, outdated types.

### 2. `/improve quick` (Hotspot Sweep)
Runs a fast pass focused strictly on high-impact hotspots, unhandled errors, and obvious code smells.

### 3. `/improve deep` (Exhaustive Domain Audit)
Conducts an in-depth, file-by-file audit across backend services and frontend components.

### 4. `/improve plan <description>`
Bypasses the full audit and directly creates an execution plan for a specific user-requested feature, refactor, or bug fix.

### 5. `/improve execute <plan-path>`
Dispatches an execution agent with the specified plan in an isolated git worktree or branch.

### 6. `/improve reconcile`
Audits the current status of the `plans/` backlog against the active repository state, archiving completed plans and unblocking dependencies.

---

## Specification Template (`plans/<NNN>-<name>.md`)

Every generated plan must conform to this schema:

```markdown
# Plan <NNN>: <Title>

## Problem Summary
- **Context**: File paths and components involved.
- **Root Cause**: Why the current implementation fails or is suboptimal.
- **Evidence**: `file_path#L<start>-L<end>` with excerpted snippets.

## Architectural Proposal
- Proposed data flow and state changes.
- Invariants that must be preserved.

## Step-by-Step Implementation Sequence
1. Step 1: Specific file to modify, exact functions/types to add or change.
2. Step 2: Intermediate verification check.
3. Step 3: Integration with consuming modules.

## Verification & Acceptance Criteria
- [ ] TypeScript check: `cd frontend && npm run build`
- [ ] Backend check: `cargo check --workspace`
- [ ] Unit tests pass: `cargo test` / `npm test`
- [ ] Manual verification flow: Exact steps to confirm fix in browser.

## Rollback & Risk Assessment
- Potential side-effects on neighboring modules.
```
