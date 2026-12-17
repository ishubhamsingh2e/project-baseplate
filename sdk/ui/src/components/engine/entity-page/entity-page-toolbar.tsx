import { toast } from "@/components/ui/toast-api";
import { useEntityPage } from "./entity-page-context";
import { useShortcut } from "@/hooks/use-shortcut";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu";
import {
  X,
  Funnel as Filter,
  ArrowsClockwise as RefreshCw,
  Columns as Columns3,
  DownloadSimple as Download,
  CaretDown as ChevronDown,
  Rows as Rows3,
} from "@phosphor-icons/react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { BatchActionItem, TableDensity } from "./types";

export interface EntityPageToolbarProps {
  className?: string;
  isLoading?: boolean;
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  const str = typeof value === "object" ? JSON.stringify(value) : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

function resolveColumnValue(row: any, col: any): unknown {
  if (typeof col.accessorFn === "function") {
    return col.accessorFn(row, 0);
  }
  const key = col.accessorKey || col.id;
  if (!key || !row || typeof row !== "object") return "";
  return key
    .split(".")
    .reduce((acc: any, part: string) => (acc ? acc[part] : undefined), row);
}

function downloadRowsCsv(
  rows: any[],
  columns: any[],
  columnVisibility: Record<string, boolean>,
  fileNamePrefix: string,
) {
  const exportableColumns = columns.filter((col) => {
    const colId = col.id || col.accessorKey;
    if (!colId || colId === "__select__") return false;
    return columnVisibility[colId] !== false;
  });

  if (exportableColumns.length === 0 || rows.length === 0) {
    toast.info("Nothing to export", {
      description: "No visible columns or records available",
    });
    return;
  }

  const headerLine = exportableColumns
    .map((col) => {
      const label =
        typeof col.header === "string"
          ? col.header
          : typeof col.columnDef?.header === "string"
            ? col.columnDef.header
            : col.id || col.accessorKey;
      return escapeCsvCell(label);
    })
    .join(",");

  const bodyLines = rows.map((row) =>
    exportableColumns
      .map((col) => escapeCsvCell(resolveColumnValue(row, col)))
      .join(","),
  );

  const csvContent = `${headerLine}\n${bodyLines.join("\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `${fileNamePrefix}-${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  toast.success(`Exported ${rows.length} record(s) to CSV`, {
    description: `${exportableColumns.length} visible column(s) included`,
  });
}

export function EntityPageToolbarSkeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2.5 shrink-0 font-sans select-none",
        className,
      )}
    >
      <Skeleton className="h-8 w-64 sm:w-72 rounded-md" />
      <div className="flex items-center gap-1">
        <Skeleton className="h-8 w-28 rounded-md" />
        <Skeleton className="size-8 rounded-md" />
        <Skeleton className="size-8 rounded-md" />
        <Skeleton className="size-8 rounded-md" />
        <Skeleton className="size-8 rounded-md" />
      </div>
    </div>
  );
}

