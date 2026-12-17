import * as React from "react";

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode;
    icon?: React.ComponentType;
  } & (
    | { color?: string; theme?: never }
    | { color?: never; theme: { light: string; dark: string } }
  )
>;

export interface ChartThemeTokens {
  isDark: boolean;
  reducedMotion: boolean;
  palette: string[];
  primary: string;
  text: string;
  mutedText: string;
  border: string;
  card: string;
  tooltipBg: string;
  tooltipText: string;
  fontFamily: string;
}

const FALLBACK_LIGHT_PALETTE = [
  "#3b82f6",
  "#2563eb",
  "#1d4ed8",
  "#1e40af",
  "#1e3a8a",
];

const FALLBACK_DARK_PALETTE = [
  "#60a5fa",
  "#3b82f6",
  "#2563eb",
  "#1d4ed8",
  "#93c5fd",
];

let probeCtx: CanvasRenderingContext2D | null = null;
const colorCache = new Map<string, string>();

/**
 * Resolves any CSS color / oklch() / var(--token) into an #rrggbb or rgba() string
 * via 1x1 Canvas2D getImageData so ECharts zrender hover/emphasis color math always works.
 */
export function resolveCssColor(input: string, fallback: string): string {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return fallback;
  }

  let raw = input.trim();
  if (raw.startsWith("var(")) {
    const match = raw.match(/^var\(\s*(--[^,\s)]+)/);
    if (match) {
      const computed = getComputedStyle(document.documentElement)
        .getPropertyValue(match[1])
        .trim();
      if (computed) raw = computed;
    }
  }

  if (!raw) return fallback;
  const cached = colorCache.get(raw);
  if (cached) return cached;

  try {
    if (!probeCtx) {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      probeCtx = canvas.getContext("2d", { willReadFrequently: true });
    }
    if (probeCtx) {
      probeCtx.clearRect(0, 0, 1, 1);
      probeCtx.fillStyle = fallback;
      probeCtx.fillStyle = raw;
      probeCtx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = probeCtx.getImageData(0, 0, 1, 1).data;
      const resolved =
        a === 255
          ? `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`
          : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
      colorCache.set(raw, resolved);
      return resolved;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

function readCssVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return raw ? resolveCssColor(raw, fallback) : fallback;
}

function readThemeTokens(): ChartThemeTokens {
  if (typeof window === "undefined") {
    return {
      isDark: false,
      reducedMotion: false,
      palette: FALLBACK_LIGHT_PALETTE,
      primary: "#3b82f6",
      text: "#0f172a",
      mutedText: "#64748b",
      border: "#e2e8f0",
      card: "#ffffff",
      tooltipBg: "#ffffff",
      tooltipText: "#0f172a",
      fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    };
  }

  const isDark = document.documentElement.classList.contains("dark");
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const fallbackPalette = isDark
    ? FALLBACK_DARK_PALETTE
    : FALLBACK_LIGHT_PALETTE;

  return {
    isDark,
    reducedMotion,
    palette: [
      readCssVar("--chart-1", fallbackPalette[0]),
      readCssVar("--chart-2", fallbackPalette[1]),
      readCssVar("--chart-3", fallbackPalette[2]),
      readCssVar("--chart-4", fallbackPalette[3]),
      readCssVar("--chart-5", fallbackPalette[4]),
    ],
    primary: readCssVar("--primary", fallbackPalette[0]),
    text: readCssVar("--foreground", isDark ? "#f8fafc" : "#0f172a"),
    mutedText: readCssVar("--muted-foreground", isDark ? "#94a3b8" : "#64748b"),
    border: readCssVar(
      "--border",
      isDark ? "rgba(255,255,255,0.12)" : "#e2e8f0",
    ),
    card: readCssVar("--card", isDark ? "#18181b" : "#ffffff"),
    tooltipBg: readCssVar("--popover", isDark ? "#18181b" : "#ffffff"),
    tooltipText: readCssVar(
      "--popover-foreground",
      isDark ? "#f8fafc" : "#0f172a",
    ),
    fontFamily:
      getComputedStyle(document.body).fontFamily ||
      "Inter, ui-sans-serif, system-ui, sans-serif",
  };
}

/**
 * Resolves a series color from ChartConfig or explicit color override with theme awareness.
 */
export function resolveSeriesColor(
  key: string,
  index: number,
  theme: ChartThemeTokens,
  config?: ChartConfig,
  explicitColor?: string,
): string {
  const fallback = theme.palette[index % theme.palette.length];
  if (explicitColor) {
    return resolveCssColor(explicitColor, fallback);
  }
  const entry = config?.[key];
  if (entry) {
    if (entry.theme) {
      return resolveCssColor(
        theme.isDark ? entry.theme.dark : entry.theme.light,
        fallback,
      );
    }
    if (entry.color) {
      return resolveCssColor(entry.color, fallback);
    }
  }
  return fallback;
}

const DEFAULT_SERVER_TOKENS: ChartThemeTokens = {
  isDark: false,
  reducedMotion: false,
  palette: FALLBACK_LIGHT_PALETTE,
  primary: "#3b82f6",
  text: "#0f172a",
  mutedText: "#64748b",
  border: "#e2e8f0",
  card: "#ffffff",
  tooltipBg: "#ffffff",
  tooltipText: "#0f172a",
  fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
};

let cachedTokens: ChartThemeTokens = DEFAULT_SERVER_TOKENS;
let cachedKey = "";
const themeListeners = new Set<() => void>();
let sharedObserver: MutationObserver | null = null;
let sharedMotionQuery: MediaQueryList | null = null;

function notifyThemeListeners() {
  const next = readThemeTokens();
  const key = `${next.isDark}|${next.reducedMotion}|${next.primary}|${next.text}|${next.card}|${next.palette.join(",")}`;
  if (key !== cachedKey) {
    cachedKey = key;
    cachedTokens = next;
    for (const listener of themeListeners) {
      listener();
    }
  }
}

function subscribeToTheme(listener: () => void): () => void {
  themeListeners.add(listener);

  if (typeof window !== "undefined" && !sharedObserver) {
    cachedTokens = readThemeTokens();
    cachedKey = `${cachedTokens.isDark}|${cachedTokens.reducedMotion}|${cachedTokens.primary}|${cachedTokens.text}|${cachedTokens.card}|${cachedTokens.palette.join(",")}`;

    sharedObserver = new MutationObserver(notifyThemeListeners);
    sharedObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    sharedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    sharedMotionQuery.addEventListener("change", notifyThemeListeners);
  }

  return () => {
    themeListeners.delete(listener);
    if (themeListeners.size === 0 && sharedObserver) {
      sharedObserver.disconnect();
      sharedObserver = null;
      sharedMotionQuery?.removeEventListener("change", notifyThemeListeners);
      sharedMotionQuery = null;
    }
  };
}

function getThemeSnapshot(): ChartThemeTokens {
  if (typeof window === "undefined") return DEFAULT_SERVER_TOKENS;
  if (!cachedKey) {
    cachedTokens = readThemeTokens();
    cachedKey = `${cachedTokens.isDark}|${cachedTokens.reducedMotion}|${cachedTokens.primary}|${cachedTokens.text}|${cachedTokens.card}|${cachedTokens.palette.join(",")}`;
  }
  return cachedTokens;
}

function getServerThemeSnapshot(): ChartThemeTokens {
  return DEFAULT_SERVER_TOKENS;
}

/**
 * Reactive hook observing .dark class changes and prefers-reduced-motion so all
 * ECharts instances re-theme cleanly without remounting.
 */
export function useChartTheme(): ChartThemeTokens {
  return React.useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );
}
