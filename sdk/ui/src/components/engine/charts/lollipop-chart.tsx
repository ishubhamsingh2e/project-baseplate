import * as React from "react";
import type { EChartsOption } from "echarts";
import { EChart } from "./echart";
import { ChartShell } from "./chart-shell";
import {
  buildCartesianGrid,
  buildCategoryAxis,
  buildChartTooltip,
  buildValueAxis,
  getChartAnimationOption,
  mergeChartOption,
  type ChartAnimationPreset,
} from "./chart-defaults";
import {
  resolveCssColor,
  resolveSeriesColor,
  useChartTheme,
  type ChartConfig,
} from "./use-chart-theme";

export interface LollipopChartProps<TData extends Record<string, any>> {
  data: TData[];
  xKey: keyof TData & string;
  valueKey: keyof TData & string;
  config?: ChartConfig;
  label?: string;
  color?: string;
  horizontal?: boolean;
  dotSize?: number;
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

export function LollipopChart<TData extends Record<string, any>>({
  data,
  xKey,
  valueKey,
  config,
  label,
  color,
  horizontal = false,
  dotSize = 10,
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
}: LollipopChartProps<TData>) {
  const theme = useChartTheme();

  const option = React.useMemo<EChartsOption>(() => {
    const categories = data.map((row) => String(row[xKey] ?? ""));
    const values = data.map((row) => Number(row[valueKey] ?? 0));
    const resolvedColor = color
      ? resolveCssColor(color, theme.primary)
      : resolveSeriesColor(valueKey, 0, theme, config);
    const seriesName = String(config?.[valueKey]?.label ?? label ?? valueKey);
    const catAxis = buildCategoryAxis(theme, categories);
    const valAxis = buildValueAxis(theme, yAxisFormatter);

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(false),
      tooltip: buildChartTooltip(theme, "axis", valueFormatter),
      xAxis: (horizontal ? valAxis : catAxis) as EChartsOption["xAxis"],
      yAxis: (horizontal ? catAxis : valAxis) as EChartsOption["yAxis"],
      series: [
        {
          name: seriesName,
          type: "bar",
          barWidth: 2,
          silent: true,
          tooltip: { show: false },
          itemStyle: {
            color: resolvedColor,
            opacity: 0.55,
          },
          data: values,
        },
        {
          name: seriesName,
          type: "scatter",
          symbolSize: dotSize,
          itemStyle: {
            color: resolvedColor,
            borderColor: theme.card,
            borderWidth: 1.5,
          },
          data: values,
        },
      ],
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    data,
    xKey,
    valueKey,
    config,
    label,
    color,
    horizontal,
    dotSize,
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
