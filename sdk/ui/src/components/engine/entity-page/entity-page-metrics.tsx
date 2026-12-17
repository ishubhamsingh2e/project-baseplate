import { useEntityPage } from "./entity-page-context";
import { Sparkline } from "@/components/engine/charts/sparkline";
import { Skeleton } from "@/components/ui/skeleton";
import {
  TrendUp as TrendingUp,
  TrendDown as TrendingDown,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface EntityPageMetricsProps {
  className?: string;
  isLoading?: boolean;
  count?: number;
}

export function EntityPageMetricsSkeleton({
  count = 4,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 shrink-0 font-sans select-none",
        className,
      )}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-lg border border-border/80 bg-card p-2.5 px-3.5"
        >
          <div className="flex items-center justify-between">
            <div className="space-y-1.5 flex-1 pr-2">
              <Skeleton className="h-3 w-24" />
              <div className="flex items-baseline gap-2">
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-4 w-12 rounded-sm" />
              </div>
            </div>
            <Skeleton className="h-7 w-20 rounded shrink-0 opacity-60" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EntityPageMetrics({
  className,
  isLoading: propIsLoading,
  count = 4,
}: EntityPageMetricsProps) {
  const {
    metrics,
    isLoading: contextIsLoading,
    isMetricsLoading,
  } = useEntityPage();

  const loading = propIsLoading ?? isMetricsLoading ?? contextIsLoading;

  if (loading) {
    return (
      <EntityPageMetricsSkeleton
        count={metrics?.length || count}
        className={className}
      />
    );
  }

  if (!metrics || metrics.length === 0) return null;

  return (
    <div
      className={cn(
        "grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 shrink-0 font-sans select-none",
        className,
      )}
    >
      {metrics.map((m) => (
        <div
          key={m.title}
          className="rounded-lg border border-border/80 bg-card p-2.5 px-3.5"
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-medium text-muted-foreground">
                {m.title}
              </span>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-mono text-lg font-bold tracking-tight text-foreground">
                  {m.value}
                </span>
                {m.change && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded-sm border px-1.5 py-0.2 font-mono text-[9px] font-semibold",
                      m.trend === "up" &&
                        "border-emerald-500/20 bg-emerald-500/10 text-emerald-500",
                      m.trend === "down" &&
                        "border-rose-500/20 bg-rose-500/10 text-rose-500",
                      (!m.trend || m.trend === "neutral") &&
                        "border-border/60 bg-muted text-muted-foreground",
                    )}
                  >
                    {m.trend === "up" && <TrendingUp className="size-2.5" />}
                    {m.trend === "down" && (
                      <TrendingDown className="size-2.5" />
                    )}
                    {m.change}
                  </span>
                )}
              </div>
            </div>
            {m.sparkline && m.sparkline.length > 1 && (
              <Sparkline
                data={m.sparkline}
                color={
                  m.sparklineColor ||
                  (m.trend === "down" ? "text-rose-500" : "text-emerald-500")
                }
              />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
