import * as React from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  toast,
  type ColumnDef,
  type FilterDefinition,
  type FilterValues,
} from "@platform/ui";
import { SettingsTablePage } from "../components/SettingsTablePage";
import {
  systemGraphQL,
  type AuditLogEntry,
  type AuditLogPage as AuditLogPageData,
} from "../api";

const PAGE_SIZE = 50;

const AUDIT_FILTERS: FilterDefinition[] = [
  {
    id: "operation",
    type: "select",
    label: "Operation",
    options: [
      { label: "INSERT", value: "INSERT" },
      { label: "UPDATE", value: "UPDATE" },
      { label: "DELETE", value: "DELETE" },
    ],
  },
  { id: "tableName", type: "text", label: "Resource Table" },
  {
    id: "createdAt",
    type: "date-range",
    label: "Date Range",
    placeholder: "Select date range...",
  },
];

function formatDateParam(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  return undefined;
}

function downloadCsvRows(rows: AuditLogEntry[], fileNamePrefix: string) {
  const headers = [
    "ID",
    "Operation",
    "Resource",
    "Record ID",
    "Actor ID",
    "SHA-256 Chain",
    "Timestamp",
  ];
  const escapeCell = (val: string) => {
    const escaped = val.replace(/"/g, '""');
    return /[",\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
  };
  const lines = rows.map((row) =>
    [
      row.id,
      row.operation,
      row.tableName,
      row.recordId,
      row.actorId,
      row.currentHash,
      row.createdAt,
    ]
      .map((cell) => escapeCell(String(cell ?? "")))
      .join(","),
  );
  const blob = new Blob([`${headers.join(",")}\n${lines.join("\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileNamePrefix}-${Date.now()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AuditLogPage() {
  const [searchValue, setSearchValue] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [filterValues, setFilterValues] = React.useState<FilterValues>({});

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchValue.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchValue]);

  const operation =
    typeof filterValues.operation === "string" && filterValues.operation
      ? filterValues.operation
      : undefined;
  const tableName =
    typeof filterValues.tableName === "string" && filterValues.tableName.trim()
      ? filterValues.tableName.trim()
      : undefined;
  const dateRange =
    typeof filterValues.createdAt === "object" && filterValues.createdAt !== null
      ? (filterValues.createdAt as { from?: unknown; to?: unknown })
      : undefined;
  const fromDate = formatDateParam(dateRange?.from);
  const toDate = formatDateParam(dateRange?.to);

  const {
    data,
    isLoading,
    error,
    refetch,
    isFetching,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: [
      "system",
      "audit-logs",
      {
        operation: operation ?? "",
        table: tableName ?? "",
        search: debouncedSearch,
        from: fromDate ?? "",
        to: toDate ?? "",
      },
    ],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const res = await systemGraphQL<{ auditLogsPage: AuditLogPageData }>(
        `query AuditLogsPage(
          $table: String
          $operation: String
          $search: String
          $from: String
          $to: String
          $limit: Int
          $beforeId: ID
        ) {
          auditLogsPage(
            table: $table
            operation: $operation
            search: $search
            from: $from
            to: $to
            limit: $limit
            beforeId: $beforeId
          ) {
            totalCount
            hasMore
            nextBeforeId
            items {
              id
              currentHash
              tableName
              operation
              recordId
              actorId
              createdAt
            }
          }
        }`,
        {
          table: tableName ?? null,
          operation: operation ?? null,
          search: debouncedSearch || null,
          from: fromDate ?? null,
          to: toDate ?? null,
          limit: PAGE_SIZE,
          beforeId: pageParam,
        },
      );
      return res.auditLogsPage;
    },
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? (lastPage.nextBeforeId ?? undefined) : undefined,
  });

  const items = React.useMemo(
    () => data?.pages.flatMap((page) => page.items) ?? [],
    [data],
  );
  const totalCount = data?.pages[0]?.totalCount ?? items.length;

  const handleExportCsv = React.useCallback(
    async (rows: AuditLogEntry[]) => {
      if (rows.length > 0 && rows.length < items.length) {
        downloadCsvRows(rows, "audit-logs-selected");
        toast.success(`Exported ${rows.length} selected audit log(s)`);
        return;
      }

      const params = new URLSearchParams();
      if (tableName) params.set("table", tableName);
      if (operation) params.set("operation", operation);
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);

      try {
        const query = params.toString();
        const url = `/api/system/audit-logs/export${query ? `?${query}` : ""}`;
        const res = await fetch(url, { credentials: "include" });
        if (!res.ok) {
          throw new Error(`Export failed (${res.status})`);
        }
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = `audit-logs-${Date.now()}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(objectUrl);
        toast.success("Audit logs exported to CSV");
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to export audit logs",
        );
      }
    },
    [items.length, tableName, operation, debouncedSearch, fromDate, toDate],
  );

  const columns: ColumnDef<AuditLogEntry>[] = [
    {
      accessorKey: "operation",
      header: "Operation",
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium">
          {row.original.operation}
        </span>
      ),
    },
    {
      accessorKey: "tableName",
      header: "Resource",
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.original.tableName}</span>
      ),
    },
    {
      accessorKey: "recordId",
      header: "Record ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.original.recordId}
        </span>
      ),
    },
    {
      accessorKey: "currentHash",
      header: "SHA-256 Chain",
      cell: ({ row }) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {row.original.currentHash.slice(0, 14)}...
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: "Timestamp",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">
          {new Date(row.original.createdAt).toLocaleString()}
        </span>
      ),
    },
  ];

  return (
    <SettingsTablePage<AuditLogEntry>
      title="Audit Logs"
      description="Immutable SHA-256 hash-chained mutation log"
      data={items}
      columns={columns}
      filters={AUDIT_FILTERS}
      getRowId={(r) => String(r.id)}
      isLoading={isLoading}
      isError={Boolean(error)}
      errorMessage={error instanceof Error ? error.message : undefined}
      onRefresh={() => void refetch()}
      isRefreshing={isFetching && !isFetchingNextPage}
      searchPlaceholder="Search audit logs..."
      mode="infinite"
      totalCount={totalCount}
      hasMore={Boolean(hasNextPage)}
      isLoadingMore={isFetchingNextPage}
      onLoadMore={() => {
        if (hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      }}
      enableSelection
      enableExport
      exportFileName="audit-logs"
      onExportCsv={(rows) => void handleExportCsv(rows)}
      serverFiltered
      searchValue={searchValue}
      onSearchChange={setSearchValue}
      filterValues={filterValues}
      onFilterApply={setFilterValues}
      onFilterReset={() => setFilterValues({})}
    />
  );
}
