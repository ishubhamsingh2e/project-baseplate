import type { EChartsOption } from "echarts";
import type { ChartThemeTokens } from "./use-chart-theme";

export type ChartAnimationPreset =
  | "emphasized"
  | "standard"
  | "realtime"
  | "expressive"
  | "none";

interface MotionPresetSpec {
  durationToken: string;
  fallbackDurationMs: number;
  easingToken: string;
  fallbackBezier: string;
  updateDurationToken: string;
  fallbackUpdateDurationMs: number;
  updateEasingToken: string;
  fallbackUpdateBezier: string;
  staggerMs: number;
  maxDelayMs: number;
}

export const CHART_ANIMATION_PRESETS: Record<
  Exclude<ChartAnimationPreset, "none">,
  MotionPresetSpec
> = {
  emphasized: {
    durationToken: "--motion-duration-long1",
    fallbackDurationMs: 450,
    easingToken: "--motion-easing-emphasized-decelerate",
    fallbackBezier: "cubic-bezier(0.05, 0.7, 0.1, 1)",
    updateDurationToken: "--motion-duration-medium1",
    fallbackUpdateDurationMs: 250,
    updateEasingToken: "--motion-easing-emphasized",
    fallbackUpdateBezier: "cubic-bezier(0.2, 0, 0, 1)",
    staggerMs: 12,
    maxDelayMs: 120,
  },
  standard: {
    durationToken: "--motion-duration-medium2",
    fallbackDurationMs: 300,
    easingToken: "--motion-easing-standard-decelerate",
    fallbackBezier: "cubic-bezier(0, 0, 0, 1)",
    updateDurationToken: "--motion-duration-short4",
    fallbackUpdateDurationMs: 200,
    updateEasingToken: "--motion-easing-standard",
    fallbackUpdateBezier: "cubic-bezier(0.2, 0, 0, 1)",
    staggerMs: 8,
    maxDelayMs: 80,
  },
  realtime: {
    durationToken: "--motion-duration-short4",
    fallbackDurationMs: 200,
    easingToken: "--motion-easing-standard-decelerate",
    fallbackBezier: "cubic-bezier(0, 0, 0, 1)",
    updateDurationToken: "--motion-duration-short3",
    fallbackUpdateDurationMs: 150,
    updateEasingToken: "--motion-easing-standard",
    fallbackUpdateBezier: "cubic-bezier(0.2, 0, 0, 1)",
    staggerMs: 0,
    maxDelayMs: 0,
  },
  expressive: {
    durationToken: "--motion-duration-extra-long1",
    fallbackDurationMs: 700,
    easingToken: "--motion-easing-emphasized-decelerate",
    fallbackBezier: "cubic-bezier(0.05, 0.7, 0.1, 1)",
    updateDurationToken: "--motion-duration-medium3",
    fallbackUpdateDurationMs: 350,
    updateEasingToken: "--motion-easing-emphasized",
    fallbackUpdateBezier: "cubic-bezier(0.2, 0, 0, 1)",
    staggerMs: 18,
    maxDelayMs: 180,
  },
};

const easingCache = new Map<string, (k: number) => number>();

function readCssToken(token: string): string {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return "";
  }
  return getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim();
}

function resolveMotionDurationMs(token: string, fallbackMs: number): number {
  const raw = readCssToken(token);
  if (!raw) return fallbackMs;
  if (raw.endsWith("ms")) {
    const parsed = Number.parseFloat(raw.slice(0, -2));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallbackMs;
  }
  if (raw.endsWith("s")) {
    const parsed = Number.parseFloat(raw.slice(0, -1));
    return Number.isFinite(parsed) && parsed >= 0 ? parsed * 1000 : fallbackMs;
  }
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallbackMs;
}

function createCubicBezierEasing(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): (k: number) => number {
  const sampleCurveX = (t: number) =>
    ((1 - 3 * x2 + 3 * x1) * t + (3 * x2 - 6 * x1)) * t * t + 3 * x1 * t;
  const sampleCurveY = (t: number) =>
    ((1 - 3 * y2 + 3 * y1) * t + (3 * y2 - 6 * y1)) * t * t + 3 * y1 * t;
  const sampleCurveDerivativeX = (t: number) =>
    (3 * (1 - 3 * x2 + 3 * x1) * t + 2 * (3 * x2 - 6 * x1)) * t + 3 * x1;

  return (k: number) => {
    if (k <= 0) return 0;
    if (k >= 1) return 1;
    let t = k;
    for (let i = 0; i < 4; i++) {
      const err = sampleCurveX(t) - k;
      if (Math.abs(err) < 1e-5) return sampleCurveY(t);
      const d = sampleCurveDerivativeX(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    t = k;
    for (let i = 0; i < 10; i++) {
      const x = sampleCurveX(t);
      if (Math.abs(x - k) < 1e-5) break;
      if (k > x) lo = t;
      else hi = t;
      t = (lo + hi) * 0.5;
    }
    return sampleCurveY(t);
  };
}

function resolveMotionEasing(
  token: string,
  fallbackBezier: string,
): (k: number) => number {
  const raw = readCssToken(token) || fallbackBezier;
  const cached = easingCache.get(raw);
  if (cached) return cached;

  const match =
    /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/i.exec(
      raw,
    );
  const fn = match
    ? createCubicBezierEasing(
        Number(match[1]),
        Number(match[2]),
        Number(match[3]),
        Number(match[4]),
      )
    : (k: number) => 1 - Math.pow(1 - k, 3);
  easingCache.set(raw, fn);
  return fn;
}

export function getChartAnimationOption(
  reducedMotion: boolean,
  preset: ChartAnimationPreset = "emphasized",
): Partial<EChartsOption> {
  if (reducedMotion || preset === "none") {
    return { animation: false };
  }
  const spec = CHART_ANIMATION_PRESETS[preset];
  return {
    animation: true,
    animationDuration: resolveMotionDurationMs(
      spec.durationToken,
      spec.fallbackDurationMs,
    ),
    animationEasing: resolveMotionEasing(
      spec.easingToken,
      spec.fallbackBezier,
    ),
    animationDurationUpdate: resolveMotionDurationMs(
      spec.updateDurationToken,
      spec.fallbackUpdateDurationMs,
    ),
    animationEasingUpdate: resolveMotionEasing(
      spec.updateEasingToken,
      spec.fallbackUpdateBezier,
    ),
    animationDelay:
      spec.staggerMs > 0
        ? (idx: number) => Math.min(idx * spec.staggerMs, spec.maxDelayMs)
        : 0,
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
    transitionDuration:
      resolveMotionDurationMs("--motion-duration-short3", 150) / 1000,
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
