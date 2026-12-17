import * as React from "react";
import {
  cn,
  EntityPage,
  WorkspacePageLayout,
  type ColumnDef,
  type FilterDefinition,
  type FilterValues,
  type PrimaryAction,
} from "@platform/ui";

export interface SettingsTablePageProps<TData extends Record<string, any>> {
  title: string;
  description: string;
  data: TData[];
  columns: ColumnDef<TData, any>[];
  getRowId: (row: TData) => string;
  filters?: FilterDefinition[];
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onRowClick?: (row: TData) => void;
  primaryAction?: PrimaryAction;
  extraActions?: React.ReactNode;
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  sidePanel?: React.ReactNode;
  sidePanelOpen?: boolean;
  sidePanelWidthClass?: string;
  mode?: "paged" | "infinite";
  totalCount?: number;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  enableSelection?: boolean;
  enableExport?: boolean;
  exportFileName?: string;
  onExportCsv?: (rows: TData[], visibleColumns: string[]) => void;
  serverFiltered?: boolean;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  filterValues?: FilterValues;
  onFilterApply?: (values: FilterValues) => void;
  onFilterReset?: () => void;
}

function matchesSearch<TData extends Record<string, any>>(
  row: TData,
  query: string,
): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  return Object.values(row).some((val) => {
    if (val == null) return false;
    if (Array.isArray(val)) {
      return val.some((item) => String(item).toLowerCase().includes(q));
    }
    return String(val).toLowerCase().includes(q);
  });
}

function matchesFilters<TData extends Record<string, any>>(
  row: TData,
  filters: FilterDefinition[],
  values: FilterValues,
): boolean {
  for (const def of filters) {
    const raw = values[def.id];
    if (raw === undefined || raw === null || raw === "") continue;
    const cell = row[def.id];

    if (def.type === "boolean") {
      if (raw === true && !cell) return false;
      continue;
    }
    if (def.type === "select" || def.type === "radio") {
      if (String(cell) !== String(raw)) return false;
      continue;
    }
    if (def.type === "multi-select-dropdown" && Array.isArray(raw)) {
      if (raw.length === 0) continue;
      if (Array.isArray(cell)) {
        const cellSet = new Set(cell);
        if (!raw.some((r) => cellSet.has(r))) return false;
      } else if (!raw.includes(String(cell))) {
        return false;
      }
      continue;
    }
    if (def.type === "text") {
      if (!String(cell ?? "").toLowerCase().includes(String(raw).toLowerCase())) {
        return false;
      }
      continue;
    }
    if (def.type === "date-range" && typeof raw === "object" && raw !== null) {
      const range = raw as { from?: string | Date; to?: string | Date };
      if (!cell) return false;
      const cellTime = new Date(cell).getTime();
      if (Number.isNaN(cellTime)) return false;
      if (range.from) {
        const fromDate = new Date(range.from);
        if (!Number.isNaN(fromDate.getTime())) {
          if (typeof range.from === "string" && range.from.length === 10) {
            fromDate.setHours(0, 0, 0, 0);
          }
          if (cellTime < fromDate.getTime()) return false;
        }
      }
      if (range.to) {
        const toDate = new Date(range.to);
        if (!Number.isNaN(toDate.getTime())) {
          if (typeof range.to === "string" && range.to.length === 10) {
            toDate.setHours(23, 59, 59, 999);
          }
          if (cellTime > toDate.getTime()) return false;
        }
      }
    }
  }
  return true;
}

const EMPTY_FILTERS: FilterDefinition[] = [];

export function SettingsTablePage<TData extends Record<string, any>>({
  title,
  description,
  data,
  columns,
  getRowId,
  filters = EMPTY_FILTERS,
  isLoading,
  isError,
  errorMessage,
  onRefresh,
  isRefreshing,
  onRowClick,
  primaryAction,
  extraActions,
  searchPlaceholder = "Search...",
  emptyTitle,
  emptyDescription,
  sidePanel,
  sidePanelOpen = false,
  sidePanelWidthClass,
  mode = "infinite",
  totalCount,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  enableSelection = true,
  enableExport = true,
  exportFileName,
  onExportCsv,
  serverFiltered = false,
  searchValue: controlledSearchValue,
  onSearchChange: controlledOnSearchChange,
  filterValues: controlledFilterValues,
  onFilterApply: controlledOnFilterApply,
  onFilterReset: controlledOnFilterReset,
}: SettingsTablePageProps<TData>) {
  const [internalSearchValue, setInternalSearchValue] = React.useState("");
  const [internalFilterValues, setInternalFilterValues] =
    React.useState<FilterValues>({});
  const [isFilterOpen, setIsFilterOpen] = React.useState(false);

  const searchValue = controlledSearchValue ?? internalSearchValue;
  const setSearchValue = controlledOnSearchChange ?? setInternalSearchValue;
  const filterValues = controlledFilterValues ?? internalFilterValues;
  const onFilterApply = controlledOnFilterApply ?? setInternalFilterValues;
  const onFilterReset =
    controlledOnFilterReset ?? (() => setInternalFilterValues({}));

  const filteredData = React.useMemo(
    () =>
      serverFiltered
        ? data
        : data.filter(
            (row) =>
              matchesSearch(row, searchValue) &&
              matchesFilters(row, filters, filterValues),
          ),
    [data, searchValue, filters, filterValues, serverFiltered],
  );

  return (
    <EntityPage<TData>
      title={title}
      description={description}
      data={filteredData}
      columns={columns}
      totalCount={totalCount ?? filteredData.length}
      getRowId={getRowId}
      isLoading={isLoading}
      isError={isError}
      errorMessage={errorMessage}
      onRefresh={onRefresh}
      isRefreshing={isRefreshing}
      onRowClick={onRowClick}
      primaryAction={primaryAction}
      extraActions={extraActions}
      density="compact"
      mode={mode}
      hasMore={hasMore}
      isLoadingMore={isLoadingMore}
      onLoadMore={onLoadMore}
      enableSelection={enableSelection}
      enableExport={enableExport}
      exportFileName={
        exportFileName ??
        title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
      }
      onExportCsv={onExportCsv}
      searchValue={searchValue}
      onSearchChange={setSearchValue}
      searchPlaceholder={searchPlaceholder}
      filters={filters.length > 0 ? filters : undefined}
      filterValues={filterValues}
      filterApplyMode="instant"
      isFilterOpen={isFilterOpen}
      onFilterOpenChange={setIsFilterOpen}
      onFilterApply={onFilterApply}
      onFilterReset={onFilterReset}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      className="p-0 space-y-0"
    >
      <WorkspacePageLayout
        title={title}
        subtitle={description}
        sidePanel={sidePanel}
        sidePanelOpen={sidePanelOpen}
        sidePanelWidthClass={sidePanelWidthClass}
        headerActions={
          <EntityPage.Toolbar className="w-auto justify-end gap-2" />
        }
      >
        <div
          className={cn(
            "flex w-full items-stretch flex-1 min-h-0",
            mode === "infinite" && "h-[calc(100dvh-11.5rem)]",
          )}
        >
          <EntityPage.Table className="flex-1 min-h-0" />
          <EntityPage.FilterPanel />
        </div>
      </WorkspacePageLayout>
    </EntityPage>
  );
}
