import * as React from "react";
import type { ECharts } from "echarts/core";
import type { EChartsOption } from "echarts";
import { cn } from "@/lib/utils";
import { ChartSkeleton } from "./chart-skeleton";
import { getEChartsRuntime } from "./echarts-runtime";

export { ChartSkeleton };

export interface EChartProps {
  option: EChartsOption;
  className?: string;
  style?: React.CSSProperties;
  loading?: boolean;
  onChartReady?: (instance: ECharts) => void;
  onPointClick?: (params: unknown) => void;
}

/**
 * Dynamically code-splits tree-shaken Apache ECharts on mount and manages the full instance lifecycle:
 * lazy runtime load -> ResizeObserver -> option updates -> dispose() on unmount.
 */
export function EChart({
  option,
  className,
  style,
  loading = false,
  onChartReady,
  onPointClick,
}: EChartProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const chartInstanceRef = React.useRef<ECharts | null>(null);
  const [isChunkLoading, setIsChunkLoading] = React.useState(true);
  const onChartReadyRef = React.useRef(onChartReady);
  const onPointClickRef = React.useRef(onPointClick);

  React.useEffect(() => {
    onChartReadyRef.current = onChartReady;
    onPointClickRef.current = onPointClick;
  }, [onChartReady, onPointClick]);

  // Dynamically load tree-shaken echarts runtime and initialize/update instance
  React.useEffect(() => {
    let isCancelled = false;

    async function mountOrUpdateChart() {
      if (!containerRef.current) return;

      const runtime = await getEChartsRuntime();
      if (isCancelled || !containerRef.current) return;

      if (!chartInstanceRef.current) {
        const chart = runtime.init(containerRef.current, undefined, {
          renderer: "canvas",
        });
        chart.on("click", (params) => {
          onPointClickRef.current?.(params);
        });
        chartInstanceRef.current = chart;
        onChartReadyRef.current?.(chart);
      }

      chartInstanceRef.current.setOption(option as any, {
        notMerge: true,
        lazyUpdate: true,
      });

      if (loading) {
        chartInstanceRef.current.showLoading("default", {
          text: "Loading...",
          color: "var(--primary)",
          maskColor: "rgba(0, 0, 0, 0.08)",
        });
      } else {
        chartInstanceRef.current.hideLoading();
      }

      setIsChunkLoading(false);
    }

    void mountOrUpdateChart();

    return () => {
      isCancelled = true;
    };
  }, [option, loading]);

  // Handle container resize via ResizeObserver (coalesced via rAF + trailing debounce to prevent animation stutter)
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId: number | null = null;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const resizeObserver = new ResizeObserver(() => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          chartInstanceRef.current?.resize();
          rafId = null;
        });
      }, 140);
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      if (debounceTimer) clearTimeout(debounceTimer);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  // Dispose chart instance cleanly on unmount
  React.useEffect(() => {
    return () => {
      chartInstanceRef.current?.dispose();
      chartInstanceRef.current = null;
    };
  }, []);

  return (
    <div
      className={cn("relative w-full h-full min-h-0", className)}
      style={style}
    >
      {isChunkLoading && <ChartSkeleton className="absolute inset-0 z-10" />}
      <div
        ref={containerRef}
        className="w-full h-full min-h-0"
        data-slot="echart-container"
      />
    </div>
  );
}

export default EChart;
