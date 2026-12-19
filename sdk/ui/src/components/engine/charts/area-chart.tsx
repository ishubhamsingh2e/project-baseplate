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

export interface AreaChartProps<
  TData extends Record<string, any>,
> extends BaseCartesianChartProps<TData> {
  smooth?: boolean;
  stacked?: boolean;
}

export function AreaChart<TData extends Record<string, any>>({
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
  smooth = true,
  stacked = false,
  className,
  animationPreset,
  optionOverrides,
}: AreaChartProps<TData>) {
  const theme = useChartTheme();
  const hasLegend = showLegend && series.length > 1;

  const option = React.useMemo<EChartsOption>(() => {
    const categories = data.map((row) => String(row[xKey] ?? ""));

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(hasLegend),
      tooltip: showTooltip
        ? buildChartTooltip(theme, "axis", valueFormatter)
        : { show: false },
      legend: buildChartLegend(theme, hasLegend),
      xAxis: {
        ...buildCategoryAxis(theme, categories),
        boundaryGap: false,
      } as EChartsOption["xAxis"],
      yAxis: buildValueAxis(theme, yAxisFormatter) as EChartsOption["yAxis"],
      series: series.map((s, idx) => {
        const color = resolveSeriesColor(s.key, idx, theme, config, s.color);
        const name = String(config?.[s.key]?.label ?? s.label ?? s.key);
        return {
          name,
          type: "line",
          smooth,
          stack: stacked ? "total" : undefined,
          showSymbol: false,
          symbol: "circle",
          symbolSize: 6,
          data: data.map((row) => Number(row[s.key] ?? 0)),
          lineStyle: {
            width: 2,
            color,
            type: s.dashed ? "dashed" : "solid",
          },
          itemStyle: { color },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color },
                { offset: 1, color: "rgba(0,0,0,0)" },
              ],
            },
            opacity: stacked ? 0.35 : 0.24,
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
    smooth,
    stacked,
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
