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
} from "./chart-defaults";
import { resolveSeriesColor, useChartTheme } from "./use-chart-theme";
import type { BaseCartesianChartProps } from "./chart-types";

export interface BarChartProps<
  TData extends Record<string, any>,
> extends BaseCartesianChartProps<TData> {
  horizontal?: boolean;
  stacked?: boolean;
  barRadius?: number;
}

export function BarChart<TData extends Record<string, any>>({
  data,
  xKey,
  series,
  config,
  title,
  description,
  actions,
  height = 280,
  showLegend = true,
  showTooltip = true,
  loading = false,
  isError = false,
  errorMessage,
  onRetry,
  emptyMessage,
  valueFormatter,
  yAxisFormatter,
  horizontal = false,
  stacked = false,
  barRadius = 4,
  className,
  animationPreset,
  optionOverrides,
}: BarChartProps<TData>) {
  const theme = useChartTheme();
  const hasLegend = showLegend && series.length > 1;

  const option = React.useMemo<EChartsOption>(() => {
    const categories = data.map((row) => String(row[xKey] ?? ""));
    const catAxis = buildCategoryAxis(theme, categories);
    const valAxis = buildValueAxis(theme, yAxisFormatter);

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(hasLegend),
      tooltip: showTooltip
        ? buildChartTooltip(theme, "axis", valueFormatter)
        : { show: false },
      legend: buildChartLegend(theme, hasLegend),
      xAxis: (horizontal ? valAxis : catAxis) as EChartsOption["xAxis"],
      yAxis: (horizontal ? catAxis : valAxis) as EChartsOption["yAxis"],
      series: series.map((s, idx) => {
        const color = resolveSeriesColor(s.key, idx, theme, config, s.color);
        const name = String(config?.[s.key]?.label ?? s.label ?? s.key);
        const isLast = !stacked || idx === series.length - 1;
        const radius = isLast
          ? horizontal
            ? [0, barRadius, barRadius, 0]
            : [barRadius, barRadius, 0, 0]
          : 0;
        return {
          name,
          type: "bar",
          stack: stacked ? "total" : undefined,
          barMaxWidth: 28,
          data: data.map((row) => Number(row[s.key] ?? 0)),
          itemStyle: {
            color,
            borderRadius: radius,
          },
          emphasis: { focus: "series" },
        };
      }),
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    data,
    xKey,
    series,
    config,
    theme,
    hasLegend,
    showTooltip,
    valueFormatter,
    yAxisFormatter,
    horizontal,
    stacked,
    barRadius,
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
