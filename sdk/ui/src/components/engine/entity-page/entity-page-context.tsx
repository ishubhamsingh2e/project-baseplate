import React, {
  createContext,
  useCallback,
  useContext,
  useState,
  useMemo,
} from "react";
import { useQueryState, parseAsBoolean } from "nuqs";
import type { VisibilityState } from "@tanstack/react-table";
import {
  countActiveFilterValues,
  type FilterDefinition,
  type FilterValues,
} from "@/components/engine/filter-panel";
import type {
  EntityPageProps,
  BatchActionItem,
  PrimaryAction,
  MetricCardItem,
  TableDensity,
} from "./types";

interface EntityPageContextValue<TData = any> {
  // Data
  data: TData[];
  columns: any[];
  totalCount: number;
  isLoading: boolean;
  isTableLoading?: boolean;
  isMetricsLoading?: boolean;
  isToolbarLoading?: boolean;
  isFilterLoading?: boolean;
  isHeaderLoading?: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  getRowId?: (row: TData) => string;
  onRowClick?: (row: TData) => void;

  // Sorting & Density
  sortBy: string;
  sortOrder: "asc" | "desc";
  onSortChange?: (sortBy: string, sortOrder: "asc" | "desc") => void;
  density: TableDensity;
  setDensity: (density: TableDensity) => void;

  // Search
  searchValue: string;
  setSearchValue: (val: string) => void;
  searchPlaceholder: string;

  // Refresh & Export
  onRefresh?: () => void;
  isRefreshing: boolean;
  enableExport: boolean;
  onExportCsv?: (rowsToExport: TData[], visibleColumnIds: string[]) => void;
  exportFileName: string;

  // Filter Toggle & Panel
  isFilterOpen: boolean;
  setIsFilterOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  filters?: FilterDefinition[];
  filterValues: FilterValues;
  onFilterApply?: (values: FilterValues) => void;
  onFilterReset?: () => void;
  filterApplyMode: "staged" | "instant";
  activeFiltersCount: number;

  // Metrics
  metrics?: MetricCardItem[];

  // Header & Empty State
  title?: string;
  description?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: PrimaryAction;

  // Selection
  enableSelection: boolean;
  selectedRowIds: Record<string, boolean>;
  toggleSelectRow: (id: string) => void;
  toggleSelectAll: () => void;
  deselectAll: () => void;
  isAllSelected: boolean;
  selectedCount: number;
  selectedRowsData: TData[];

  // Actions
  primaryAction?: PrimaryAction;
  batchActions?: BatchActionItem<TData>[];
  extraActions?: React.ReactNode;

  // Columns visibility
  columnVisibility: VisibilityState;
  setColumnVisibility: React.Dispatch<React.SetStateAction<VisibilityState>>;

  // Pagination / Scroll
  mode: "paged" | "infinite";
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange?: (page: number) => void;
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore?: () => void;
}

const EntityPageContext = createContext<EntityPageContextValue | null>(null);

export function useEntityPage<TData = any>(): EntityPageContextValue<TData> {
  const ctx = useContext(EntityPageContext);
  if (!ctx) {
    throw new Error(
      "useEntityPage must be used within an <EntityPage> provider",
    );
  }
  return ctx as EntityPageContextValue<TData>;
}

function useEntityPageSelection<TData>(
  data: TData[],
  getRowId?: (row: TData) => string,
) {
  const [selectedRowIds, setSelectedRowIds] = useState<Record<string, boolean>>(
    {},
  );

  const resolveId = useCallback(
    (row: TData, idx: number): string => {
      if (getRowId) return getRowId(row);
      if (row && typeof row === "object" && "id" in row && (row as any).id) {
        return String((row as any).id);
      }
      return String(idx);
    },
    [getRowId],
  );

  const selectedCount = useMemo(
    () => Object.values(selectedRowIds).filter(Boolean).length,
    [selectedRowIds],
  );

  const selectedRowsData = useMemo(() => {
    if (selectedCount === 0) return [];
    return data.filter((row, idx) => selectedRowIds[resolveId(row, idx)]);
  }, [data, selectedRowIds, selectedCount, resolveId]);

  const isAllSelected = useMemo(() => {
    if (data.length === 0) return false;
    return data.every((row, idx) => !!selectedRowIds[resolveId(row, idx)]);
  }, [data, selectedRowIds, resolveId]);

  const toggleSelectAll = useCallback(() => {
    if (isAllSelected) {
      setSelectedRowIds({});
    } else {
      const next: Record<string, boolean> = {};
      data.forEach((row, idx) => {
        next[resolveId(row, idx)] = true;
      });
      setSelectedRowIds(next);
    }
  }, [data, isAllSelected, resolveId]);

  const toggleSelectRow = useCallback((id: string) => {
    setSelectedRowIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }, []);

  const deselectAll = useCallback(() => {
    setSelectedRowIds({});
  }, []);

  return {
    selectedRowIds,
    selectedCount,
    selectedRowsData,
    isAllSelected,
    toggleSelectAll,
    toggleSelectRow,
    deselectAll,
  };
}

