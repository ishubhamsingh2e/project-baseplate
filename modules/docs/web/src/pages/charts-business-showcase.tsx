import * as React from "react";
import {
  BulletChart,
  DumbbellChart,
  LollipopChart,
  SmallMultiples,
  VarianceChart,
  WaterfallChart,
} from "@platform/ui";
import { Button } from "@platform/ui";
import { ButtonGroup } from "@platform/ui";
import { ComponentPreview, DocsSection } from "../components/docs-shell";

const VARIANCE_DATA = [
  { month: "Jul", actual: 42800, plan: 45000 },
  { month: "Aug", actual: 48200, plan: 46000 },
  { month: "Sep", actual: 51900, plan: 49000 },
  { month: "Oct", actual: 46200, plan: 51000 },
  { month: "Nov", actual: 58400, plan: 54000 },
  { month: "Dec", actual: 64100, plan: 59000 },
];

const WATERFALL_BRIDGE = [
  { label: "Plan", value: 304000, isTotal: true },
  { label: "Enterprise", value: 24800 },
  { label: "Renewals", value: 11200 },
  { label: "Discounts", value: -9400 },
  { label: "Churn", value: -14600 },
  { label: "FX Impact", value: -4400 },
  { label: "Actual", value: 0, isTotal: true },
];

const REGION_PERFORMANCE = [
  { region: "North America", prior: 118, actual: 148, target: 140, max: 180 },
  { region: "Europe", prior: 84, actual: 96, target: 92, max: 130 },
  { region: "APAC", prior: 51, actual: 65, target: 70, max: 100 },
  { region: "LATAM", prior: 26, actual: 29, target: 35, max: 60 },
];

const SMALL_MULTIPLE_PANELS = [
  {
    id: "na",
    title: "North America",
    subtitle: "ARR ($k)",
    data: [
      { q: "Q1", v: 112 },
      { q: "Q2", v: 124 },
      { q: "Q3", v: 136 },
      { q: "Q4", v: 148 },
    ],
  },
  {
    id: "eu",
    title: "Europe",
    subtitle: "ARR ($k)",
    data: [
      { q: "Q1", v: 78 },
      { q: "Q2", v: 84 },
      { q: "Q3", v: 91 },
      { q: "Q4", v: 96 },
    ],
  },
  {
    id: "apac",
    title: "APAC",
    subtitle: "ARR ($k)",
    data: [
      { q: "Q1", v: 42 },
      { q: "Q2", v: 49 },
      { q: "Q3", v: 58 },
      { q: "Q4", v: 65 },
    ],
  },
];

const VARIANCE_CODE = `<VarianceChart
  title="Monthly Actual vs. Plan"
  data={varianceData}
  xKey="month"
  actualKey="actual"
  planKey="plan"
  mode={mode} // "variance" | "integrated"
  yAxisFormatter={(v) => \`$\${Math.round(v / 1000)}k\`}
/>`;

const WATERFALL_CODE = `<WaterfallChart
  title="Revenue Variance Bridge"
  data={[
    { label: "Plan", value: 304000, isTotal: true },
    { label: "Enterprise", value: 24800 },
    { label: "Churn", value: -14600 },
    { label: "Actual", value: 0, isTotal: true },
  ]}
/>`;

const LOLLIPOP_CODE = `<LollipopChart
  title="Regional ARR Ranking"
  data={regions}
  xKey="region"
  valueKey="actual"
  horizontal
/>`;

const DUMBBELL_CODE = `<DumbbellChart
  title="Prior Year vs. Actual"
  data={regions}
  xKey="region"
  startKey="prior"
  endKey="actual"
  startLabel="Prior Year"
  endLabel="Actual"
/>`;

const BULLET_CODE = `<BulletChart
  title="Quota Attainment vs. Target"
  data={regions}
  xKey="region"
  actualKey="actual"
  targetKey="target"
  maxKey="max"
/>`;

const SMALL_MULTIPLES_CODE = `<SmallMultiples
  panels={regionalPanels}
  xKey="q"
  valueKey="v"
  variant={variant} // "line" | "area" | "bar"
  syncYAxis
  yAxisFormatter={(v) => \`$\${v}k\`}
/>`;

const formatDollarsK = (v: number) => `$${Math.round(v / 1000)}k`;
const formatKAmount = (v: number) => `$${v}k`;
const formatDollarValue = (v: number | string) =>
  `$${Number(v).toLocaleString()}`;

