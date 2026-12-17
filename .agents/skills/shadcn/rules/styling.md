# shadcn/ui Styling Rules

## 1. Semantic Color Tokens Only
Never use hardcoded arbitrary colors. All color classes must map to CSS theme tokens:
- ✅ `bg-background`, `bg-card`, `bg-muted`, `bg-popover`, `bg-primary`, `bg-secondary`, `bg-destructive`
- ✅ `text-foreground`, `text-muted-foreground`, `text-primary-foreground`
- ✅ `border-border`, `ring-ring`
- ❌ `bg-blue-600`, `text-gray-500`, `border-[#e5e7eb]`

## 2. className For Layout, Not Structural Surgery
- Use `className` on shadcn components to position them in the parent layout (`mt-4`, `w-full`, `max-w-xl`, `grid-cols-2`).
- Do not attempt to override internal primitive alignments, internal svg sizing, or trigger logic using aggressive selector hacking or `!important`.

## 3. Modern Utility Shorthands
- Prefer `size-*` over paired `w-* h-*` (e.g. `size-4` instead of `w-4 h-4`).
- Use `truncate` or `line-clamp-2` for text overflow management.
- Prefer `gap-*` in flex/grid containers over legacy `space-x-*` / `space-y-*`.

## 4. Dark Mode Architecture
- Rely on theme-level `.dark` token inversions configured in `src/styles.css`.
- Avoid manually appending `dark:bg-zinc-900 dark:text-zinc-100` everywhere when `bg-card` and `text-card-foreground` already handle this automatically.
