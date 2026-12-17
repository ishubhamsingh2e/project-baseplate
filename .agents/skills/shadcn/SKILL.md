---
name: shadcn
description: >-
  Manages shadcn components and projects — adding, searching, inspecting, styling,
  and composing UI, including forms, dialogs, tables, and dashboards. Provides
  project-specific context (components.json, Tailwind v4, Base UI / Radix), component
  docs, and best-practice composition patterns. Use whenever adding, modifying,
  or designing UI with shadcn/ui or when a components.json exists.
---

# shadcn/ui — Component Architecture & Composition

A modular framework for building production UI, design systems, and application interfaces. Components are added as source code to the project rather than locked inside an opaque NPM dependency, allowing complete ownership, styling, and structural adaptation.

> **CRITICAL CLI RUNNER RULE:** Always run shadcn CLI commands using the project's native runner:
> - In this project (Bun): `bunx shadcn <command>` (or `cd frontend && bunx shadcn <command>`)
> - In PNPM: `pnpm dlx shadcn@latest <command>`
> - In NPM: `npx shadcn@latest <command>`

---

## 1. Project Context & Detection

Before adding or modifying components, inspect the project's configuration in `components.json`:

```json
{
  "style": "base-mira",
  "tailwind": {
    "css": "src/styles.css",
    "baseColor": "mist",
    "cssVariables": true
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui"
  }
}
```

### Key Configuration Points:
1. **Primitive Engine**: Check whether the project uses `@base-ui/react` (as in `base-mira`) or `@radix-ui/react-*`. Never mix primitive paradigms arbitrarily.
2. **Tailwind Version**: Respect Tailwind CSS v4 (`@import "tailwindcss";` and `@theme inline` variables in `src/styles.css`). Never create legacy `tailwind.config.js` files if the project runs on Tailwind v4.
3. **Icons**: Use `lucide-react` with standard stroke widths (`stroke-[1.8]` to `stroke-[2]`) and `size-*` utility classes.
4. **Utility Helper**: Import `cn` from `@/lib/utils` for conditional class joining and tailwind-merge deduping.

---

## 2. Core Operational Principles

1. **Check Installed Components First**: Before writing or installing anything, check `frontend/src/components/ui/` to see what already exists. Never reinstall or overwrite existing customized components without explicit confirmation.
2. **Search Before Writing**: Use `bunx shadcn search <term>` to inspect registry primitives or blocks before hand-rolling custom primitives.
3. **Compose, Don't Reinvent**: 
   - A Settings Screen = `Tabs` + `Card` + `Input` + `Button` + `Switch`.
   - A Data Board = `Sidebar` + `Table` + `DropdownMenu` + `Badge`.
   - Avoid creating massive monolithic UI files; break UI into composed atoms.
4. **Use Built-In Variants First**: Leverage configured `variant` and `size` props (`variant="outline"`, `variant="ghost"`, `size="sm"`) rather than bolting custom utility overrides onto base buttons and inputs.
5. **Strictly Semantic Tokens**: Always use semantic design tokens:
   - `bg-background`, `bg-card`, `bg-popover`, `bg-muted`, `bg-primary`, `bg-secondary`
   - `text-foreground`, `text-muted-foreground`, `text-primary-foreground`
   - `border-border`, `ring-ring`
   - **Banned**: Hardcoded arbitrary color classes like `bg-blue-500`, `text-gray-700`, `border-[#e2e8f0]`.

---

## 3. Workflow for Adding & Using Components

### Step 1: Check Local Availability
List existing UI components:
```bash
ls frontend/src/components/ui
```

### Step 2: Add Component via CLI
If a primitive is missing, add it using the project's runner:
```bash
cd frontend && bunx shadcn add <component-name>
```
*Common primitives:* `button`, `input`, `dialog`, `dropdown-menu`, `popover`, `tabs`, `table`, `card`, `badge`, `avatar`, `sheet`, `tooltip`, `select`, `checkbox`, `switch`, `separator`, `scroll-area`.

### Step 3: Inspect & Integrate
Review the generated file in `frontend/src/components/ui/<component>.tsx`. Verify:
- Aliases match `@/lib/utils`.
- Base primitives match `@base-ui/react` or Radix.
- Types and exports are cleanly exposed.

---

## 4. Critical Styling & Composition Rules

### Layout vs. Structural Styling
- Pass `className` to shadcn components **strictly for layout and placement** (e.g., `w-full`, `max-w-md`, `mt-4`, `flex-1`).
- **Never** override internal component padding, core flex containers, or primitive behaviors using blunt `!important` or hacky selectors.

### Form Validation Standard
When building forms with shadcn inputs:
- Use `react-hook-form` paired with `@hookform/resolvers/zod`.
- Declare strict schemas with `zod`:
```tsx
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"

const formSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
})
```

### Dark Mode & CSS Variable Consistency
All colors must resolve through the CSS variable theme defined in `src/styles.css`. Components must transition seamlessly between light and dark themes without needing ad-hoc `dark:bg-[#1a1a1a]` overrides on every node.

---

## 5. CLI Command Reference

| Command | Purpose |
|---|---|
| `bunx shadcn add <component>` | Adds a component primitive to `components/ui` |
| `bunx shadcn add <component> --overwrite` | Re-fetches and replaces an existing component |
| `bunx shadcn add <component> --dry-run` | Shows files that would be created without writing |
| `bunx shadcn diff` | Checks for upstream updates to installed components |
| `bunx shadcn search <query>` | Searches the registry for primitives or blocks |
| `bunx shadcn info` | Outputs project configuration and installed items |
