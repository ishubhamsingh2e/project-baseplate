import * as React from "react";
import {
  AreaChart,
  BarChart,
  ComposedChart,
  DonutChart,
  GaugeChart,
  LineChart,
  RadarChart,
  ScatterChart,
  type ChartConfig,
} from "@platform/ui";
import { Button } from "@platform/ui";
import { ButtonGroup } from "@platform/ui";
import { ComponentPreview, DocsSection } from "../components/docs-shell";

const MONTHLY_REVENUE = [
  { month: "Jul", revenue: 42800, expenses: 29400, marginPct: 31 },
  { month: "Aug", revenue: 48200, expenses: 31800, marginPct: 34 },
  { month: "Sep", revenue: 51900, expenses: 33200, marginPct: 36 },
  { month: "Oct", revenue: 49600, expenses: 34100, marginPct: 31 },
  { month: "Nov", revenue: 58400, expenses: 36900, marginPct: 37 },
  { month: "Dec", revenue: 64100, expenses: 38500, marginPct: 40 },
];

const REGION_SPLIT = [
  { region: "north-america", amount: 148200 },
  { region: "europe", amount: 96400 },
  { region: "apac", amount: 64800 },
  { region: "latam", amount: 28900 },
];

const REGION_CONFIG: ChartConfig = {
  "north-america": { label: "North America" },
  europe: { label: "Europe" },
  apac: { label: "APAC" },
  latam: { label: "LATAM" },
};

const DEAL_SCATTER = [
  { cycleDays: 12, valueK: 18, seats: 14, tier: "Growth" },
  { cycleDays: 19, valueK: 32, seats: 22, tier: "Growth" },
  { cycleDays: 24, valueK: 48, seats: 35, tier: "Enterprise" },
  { cycleDays: 31, valueK: 72, seats: 60, tier: "Enterprise" },
  { cycleDays: 15, valueK: 22, seats: 16, tier: "Growth" },
  { cycleDays: 38, valueK: 94, seats: 85, tier: "Enterprise" },
];

const LINE_CODE = `<LineChart
  title="Revenue vs. Operating Cost"
  data={monthlyRevenue}
  xKey="month"
  series={[
    { key: "revenue", label: "Revenue" },
    { key: "expenses", label: "Expenses", dashed: true },
  ]}
  yAxisFormatter={(v) => \`$\${Math.round(v / 1000)}k\`}
/>`;

const AREA_CODE = `<AreaChart
  title="Cumulative Cashflow"
  data={monthlyRevenue}
  xKey="month"
  stacked={stacked}
  series={[
    { key: "revenue", label: "Revenue" },
    { key: "expenses", label: "Expenses" },
  ]}
  yAxisFormatter={(v) => \`$\${Math.round(v / 1000)}k\`}
/>`;

const BAR_CODE = `<BarChart
  title="Revenue & Cost Breakdown"
  data={monthlyRevenue}
  xKey="month"
  stacked={stacked}
  horizontal={horizontal}
  series={[
    { key: "revenue", label: "Revenue" },
    { key: "expenses", label: "Expenses" },
  ]}
/>`;

const COMPOSED_CODE = `<ComposedChart
  title="Revenue vs. Gross Margin"
  data={monthlyRevenue}
  xKey="month"
  series={[
    { key: "revenue", type: "bar", label: "Revenue", yAxisIndex: 0 },
    { key: "marginPct", type: "line", label: "Margin %", yAxisIndex: 1 },
  ]}
  leftAxisFormatter={(v) => \`$\${Math.round(v / 1000)}k\`}
  rightAxisFormatter={(v) => \`\${v}%\`}
/>`;

const DONUT_CODE = `<DonutChart
  title="ARR by Region"
  data={regionSplit}
  nameKey="region"
  valueKey="amount"
  config={regionConfig}
  heroValue="$338k"
  heroLabel="Total ARR"
/>`;

const GAUGE_CODE = `<GaugeChart
  title="SLA Attainment"
  value={94}
  unit="%"
  label="On-Time Fulfillment"
/>`;

