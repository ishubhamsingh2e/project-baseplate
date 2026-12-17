import * as React from "react";
import { ArrowUpRight, TrendDown, TrendUp } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WorkspacePageLayout } from "../layouts";

export interface DashboardFilters {
  dateFrom: string;
  dateTo: string;
  scopeId: string;
  search: string;
}

interface DashboardFilterContextValue {
  filters: DashboardFilters;
  setFilters: React.Dispatch<React.SetStateAction<DashboardFilters>>;
  updateFilter: <K extends keyof DashboardFilters>(
    key: K,
    value: DashboardFilters[K],
  ) => void;
}

const DashboardFilterContext =
  React.createContext<DashboardFilterContextValue | null>(null);

export function useDashboardFilters(): DashboardFilterContextValue {
  const ctx = React.useContext(DashboardFilterContext);
  if (!ctx) {
    throw new Error(
      "useDashboardFilters must be used inside a <DashboardPage />",
    );
  }
  return ctx;
}

export interface DashboardPageProps {
  title: string;
  subtitle?: string;
  initialFilters?: Partial<DashboardFilters>;
  headerActions?: React.ReactNode;
  filterBar?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Standard Bento-grid dashboard layout with shared global filter state for KPIs, ECharts, and drill-downs.
 */
export function DashboardPage({
  title,
  subtitle,
  initialFilters,
  headerActions,
  filterBar,
  children,
  className,
}: DashboardPageProps) {
  const [filters, setFilters] = React.useState<DashboardFilters>({
    dateFrom: initialFilters?.dateFrom ?? "",
    dateTo: initialFilters?.dateTo ?? "",
    scopeId: initialFilters?.scopeId ?? "",
    search: initialFilters?.search ?? "",
  });

  const updateFilter = React.useCallback(
    <K extends keyof DashboardFilters>(key: K, value: DashboardFilters[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const value = React.useMemo(
    () => ({ filters, setFilters, updateFilter }),
    [filters, updateFilter],
  );

  return (
    <DashboardFilterContext.Provider value={value}>
      <WorkspacePageLayout
        title={title}
        subtitle={subtitle}
        headerActions={headerActions}
        contentClassName={cn("space-y-4 p-4 sm:p-6", className)}
      >
        {filterBar}
        {children}
      </WorkspacePageLayout>
    </DashboardFilterContext.Provider>
  );
}

export function BentoGrid({
  children,
  columns = 12,
  className,
}: {
  children: React.ReactNode;
  columns?: 4 | 6 | 12;
  className?: string;
}) {
  const colsClass =
    columns === 4
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
      : columns === 6
        ? "grid-cols-1 sm:grid-cols-3 lg:grid-cols-6"
        : "grid-cols-1 sm:grid-cols-6 lg:grid-cols-12";
  return <div className={cn("grid gap-4", colsClass, className)}>{children}</div>;
}

const SPAN_CLASS: Record<number, string> = {
  3: "lg:col-span-3",
  4: "lg:col-span-4",
  6: "lg:col-span-6",
  8: "lg:col-span-8",
  12: "lg:col-span-12",
};

export function BentoCard({
  title,
  description,
  colSpan = 6,
  action,
  onDrillDown,
  drillDownLabel = "View details",
  children,
  className,
}: {
  title?: string;
  description?: string;
  colSpan?: 3 | 4 | 6 | 8 | 12;
  action?: React.ReactNode;
  onDrillDown?: () => void;
  drillDownLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "col-span-1 sm:col-span-6 flex flex-col rounded-lg border border-border bg-card p-4",
        SPAN_CLASS[colSpan] ?? "lg:col-span-6",
        className,
      )}
    >
      {(title || action || onDrillDown) && (
        <header className="mb-3 flex items-start justify-between gap-2">
          <div>
            {title && (
              <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            )}
            {description && (
              <p className="text-xs text-muted-foreground">{description}</p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {action}
            {onDrillDown && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onClick={onDrillDown}
              >
                <span>{drillDownLabel}</span>
                <ArrowUpRight className="size-3.5" />
              </Button>
            )}
          </div>
        </header>
      )}
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

export function KpiCard({
  label,
  value,
  delta,
  deltaDirection = "neutral",
  hint,
  colSpan = 3,
  onDrillDown,
}: {
  label: string;
  value: string | number;
  delta?: string;
  deltaDirection?: "up" | "down" | "neutral";
  hint?: string;
  colSpan?: 3 | 4 | 6;
  onDrillDown?: () => void;
}) {
  const baseClass = cn(
    "col-span-1 sm:col-span-3 rounded-lg border border-border bg-card p-4 transition-colors",
    SPAN_CLASS[colSpan] ?? "lg:col-span-3",
  );

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        {delta && (
          <Badge
            variant={
              deltaDirection === "up"
                ? "default"
                : deltaDirection === "down"
                  ? "destructive"
                  : "secondary"
            }
            className="gap-1 text-[10px]"
          >
            {deltaDirection === "up" && <TrendUp className="size-3" />}
            {deltaDirection === "down" && <TrendDown className="size-3" />}
            <span>{delta}</span>
          </Badge>
        )}
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-foreground">
        {value}
      </div>
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </>
  );

  if (onDrillDown) {
    return (
      <button
        type="button"
        onClick={onDrillDown}
        className={cn(baseClass, "text-left cursor-pointer hover:border-foreground/30")}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
