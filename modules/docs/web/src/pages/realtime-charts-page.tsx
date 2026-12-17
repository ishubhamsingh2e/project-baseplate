import * as React from "react";
import { LineChart, Sparkline, Button, Badge, toast } from "@platform/ui";
import {
  ComponentPreview,
  DocsCallout,
  DocsCodeBlock,
  DocsPageHeader,
  DocsPageLayout,
  DocsPager,
  DocsSection,
  DocsStep,
  DocsSteps,
  type TocItem,
} from "../components/docs-shell";
import { ChartsShowcaseSections } from "./charts-showcase";
import { ChartsBusinessSections } from "./charts-business-showcase";
import { ChartsApiReference } from "./charts-api-reference";
import {
  Pause,
  Play,
  Lightning as Zap,
  WifiHigh as Wifi,
  WifiSlash as WifiOff,
} from "@phosphor-icons/react";

const TOC_ITEMS: TocItem[] = [
  { id: "quick-start", label: "Quick Start" },
  { id: "line-chart", label: "Line Chart" },
  { id: "area-chart", label: "Area Chart" },
  { id: "bar-chart", label: "Bar Chart" },
  { id: "composed-chart", label: "Composed Chart" },
  { id: "donut-chart", label: "Donut & Pie Chart" },
  { id: "gauge-chart", label: "Gauge Chart" },
  { id: "scatter-chart", label: "Portfolio & Scatter" },
  { id: "radar-chart", label: "Radar Chart" },
  { id: "variance-chart", label: "Variance Chart" },
  { id: "waterfall-chart", label: "Waterfall Chart" },
  { id: "lollipop-chart", label: "Lollipop Chart" },
  { id: "dumbbell-chart", label: "Dumbbell Chart" },
  { id: "bullet-chart", label: "Bullet Chart" },
  { id: "small-multiples", label: "Small Multiples Grid" },
  { id: "live-streaming", label: "Live Streaming & Sparklines" },
  { id: "api-reference", label: "API Reference" },
];

const QUICK_START_IMPORTS = `import {
  LineChart,
  BarChart,
  DonutChart,
  type ChartConfig,
} from "@/components/engine/charts";`;

const QUICK_START_DATA = `const revenueConfig: ChartConfig = {
  revenue: { label: "Revenue" },
  expenses: { label: "Operating Cost" },
};

const monthlyData = [
  { month: "Oct", revenue: 49600, expenses: 34100 },
  { month: "Nov", revenue: 58400, expenses: 36900 },
  { month: "Dec", revenue: 64100, expenses: 38500 },
];`;

const QUICK_START_RENDER = `<LineChart
  title="Monthly Revenue"
  data={monthlyData}
  xKey="month"
  config={revenueConfig}
  series={[
    { key: "revenue" },
    { key: "expenses", dashed: true },
  ]}
  yAxisFormatter={(v) => \`$\${Math.round(v / 1000)}k\`}
/>`;

const LIVE_STREAMING_CODE = `const { wsStatus, isPaused, setIsPaused } = useLiveEventStream<
  LiveEventStreamSubscription,
  LiveEventStreamSubscriptionVariables
>({
  subscription: LiveEventStreamDocument,
  onEvent: (ev) => {
    setSeries((prev) => [...prev.slice(1), ev.payload.throughputOps]);
  },
});

<LineChart
  title="Live EventBus Throughput"
  data={series.map((ops, i) => ({ tick: \`T-\${series.length - i - 1}\`, ops }))}
  xKey="tick"
  series={[{ key: "ops", label: "Throughput (ops/s)", showArea: true }]}
  height={240}
/>`;