const SCATTER_CODE = `<ScatterChart
  title="Deal Cycle vs. Contract Value"
  data={deals}
  xKey="cycleDays"
  yKey="valueK"
  sizeKey="seats"
  groupKey="tier"
  quadrants={{ x: 22, y: 50 }}
/>`;

const RADAR_CODE = `<RadarChart
  title="Operations Readiness"
  indicators={[
    { name: "Throughput", max: 100 },
    { name: "Quality", max: 100 },
    { name: "Uptime", max: 100 },
    { name: "Safety", max: 100 },
    { name: "Cost", max: 100 },
  ]}
  series={[
    { key: "q3", label: "Q3 Target", values: [78, 84, 88, 92, 74] },
    { key: "q4", label: "Q4 Actual", values: [88, 91, 95, 96, 82] },
  ]}
/>`;

const formatDollarsK = (v: number) => `$${Math.round(v / 1000)}k`;
const formatKAmount = (v: number) => `$${v}k`;
const formatPercent = (v: number) => `${v}%`;
const formatDays = (v: number) => `${v}d`;
const formatDollarValue = (v: number | string) =>
  `$${Number(v).toLocaleString()}`;

export const ChartsShowcaseSections = React.memo(
  function ChartsShowcaseSections() {
    const [areaStacked, setAreaStacked] = React.useState(true);
    const [barStacked, setBarStacked] = React.useState(false);
    const [barHorizontal, setBarHorizontal] = React.useState(false);

    return (
      <>
        <DocsSection
          id="line-chart"
          title="Line Chart"
          description="Smooth multi-series trend lines with automatic light/dark token resolution and hover-only points."
        >
          <ComponentPreview code={LINE_CODE} codeTitle="line-chart.tsx">
            <div className="p-4">
              <LineChart
                title="Revenue vs. Operating Cost"
                description="Smooth multi-series trend"
                data={MONTHLY_REVENUE}
                xKey="month"
                series={[
                  { key: "revenue", label: "Revenue" },
                  { key: "expenses", label: "Expenses", dashed: true },
                ]}
                yAxisFormatter={formatDollarsK}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="area-chart"
          title="Area Chart"
          description="Soft gradient-filled area series with optional stacking for cumulative totals."
        >
          <ComponentPreview
            code={AREA_CODE}
            codeTitle="area-chart.tsx"
            toolbar={
              <ButtonGroup>
                <Button
                  type="button"
                  size="xs"
                  variant={areaStacked ? "default" : "outline"}
                  onClick={() => setAreaStacked(true)}
                  className="cursor-pointer"
                >
                  Stacked
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={!areaStacked ? "default" : "outline"}
                  onClick={() => setAreaStacked(false)}
                  className="cursor-pointer"
                >
                  Overlapping
                </Button>
              </ButtonGroup>
            }
          >
            <div className="p-4">
              <AreaChart
                title="Cumulative Cashflow"
                description="Soft gradient fill with stacked toggle"
                data={MONTHLY_REVENUE}
                xKey="month"
                stacked={areaStacked}
                series={[
                  { key: "revenue", label: "Revenue" },
                  { key: "expenses", label: "Expenses" },
                ]}
                yAxisFormatter={formatDollarsK}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="bar-chart"
          title="Bar Chart"
          description="Grouped, stacked, or horizontal bars with rounded caps and subtle hover focus."
        >
          <ComponentPreview
            code={BAR_CODE}
            codeTitle="bar-chart.tsx"
            toolbar={
              <ButtonGroup>
                <Button
                  type="button"
                  size="xs"
                  variant={barStacked ? "default" : "outline"}
                  onClick={() => setBarStacked((s) => !s)}
                  className="cursor-pointer"
                >
                  {barStacked ? "Stacked" : "Grouped"}
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={barHorizontal ? "default" : "outline"}
                  onClick={() => setBarHorizontal((h) => !h)}
                  className="cursor-pointer"
                >
                  {barHorizontal ? "Horizontal" : "Vertical"}
                </Button>
              </ButtonGroup>
            }
          >
            <div className="p-4">
              <BarChart
                title="Revenue & Cost Breakdown"
                description="Rounded bar caps with hover focus"
                data={MONTHLY_REVENUE}
                xKey="month"
                stacked={barStacked}
                horizontal={barHorizontal}
                series={[
                  { key: "revenue", label: "Revenue" },
                  { key: "expenses", label: "Expenses" },
                ]}
                yAxisFormatter={formatDollarsK}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="composed-chart"
          title="Composed Chart"
          description="Mix bars and lines with dual Y-axes for volume alongside percentage or ratio metrics."
        >
          <ComponentPreview code={COMPOSED_CODE} codeTitle="composed-chart.tsx">
            <div className="p-4">
              <ComposedChart
                title="Revenue vs. Gross Margin"
                description="Dual Y-axis Bar + Line composition"
                data={MONTHLY_REVENUE}
                xKey="month"
                series={[
                  {
                    key: "revenue",
                    type: "bar",
                    label: "Revenue",
                    yAxisIndex: 0,
                  },
                  {
                    key: "marginPct",
                    type: "line",
                    label: "Margin %",
                    yAxisIndex: 1,
                  },
                ]}
                leftAxisFormatter={formatDollarsK}
                rightAxisFormatter={formatPercent}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="donut-chart"
          title="Donut & Pie Chart"
          description="Part-to-whole ring breakdown with optional centered KPI hero metric."
        >
          <ComponentPreview code={DONUT_CODE} codeTitle="donut-chart.tsx">
            <div className="p-4">
              <DonutChart
                title="ARR by Region"
                description="Centered KPI metric inside ring"
                data={REGION_SPLIT}
                nameKey="region"
                valueKey="amount"
                config={REGION_CONFIG}
                heroValue="$338k"
                heroLabel="Total ARR"
                valueFormatter={formatDollarValue}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="gauge-chart"
          title="Gauge Chart"
          description="Rounded target utilization and SLA attainment ring with animated numeric readout."
        >
          <ComponentPreview code={GAUGE_CODE} codeTitle="gauge-chart.tsx">
            <div className="p-4">
              <GaugeChart
                title="SLA Attainment"
                description="On-time fulfillment target"
                value={94}
                unit="%"
                label="On-Time Fulfillment"
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="scatter-chart"
          title="Portfolio & Scatter Chart"
          description="Correlation and bubble scatter plot with optional portfolio quadrant reference lines."
        >
          <ComponentPreview code={SCATTER_CODE} codeTitle="scatter-chart.tsx">
            <div className="p-4">
              <ScatterChart
                title="Deal Cycle vs. Contract Value"
                description="Portfolio quadrants & seat bubble sizing"
                data={DEAL_SCATTER}
                xKey="cycleDays"
                yKey="valueK"
                sizeKey="seats"
                groupKey="tier"
                quadrants={{ x: 22, y: 50 }}
                xAxisFormatter={formatDays}
                yAxisFormatter={formatKAmount}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="radar-chart"
          title="Radar Chart"
          description="Multi-axis spider comparison across operational dimensions."
        >
          <ComponentPreview code={RADAR_CODE} codeTitle="radar-chart.tsx">
            <div className="p-4">
              <RadarChart
                title="Operations Readiness"
                description="Multi-KPI quarterly comparison"
                indicators={[
                  { name: "Throughput", max: 100 },
                  { name: "Quality", max: 100 },
                  { name: "Uptime", max: 100 },
                  { name: "Safety", max: 100 },
                  { name: "Cost", max: 100 },
                ]}
                series={[
                  {
                    key: "q3",
                    label: "Q3 Target",
                    values: [78, 84, 88, 92, 74],
                  },
                  {
                    key: "q4",
                    label: "Q4 Actual",
                    values: [88, 91, 95, 96, 82],
                  },
                ]}
              />
            </div>
          </ComponentPreview>
        </DocsSection>
      </>
    );
  },
);
