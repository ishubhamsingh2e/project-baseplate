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
import { cn } from "@/lib/utils";

export interface PieChartProps<TData extends Record<string, any>> {
  data: TData[];
  nameKey: keyof TData & string;
  valueKey: keyof TData & string;
  config?: ChartConfig;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  height?: number;
  innerRadius?: string | number;
  outerRadius?: string | number;
  padAngle?: number;
  showLegend?: boolean;
  showTooltip?: boolean;
  loading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
  valueFormatter?: (value: number | string, seriesName?: string) => string;
  heroValue?: string | number;
  heroLabel?: string;
  heroValueClassName?: string;
  heroLabelClassName?: string;
  className?: string;
  animationPreset?: ChartAnimationPreset;
  optionOverrides?: EChartsOption;
}

export function PieChart<TData extends Record<string, any>>({
  data,
  nameKey,
  valueKey,
  config,
  title,
  description,
  actions,
  height = 280,
  innerRadius = "0%",
  outerRadius = "76%",
  padAngle = 2,
  showLegend = true,
  showTooltip = true,
  loading = false,
  isError = false,
  errorMessage,
  onRetry,
  emptyMessage,
  valueFormatter,
  heroValue,
  heroLabel,
  heroValueClassName = "text-2xl font-bold tracking-tight text-foreground tabular-nums",
  heroLabelClassName = "text-[11px] font-medium text-muted-foreground",
  className,
  animationPreset,
  optionOverrides,
}: PieChartProps<TData>) {
  const theme = useChartTheme();

  const option = React.useMemo<EChartsOption>(() => {
    const seriesData = data.map((row, idx) => {
      const key = String(row[nameKey] ?? "");
      const label = String(config?.[key]?.label ?? key);
      const explicitColor =
        typeof row.fill === "string"
          ? row.fill
          : typeof row.color === "string"
            ? row.color
            : undefined;
      const color = resolveSeriesColor(key, idx, theme, config, explicitColor);
      return {
        name: label,
        value: Number(row[valueKey] ?? 0),
        itemStyle: {
          color,
          borderColor: theme.card,
          borderWidth: 2,
        },
      };
    });

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      tooltip: showTooltip
        ? buildChartTooltip(theme, "item", valueFormatter)
        : { show: false },
      legend: buildChartLegend(theme, showLegend),
      series: [
        {
          type: "pie",
          radius: [innerRadius, outerRadius],
          center: ["50%", showLegend ? "45%" : "50%"],
          padAngle,
          avoidLabelOverlap: true,
          label: { show: false },
          labelLine: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 4,
          },
          data: seriesData,
        },
      ],
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    data,
    nameKey,
    valueKey,
    config,
    theme,
    innerRadius,
    outerRadius,
    padAngle,
    showLegend,
    showTooltip,
    valueFormatter,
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
      <div className="relative h-full w-full">
        <EChart option={option} className="h-full min-h-0" />
        {(heroValue !== undefined || heroLabel) && (
          <div
            className={cn(
              "pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center",
              showLegend && "-translate-y-[5%]",
            )}
          >
            {heroValue !== undefined && (
              <span className={heroValueClassName}>{heroValue}</span>
            )}
            {heroLabel && (
              <span className={heroLabelClassName}>{heroLabel}</span>
            )}
          </div>
        )}
      </div>
    </ChartShell>
  );
}

export function DonutChart<TData extends Record<string, any>>({
  innerRadius = "62%",
  outerRadius = "84%",
  padAngle = 3,
  ...props
}: PieChartProps<TData>) {
  return (
    <PieChart
      innerRadius={innerRadius}
      outerRadius={outerRadius}
      padAngle={padAngle}
      {...props}
    />
  );
}
