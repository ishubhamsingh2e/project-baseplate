import * as React from "react";
import type { EChartsOption } from "echarts";
import { EChart } from "./echart";
import { ChartShell } from "./chart-shell";
import {
  buildCartesianGrid,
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

export interface ScatterQuadrants {
  x?: number;
  y?: number;
}

export interface ScatterChartProps<TData extends Record<string, any>> {
  data: TData[];
  xKey: keyof TData & string;
  yKey: keyof TData & string;
  sizeKey?: keyof TData & string;
  groupKey?: keyof TData & string;
  quadrants?: ScatterQuadrants;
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
  xAxisFormatter?: (value: number) => string;
  yAxisFormatter?: (value: number) => string;
  className?: string;
  animationPreset?: ChartAnimationPreset;
  optionOverrides?: EChartsOption;
}

export function ScatterChart<TData extends Record<string, any>>({
  data,
  xKey,
  yKey,
  sizeKey,
  groupKey,
  quadrants,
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
  xAxisFormatter,
  yAxisFormatter,
  className,
  animationPreset,
  optionOverrides,
}: ScatterChartProps<TData>) {
  const theme = useChartTheme();

  const option = React.useMemo<EChartsOption>(() => {
    const groups = new Map<string, TData[]>();
    for (const row of data) {
      const g = groupKey ? String(row[groupKey] ?? "Series") : "Series";
      const list = groups.get(g) ?? [];
      list.push(row);
      groups.set(g, list);
    }

    const hasLegend = showLegend && groups.size > 1;
    const seriesEntries = Array.from(groups.entries());

    const base: EChartsOption = {
      ...getChartAnimationOption(theme.reducedMotion, animationPreset),
      grid: buildCartesianGrid(hasLegend),
      tooltip: showTooltip ? buildChartTooltip(theme, "item") : { show: false },
      legend: buildChartLegend(theme, hasLegend),
      xAxis: buildValueAxis(theme, xAxisFormatter) as EChartsOption["xAxis"],
      yAxis: buildValueAxis(theme, yAxisFormatter) as EChartsOption["yAxis"],
      series: seriesEntries.map(([group, rows], idx) => {
        const color = resolveSeriesColor(group, idx, theme, config);
        const name = String(config?.[group]?.label ?? group);
        return {
          name,
          type: "scatter",
          symbolSize: (val: unknown) => {
            if (!sizeKey || !Array.isArray(val)) return 10;
            const raw = Number(val[2] ?? 10);
            return Math.max(8, Math.min(28, raw));
          },
          itemStyle: {
            color,
            opacity: 0.85,
          },
          data: rows.map((r) =>
            sizeKey
              ? [
                  Number(r[xKey] ?? 0),
                  Number(r[yKey] ?? 0),
                  Number(r[sizeKey] ?? 10),
                ]
              : [Number(r[xKey] ?? 0), Number(r[yKey] ?? 0)],
          ),
          markLine:
            idx === 0 && quadrants
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: {
                    color: theme.mutedText,
                    type: "dashed",
                    opacity: 0.6,
                  },
                  data: [
                    ...(quadrants.x !== undefined
                      ? [{ xAxis: quadrants.x }]
                      : []),
                    ...(quadrants.y !== undefined
                      ? [{ yAxis: quadrants.y }]
                      : []),
                  ],
                }
              : undefined,
        };
      }),
    };

    return mergeChartOption(base, optionOverrides);
  }, [
    data,
    xKey,
    yKey,
    sizeKey,
    groupKey,
    quadrants,
    config,
    theme,
    showLegend,
    showTooltip,
    xAxisFormatter,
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
