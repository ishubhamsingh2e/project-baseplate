import * as React from "react";
import { DocsApiTable, type DocsApiRow } from "../components/docs-api-table";

const CARTESIAN_PROPS: DocsApiRow[] = [
  {
    prop: "data",
    type: "TData[]",
    defaultVal: "required",
    description:
      "Typed array of records rendered along the X-axis and series keys.",
  },
  {
    prop: "xKey",
    type: "keyof TData & string",
    defaultVal: "required",
    description:
      "Property name in each record used for category X-axis labels.",
  },
  {
    prop: "series",
    type: "ChartSeriesItem[]",
    defaultVal: "required",
    description:
      "Series definitions ({ key, label?, color?, dashed?, showArea? }).",
  },
  {
    prop: "config",
    type: "ChartConfig",
    defaultVal: "—",
    description:
      "Optional Shadcn-compatible color & label map supporting light/dark theme tokens.",
  },
  {
    prop: "height",
    type: "number",
    defaultVal: "280",
    description: "Chart canvas height in pixels inside ChartShell.",
  },
  {
    prop: "smooth / stacked / horizontal",
    type: "boolean",
    defaultVal: "true / false / false",
    description:
      "Variant toggles supported on LineChart, AreaChart, and BarChart respectively.",
  },
  {
    prop: "valueFormatter / yAxisFormatter",
    type: "formatter callbacks",
    defaultVal: "—",
    description:
      "Formats tooltip values and Y-axis tick labels (e.g., currency or percentages).",
  },
  {
    prop: "loading / isError / onRetry",
    type: "boolean / boolean / () => void",
    defaultVal: "false",
    description:
      "Lifecycle states handled automatically by ChartShell with skeleton and retry CTA.",
  },
  {
    prop: "optionOverrides",
    type: "EChartsOption",
    defaultVal: "—",
    description:
      "Deep-merged ECharts option escape hatch applied on top of sensible defaults.",
  },
];

const SPECIALIZED_CHARTS: DocsApiRow[] = [
  {
    prop: "DonutChart / PieChart",
    type: "nameKey, valueKey, heroValue?, heroLabel?",
    defaultVal: 'innerRadius: "62%"',
    description:
      "Ring or pie breakdown with padAngle, card-matched slice borders, and optional centered KPI hero text.",
  },
  {
    prop: "ComposedChart",
    type: 'series: { key, type: "bar" | "line", yAxisIndex? }[]',
    defaultVal: "single Y-axis",
    description:
      "Combines bars and lines with automatic dual Y-axis support via yAxisIndex: 1.",
  },
  {
    prop: "ScatterChart",
    type: "xKey, yKey, sizeKey?, groupKey?",
    defaultVal: "symbolSize: 10",
    description:
      "Numeric X/Y correlation plot with optional bubble sizing and multi-group legend.",
  },
  {
    prop: "RadarChart",
    type: "indicators: { name, max }[], series",
    defaultVal: "area opacity: 0.16",
    description:
      "Multi-axis spider/radar comparison chart with themed grid lines.",
  },
  {
    prop: "GaugeChart",
    type: "value, min?, max?, unit?, label?",
    defaultVal: "0–100%",
    description:
      "Rounded utilization/SLA progress gauge with animated numeric readout.",
  },
  {
    prop: "WaterfallChart",
    type: "data: WaterfallStep[], horizontal?",
    defaultVal: "vertical",
    description:
      "Contribution & variance-bridge waterfall with running totals and semantic +/- colors.",
  },
  {
    prop: "VarianceChart",
    type: 'actualKey, planKey, mode?: "variance" | "integrated"',
    defaultVal: '"variance"',
    description:
      "IBCS diverging +/- variance bars or integrated base + gap bars.",
  },
  {
    prop: "LollipopChart",
    type: "xKey, valueKey, horizontal?, dotSize?",
    defaultVal: "dotSize: 10",
    description:
      "Minimalist stem + dot comparison chart for ranking or time series.",
  },
  {
    prop: "DumbbellChart",
    type: "startKey, endKey, horizontal?",
    defaultVal: "horizontal: true",
    description:
      "Two-series gap dot plot comparing Plan vs. Actual or Prior vs. Current.",
  },
  {
    prop: "BulletChart",
    type: "actualKey, targetKey, maxKey?",
    defaultVal: "horizontal",
    description:
      "Compact KPI target bar with capacity band and vertical target marker.",
  },
  {
    prop: "SmallMultiples",
    type: 'panels, variant?: "line" | "area" | "bar", syncYAxis?',
    defaultVal: "3 cols, synced Y",
    description:
      "Responsive multi-panel grid sharing a synchronized Y-axis scale across segments.",
  },
  {
    prop: "Sparkline",
    type: "data: number[], color?, width?, height?",
    defaultVal: "80 × 22px",
    description:
      "Lightweight inline SVG micro-trendline for KPI cards and table cells.",
  },
  {
    prop: "EChart / LazyEChart",
    type: "option: EChartsOption, onPointClick?",
    defaultVal: "tree-shaken core",
    description:
      "Low-level lazy-loaded canvas wrapper for custom ECharts configurations.",
  },
];

const THEME_HOOK_ROWS: DocsApiRow[] = [
  {
    prop: "useChartTheme()",
    type: "() => ChartThemeTokens",
    defaultVal: "live .dark sync",
    description:
      "Subscribes via useSyncExternalStore to .dark class mutations and prefers-reduced-motion, resolving CSS oklch() tokens to Canvas-safe colors.",
  },
  {
    prop: "palette",
    type: "string[]",
    defaultVal: "--chart-1..5",
    description:
      "Resolved 5-color series palette automatically assigned to chart series.",
  },
  {
    prop: "reducedMotion",
    type: "boolean",
    defaultVal: "media query",
    description:
      "Disables ECharts entry/update animations when prefers-reduced-motion: reduce is active.",
  },
];

export const ChartsApiReference = React.memo(function ChartsApiReference() {
  return (
    <>
      <DocsApiTable
        title="Cartesian Chart Props (LineChart, AreaChart, BarChart)"
        subtitle="Shared declarative props exported from @/components/engine/charts."
        propHeading="Component / Prop"
        rows={CARTESIAN_PROPS}
      />
      <DocsApiTable
        title="Specialized & Low-Level Charts"
        subtitle="Additional chart components and escape hatches in the Tier 2 charts toolkit."
        propHeading="Component / Prop"
        rows={SPECIALIZED_CHARTS}
      />
      <DocsApiTable
        title="useChartTheme() & Theme Tokens"
        subtitle="Reactive light/dark mode CSS token resolver and reduced-motion helper."
        propHeading="Component / Prop"
        rows={THEME_HOOK_ROWS}
      />
    </>
  );
});
