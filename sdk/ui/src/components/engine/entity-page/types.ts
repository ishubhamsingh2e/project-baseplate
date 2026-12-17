import React from "react";
import type { ColumnDef, VisibilityState } from "@tanstack/react-table";
import type {
  FilterDefinition,
  FilterValues,
} from "@/components/engine/filter-panel";

export interface MetricCardItem {
  title: string;
  value: string | number;
  change?: string;
  trend?: "up" | "down" | "neutral";
  trendLabel?: string;
  sparkline?: number[];
  sparklineColor?: string;
}

export type { FilterDefinition, FilterValues };

export interface BatchActionItem<TData> {
  label: string;
  icon?: React.ReactNode;
  onClick: (selectedRows: TData[]) => void;
  variant?: "default" | "destructive";
}

export interface PrimaryAction {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
}

export type TableDensity = "compact" | "standard";

export interface EntityPageProps<TData> {
  children?: React.ReactNode;
  className?: string;

  // Data & Table
  data: TData[];
  columns: ColumnDef<TData, any>[];
  totalCount?: number;
  isLoading?: boolean;
  isTableLoading?: boolean;
  isMetricsLoading?: boolean;
  isToolbarLoading?: boolean;
  isFilterLoading?: boolean;
  isHeaderLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  getRowId?: (row: TData) => string;
  onRowClick?: (row: TData) => void;
  enableSelection?: boolean;
  initialColumnVisibility?: VisibilityState;

  // Sorting & Density
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  onSortChange?: (sortBy: string, sortOrder: "asc" | "desc") => void;
  density?: TableDensity;
  onDensityChange?: (density: TableDensity) => void;

  // Search
  searchValue?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;

  // Refresh & Export
  onRefresh?: () => void;
  isRefreshing?: boolean;
  enableExport?: boolean;
  onExportCsv?: (rowsToExport: TData[], visibleColumnIds: string[]) => void;
  exportFileName?: string;

  // Filter Schema & State
  filters?: FilterDefinition[];
  filterValues?: FilterValues;
  onFilterApply?: (stagedValues: FilterValues) => void;
  onFilterReset?: () => void;
  isFilterOpen?: boolean;
  onFilterOpenChange?: (open: boolean) => void;
  filterApplyMode?: "staged" | "instant";

  // Metrics
  metrics?: MetricCardItem[];

  // Header & Empty State
  title?: string;
  description?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: PrimaryAction;

  // Actions
  primaryAction?: PrimaryAction;
  batchActions?: BatchActionItem<TData>[];
  extraActions?: React.ReactNode;

  // Mode
  mode?: "paged" | "infinite";
  page?: number;
  pageSize?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
}
