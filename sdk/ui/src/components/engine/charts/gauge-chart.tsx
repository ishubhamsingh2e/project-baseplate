import * as React from "react";
import type { EChartsOption } from "echarts";
import { EChart } from "./echart";
import { ChartShell } from "./chart-shell";
import {
  getChartAnimationOption,
  mergeChartOption,
  type ChartAnimationPreset,
} from "./chart-defaults";
import { resolveCssColor, useChartTheme } from "./use-chart-theme";

export interface GaugeChartProps {
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  label?: string;
  color?: string;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  height?: number;
  loading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  className?: string;
  animationPreset?: ChartAnimationPreset;
  optionOverrides?: EChartsOption;
}

export function GaugeChart({
  value,
  min = 0,
  max = 100,
  unit = "%",
  label,
  color,
  title,
  description,
  actions,
  height = 260,
  loading = false,
  isError = false,
  errorMessage,
  onRetry,
  className,
  animationPreset,
  optionOverrides,
}: GaugeChartProps) {
  const theme = useChartTheme();

  const option = React.useMemo<EChartsOption>(() => {
    const activeColor = color
      ? resolveCssColor(color, theme.primary)
      : theme.primary;

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      series: [
        {
          type: "gauge",
          min,
          max,
          startAngle: 210,
          endAngle: -30,
          radius: "88%",
          center: ["50%", "58%"],
          progress: {
            show: true,
            width: 12,
            roundCap: true,
            itemStyle: { color: activeColor },
          },
          pointer: { show: false },
          axisLine: {
            roundCap: true,
            lineStyle: {
              width: 12,
              color: [[1, theme.border]],
            },
          },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          title: {
            show: Boolean(label),
            offsetCenter: [0, "26%"],
            color: theme.mutedText,
            fontSize: 12,
            fontFamily: theme.fontFamily,
          },
          detail: {
            valueAnimation:
              !theme.reducedMotion && animationPreset !== "none",
            offsetCenter: [0, "-4%"],
            fontSize: 26,
            fontWeight: 700,
            fontFamily: theme.fontFamily,
            color: theme.text,
            formatter: (val: number) => `${Math.round(val)}${unit}`,
          },
          data: [{ value, name: label ?? "" }],
        },
      ],
    };

    return mergeChartOption(base, optionOverrides);
  }, [value, min, max, unit, label, color, theme, animationPreset, optionOverrides]);

  return (
    <ChartShell
      title={title}
      description={description}
      actions={actions}
      height={height}
      loading={loading}
      isError={isError}
      errorMessage={errorMessage}
      onRetry={onRetry}
      className={className}
    >
      <EChart option={option} className="h-full min-h-0" />
    </ChartShell>
  );
}
