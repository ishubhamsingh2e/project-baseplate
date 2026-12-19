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
import {
  resolveSeriesColor,
  useChartTheme,
  type ChartConfig,
} from "./use-chart-theme";

export interface ComposedSeriesItem {
  key: string;
  type: "bar" | "line";
  label?: string;
  color?: string;
  yAxisIndex?: 0 | 1;
  smooth?: boolean;
  dashed?: boolean;
}

export interface ComposedChartProps<TData extends Record<string, any>> {
  data: TData[];
  xKey: keyof TData & string;
  series: ComposedSeriesItem[];
  config?: ChartConfig;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  height?: number;
  showLegend?: boolean;
  showTooltip?: boolean;
  loading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
  valueFormatter?: (value: number | string, seriesName?: string) => string;
  leftAxisFormatter?: (value: number) => string;
  rightAxisFormatter?: (value: number) => string;
  className?: string;
  animationPreset?: ChartAnimationPreset;
  optionOverrides?: EChartsOption;
}

export function ComposedChart<TData extends Record<string, any>>({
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
  leftAxisFormatter,
  rightAxisFormatter,
  className,
  animationPreset,
  optionOverrides,
}: ComposedChartProps<TData>) {
  const theme = useChartTheme();
  const hasLegend = showLegend && series.length > 1;
  const hasDualAxis = series.some((s) => s.yAxisIndex === 1);

  const option = React.useMemo<EChartsOption>(() => {
    const categories = data.map((row) => String(row[xKey] ?? ""));
    const yAxes = [
      buildValueAxis(theme, leftAxisFormatter),
      ...(hasDualAxis
        ? [
            {
              ...buildValueAxis(theme, rightAxisFormatter),
              splitLine: { show: false },
            },
          ]
        : []),
    ];

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(hasLegend),
      tooltip: showTooltip
        ? buildChartTooltip(theme, "axis", valueFormatter)
        : { show: false },
      legend: buildChartLegend(theme, hasLegend),
      xAxis: buildCategoryAxis(theme, categories) as EChartsOption["xAxis"],
      yAxis: yAxes as EChartsOption["yAxis"],
      series: series.map((s, idx) => {
        const color = resolveSeriesColor(s.key, idx, theme, config, s.color);
        const name = String(config?.[s.key]?.label ?? s.label ?? s.key);
        if (s.type === "bar") {
          return {
            name,
            type: "bar",
            yAxisIndex: s.yAxisIndex ?? 0,
            barMaxWidth: 26,
            data: data.map((row) => Number(row[s.key] ?? 0)),
            itemStyle: {
              color,
              borderRadius: [4, 4, 0, 0],
            },
          };
        }
        return {
          name,
          type: "line",
          yAxisIndex: s.yAxisIndex ?? 0,
          smooth: s.smooth ?? true,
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
    hasDualAxis,
    showTooltip,
    valueFormatter,
    leftAxisFormatter,
    rightAxisFormatter,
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
