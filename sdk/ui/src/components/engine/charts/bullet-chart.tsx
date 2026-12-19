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
import { resolveCssColor, useChartTheme } from "./use-chart-theme";

export interface BulletChartProps<TData extends Record<string, any>> {
  data: TData[];
  xKey: keyof TData & string;
  actualKey: keyof TData & string;
  targetKey: keyof TData & string;
  maxKey?: keyof TData & string;
  actualLabel?: string;
  targetLabel?: string;
  color?: string;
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

export function BulletChart<TData extends Record<string, any>>({
  data,
  xKey,
  actualKey,
  targetKey,
  maxKey,
  actualLabel = "Actual",
  targetLabel = "Target",
  color,
  title,
  description,
  actions,
  height = 260,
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
}: BulletChartProps<TData>) {
  const theme = useChartTheme();

  const option = React.useMemo<EChartsOption>(() => {
    const categories = data.map((row) => String(row[xKey] ?? ""));
    const barColor = color
      ? resolveCssColor(color, theme.primary)
      : theme.primary;
    const targetColor = theme.isDark ? "#f8fafc" : "#0f172a";

    const maxVals = data.map((row) => {
      if (maxKey && row[maxKey] !== undefined) return Number(row[maxKey]);
      return (
        Math.max(Number(row[actualKey] ?? 0), Number(row[targetKey] ?? 0)) *
        1.15
      );
    });

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(true),
      tooltip: buildChartTooltip(theme, "axis", valueFormatter),
      legend: buildChartLegend(theme, true),
      xAxis: buildValueAxis(theme, yAxisFormatter) as EChartsOption["xAxis"],
      yAxis: buildCategoryAxis(theme, categories) as EChartsOption["yAxis"],
      series: [
        {
          name: "Capacity",
          type: "bar",
          barWidth: 20,
          barGap: "-78%",
          silent: true,
          tooltip: { show: false },
          itemStyle: {
            color: theme.border,
            opacity: 0.45,
            borderRadius: 4,
          },
          data: maxVals,
        },
        {
          name: actualLabel,
          type: "bar",
          barWidth: 11,
          z: 3,
          itemStyle: {
            color: barColor,
            borderRadius: 3,
          },
          data: data.map((row) => Number(row[actualKey] ?? 0)),
        },
        {
          name: targetLabel,
          type: "scatter",
          symbol: "rect",
          symbolSize: [3, 22],
          z: 4,
          itemStyle: { color: targetColor },
          data: data.map((row) => Number(row[targetKey] ?? 0)),
        },
      ],
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    data,
    xKey,
    actualKey,
    targetKey,
    maxKey,
    actualLabel,
    targetLabel,
    color,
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
