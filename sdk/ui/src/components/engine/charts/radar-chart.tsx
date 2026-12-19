import * as React from "react";
import type { EChartsOption } from "echarts";
import { EChart } from "./echart";
import { ChartShell } from "./chart-shell";
import {
  buildChartLegend,
  buildChartTooltip,
  getChartAnimationOption,
  mergeChartOption,
  type ChartAnimationPreset,
} from "./chart-defaults";
import {
  resolveSeriesColor,
  useChartTheme,
  type ChartConfig,
} from "./use-chart-theme";

export interface RadarIndicator {
  name: string;
  max: number;
}

export interface RadarSeriesItem {
  key: string;
  label?: string;
  values: number[];
  color?: string;
}

export interface RadarChartProps {
  indicators: RadarIndicator[];
  series: RadarSeriesItem[];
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
  className?: string;
  animationPreset?: ChartAnimationPreset;
  optionOverrides?: EChartsOption;
}

export function RadarChart({
  indicators,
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
  className,
  animationPreset,
  optionOverrides,
}: RadarChartProps) {
  const theme = useChartTheme();
  const hasLegend = showLegend && series.length > 1;

  const option = React.useMemo<EChartsOption>(() => {
    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      tooltip: showTooltip ? buildChartTooltip(theme, "item") : { show: false },
      legend: buildChartLegend(theme, hasLegend),
      radar: {
        indicator: indicators,
        radius: hasLegend ? "60%" : "68%",
        center: ["50%", hasLegend ? "46%" : "50%"],
        axisName: {
          color: theme.mutedText,
          fontSize: 11,
          fontFamily: theme.fontFamily,
        },
        splitLine: {
          lineStyle: { color: theme.border, opacity: 0.7 },
        },
        splitArea: { show: false },
        axisLine: {
          lineStyle: { color: theme.border, opacity: 0.7 },
        },
      },
      series: [
        {
          type: "radar",
          data: series.map((s, idx) => {
            const color = resolveSeriesColor(
              s.key,
              idx,
              theme,
              config,
              s.color,
            );
            const name = String(config?.[s.key]?.label ?? s.label ?? s.key);
            return {
              name,
              value: s.values,
              symbol: "circle",
              symbolSize: 5,
              lineStyle: { width: 2, color },
              itemStyle: { color },
              areaStyle: { color, opacity: 0.16 },
            };
          }),
        },
      ],
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    indicators,
    series,
    config,
    theme,
    hasLegend,
    showTooltip,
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
      isEmpty={indicators.length === 0 || series.length === 0}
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
