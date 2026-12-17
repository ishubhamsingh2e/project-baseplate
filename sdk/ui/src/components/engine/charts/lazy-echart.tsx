import * as React from "react";
import type { EChartProps } from "./echart";
import { ChartSkeleton as LazyChartFallback } from "./chart-skeleton";

export { LazyChartFallback };

const LazyEChartInner = React.lazy(() => import("./echart"));

/**
 * Suspense-wrapped lazy EChart component for heavy analytics dashboards.
 */
export function LazyEChart(props: EChartProps) {
  return (
    <React.Suspense
      fallback={<LazyChartFallback className={props.className} />}
    >
      <LazyEChartInner {...props} />
    </React.Suspense>
  );
}
