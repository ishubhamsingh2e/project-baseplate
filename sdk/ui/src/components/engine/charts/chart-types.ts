import type * as React from "react";
import type { EChartsOption } from "echarts";
import type { ChartConfig } from "./use-chart-theme";
import type { ChartAnimationPreset } from "./chart-defaults";

export interface ChartSeriesItem {
  key: string;
  label?: string;
  color?: string;
  dashed?: boolean;
  showArea?: boolean;
  yAxisIndex?: 0 | 1;
}

export interface BaseCartesianChartProps<TData extends Record<string, any>> {
  data: TData[];
  xKey: keyof TData & string;
  series: ChartSeriesItem[];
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
  yAxisFormatter?: (value: number) => string;
  className?: string;
  animationPreset?: ChartAnimationPreset;
  optionOverrides?: EChartsOption;
}