export function EntityPageProvider<TData>({
  children,
  props,
}: {
  children: React.ReactNode;
  props: EntityPageProps<TData>;
}) {
  const {
    data = [],
    columns = [],
    totalCount = 0,
    isLoading = false,
    isTableLoading,
    isMetricsLoading,
    isToolbarLoading,
    isFilterLoading,
    isHeaderLoading,
    isError = false,
    errorMessage,
    onRetry,
    getRowId,
    onRowClick,
    enableSelection: propEnableSelection,
    initialColumnVisibility,
    sortBy = "",
    sortOrder = "desc",
    onSortChange,
    density: controlledDensity,
    onDensityChange,
    searchValue: controlledSearch,
    onSearchChange,
    searchPlaceholder = "Search records...",
    onRefresh,
    isRefreshing = false,
    enableExport: propEnableExport,
    onExportCsv,
    exportFileName = "baseplate-export",
    filters,
    filterValues = {},
    onFilterApply,
    onFilterReset,
    isFilterOpen: controlledFilterOpen,
    onFilterOpenChange,
    filterApplyMode = "staged",
    metrics,
    title,
    description,
    emptyTitle,
    emptyDescription,
    emptyAction,
    primaryAction,
    batchActions,
    extraActions,
    mode = "paged",
    page = 1,
    pageSize = 25,
    totalPages = 1,
    onPageChange,
    hasMore = false,
    isLoadingMore = false,
    onLoadMore,
  } = props;

  // Nuqs URL fallback when filter open state is uncontrolled
  const [isFilterOpenQuery, setIsFilterOpenQuery] = useQueryState(
    "filters",
    parseAsBoolean.withDefault(false),
  );

  const isFilterOpen =
    controlledFilterOpen !== undefined
      ? controlledFilterOpen
      : isFilterOpenQuery;

  const setIsFilterOpen = useCallback(
    (val: boolean | ((prev: boolean) => boolean)) => {
      const next = typeof val === "function" ? val(isFilterOpen) : val;
      if (onFilterOpenChange) {
        onFilterOpenChange(next);
      } else {
        void setIsFilterOpenQuery(next);
      }
    },
    [isFilterOpen, onFilterOpenChange, setIsFilterOpenQuery],
  );

  // Density state (controlled or internal)
  const [internalDensity, setInternalDensity] =
    useState<TableDensity>("compact");
  const density =
    controlledDensity !== undefined ? controlledDensity : internalDensity;
  const setDensity = useCallback(
    (next: TableDensity) => {
      if (onDensityChange) {
        onDensityChange(next);
      } else {
        setInternalDensity(next);
      }
    },
    [onDensityChange],
  );

  // Internal search state fallback if not controlled
  const [internalSearch, setInternalSearch] = useState<string>("");
  const searchValue =
    controlledSearch !== undefined ? controlledSearch : internalSearch;

  const setSearchValue = useCallback(
    (val: string) => {
      if (onSearchChange) {
        onSearchChange(val);
      } else {
        setInternalSearch(val);
      }
    },
    [onSearchChange],
  );

  // Column visibility state
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    () => initialColumnVisibility || {},
  );

  const enableSelection =
    propEnableSelection ?? Boolean(batchActions && batchActions.length > 0);
  const enableExport = propEnableExport ?? Boolean(onExportCsv);

  // Row selection state
  const {
    selectedRowIds,
    selectedCount,
    selectedRowsData,
    isAllSelected,
    toggleSelectAll,
    toggleSelectRow,
    deselectAll,
  } = useEntityPageSelection(data, getRowId);

  const activeFiltersCount = useMemo(
    () => countActiveFilterValues(filterValues),
    [filterValues],
  );

  const value = useMemo<EntityPageContextValue<TData>>(
    () => ({
      data,
      columns,
      totalCount,
      isLoading,
      isTableLoading,
      isMetricsLoading,
      isToolbarLoading,
      isFilterLoading,
      isHeaderLoading,
      isError,
      errorMessage,
      onRetry,
      getRowId,
      onRowClick,
      enableSelection,
      sortBy,
      sortOrder,
      onSortChange,
      density,
      setDensity,
      searchValue,
      setSearchValue,
      searchPlaceholder,
      onRefresh,
      isRefreshing,
      enableExport,
      onExportCsv,
      exportFileName,
      isFilterOpen,
      setIsFilterOpen,
      filters,
      filterValues,
      onFilterApply,
      onFilterReset,
      filterApplyMode,
      activeFiltersCount,
      metrics,
      title,
      description,
      emptyTitle,
      emptyDescription,
      emptyAction,
      selectedRowIds,
      toggleSelectRow,
      toggleSelectAll,
      deselectAll,
      isAllSelected,
      selectedCount,
      selectedRowsData,
      primaryAction,
      batchActions,
      extraActions,
      columnVisibility,
      setColumnVisibility,
      mode,
      page,
      pageSize,
      totalPages,
      onPageChange,
      hasMore,
      isLoadingMore,
      onLoadMore,
    }),
    [
      data,
      columns,
      totalCount,
      isLoading,
      isTableLoading,
      isMetricsLoading,
      isToolbarLoading,
      isFilterLoading,
      isHeaderLoading,
      isError,
      errorMessage,
      onRetry,
      getRowId,
      onRowClick,
      enableSelection,
      sortBy,
      sortOrder,
      onSortChange,
      density,
      setDensity,
      searchValue,
      setSearchValue,
      searchPlaceholder,
      onRefresh,
      isRefreshing,
      enableExport,
      onExportCsv,
      exportFileName,
      isFilterOpen,
      setIsFilterOpen,
      filters,
      filterValues,
      onFilterApply,
      onFilterReset,
      filterApplyMode,
      activeFiltersCount,
      metrics,
      title,
      description,
      emptyTitle,
      emptyDescription,
      emptyAction,
      selectedRowIds,
      toggleSelectRow,
      toggleSelectAll,
      deselectAll,
      isAllSelected,
      selectedCount,
      selectedRowsData,
      primaryAction,
      batchActions,
      extraActions,
      columnVisibility,
      mode,
      page,
      pageSize,
      totalPages,
      onPageChange,
      hasMore,
      isLoadingMore,
      onLoadMore,
    ],
  );

  return (
    <EntityPageContext.Provider value={value}>
      {children}
    </EntityPageContext.Provider>
  );
}
