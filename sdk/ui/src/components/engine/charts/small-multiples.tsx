import * as React from "react";
import { LineChart } from "./line-chart";
import { BarChart } from "./bar-chart";
import { AreaChart } from "./area-chart";
import type { ChartAnimationPreset } from "./chart-defaults";
import { cn } from "@/lib/utils";

export interface SmallMultiplePanel<TData extends Record<string, any>> {
  id: string;
  title: string;
  subtitle?: string;
  data: TData[];
  color?: string;
}

export interface SmallMultiplesProps<TData extends Record<string, any>> {
  panels: SmallMultiplePanel<TData>[];
  xKey: keyof TData & string;
  valueKey: keyof TData & string;
  variant?: "line" | "area" | "bar";
  columns?: 2 | 3 | 4;
  panelHeight?: number;
  syncYAxis?: boolean;
  yAxisFormatter?: (value: number) => string;
  valueFormatter?: (value: number | string) => string;
  animationPreset?: ChartAnimationPreset;
  className?: string;
}

export function SmallMultiples<TData extends Record<string, any>>({
  panels,
  xKey,
  valueKey,
  variant = "line",
  columns = 3,
  panelHeight = 175,
  syncYAxis = true,
  yAxisFormatter,
  valueFormatter,
  animationPreset,
  className,
}: SmallMultiplesProps<TData>) {
  const sharedMax = React.useMemo(() => {
    if (!syncYAxis) return undefined;
    let maxVal = 0;
    for (const panel of panels) {
      for (const row of panel.data) {
        const v = Number(row[valueKey] ?? 0);
        if (v > maxVal) maxVal = v;
      }
    }
    return maxVal > 0 ? Math.ceil(maxVal * 1.1) : undefined;
  }, [panels, valueKey, syncYAxis]);

  const gridClass =
    columns === 4
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
      : columns === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  const ChartComponent =
    variant === "bar" ? BarChart : variant === "area" ? AreaChart : LineChart;

  return (
    <div className={cn("grid gap-3", gridClass, className)}>
      {panels.map((panel) => (
        <ChartComponent
          key={panel.id}
          title={panel.title}
          description={panel.subtitle}
          data={panel.data}
          xKey={xKey}
          series={[{ key: valueKey, label: panel.title, color: panel.color }]}
          showLegend={false}
          height={panelHeight}
          yAxisFormatter={yAxisFormatter}
          valueFormatter={valueFormatter}
          animationPreset={animationPreset}
          optionOverrides={
            sharedMax !== undefined ? { yAxis: { max: sharedMax } } : undefined
          }
        />
      ))}
    </div>
  );
}
