import type { EChartsOption } from "echarts";
import type { ChartThemeTokens } from "./use-chart-theme";

export function getChartAnimationOption(
  reducedMotion: boolean,
): Partial<EChartsOption> {
  if (reducedMotion) {
    return { animation: false };
  }
  return {
    animation: true,
    animationDuration: 450,
    animationEasing: "cubicOut",
    animationDurationUpdate: 250,
    animationEasingUpdate: "cubicOut",
    animationDelay: (idx: number) => Math.min(idx * 12, 120),
  };
}

export function buildChartTooltip(
  theme: ChartThemeTokens,
  trigger: "axis" | "item" = "axis",
  valueFormatter?: (value: number | string, seriesName?: string) => string,
): EChartsOption["tooltip"] {
  return {
    trigger,
    confine: true,
    renderMode: "html",
    transitionDuration: 0.12,
    extraCssText:
      "pointer-events: none; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);",
    backgroundColor: theme.tooltipBg,
    borderColor: theme.border,
    borderWidth: 1,
    padding: [8, 12],
    textStyle: {
      color: theme.tooltipText,
      fontSize: 12,
      fontFamily: theme.fontFamily,
    },
    axisPointer:
      trigger === "axis"
        ? {
            type: "line",
            lineStyle: {
              color: theme.border,
              type: "dashed",
            },
          }
        : undefined,
    valueFormatter: valueFormatter
      ? (val) =>
          valueFormatter(
            Array.isArray(val) ? Number(val[0] ?? 0) : (val as number | string),
          )
      : undefined,
  };
}

export function buildChartLegend(
  theme: ChartThemeTokens,
  show = true,
): EChartsOption["legend"] {
  if (!show) return { show: false };
  return {
    show: true,
    bottom: 0,
    icon: "roundRect",
    itemWidth: 10,
    itemHeight: 10,
    itemGap: 16,
    textStyle: {
      color: theme.mutedText,
      fontSize: 11,
      fontFamily: theme.fontFamily,
    },
  };
}

export function buildCartesianGrid(hasLegend: boolean): EChartsOption["grid"] {
  return {
    top: 16,
    right: 16,
    left: 12,
    bottom: hasLegend ? 36 : 16,
    containLabel: true,
  };
}

export function buildCategoryAxis(
  theme: ChartThemeTokens,
  categories: Array<string | number>,
): Record<string, unknown> {
  return {
    type: "category",
    data: categories,
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: {
      color: theme.mutedText,
      fontSize: 11,
      fontFamily: theme.fontFamily,
      margin: 10,
    },
    splitLine: { show: false },
  };
}

export function buildValueAxis(
  theme: ChartThemeTokens,
  formatter?: (value: number) => string,
): Record<string, unknown> {
  return {
    type: "value",
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: {
      color: theme.mutedText,
      fontSize: 11,
      fontFamily: theme.fontFamily,
      formatter,
    },
    splitLine: {
      lineStyle: {
        color: theme.border,
        type: "dashed",
        opacity: 0.65,
      },
    },
  };
}

export function mergeChartOption(
  base: EChartsOption,
  overrides?: EChartsOption,
): EChartsOption {
  if (!overrides) return base;
  return {
    ...base,
    ...overrides,
    grid:
      overrides.grid && base.grid && !Array.isArray(base.grid)
        ? { ...base.grid, ...overrides.grid }
        : (overrides.grid ?? base.grid),
    tooltip:
      overrides.tooltip && base.tooltip && !Array.isArray(base.tooltip)
        ? { ...base.tooltip, ...overrides.tooltip }
        : (overrides.tooltip ?? base.tooltip),
    legend:
      overrides.legend && base.legend && !Array.isArray(base.legend)
        ? { ...base.legend, ...overrides.legend }
        : (overrides.legend ?? base.legend),
  };
}
