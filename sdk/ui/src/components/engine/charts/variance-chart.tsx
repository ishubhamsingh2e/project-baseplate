import * as React from "react";
import type { EChartsOption } from "echarts";
import { EChart } from "./echart";
import { ChartShell } from "./chart-shell";
import {
  buildCartesianGrid,
  buildCategoryAxis,
  buildChartLegend,
  buildChartTooltip,
  buildValueAxis,
  getChartAnimationOption,
  mergeChartOption,
  type ChartAnimationPreset,
} from "./chart-defaults";
import { useChartTheme } from "./use-chart-theme";

export interface VarianceChartProps<TData extends Record<string, any>> {
  data: TData[];
  xKey: keyof TData & string;
  actualKey: keyof TData & string;
  planKey: keyof TData & string;
  mode?: "variance" | "integrated";
  horizontal?: boolean;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  height?: number;
  loading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
  valueFormatter?: (value: number | string) => string;
  yAxisFormatter?: (value: number) => string;
  className?: string;
  animationPreset?: ChartAnimationPreset;
  optionOverrides?: EChartsOption;
}

export function VarianceChart<TData extends Record<string, any>>({
  data,
  xKey,
  actualKey,
  planKey,
  mode = "variance",
  horizontal = false,
  title,
  description,
  actions,
  height = 280,
  loading = false,
  isError = false,
  errorMessage,
  onRetry,
  emptyMessage,
  valueFormatter,
  yAxisFormatter,
  className,
  animationPreset,
  optionOverrides,
}: VarianceChartProps<TData>) {
  const theme = useChartTheme();

  const option = React.useMemo<EChartsOption>(() => {
    const categories = data.map((row) => String(row[xKey] ?? ""));
    const positiveColor = theme.isDark ? "#34d399" : "#10b981";
    const negativeColor = theme.isDark ? "#fb7185" : "#ef4444";
    const planColor = theme.mutedText;

    const deltas = data.map((row) => {
      const actual = Number(row[actualKey] ?? 0);
      const plan = Number(row[planKey] ?? 0);
      const diff = actual - plan;
      const isPos = diff >= 0;
      return {
        value: mode === "integrated" ? Math.abs(diff) : diff,
        rawDiff: diff,
        base: mode === "integrated" ? Math.min(actual, plan) : 0,
        itemStyle: {
          color: isPos ? positiveColor : negativeColor,
          borderRadius:
            mode === "integrated"
              ? 3
              : horizontal
                ? isPos
                  ? [0, 4, 4, 0]
                  : [4, 0, 0, 4]
                : isPos
                  ? [4, 4, 0, 0]
                  : [0, 0, 4, 4],
        },
      };
    });

    const catAxis = buildCategoryAxis(theme, categories);
    const valAxis = buildValueAxis(theme, yAxisFormatter);
    const hasLegend = mode === "integrated";

    const series: EChartsOption["series"] =
      mode === "integrated"
        ? [
            {
              name: "Base",
              type: "bar",
              stack: "integrated",
              barMaxWidth: 24,
              itemStyle: {
                color: planColor,
                opacity: 0.35,
                borderRadius: horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0],
              },
              data: deltas.map((d) => d.base),
            },
            {
              name: "Variance",
              type: "bar",
              stack: "integrated",
              barMaxWidth: 24,
              data: deltas.map((d) => ({
                value: d.value,
                itemStyle: d.itemStyle,
              })),
            },
          ]
        : [
            {
              name: "Variance (Actual - Plan)",
              type: "bar",
              barMaxWidth: 26,
              data: deltas.map((d) => ({
                value: d.value,
                itemStyle: d.itemStyle,
              })),
            },
          ];

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(hasLegend),
      tooltip: {
        ...buildChartTooltip(theme, "axis", valueFormatter),
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? 0;
          const row = data[idx];
          if (!row) return "";
          const actual = Number(row[actualKey] ?? 0);
          const plan = Number(row[planKey] ?? 0);
          const diff = actual - plan;
          const sign = diff >= 0 ? "+" : "";
          const fmt = (v: number) =>
            valueFormatter ? valueFormatter(v) : v.toLocaleString();
          return `<div style="font-size:12px"><strong>${row[xKey]}</strong><br/>Actual: ${fmt(actual)}<br/>Plan: ${fmt(plan)}<br/>Variance: <strong>${sign}${fmt(diff)}</strong></div>`;
        },
      },
      legend: buildChartLegend(theme, hasLegend),
      xAxis: (horizontal ? valAxis : catAxis) as EChartsOption["xAxis"],
      yAxis: (horizontal ? catAxis : valAxis) as EChartsOption["yAxis"],
      series,
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    data,
    xKey,
    actualKey,
    planKey,
    mode,
    horizontal,
    theme,
    valueFormatter,
    yAxisFormatter,
    animationPreset,
    optionOverrides,
  ]);

  return (
    <ChartShell
      title={title}
      description={description}
      actions={actions}
      height={height}
      loading={loading}
      isEmpty={data.length === 0}
      emptyMessage={emptyMessage}
      isError={isError}
      errorMessage={errorMessage}
      onRetry={onRetry}
      className={className}
    >
      <EChart option={option} className="h-full min-h-0" />
    </ChartShell>
  );
}
