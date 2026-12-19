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
import { useChartTheme } from "./use-chart-theme";

export interface WaterfallStep {
  label: string;
  value: number;
  isTotal?: boolean;
}

export interface WaterfallChartProps {
  data: WaterfallStep[];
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

export function WaterfallChart({
  data,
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
}: WaterfallChartProps) {
  const theme = useChartTheme();

  const option = React.useMemo<EChartsOption>(() => {
    const categories = data.map((d) => d.label);
    const positiveColor = theme.isDark ? "#34d399" : "#10b981";
    const negativeColor = theme.isDark ? "#fb7185" : "#ef4444";
    const totalColor = theme.primary;

    const placeholders: number[] = [];
    const barValues: Array<{
      value: number;
      itemStyle: { color: string; borderRadius: number | number[] };
    }> = [];

    let running = 0;
    for (const step of data) {
      if (step.isTotal) {
        const total = step.value !== 0 ? step.value : running;
        placeholders.push(0);
        barValues.push({
          value: total,
          itemStyle: {
            color: totalColor,
            borderRadius: horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0],
          },
        });
        running = total;
      } else if (step.value >= 0) {
        placeholders.push(running);
        barValues.push({
          value: step.value,
          itemStyle: {
            color: positiveColor,
            borderRadius: horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0],
          },
        });
        running += step.value;
      } else {
        const nextRunning = running + step.value;
        placeholders.push(nextRunning);
        barValues.push({
          value: Math.abs(step.value),
          itemStyle: {
            color: negativeColor,
            borderRadius: horizontal ? [4, 0, 0, 4] : [0, 0, 4, 4],
          },
        });
        running = nextRunning;
      }
    }

    const catAxis = buildCategoryAxis(theme, categories);
    const valAxis = buildValueAxis(theme, yAxisFormatter);

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(false),
      tooltip: {
        ...buildChartTooltip(theme, "axis", valueFormatter),
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? 0;
          const step = data[idx];
          if (!step) return "";
          const formatted = valueFormatter
            ? valueFormatter(step.value)
            : step.value.toLocaleString();
          return `<div style="font-size:12px"><strong>${step.label}</strong><br/>${formatted}</div>`;
        },
      },
      xAxis: (horizontal ? valAxis : catAxis) as EChartsOption["xAxis"],
      yAxis: (horizontal ? catAxis : valAxis) as EChartsOption["yAxis"],
      series: [
        {
          name: "Base",
          type: "bar",
          stack: "waterfall",
          silent: true,
          itemStyle: {
            borderColor: "transparent",
            color: "transparent",
          },
          emphasis: {
            itemStyle: {
              borderColor: "transparent",
              color: "transparent",
            },
          },
          data: placeholders,
        },
        {
          name: "Contribution",
          type: "bar",
          stack: "waterfall",
          barMaxWidth: 28,
          data: barValues,
        },
      ],
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    data,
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
