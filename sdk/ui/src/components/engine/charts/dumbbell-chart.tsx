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

export interface DumbbellChartProps<TData extends Record<string, any>> {
  data: TData[];
  xKey: keyof TData & string;
  startKey: keyof TData & string;
  endKey: keyof TData & string;
  startLabel?: string;
  endLabel?: string;
  startColor?: string;
  endColor?: string;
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

export function DumbbellChart<TData extends Record<string, any>>({
  data,
  xKey,
  startKey,
  endKey,
  startLabel,
  endLabel,
  startColor,
  endColor,
  horizontal = true,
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
}: DumbbellChartProps<TData>) {
  const theme = useChartTheme();

  const option = React.useMemo<EChartsOption>(() => {
    const categories = data.map((row) => String(row[xKey] ?? ""));
    const sColor = startColor
      ? resolveCssColor(startColor, theme.mutedText)
      : theme.mutedText;
    const eColor = endColor
      ? resolveCssColor(endColor, theme.primary)
      : theme.primary;
    const sLabel = startLabel ?? startKey;
    const eLabel = endLabel ?? endKey;

    const minVals = data.map((row) =>
      Math.min(Number(row[startKey] ?? 0), Number(row[endKey] ?? 0)),
    );
    const spanVals = data.map((row) =>
      Math.abs(Number(row[endKey] ?? 0) - Number(row[startKey] ?? 0)),
    );
    const startVals = data.map((row) => Number(row[startKey] ?? 0));
    const endVals = data.map((row) => Number(row[endKey] ?? 0));

    const catAxis = buildCategoryAxis(theme, categories);
    const valAxis = buildValueAxis(theme, yAxisFormatter);

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(true),
      tooltip: buildChartTooltip(theme, "axis", valueFormatter),
      legend: buildChartLegend(theme, true),
      xAxis: (horizontal ? valAxis : catAxis) as EChartsOption["xAxis"],
      yAxis: (horizontal ? catAxis : valAxis) as EChartsOption["yAxis"],
      series: [
        {
          name: "_base",
          type: "bar",
          stack: "dumbbell",
          silent: true,
          tooltip: { show: false },
          itemStyle: { color: "transparent" },
          data: minVals,
        },
        {
          name: "_span",
          type: "bar",
          stack: "dumbbell",
          barWidth: 2.5,
          silent: true,
          tooltip: { show: false },
          itemStyle: { color: theme.border },
          data: spanVals,
        },
        {
          name: sLabel,
          type: "scatter",
          symbol: "diamond",
          symbolSize: 10,
          itemStyle: {
            color: sColor,
            borderColor: theme.card,
            borderWidth: 1.5,
          },
          data: startVals,
        },
        {
          name: eLabel,
          type: "scatter",
          symbol: "circle",
          symbolSize: 10,
          itemStyle: {
            color: eColor,
            borderColor: theme.card,
            borderWidth: 1.5,
          },
          data: endVals,
        },
      ],
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    data,
    xKey,
    startKey,
    endKey,
    startLabel,
    endLabel,
    startColor,
    endColor,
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
