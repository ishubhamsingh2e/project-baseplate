import * as React from "react";
import {
  BentoCard,
  BentoGrid,
  Button,
  KpiCard,
} from "@platform/ui";
import {
  ComponentPreview,
  DocsCallout,
  DocsCodeBlock,
  DocsPageHeader,
  DocsPageLayout,
  DocsSection,
  type TocItem,
} from "../components/docs-shell";
import { DocsApiTable, type DocsApiRow } from "../components/docs-api-table";

const TOC: TocItem[] = [
  { id: "bento-preview", label: "BentoGrid & KpiCard" },
  { id: "filter-context", label: "DashboardPage & Filters" },
  { id: "api-reference", label: "API Reference" },
];

const BENTO_PROPS: DocsApiRow[] = [
  {
    prop: "DashboardPage",
    type: "title, subtitle, initialFilters, headerActions, filterBar",
    description: "Top-level dashboard shell providing shared DashboardFilterContext to child widgets.",
  },
  {
    prop: "BentoGrid.columns",
    type: "4 | 6 | 12",
    defaultVal: "12",
    description: "Responsive CSS grid column count for executive KPIs and multi-span BentoCard panels.",
  },
  {
    prop: "BentoCard.colSpan",
    type: "3 | 4 | 6 | 8 | 12",
    defaultVal: "6",
    description: "Desktop column span inside a 12-column BentoGrid.",
  },
  {
    prop: "BentoCard.onDrillDown",
    type: "() => void",
    description: "Optional drill-down button rendered in the card header.",
  },
  {
    prop: "KpiCard",
    type: "label, value, delta, deltaDirection, hint, colSpan",
    description: "Standardized KPI tile with trend badge ('up' | 'down' | 'neutral') and optional click drill-down.",
  },
];

const BENTO_CODE = `import {
  DashboardPage,
  BentoGrid,
  BentoCard,
  KpiCard,
  useDashboardFilters,
} from "@platform/ui";

export function ExecutiveOverview() {
  return (
    <DashboardPage
      title="Operations Overview"
      subtitle="Real-time KPIs and throughput"
      initialFilters={{ dateFrom: "2026-12-01", dateTo: "2026-12-16" }}
    >
      <BentoGrid columns={12}>
        <KpiCard label="Active Users" value="1,284" delta="+12.4%" deltaDirection="up" colSpan={3} />
        <KpiCard label="Error Rate" value="0.18%" delta="-0.04%" deltaDirection="up" colSpan={3} />
        <KpiCard label="Queue Depth" value="42" delta="+8" deltaDirection="down" colSpan={3} />
        <KpiCard label="Uptime" value="99.98%" delta="Nominal" deltaDirection="neutral" colSpan={3} />

        <BentoCard title="Throughput" colSpan={8} onDrillDown={() => {}}>
          {/* Lazy-loaded EChart or DataGrid */}
        </BentoCard>
        <BentoCard title="Recent Alerts" colSpan={4}>
          {/* Live feed */}
        </BentoCard>
      </BentoGrid>
    </DashboardPage>
  );
}`;

export function DashboardDemoPage() {
  const [range, setRange] = React.useState<"7d" | "30d">("7d");

  return (
    <DocsPageLayout toc={TOC}>
      <DocsPageHeader
        title="Dashboard & Bento Grid"
        description="Modular 12-column Bento grid, KPI tiles with trend deltas, and shared dashboard filter context."
      />

      <DocsCallout title="Shared Dashboard Primitives">
        Imported directly from <code>@platform/ui</code> (
        <code>sdk/ui/src/components/engine/dashboard</code>). Combine{" "}
        <code>BentoGrid</code> and <code>KpiCard</code> with lazy-loaded ECharts
        for executive overview screens.
      </DocsCallout>

      <DocsSection
        id="bento-preview"
        title="Live BentoGrid & KpiCard"
        description="Responsive 12-column grid with interactive drill-down and delta states."
      >
        <ComponentPreview code={BENTO_CODE} codeTitle="dashboard-overview.tsx">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Window: {range === "7d" ? "Last 7 Days" : "Last 30 Days"}
              </span>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant={range === "7d" ? "default" : "outline"}
                  onClick={() => setRange("7d")}
                >
                  7D
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={range === "30d" ? "default" : "outline"}
                  onClick={() => setRange("30d")}
                >
                  30D
                </Button>
              </div>
            </div>

            <BentoGrid columns={12}>
              <KpiCard
                label="Active Users"
                value={range === "7d" ? "1,284" : "4,910"}
                delta={range === "7d" ? "+12.4%" : "+28.1%"}
                deltaDirection="up"
                hint="Verified sessions"
                colSpan={3}
              />
              <KpiCard
                label="Jobs Processed"
                value={range === "7d" ? "18.4k" : "74.2k"}
                delta="+6.2%"
                deltaDirection="up"
                hint="Worker pool"
                colSpan={3}
              />
              <KpiCard
                label="Failed Webhooks"
                value={range === "7d" ? "3" : "11"}
                delta={range === "7d" ? "-2" : "+4"}
                deltaDirection={range === "7d" ? "up" : "down"}
                hint="Auto-retried"
                colSpan={3}
              />
              <KpiCard
                label="P95 Latency"
                value={range === "7d" ? "42ms" : "48ms"}
                delta="Nominal"
                deltaDirection="neutral"
                hint="GraphQL gateway"
                colSpan={3}
              />

              <BentoCard
                title="Primary Span (8 cols)"
                description="Use colSpan={8} for primary charts or tables"
                colSpan={8}
                onDrillDown={() => {}}
                drillDownLabel="Explore"
              >
                <div className="flex h-28 items-center justify-center rounded border border-dashed border-border text-xs text-muted-foreground">
                  Chart / DataGrid slot
                </div>
              </BentoCard>
              <BentoCard
                title="Secondary Span (4 cols)"
                description="Use colSpan={4} for activity or status lists"
                colSpan={4}
              >
                <div className="flex h-28 items-center justify-center rounded border border-dashed border-border text-xs text-muted-foreground">
                  Summary / Alerts slot
                </div>
              </BentoCard>
            </BentoGrid>
          </div>
        </ComponentPreview>
      </DocsSection>

      <DocsSection
        id="filter-context"
        title="useDashboardFilters()"
        description="Read and update shared dateFrom, dateTo, scopeId, and search across all cards."
      >
        <DocsCodeBlock
          language="tsx"
          title="filters.tsx"
          code={`const { filters, updateFilter } = useDashboardFilters();
// filters: { dateFrom, dateTo, scopeId, search }
updateFilter("dateFrom", "2026-12-01");`}
        />
      </DocsSection>

      <DocsSection
        id="api-reference"
        title="API Reference"
        description="Exports from @platform/ui."
      >
        <DocsApiTable title="Dashboard & Bento Exports" rows={BENTO_PROPS} />
      </DocsSection>
    </DocsPageLayout>
  );
}