function ToolbarBatchActions({
  selectedCount,
  selectedRowsData,
  batchActions,
  deselectAll,
  enableExport,
  onExportSelected,
}: {
  selectedCount: number;
  selectedRowsData: any[];
  batchActions?: BatchActionItem<any>[];
  deselectAll: () => void;
  enableExport: boolean;
  onExportSelected: () => void;
}) {
  if (selectedCount === 0) return null;
  const primaryBatch =
    batchActions && batchActions.length > 0 ? batchActions[0] : null;
  if (!primaryBatch && !enableExport) return null;

  return (
    <ButtonGroup className="h-7">
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          primaryBatch
            ? primaryBatch.onClick(selectedRowsData)
            : onExportSelected()
        }
        className="h-7 px-2.5 text-xs gap-1.5 font-medium cursor-pointer"
      >
        {primaryBatch ? (
          <>
            {primaryBatch.icon}
            <span>
              {primaryBatch.label} ({selectedCount})
            </span>
          </>
        ) : (
          <>
            <Download className="size-3.5" />
            <span>Export ({selectedCount})</span>
          </>
        )}
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 cursor-pointer"
              title="More batch actions"
              aria-label="More batch actions"
            />
          }
        >
          <ChevronDown className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52 font-mono text-xs">
          {enableExport && (
            <DropdownMenuItem
              onClick={onExportSelected}
              className="cursor-pointer gap-2"
            >
              <Download className="size-3.5" />
              <span>Export Selected ({selectedCount})</span>
            </DropdownMenuItem>
          )}
          {batchActions?.slice(1).map((action) => (
            <DropdownMenuItem
              key={action.label}
              onClick={() => action.onClick(selectedRowsData)}
              className={cn(
                "cursor-pointer gap-2",
                action.variant === "destructive" &&
                  "text-destructive focus:text-destructive",
              )}
            >
              {action.icon}
              <span>{action.label}</span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={deselectAll}
            className="cursor-pointer gap-2 text-destructive focus:text-destructive"
          >
            <X className="size-3.5" />
            <span>Deselect All</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  );
}

function ToolbarColumnsMenu({
  nonSelectColumns,
  visibleCount,
  columnVisibility,
  setColumnVisibility,
  density,
  setDensity,
}: {
  nonSelectColumns: any[];
  visibleCount: number;
  columnVisibility: Record<string, boolean>;
  setColumnVisibility: React.Dispatch<
    React.SetStateAction<Record<string, boolean>>
  >;
  density: TableDensity;
  setDensity: (density: TableDensity) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="size-7 p-0 bg-card cursor-pointer"
            title="Configure Columns & Density"
            aria-label="Configure Columns & Density"
          />
        }
      >
        <Columns3 className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56 max-h-80 overflow-y-auto"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
            Visible Columns ({visibleCount}/{nonSelectColumns.length})
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {nonSelectColumns.map((col) => {
            const colId = (col as any).id || (col as any).accessorKey;
            const headerText =
              typeof col.header === "string"
                ? col.header
                : typeof (col as any).columnDef?.header === "string"
                  ? (col as any).columnDef.header
                  : colId;

            return (
              <DropdownMenuCheckboxItem
                key={colId}
                checked={columnVisibility[colId] !== false}
                onCheckedChange={(val) =>
                  setColumnVisibility((prev) => ({
                    ...prev,
                    [colId]: !!val,
                  }))
                }
                className="cursor-pointer text-xs"
              >
                <span>{headerText}</span>
              </DropdownMenuCheckboxItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() =>
              setDensity(density === "compact" ? "standard" : "compact")
            }
            className="cursor-pointer text-xs gap-2"
          >
            <Rows3 className="size-3.5 text-muted-foreground" />
            <span>
              Density: <strong className="uppercase">{density}</strong>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setColumnVisibility({})}
            className="cursor-pointer text-xs text-primary font-medium"
          >
            <span>Show All Columns</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ToolbarFilterToggleButton({
  isFilterOpen,
  activeFiltersCount,
  onToggle,
}: {
  isFilterOpen: boolean;
  activeFiltersCount: number;
  onToggle: () => void;
}) {
  return (
    <Button
      variant={isFilterOpen ? "default" : "outline"}
      size="sm"
      onClick={onToggle}
      title="Toggle Filters Panel"
      aria-label="Toggle Filters Panel"
      className={cn(
        "h-7 gap-1.5 cursor-pointer text-xs",
        activeFiltersCount > 0 ? "px-2" : "size-7 p-0",
      )}
    >
      <Filter className="size-3.5" />
      {activeFiltersCount > 0 && (
        <span
          className={cn(
            "flex h-4 min-w-4 items-center justify-center rounded-sm px-1 font-mono text-[9px] font-bold",
            isFilterOpen
              ? "bg-primary-foreground text-primary"
              : "bg-primary text-primary-foreground",
          )}
        >
          {activeFiltersCount}
        </span>
      )}
    </Button>
  );
}

export function EntityPageToolbar({
  className,
  isLoading: propIsLoading,
}: EntityPageToolbarProps) {
  const {
    data,
    searchValue,
    extraActions,
    selectedCount,
    selectedRowsData,
    batchActions,
    deselectAll,
    primaryAction,
    onRefresh,
    isRefreshing,
    enableExport,
    onExportCsv,
    exportFileName,
    isLoading: contextIsLoading,
    isToolbarLoading,
    columns,
    columnVisibility,
    setColumnVisibility,
    density,
    setDensity,
    isFilterOpen,
    setIsFilterOpen,
    activeFiltersCount,
  } = useEntityPage();

  const loading = propIsLoading ?? isToolbarLoading ?? false;

  useShortcut({
    id: "entity-page.focus-search",
    combo: "/",
    label: "Toggle Search & Filters",
    category: "Entity View",
    scope: "entity-page",
    enabled: !loading,
    source: "EntityPageToolbar",
    handler: () => setIsFilterOpen(true),
  });

  if (loading) {
    return <EntityPageToolbarSkeleton className={className} />;
  }

  const nonSelectColumns = columns.filter(
    (c) => (c as any).id !== "__select__",
  );
  const visibleColumns = nonSelectColumns.filter((c) => {
    const colId = (c as any).id || (c as any).accessorKey;
    return columnVisibility[colId] !== false;
  });
  const visibleColumnIds = visibleColumns.map(
    (c) => (c as any).id || (c as any).accessorKey,
  );

  const handleExport = (onlySelected = false) => {
    const rowsToExport =
      onlySelected || selectedCount > 0 ? selectedRowsData : data;
    if (onExportCsv) {
      onExportCsv(rowsToExport, visibleColumnIds);
      return;
    }
    downloadRowsCsv(
      rowsToExport,
      nonSelectColumns,
      columnVisibility,
      exportFileName,
    );
  };

  const exportTitle =
    selectedCount > 0
      ? `Export ${selectedCount} selected as CSV`
      : "Export CSV";
  const isBusy = contextIsLoading || isRefreshing;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2.5 shrink-0 font-sans select-none",
        className,
      )}
    >
      {extraActions && (
        <div className="flex items-center gap-2">{extraActions}</div>
      )}

      <div className="flex items-center gap-1">
        <ToolbarBatchActions
          selectedCount={selectedCount}
          selectedRowsData={selectedRowsData}
          batchActions={batchActions}
          deselectAll={deselectAll}
          enableExport={enableExport}
          onExportSelected={() => handleExport(true)}
        />

        {primaryAction && (
          <Button
            variant="default"
            size="sm"
            onClick={primaryAction.onClick}
            className="h-7 px-3 text-xs gap-1.5 font-medium shadow-2xs cursor-pointer font-sans"
          >
            {primaryAction.icon}
            <span>{primaryAction.label}</span>
          </Button>
        )}

        {onRefresh && (
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isBusy}
            title="Synchronize & Refresh Records"
            aria-label="Synchronize & Refresh Records"
            className="size-7 p-0 cursor-pointer"
          >
            <RefreshCw
              className={cn("size-3.5", isBusy && "animate-spin text-primary")}
            />
          </Button>
        )}

        <ToolbarColumnsMenu
          nonSelectColumns={nonSelectColumns}
          visibleCount={visibleColumns.length}
          columnVisibility={columnVisibility}
          setColumnVisibility={setColumnVisibility}
          density={density}
          setDensity={setDensity}
        />

        {enableExport && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleExport(false)}
            title={exportTitle}
            aria-label={exportTitle}
            className="size-7 p-0 cursor-pointer"
          >
            <Download className="size-3.5 text-muted-foreground" />
          </Button>
        )}

        <ToolbarFilterToggleButton
          isFilterOpen={isFilterOpen}
          activeFiltersCount={
            activeFiltersCount + (searchValue?.trim() ? 1 : 0)
          }
          onToggle={() => setIsFilterOpen((prev) => !prev)}
        />
      </div>
    </div>
  );
}