export const ChartsBusinessSections = React.memo(
  function ChartsBusinessSections() {
    const [varianceMode, setVarianceMode] = React.useState<
      "variance" | "integrated"
    >("variance");
    const [smVariant, setSmVariant] = React.useState<"line" | "area" | "bar">(
      "line",
    );

    return (
      <>
        <DocsSection
          id="variance-chart"
          title="Variance Chart"
          description="IBCS-aligned diverging +/- variance deviation bars or integrated base + gap bars."
        >
          <ComponentPreview
            code={VARIANCE_CODE}
            codeTitle="variance-chart.tsx"
            toolbar={
              <ButtonGroup>
                <Button
                  type="button"
                  size="xs"
                  variant={varianceMode === "variance" ? "default" : "outline"}
                  onClick={() => setVarianceMode("variance")}
                  className="cursor-pointer"
                >
                  Diverging Variance
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={
                    varianceMode === "integrated" ? "default" : "outline"
                  }
                  onClick={() => setVarianceMode("integrated")}
                  className="cursor-pointer"
                >
                  Integrated Gap
                </Button>
              </ButtonGroup>
            }
          >
            <div className="p-4">
              <VarianceChart
                title="Monthly Actual vs. Plan"
                description="Green positive / Red negative deviation"
                data={VARIANCE_DATA}
                xKey="month"
                actualKey="actual"
                planKey="plan"
                mode={varianceMode}
                yAxisFormatter={formatDollarsK}
                valueFormatter={formatDollarValue}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="waterfall-chart"
          title="Waterfall Chart"
          description="Contribution and variance-bridge waterfall showing how individual factors build from Plan to Actual."
        >
          <ComponentPreview
            code={WATERFALL_CODE}
            codeTitle="waterfall-chart.tsx"
          >
            <div className="p-4">
              <WaterfallChart
                title="Revenue Variance Bridge"
                description="Contribution of parts from Plan to Actual"
                data={WATERFALL_BRIDGE}
                yAxisFormatter={formatDollarsK}
                valueFormatter={formatDollarValue}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="lollipop-chart"
          title="Lollipop Chart"
          description="Minimalist stem and terminal dot comparison chart for ranking or time series."
        >
          <ComponentPreview code={LOLLIPOP_CODE} codeTitle="lollipop-chart.tsx">
            <div className="p-4">
              <LollipopChart
                title="Regional ARR Ranking"
                description="Clean stem + terminal dot"
                data={REGION_PERFORMANCE}
                xKey="region"
                valueKey="actual"
                horizontal
                yAxisFormatter={formatKAmount}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="dumbbell-chart"
          title="Dumbbell Chart"
          description="Two-series gap dot plot comparing Prior Year vs. Actual or Min vs. Max."
        >
          <ComponentPreview code={DUMBBELL_CODE} codeTitle="dumbbell-chart.tsx">
            <div className="p-4">
              <DumbbellChart
                title="Prior vs. Actual"
                description="Two-series gap comparison"
                data={REGION_PERFORMANCE}
                xKey="region"
                startKey="prior"
                endKey="actual"
                startLabel="Prior Year"
                endLabel="Actual"
                yAxisFormatter={formatKAmount}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="bullet-chart"
          title="Bullet Chart"
          description="Compact KPI target bar comparing Actual performance against a Target tick and qualitative capacity band."
        >
          <ComponentPreview code={BULLET_CODE} codeTitle="bullet-chart.tsx">
            <div className="p-4">
              <BulletChart
                title="Quota vs. Target"
                description="Actual bar + target marker"
                data={REGION_PERFORMANCE}
                xKey="region"
                actualKey="actual"
                targetKey="target"
                maxKey="max"
                yAxisFormatter={formatKAmount}
              />
            </div>
          </ComponentPreview>
        </DocsSection>

        <DocsSection
          id="small-multiples"
          title="Small Multiples Grid"
          description="Trellis panels sharing a synchronized Y-axis scale so regional or product trends remain directly comparable."
        >
          <ComponentPreview
            code={SMALL_MULTIPLES_CODE}
            codeTitle="small-multiples.tsx"
            toolbar={
              <ButtonGroup>
                {(["line", "area", "bar"] as const).map((v) => (
                  <Button
                    key={v}
                    type="button"
                    size="xs"
                    variant={smVariant === v ? "default" : "outline"}
                    onClick={() => setSmVariant(v)}
                    className="capitalize cursor-pointer"
                  >
                    {v}
                  </Button>
                ))}
              </ButtonGroup>
            }
          >
            <div className="p-4">
              <SmallMultiples
                panels={SMALL_MULTIPLE_PANELS}
                xKey="q"
                valueKey="v"
                variant={smVariant}
                syncYAxis
                yAxisFormatter={formatKAmount}
              />
            </div>
          </ComponentPreview>
        </DocsSection>
      </>
    );
  },
);
