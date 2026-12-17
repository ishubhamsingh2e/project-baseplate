import * as React from "react";
import { Button } from "@/components/ui/button";
import { ChartSkeleton } from "./chart-skeleton";
import { cn } from "@/lib/utils";
import {
  ArrowsClockwise,
  WarningCircle,
  ChartLine,
} from "@phosphor-icons/react";

export interface ChartShellProps {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  height?: number;
  loading?: boolean;
  isEmpty?: boolean;
  emptyMessage?: string;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  className?: string;
  children: React.ReactNode;
}

export function ChartShell({
  title,
  description,
  actions,
  height = 280,
  loading = false,
  isEmpty = false,
  emptyMessage = "No chart data available.",
  isError = false,
  errorMessage = "Failed to load chart data.",
  onRetry,
  className,
  children,
}: ChartShellProps) {
  const hasHeader = Boolean(title || description || actions);

  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border border-border/80 bg-card text-card-foreground",
        className,
      )}
    >
      {hasHeader && (
        <div className="flex items-start justify-between gap-3 border-b border-border/50 px-4 py-3">
          <div className="min-w-0 space-y-0.5">
            {title && (
              <h3 className="truncate text-sm font-semibold tracking-tight">
                {title}
              </h3>
            )}
            {description && (
              <p className="truncate text-xs text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>
      )}

      <div className="relative w-full p-3" style={{ height }}>
        {loading ? (
          <ChartSkeleton className="h-full min-h-0 border-0 bg-transparent p-1" />
        ) : isError ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-muted-foreground">
            <WarningCircle className="size-6 text-destructive" />
            <p>{errorMessage}</p>
            {onRetry && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={onRetry}
                className="gap-1.5 cursor-pointer"
              >
                <ArrowsClockwise className="size-3.5" />
                <span>Retry</span>
              </Button>
            )}
          </div>
        ) : isEmpty ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <ChartLine className="size-6 opacity-50" />
            <p>{emptyMessage}</p>
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
