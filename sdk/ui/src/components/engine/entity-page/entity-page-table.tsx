import React, { useMemo, useRef } from "react";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
  type HeaderGroup,
  type Row,
} from "@tanstack/react-table";
import { useVirtualizer, type VirtualItem } from "@tanstack/react-virtual";
import { useEntityPage } from "./entity-page-context";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  CaretDoubleLeft as ChevronsLeft,
  CaretDoubleRight as ChevronsRight,
  ArrowsDownUp as ArrowUpDown,
  ArrowUp,
  ArrowDown,
  MagnifyingGlass as Search,
  FunnelX as FilterX,
  Tray as Inbox,
  Warning as AlertTriangle,
  ArrowsClockwise as RefreshCw,
  X,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast-api";
import { cn } from "@/lib/utils";

export interface EntityPageTableProps {
  className?: string;
  isLoading?: boolean;
  rowCount?: number;
}

export function EntityPageTableSkeleton({
  rowCount = 8,
  columnsCount = 5,
  className,
}: {
  rowCount?: number;
  columnsCount?: number;
  className?: string;
}) {
  const rowKeys = Array.from({ length: rowCount }, (_, i) => `sk-row-${i}`);
  const colKeys = Array.from({ length: columnsCount }, (_, i) => `sk-col-${i}`);
  const widths = ["w-20", "w-36", "w-28", "w-16", "w-24"];

  return (
    <div
      className={cn(
        "flex flex-col flex-1 min-h-0 w-full rounded-lg border border-border/80 bg-card overflow-hidden font-sans select-none",
        className,
      )}
    >
      <div className="border-b border-border/80 bg-muted/40 h-8 flex items-center px-3 gap-6">
        <Skeleton className="size-3.5 rounded-[3px] shrink-0" />
        {colKeys.map((k) => (
          <Skeleton key={k} className="h-3 w-24 shrink-0" />
        ))}
      </div>
      <div className="divide-y divide-border/60 flex-1 overflow-hidden">
        {rowKeys.map((rk, r) => (
          <div key={rk} className="h-8.5 flex items-center px-3 gap-6">
            <Skeleton className="size-3.5 rounded-[3px] shrink-0" />
            {colKeys.map((ck, c) => (
              <Skeleton
                key={ck}
                className={cn(
                  "h-3.5 shrink-0",
                  widths[(r + c) % widths.length],
                )}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="border-t border-border/60 px-3 py-1.5 bg-muted/15 flex items-center justify-between shrink-0">
        <Skeleton className="h-3.5 w-48" />
        <div className="flex items-center gap-1">
          <Skeleton className="h-3.5 w-20 mr-2" />
          <Skeleton className="size-7 rounded" />
          <Skeleton className="size-7 rounded" />
          <Skeleton className="size-7 rounded" />
          <Skeleton className="size-7 rounded" />
        </div>
      </div>
    </div>
  );
}

const SELECT_COL_WIDTH = 32;
const SELECT_COL_STYLE: React.CSSProperties = {
  width: SELECT_COL_WIDTH,
  minWidth: SELECT_COL_WIDTH,
  maxWidth: SELECT_COL_WIDTH,
};

function TableHeaderSection({
  headerGroups,
  sortBy,
  sortOrder,
  onSortChange,
  onHeaderSort,
}: {
  headerGroups: HeaderGroup<any>[];
  sortBy: string;
  sortOrder: "asc" | "desc";
  onSortChange?: (columnKey: string, order: "asc" | "desc") => void;
  onHeaderSort: (columnKey: string) => void;
}) {
  return (
    <thead className="sticky top-0 z-10 border-b border-border/80 bg-card select-none">
      {headerGroups.map((headerGroup) => (
        <tr
          key={headerGroup.id}
          className="border-b border-border/80 hover:bg-transparent"
        >
          {headerGroup.headers.map((header) => {
            const colDef = header.column.columnDef as any;
            const sortKey = colDef.accessorKey || header.column.id;
            const meta = colDef.meta as
              | { className?: string; headerClassName?: string }
              | undefined;
            const isSortable =
              Boolean(onSortChange) &&
              header.column.id !== "__select__" &&
              colDef.enableSorting !== false &&
              Boolean(sortKey);
            const isActiveSort = isSortable && sortBy === sortKey;

            const isSelectCol = header.column.id === "__select__";

            return (
              <th
                key={header.id}
                style={
                  isSelectCol
                    ? SELECT_COL_STYLE
                    : colDef.size
                      ? { width: colDef.size }
                      : undefined
                }
                className={cn(
                  "px-3 py-2 font-semibold text-foreground/80 uppercase tracking-wider text-[11px] whitespace-nowrap",
                  isSelectCol &&
                    "sticky left-0 z-20 w-8 min-w-8 max-w-8 pl-3 pr-1.5 text-left bg-card",
                  meta?.className,
                  meta?.headerClassName,
                )}
              >
                {isSortable ? (
                  <button
                    type="button"
                    onClick={() => onHeaderSort(sortKey)}
                    className={cn(
                      "inline-flex items-center gap-1 cursor-pointer hover:text-foreground transition-colors uppercase",
                      isActiveSort && "text-primary font-bold",
                    )}
                  >
                    <span>
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                    </span>
                    {isActiveSort ? (
                      sortOrder === "asc" ? (
                        <ArrowUp className="size-3" />
                      ) : (
                        <ArrowDown className="size-3" />
                      )
                    ) : (
                      <ArrowUpDown className="size-3 opacity-40" />
                    )}
                  </button>
                ) : (
                  <div
                    className={cn(
                      "flex items-center gap-1.5",
                      header.column.id === "__select__" && "justify-start",
                    )}
                  >
                    {flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    )}
                  </div>
                )}
              </th>
            );
          })}
        </tr>
      ))}
    </thead>
  );
}

function TableLoadingRows({
  rowCount,
  isCompact,
  effectiveColumns,
  columnVisibility,
}: {
  rowCount: number;
  isCompact: boolean;
  effectiveColumns: ColumnDef<any, any>[];
  columnVisibility: Record<string, boolean>;
}) {
  const rowKeys = Array.from(
    { length: rowCount },
    (_, i) => `loading-row-${i}`,
  );
  const widths = ["w-20", "w-36", "w-28", "w-16", "w-24", "w-32"];

  return (
    <>
      {rowKeys.map((rk, rIdx) => (
        <tr
          key={rk}
          className={cn(
            "border-b border-border/60",
            isCompact ? "h-8.5" : "h-11",
          )}
        >
          {effectiveColumns.map((col: any, cIdx: number) => {
            const colId = col.id || col.accessorKey || `col-${cIdx}`;
            if (colId !== "__select__" && columnVisibility[colId] === false) {
              return null;
            }
            if (colId === "__select__") {
              return (
                <td
                  key={colId}
                  style={SELECT_COL_STYLE}
                  className="sticky left-0 z-10 w-8 min-w-8 max-w-8 pl-3 pr-1.5 py-1.5 text-left bg-card"
                >
                  <Skeleton className="size-3.5 rounded-[3px]" />
                </td>
              );
            }
            return (
              <td key={colId} className="px-3 py-1.5">
                <Skeleton
                  className={cn("h-3.5", widths[(rIdx + cIdx) % widths.length])}
                />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

function TableErrorRow({
  colSpan,
  errorMessage,
  onRetry,
  onRefresh,
}: {
  colSpan: number;
  errorMessage?: string;
  onRetry?: () => void;
  onRefresh?: () => void;
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="h-80 text-center">
        <div className="mx-auto flex max-w-md flex-col items-center justify-center p-6 text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-rose-500/10 ring-8 ring-rose-500/5">
            <AlertTriangle className="size-5 text-rose-500" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">
            Unable to load records
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {errorMessage ||
              "The server did not return a valid dataset. Check connectivity or retry."}
          </p>
          {(onRetry || onRefresh) && (
            <div className="mt-4">
              <Button
                size="sm"
                variant="outline"
                onClick={() => (onRetry ? onRetry() : onRefresh?.())}
                className="h-8 gap-1.5 font-mono text-xs cursor-pointer"
              >
                <RefreshCw className="size-3.5" />
                <span>Retry Query</span>
              </Button>
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

function TableEmptyRow({
  colSpan,
  searchValue,
  setSearchValue,
  activeFiltersCount,
  onFilterReset,
  emptyTitle,
  emptyDescription,
  ctaAction,
}: {
  colSpan: number;
  searchValue: string;
  setSearchValue: (val: string) => void;
  activeFiltersCount: number;
  onFilterReset?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  ctaAction?: { label: string; icon?: React.ReactNode; onClick: () => void };
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="h-80 text-center">
        <div className="mx-auto flex max-w-md flex-col items-center justify-center p-6 text-center">
          {searchValue.trim() ? (
            <>
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted/70 ring-8 ring-muted/20">
                <Search className="size-5 text-muted-foreground" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                No records found for &ldquo;{searchValue}&rdquo;
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Try adjusting your search keywords or clearing active filters.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSearchValue("")}
                  className="h-8 gap-1.5 font-mono text-xs cursor-pointer"
                >
                  <X className="size-3.5" />
                  <span>Clear Search</span>
                </Button>
                {activeFiltersCount > 0 && onFilterReset && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onFilterReset}
                    className="h-8 gap-1.5 font-mono text-xs cursor-pointer"
                  >
                    <FilterX className="size-3.5" />
                    <span>Reset Filters ({activeFiltersCount})</span>
                  </Button>
                )}
              </div>
            </>
          ) : activeFiltersCount > 0 ? (
            <>
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-amber-500/10 ring-8 ring-amber-500/5">
                <FilterX className="size-5 text-amber-500" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                No records match active filter criteria
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                The currently applied sidebar filters excluded all available
                records.
              </p>
              {onFilterReset && (
                <div className="mt-4">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={onFilterReset}
                    className="h-8 gap-1.5 font-mono text-xs cursor-pointer"
                  >
                    <RefreshCw className="size-3.5" />
                    <span>Reset All Filters</span>
                  </Button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-primary/10 ring-8 ring-primary/5">
                <Inbox className="size-5 text-primary" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                {emptyTitle || "No records created yet"}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {emptyDescription ||
                  "Get started by creating the first record in this module."}
              </p>
              {ctaAction && (
                <div className="mt-4">
                  <Button
                    size="sm"
                    onClick={ctaAction.onClick}
                    className="h-8 gap-1.5 font-mono text-xs cursor-pointer"
                  >
                    {ctaAction.icon}
                    <span>{ctaAction.label}</span>
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

function TableDataRow({
  row,
  isCompact,
  isSelected,
  onRowClick,
  dataIndex,
  measureElement,
}: {
  row: Row<any>;
  isCompact: boolean;
  isSelected: boolean;
  onRowClick?: (row: any) => void;
  dataIndex?: number;
  measureElement?: (node: HTMLTableRowElement | null) => void;
}) {
  return (
    <tr
      data-index={dataIndex}
      ref={measureElement}
      onClick={() => onRowClick?.(row.original)}
      onKeyDown={(e) => {
        if (onRowClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onRowClick(row.original);
        }
      }}
      tabIndex={onRowClick ? 0 : undefined}
      className={cn(
        "group transition-colors border-b border-border/60",
        isCompact ? "h-8.5" : "h-11",
        isSelected
          ? "bg-primary/5 hover:bg-primary/10"
          : onRowClick
            ? "cursor-pointer hover:bg-muted/40"
            : "",
      )}
    >
      {row.getVisibleCells().map((cell) => {
        const colDef = cell.column.columnDef as any;
        const meta = colDef.meta as
          | { className?: string; cellClassName?: string }
          | undefined;
        const isSelectCol = cell.column.id === "__select__";
        return (
          <td
            key={cell.id}
            style={
              isSelectCol
                ? SELECT_COL_STYLE
                : colDef.size
                  ? { width: colDef.size }
                  : undefined
            }
            className={cn(
              "px-3 text-foreground whitespace-nowrap",
              isCompact ? "py-1.5" : "py-2.5",
              isSelectCol &&
                "sticky left-0 z-10 text-left w-8 min-w-8 max-w-8 pl-3 pr-1.5 bg-card group-hover:bg-muted",
              meta?.className,
              meta?.cellClassName,
            )}
          >
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </td>
        );
      })}
    </tr>
  );
}

function TableVirtualRows({
  rows,
  virtualItems,
  totalSize,
  visibleColumnCount,
  isCompact,
  selectedRowIds,
  resolveId,
  onRowClick,
  measureElement,
}: {
  rows: Row<any>[];
  virtualItems: VirtualItem[];
  totalSize: number;
  visibleColumnCount: number;
  isCompact: boolean;
  selectedRowIds: Record<string, boolean>;
  resolveId: (row: any, idx: number) => string;
  onRowClick?: (row: any) => void;
  measureElement: (node: HTMLTableRowElement | null) => void;
}) {
  return (
    <>
      {virtualItems.length > 0 && virtualItems[0].start > 0 && (
        <tr>
          <td
            colSpan={visibleColumnCount}
            style={{
              height: `${virtualItems[0].start}px`,
              padding: 0,
              border: 0,
            }}
          />
        </tr>
      )}

      {virtualItems.map((virtualRow) => {
        const row = rows[virtualRow.index];
        if (!row) return null;
        const rowId = resolveId(row.original, virtualRow.index);
        return (
          <TableDataRow
            key={row.id}
            row={row}
            dataIndex={virtualRow.index}
            measureElement={measureElement}
            isCompact={isCompact}
            isSelected={!!selectedRowIds[rowId]}
            onRowClick={onRowClick}
          />
        );
      })}

      {virtualItems.length > 0 && (
        <tr>
          <td
            colSpan={visibleColumnCount}
            style={{
              height: `${Math.max(
                0,
                totalSize - (virtualItems[virtualItems.length - 1]?.end ?? 0),
              )}px`,
              padding: 0,
              border: 0,
            }}
          />
        </tr>
      )}
    </>
  );
}

function TableFooterBar({
  loading,
  totalCount,
  dataLength,
  selectedCount,
  mode,
  page,
  pageSize,
  totalPages,
  onPageChange,
  hasMore,
  isLoadingMore,
}: {
  loading: boolean;
  totalCount: number;
  dataLength: number;
  selectedCount: number;
  mode: "paged" | "infinite";
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange?: (page: number) => void;
  hasMore: boolean;
  isLoadingMore: boolean;
}) {
  if (loading) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-3 sm:px-4 py-2 font-mono text-xs text-muted-foreground shrink-0 select-none">
        <div className="flex w-full items-center justify-between">
          <Skeleton className="h-3.5 w-48" />
          <div className="flex items-center gap-1">
            <Skeleton className="h-3.5 w-20 mr-2" />
            <Skeleton className="size-7 rounded" />
            <Skeleton className="size-7 rounded" />
            <Skeleton className="size-7 rounded" />
            <Skeleton className="size-7 rounded" />
          </div>
        </div>
      </div>
    );
  }

  const canPrevious = page > 1;
  const canNext = page < totalPages;
  const showingText =
    totalCount === 0
      ? "0"
      : mode === "paged"
        ? `${Math.min(page * pageSize - pageSize + 1, totalCount)}-${Math.min(page * pageSize, totalCount)}`
        : dataLength.toLocaleString();

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/20 px-3 sm:px-4 py-2 font-mono text-xs text-muted-foreground shrink-0 select-none">
      <div className="flex items-center gap-2">
        <span>
          Showing <strong className="text-foreground">{showingText}</strong> of{" "}
          <strong className="text-foreground">
            {totalCount.toLocaleString()}
          </strong>{" "}
          records
        </span>
        {selectedCount > 0 && (
          <span className="text-primary font-semibold">
            ({selectedCount} selected)
          </span>
        )}
      </div>

      {mode === "infinite" ? (
        <div>
          {isLoadingMore ? (
            <span className="flex items-center gap-2 text-primary">
              <span className="size-1.5 animate-ping rounded-full bg-primary" />
              <span>Loading more records...</span>
            </span>
          ) : hasMore ? (
            <span className="text-[11px] opacity-70">
              Scroll down to load more
            </span>
          ) : (
            <span className="text-[11px] opacity-70">All records loaded</span>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1">
          <span className="mr-2 text-[11px]">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={!canPrevious}
            onClick={() => onPageChange?.(1)}
            title="First Page"
            aria-label="First Page"
            className="size-7 p-0 cursor-pointer"
          >
            <ChevronsLeft className="size-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canPrevious}
            onClick={() => onPageChange?.(page - 1)}
            title="Previous Page"
            aria-label="Previous Page"
            className="size-7 p-0 cursor-pointer"
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canNext}
            onClick={() => onPageChange?.(page + 1)}
            title="Next Page"
            aria-label="Next Page"
            className="size-7 p-0 cursor-pointer"
          >
            <ChevronRight className="size-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!canNext}
            onClick={() => onPageChange?.(totalPages)}
            title="Last Page"
            aria-label="Last Page"
            className="size-7 p-0 cursor-pointer"
          >
            <ChevronsRight className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

export function EntityPageTable({
  className,
  isLoading: propIsLoading,
  rowCount = 8,
}: EntityPageTableProps) {
  const {
    data,
    columns,
    totalCount,
    isLoading: contextIsLoading,
    isTableLoading,
    isError,
    errorMessage,
    onRetry,
    onRefresh,
    getRowId,
    onRowClick,
    enableSelection,
    selectedRowIds,
    toggleSelectRow,
    toggleSelectAll,
    isAllSelected,
    selectedCount,
    columnVisibility,
    sortBy,
    sortOrder,
    onSortChange,
    density,
    searchValue,
    setSearchValue,
    activeFiltersCount,
    onFilterReset,
    emptyTitle,
    emptyDescription,
    emptyAction,
    primaryAction,
    mode,
    page,
    pageSize,
    totalPages,
    onPageChange,
    hasMore,
    isLoadingMore,
    onLoadMore,
  } = useEntityPage();

  const loading = propIsLoading ?? isTableLoading ?? contextIsLoading;
  const isCompact = density === "compact";
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const resolveId = React.useCallback(
    (row: any, idx: number): string => {
      if (getRowId) return getRowId(row);
      if (row && typeof row === "object" && "id" in row && row.id) {
        return String(row.id);
      }
      return String(idx);
    },
    [getRowId],
  );

  const effectiveColumns = useMemo<ColumnDef<any, any>[]>(() => {
    if (!enableSelection) return columns;
    const selectCol: ColumnDef<any, any> = {
      id: "__select__",
      enableSorting: false,
      enableHiding: false,
      header: () => (
        <div className="flex items-center justify-start">
          <Checkbox
            checked={isAllSelected}
            onCheckedChange={toggleSelectAll}
            aria-label="Select all"
          />
        </div>
      ),
      cell: ({ row }) => {
        const id = resolveId(row.original, row.index);
        return (
          <div
            className="flex items-center justify-start"
            onClick={(e) => e.stopPropagation()}
          >
            <Checkbox
              checked={!!selectedRowIds[id]}
              onCheckedChange={() => toggleSelectRow(id)}
              aria-label={`Select row ${id}`}
            />
          </div>
        );
      },
      size: SELECT_COL_WIDTH,
    };
    return [selectCol, ...columns];
  }, [
    enableSelection,
    columns,
    isAllSelected,
    selectedRowIds,
    resolveId,
    toggleSelectAll,
    toggleSelectRow,
  ]);

  const table = useReactTable({
    data,
    columns: effectiveColumns,
    state: { columnVisibility },
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
  });

  const { rows } = table.getRowModel();

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => tableContainerRef.current,
    estimateSize: () => (isCompact ? 34 : 44),
    overscan: 12,
  });

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (mode !== "infinite" || !hasMore || isLoadingMore || !onLoadMore) return;
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - (scrollTop + clientHeight) < 250) onLoadMore();
  };

  const handleHeaderSort = (columnKey: string) => {
    if (!onSortChange || !columnKey) return;
    onSortChange(
      columnKey,
      sortBy === columnKey && sortOrder === "asc" ? "desc" : "asc",
    );
  };

  const visibleColumnCount = table.getVisibleLeafColumns().length;
  const ctaAction = emptyAction || primaryAction;

  React.useEffect(() => {
    if (!isError) return;
    const msg =
      errorMessage ||
      "The server did not return a valid dataset. Check connectivity or retry.";
    toast.error(msg, { id: `table-error:${msg}` });
  }, [isError, errorMessage]);

  const renderTableBody = () => {
    if (loading) {
      return (
        <TableLoadingRows
          rowCount={rowCount}
          isCompact={isCompact}
          effectiveColumns={effectiveColumns}
          columnVisibility={columnVisibility}
        />
      );
    }
    if (isError) {
      return (
        <TableErrorRow
          colSpan={visibleColumnCount}
          errorMessage={errorMessage}
          onRetry={onRetry}
          onRefresh={onRefresh}
        />
      );
    }
    if (rows.length === 0) {
      return (
        <TableEmptyRow
          colSpan={visibleColumnCount}
          searchValue={searchValue}
          setSearchValue={setSearchValue}
          activeFiltersCount={activeFiltersCount}
          onFilterReset={onFilterReset}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          ctaAction={ctaAction}
        />
      );
    }
    if (mode === "infinite") {
      return (
        <TableVirtualRows
          rows={rows}
          virtualItems={rowVirtualizer.getVirtualItems()}
          totalSize={rowVirtualizer.getTotalSize()}
          visibleColumnCount={visibleColumnCount}
          isCompact={isCompact}
          selectedRowIds={selectedRowIds}
          resolveId={resolveId}
          onRowClick={onRowClick}
          measureElement={rowVirtualizer.measureElement}
        />
      );
    }
    return (
      <>
        {rows.map((row) => {
          const rowId = resolveId(row.original, row.index);
          return (
            <TableDataRow
              key={row.id}
              row={row}
              isCompact={isCompact}
              isSelected={!!selectedRowIds[rowId]}
              onRowClick={onRowClick}
            />
          );
        })}
      </>
    );
  };

  return (
    <div
      className={cn(
        "w-full min-w-0 flex-1 flex flex-col overflow-hidden rounded-lg border border-border/80 bg-card shadow-xs h-full font-sans select-none",
        className,
      )}
    >
      <div
        ref={tableContainerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 min-w-0 overflow-auto relative"
      >
        <table className="min-w-full w-max border-collapse text-left text-xs">
          <TableHeaderSection
            headerGroups={table.getHeaderGroups()}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSortChange={onSortChange}
            onHeaderSort={handleHeaderSort}
          />
          <tbody className="divide-y divide-border/60">
            {renderTableBody()}
          </tbody>
        </table>
      </div>

      <TableFooterBar
        loading={loading}
        totalCount={totalCount}
        dataLength={data.length}
        selectedCount={enableSelection ? selectedCount : 0}
        mode={mode}
        page={page}
        pageSize={pageSize}
        totalPages={totalPages}
        onPageChange={onPageChange}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
      />
    </div>
  );
}
