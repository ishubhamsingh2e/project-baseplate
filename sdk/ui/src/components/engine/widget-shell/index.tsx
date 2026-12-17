import * as React from "react";
import {
  Warning as AlertTriangle,
  Tray as Inbox,
  ArrowsClockwise as RefreshCw,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface WidgetShellProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: {
    label: string;
    variant?: "default" | "secondary" | "outline" | "destructive";
    className?: string;
  };
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: {
    label: string;
    onClick: () => void;
  };
  suspenseFallback?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  minHeightClass?: string;
  children: React.ReactNode;
}

export function WidgetShellSkeleton({
  minHeightClass = "min-h-[220px]",
  className,
}: {
  minHeightClass?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 p-4",
        minHeightClass,
        className,
      )}
    >
      <div className="space-y-2">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
      <Skeleton className="flex-1 w-full rounded-md" />
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-16" />
      </div>
    </div>
  );
}

function WidgetShellHeader({
  title,
  subtitle,
  badge,
  actions,
}: Pick<WidgetShellProps, "title" | "subtitle" | "badge" | "actions">) {
  if (!title && !subtitle && !badge && !actions) return null;

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/20 px-4 py-2.5 shrink-0">
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2">
          {title && (
            <h3 className="text-xs font-semibold text-foreground truncate">
              {title}
            </h3>
          )}
          {badge && (
            <Badge
              variant={badge.variant || "outline"}
              className={cn(
                "font-mono text-[9px] px-1.5 py-0 h-4",
                badge.className,
              )}
            >
              {badge.label}
            </Badge>
          )}
        </div>
        {subtitle && (
          <p className="text-[11px] text-muted-foreground truncate">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-1.5 shrink-0">{actions}</div>
      )}
    </header>
  );
}

function WidgetShellError({
  errorMessage,
  onRetry,
  minHeightClass,
}: {
  errorMessage?: string;
  onRetry?: () => void;
  minHeightClass: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center p-4",
        minHeightClass,
      )}
    >
      <div className="mb-2.5 flex size-10 items-center justify-center rounded-full bg-rose-500/10">
        <AlertTriangle className="size-4 text-rose-500" />
      </div>
      <p className="text-xs font-semibold text-foreground">
        Widget failed to load
      </p>
      <p className="mt-1 max-w-xs text-[11px] text-muted-foreground">
        {errorMessage || "Could not retrieve widget dataset."}
      </p>
      {onRetry && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="mt-3 h-7 gap-1.5 font-mono text-xs cursor-pointer"
        >
          <RefreshCw className="size-3" />
          <span>Retry</span>
        </Button>
      )}
    </div>
  );
}

function WidgetShellEmpty({
  emptyTitle,
  emptyDescription,
  emptyAction,
  minHeightClass,
}: {
  emptyTitle: string;
  emptyDescription: string;
  emptyAction?: { label: string; onClick: () => void };
  minHeightClass: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center p-4",
        minHeightClass,
      )}
    >
      <div className="mb-2.5 flex size-10 items-center justify-center rounded-full bg-muted">
        <Inbox className="size-4 text-muted-foreground" />
      </div>
      <p className="text-xs font-semibold text-foreground">{emptyTitle}</p>
      <p className="mt-1 max-w-xs text-[11px] text-muted-foreground">
        {emptyDescription}
      </p>
      {emptyAction && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={emptyAction.onClick}
          className="mt-3 h-7 font-mono text-xs cursor-pointer"
        >
          {emptyAction.label}
        </Button>
      )}
    </div>
  );
}

/**
 * Standardized Tier 2 widget container enforcing uniform lifecycles:
 * header metadata, loading skeleton, error/retry, empty state, Suspense boundary, and footer.
 */
export function WidgetShell({
  title,
  subtitle,
  badge,
  actions,
  footer,
  isLoading = false,
  isError = false,
  errorMessage,
  onRetry,
  isEmpty = false,
  emptyTitle = "No data available",
  emptyDescription = "Adjust filters or wait for new incoming records.",
  emptyAction,
  suspenseFallback,
  className,
  contentClassName,
  minHeightClass = "min-h-[220px]",
  children,
}: WidgetShellProps) {
  const renderBody = () => {
    if (isLoading) {
      return (
        <WidgetShellSkeleton minHeightClass={minHeightClass} className="p-0" />
      );
    }
    if (isError) {
      return (
        <WidgetShellError
          errorMessage={errorMessage}
          onRetry={onRetry}
          minHeightClass={minHeightClass}
        />
      );
    }
    if (isEmpty) {
      return (
        <WidgetShellEmpty
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          emptyAction={emptyAction}
          minHeightClass={minHeightClass}
        />
      );
    }
    return (
      <React.Suspense
        fallback={
          suspenseFallback || (
            <WidgetShellSkeleton
              minHeightClass={minHeightClass}
              className="p-0"
            />
          )
        }
      >
        {children}
      </React.Suspense>
    );
  };

  return (
    <section
      data-slot="widget-shell"
      className={cn(
        "flex flex-col rounded-lg border border-border/80 bg-card text-card-foreground shadow-2xs overflow-hidden font-sans",
        className,
      )}
    >
      <WidgetShellHeader
        title={title}
        subtitle={subtitle}
        badge={badge}
        actions={actions}
      />
      <div className={cn("flex-1 min-h-0 p-4", contentClassName)}>
        {renderBody()}
      </div>
      {footer && (
        <footer className="border-t border-border/60 bg-muted/10 px-4 py-2 text-[11px] text-muted-foreground shrink-0">
          {footer}
        </footer>
      )}
    </section>
  );
}
