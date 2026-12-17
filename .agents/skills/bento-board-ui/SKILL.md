---
name: bento-board-ui
description: >-
  Designs and implements modular Bento Grid layouts and dashboard card systems for
  executive KPI overviews, analytics boards, and control plane summary screens.
  Enforces multi-span card hierarchy, responsive reflow, and clean visual grouping.
  Use when designing or coding dashboards, overview cards, or metric tiles.
---

# bento-board-ui — Modular Bento Grid Architecture

`bento-board-ui` governs the structure, hierarchy, and styling of modular dashboard card systems. Inspired by Japanese bento boxes, it organizes complex enterprise metrics, charts, and operational controls into an intuitive, asymmetric grid.

---

## Core Layout Grid Rules

1. **Base Coordinate Grid**:
   - Use a responsive 12-column or 4-column CSS grid system (`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6`).
   - Cards occupy proportional column and row spans based strictly on information density and user priority.
2. **Card Hierarchy & Sizing**:
   - **Hero Bento ($2 \times 2$ or $2 \times 1$ Large Span)**: Houses the primary domain object or real-time visualization (e.g. ECharts cash flow graph, active manufacturing batch status, or Cedar security audit stream).
   - **Medium Bento ($2 \times 1$ or $1 \times 2$ Tall Span)**: Houses secondary lists, recent activity feeds, quick-action dispatchers, or mini-funnels.
   - **Compact Bento ($1 \times 1$ Small Tile)**: Houses single KPI values (e.g. Total Receivables, Open Work Orders, Pending Approvals) with a trend indicator ($\pm\%$) and sparkline.
3. **Card Anatomy**:
   - **Header**: Compact title (`text-sm font-medium text-muted-foreground`), optional status badge, and optional action menu button (`lucide-react` `MoreHorizontal`).
   - **Body**: The core metric (`text-2xl font-bold tracking-tight tabular-nums`) or embedded chart.
   - **Footer / Context**: Trend delta (`+12.4% vs last month`) or secondary timestamp (`Updated 2m ago`).

---

## Technical Implementation Patterns (Tailwind CSS + React 19)

### 1. The Bento Container
```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 auto-rows-[180px]">
  {/* Bento Cells */}
</div>
```

### 2. Primary KPI Cell ($2 \times 2$)
```tsx
<div className="col-span-1 md:col-span-2 row-span-2 rounded-xl border border-border/80 bg-card p-6 shadow-sm flex flex-col justify-between">
  <div className="flex items-center justify-between">
    <div>
      <h3 className="text-base font-semibold text-foreground">Revenue & Expenses Trend</h3>
      <p className="text-sm text-muted-foreground">Consolidated General Ledger data (YTD)</p>
    </div>
    <Badge variant="outline">Live</Badge>
  </div>
  <div className="my-4 h-full min-h-[220px]">
    {/* ECharts or SVG visualization */}
  </div>
  <div className="flex items-center justify-between pt-2 border-t border-border/50 text-xs text-muted-foreground">
    <span>Audited via ISO SHA-256 Chain</span>
    <span className="font-mono tabular-nums">Port 443 Enterprise</span>
  </div>
</div>
```

### 3. Compact Metric Tile ($1 \times 1$)
```tsx
<div className="col-span-1 row-span-1 rounded-xl border border-border/80 bg-card p-5 shadow-sm flex flex-col justify-between">
  <div className="flex items-center justify-between text-muted-foreground">
    <span className="text-sm font-medium">Pending Invoices</span>
    <Receipt className="h-4 w-4" />
  </div>
  <div>
    <div className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
      $142,850.00
    </div>
    <div className="flex items-center gap-1.5 mt-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
      <TrendingUp className="h-3.5 w-3.5" />
      <span>+4.2% from last cycle</span>
    </div>
  </div>
</div>
```

---

## Responsive & Ergonomic Constraints

- **Mobile Viewport (< 768px)**: Collapse all spans to `col-span-1 row-span-auto`, linearizing the dashboard in strict priority order (Hero first, followed by KPI tiles, followed by activity streams).
- **Surface Elevation**: Maintain consistent card backgrounds (`bg-card`), 1px subtle borders (`border-border/80`), and concentric internal padding (`p-4` to `p-6`).
- **Data Scanning**: Never wrap monetary or numeric values across lines; use truncation with tooltip if the number exceeds card width.