function LiveStreamingPreview() {
  const [seriesPoints, setSeriesPoints] = React.useState<number[]>([
    142, 168, 154, 192, 210, 204, 238, 255, 241, 278,
  ]);
  const [isPaused, setIsPaused] = React.useState(false);
  const wsStatus: "connected" | "paused" = isPaused ? "paused" : "connected";

  React.useEffect(() => {
    if (isPaused) return;
    const id = window.setInterval(() => {
      const nextVal = Math.round(160 + Math.random() * 140);
      setSeriesPoints((prev) => [...prev.slice(1), nextVal]);
    }, 2500);
    return () => window.clearInterval(id);
  }, [isPaused]);

  const emitPulse = React.useCallback(async () => {
    const nextVal = Math.round(160 + Math.random() * 140);
    setSeriesPoints((prev) => [...prev.slice(1), nextVal]);
    toast.success(`Emitted telemetry pulse (${nextVal} ops/s)`);
  }, []);

  const chartData = React.useMemo(
    () =>
      seriesPoints.map((ops, idx) => ({
        tick: `T-${seriesPoints.length - idx - 1}`,
        ops,
      })),
    [seriesPoints],
  );

  return (
    <ComponentPreview
      code={LIVE_STREAMING_CODE}
      codeTitle="live-streaming.tsx"
      toolbar={
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1 font-mono text-[10px]">
            {wsStatus === "connected" ? (
              <Wifi className="size-3 text-emerald-500" />
            ) : (
              <WifiOff className="size-3 text-muted-foreground" />
            )}
            <span>{wsStatus.toUpperCase()}</span>
          </Badge>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => setIsPaused((p) => !p)}
            className="gap-1 cursor-pointer"
          >
            {isPaused ? (
              <Play className="size-3" />
            ) : (
              <Pause className="size-3" />
            )}
            <span>{isPaused ? "Resume" : "Pause"}</span>
          </Button>
          <Button
            type="button"
            size="xs"
            onClick={() => void emitPulse()}
            className="gap-1 cursor-pointer"
          >
            <Zap className="size-3" />
            <span>Emit Pulse</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4 p-4">
        <div className="flex items-center justify-between rounded-lg border border-border/80 bg-card px-4 py-3">
          <div>
            <span className="text-[11px] font-medium text-muted-foreground">
              Latest EventBus Throughput
            </span>
            <p className="font-mono text-lg font-bold tabular-nums">
              {seriesPoints[seriesPoints.length - 1]} ops/s
            </p>
          </div>
          <Sparkline data={seriesPoints} color="text-primary" />
        </div>

        <LineChart
          title="Live Throughput Stream"
          description="Smoothly interpolates incoming WebSocket or local pulses"
          data={chartData}
          xKey="tick"
          series={[{ key: "ops", label: "Throughput (ops/s)", showArea: true }]}
          height={250}
          showLegend={false}
        />
      </div>
    </ComponentPreview>
  );
}

export function RealtimeChartsDemoPage() {
  return (
    <DocsPageLayout toc={TOC_ITEMS}>
      <DocsPageHeader
        category="Visualization Engine"
        title="Charts & Streaming"
        description="Tree-shaken Apache ECharts component suite with automatic light/dark theme synchronization, reduced-motion-aware animations, sensible Shadcn defaults, and live graphql-ws streaming."
        badges={[
          "echarts/core",
          "useChartTheme",
          "LineChart / BarChart / DonutChart",
          "graphql-ws",
        ]}
      />

      <DocsSection
        id="quick-start"
        title="Quick Start"
        description="Import declarative chart components from the Tier 2 engine—light/dark mode, tooltips, resize observation, and instance disposal are handled automatically."
      >
        <DocsSteps>
          <DocsStep
            step={1}
            title="Import declarative chart components"
            description="All chart wrappers, theme hooks, and ChartConfig types are exported from @/components/engine/charts."
          >
            <DocsCodeBlock
              code={QUICK_START_IMPORTS}
              language="tsx"
              title="imports.tsx"
              lineNumbers={false}
            />
          </DocsStep>
          <DocsStep
            step={2}
            title="Define your dataset and optional ChartConfig"
            description="Pass any typed array of records; ChartConfig maps series keys to labels and theme-aware colors."
          >
            <DocsCodeBlock
              code={QUICK_START_DATA}
              language="tsx"
              title="data.ts"
            />
          </DocsStep>
          <DocsStep
            step={3}
            title="Render with sensible defaults"
            description="Pass optionOverrides?: EChartsOption whenever you need low-level ECharts customization."
          >
            <DocsCodeBlock
              code={QUICK_START_RENDER}
              language="tsx"
              title="dashboard.tsx"
              lineNumbers={false}
            />
          </DocsStep>
        </DocsSteps>
      </DocsSection>

      <ChartsShowcaseSections />

      <ChartsBusinessSections />

      <DocsSection
        id="live-streaming"
        title="Live Streaming & Sparklines"
        description="Pair useLiveEventStream with LineChart or lightweight SVG Sparkline components for real-time KPI dashboards."
      >
        <LiveStreamingPreview />
        <DocsCallout title="Theme & Reduced Motion">
          Every chart subscribes to <code>.dark</code> class changes on{" "}
          <code>document.documentElement</code> and respects{" "}
          <code>prefers-reduced-motion: reduce</code> automatically.
        </DocsCallout>
      </DocsSection>

      <DocsSection
        id="api-reference"
        title="API Reference"
        description="Props, specialized chart components, and theme tokens exported from @/components/engine/charts."
      >
        <ChartsApiReference />
      </DocsSection>

      <DocsPager
        prev={{ label: "Data Table", to: "/docs/table" }}
        next={{ label: "Keyboard Shortcuts", to: "/docs/shortcuts" }}
      />
    </DocsPageLayout>
  );
}
