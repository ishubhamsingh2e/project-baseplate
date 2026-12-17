import * as React from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  Badge,
  Button,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  type ColumnDef,
  type FilterDefinition,
  type FilterValues,
} from "@platform/ui";
import { Pulse } from "@phosphor-icons/react";
import { SettingsTablePage } from "../components/SettingsTablePage";
import {
  systemGraphQL,
  type SystemLogEntry,
  type SystemLogPage as SystemLogPageData,
} from "../api";

const PAGE_SIZE = 50;

const LOG_FILTERS: FilterDefinition[] = [
  {
    id: "level",
    type: "select",
    label: "Level",
    options: [
      { label: "INFO", value: "INFO" },
      { label: "WARN", value: "WARN" },
      { label: "ERROR", value: "ERROR" },
      { label: "DEBUG", value: "DEBUG" },
    ],
  },
  {
    id: "category",
    type: "select",
    label: "Category",
    options: [
      { label: "Security", value: "security" },
      { label: "Audit", value: "audit" },
      { label: "App", value: "app" },
      { label: "HTTP", value: "http" },
      { label: "GraphQL", value: "graphql" },
      { label: "Job", value: "job" },
      { label: "Module", value: "module" },
    ],
  },
];

function levelVariant(
  level: string,
): "default" | "secondary" | "destructive" | "outline" {
  switch (level.toUpperCase()) {
    case "ERROR":
    case "FATAL":
      return "destructive";
    case "WARN":
      return "default";
    case "INFO":
      return "secondary";
    default:
      return "outline";
  }
}

const SYSTEM_LOG_COLUMNS: ColumnDef<SystemLogEntry>[] = [
  {
    accessorKey: "ts",
    header: "Timestamp",
    cell: ({ row }) => (
      <span className="font-mono text-[11px] text-muted-foreground">
        {new Date(row.original.ts).toLocaleString()}
      </span>
    ),
  },
  {
    accessorKey: "level",
    header: "Level",
    size: 72,
    meta: { className: "w-px" },
    cell: ({ row }) => (
      <Badge
        variant={levelVariant(row.original.level)}
        className="font-mono text-[10px]"
      >
        {row.original.level}
      </Badge>
    ),
  },
  {
    accessorKey: "category",
    header: "Category",
    cell: ({ row }) => (
      <Badge variant="outline" className="font-mono text-[11px]">
        {row.original.category}
      </Badge>
    ),
  },
  {
    accessorKey: "service",
    header: "Service",
    cell: ({ row }) => (
      <span className="font-mono text-xs text-foreground">
        {row.original.service}
      </span>
    ),
  },
  {
    accessorKey: "message",
    header: "Message",
    cell: ({ row }) => (
      <span className="text-xs text-foreground">{row.original.message}</span>
    ),
  },
  {
    accessorKey: "httpStatus",
    header: "HTTP",
    cell: ({ row }) =>
      row.original.httpStatus > 0 ? (
        <span className="font-mono text-[11px] text-muted-foreground">
          {row.original.httpStatus} · {row.original.latencyMs.toFixed(1)}ms
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];

function LogDetailSidePanel({
  selectedLog,
  onClose,
}: {
  selectedLog: SystemLogEntry | null;
  onClose: () => void;
}) {
  return (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={onClose}>
        <DockedSidePanelTitle>
          {selectedLog
            ? `${selectedLog.level} · ${selectedLog.category}`
            : "Log Entry"}
        </DockedSidePanelTitle>
        <DockedSidePanelDescription>
          {selectedLog?.ts}
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody className="p-4 space-y-3 text-xs">
        {selectedLog && (
          <>
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-muted-foreground">
                Message
              </div>
              <div className="rounded-md border border-border bg-muted/30 p-2.5 font-mono text-xs text-foreground break-all">
                {selectedLog.message}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div>
                <span className="text-muted-foreground">Service: </span>
                <span className="text-foreground">
                  {selectedLog.service} (pid {selectedLog.pid})
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Request ID: </span>
                <span className="text-foreground">
                  {selectedLog.requestId || "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Trace ID: </span>
                <span className="text-foreground">
                  {selectedLog.traceId || "—"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Client IP: </span>
                <span className="text-foreground">
                  {selectedLog.clientIp || "—"}
                </span>
              </div>
            </div>
            {selectedLog.errorMessage && (
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-destructive">
                  Error
                </div>
                <pre className="overflow-x-auto rounded-md border border-destructive/30 bg-muted/30 p-2.5 font-mono text-[11px] text-foreground">
                  {selectedLog.errorMessage}
                </pre>
              </div>
            )}
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-muted-foreground">
                Attributes
              </div>
              <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-2.5 font-mono text-[11px] text-foreground">
                {selectedLog.attrsJson || "{}"}
              </pre>
            </div>
          </>
        )}
      </DockedSidePanelBody>
    </DockedSidePanel>
  );
}

function useSystemLogsController() {
  const [liveTail, setLiveTail] = React.useState(false);
  const [tailEntries, setTailEntries] = React.useState<SystemLogEntry[]>([]);
  const [selectedLog, setSelectedLog] = React.useState<SystemLogEntry | null>(
    null,
  );
  const [searchValue, setSearchValue] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [filterValues, setFilterValues] = React.useState<FilterValues>({});

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchValue.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchValue]);

  const level =
    typeof filterValues.level === "string" && filterValues.level
      ? filterValues.level
      : undefined;
  const category =
    typeof filterValues.category === "string" && filterValues.category
      ? filterValues.category
      : undefined;

  const logsQuery = useInfiniteQuery({
    queryKey: [
      "system",
      "systemLogs",
      {
        level: level ?? "",
        category: category ?? "",
        search: debouncedSearch,
      },
    ],
    initialPageParam: null as { beforeTs: string; beforeId?: string } | null,
    queryFn: async ({ pageParam }) => {
      const res = await systemGraphQL<{ systemLogsPage: SystemLogPageData }>(
        `query SystemLogsPage(
          $category: String
          $level: String
          $search: String
          $limit: Int
          $beforeTs: String
          $beforeId: ID
        ) {
          systemLogsPage(
            category: $category
            level: $level
            search: $search
            limit: $limit
            beforeTs: $beforeTs
            beforeId: $beforeId
          ) {
            totalCount
            hasMore
            nextBeforeTs
            nextBeforeId
            items {
              id
              ts
              level
              category
              service
              pid
              message
              traceId
              requestId
              tenantId
              userId
              clientIp
              httpMethod
              httpPath
              httpStatus
              latencyMs
              errorKind
              errorMessage
              stackTrace
              attrsJson
            }
          }
        }`,
        {
          category: category ?? null,
          level: level ?? null,
          search: debouncedSearch || null,
          limit: PAGE_SIZE,
          beforeTs: pageParam?.beforeTs ?? null,
          beforeId: pageParam?.beforeId ?? null,
        },
      );
      return res.systemLogsPage;
    },
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextBeforeTs
        ? {
            beforeTs: lastPage.nextBeforeTs,
            beforeId: lastPage.nextBeforeId ?? undefined,
          }
        : undefined,
  });

  React.useEffect(() => {
    if (!liveTail) return;
    const es = new EventSource("/api/system/logs/tail", {
      withCredentials: true,
    });
    es.onmessage = (ev) => {
      try {
        const raw = JSON.parse(ev.data) as Record<string, unknown>;
        const entry: SystemLogEntry = {
          id: String(raw.id ?? ""),
          ts: String(raw.ts ?? ""),
          level: String(raw.level ?? "INFO"),
          category: String(raw.category ?? "app"),
          service: String(raw.service ?? "host"),
          pid: Number(raw.pid ?? 0),
          message: String(raw.msg ?? ""),
          traceId: String(raw.trace_id ?? ""),
          requestId: String(raw.request_id ?? ""),
          tenantId: String(raw.tenant_id ?? ""),
          userId: String(raw.user_id ?? ""),
          clientIp: String(raw.ip ?? ""),
          httpMethod: String(raw.http_method ?? ""),
          httpPath: String(raw.http_path ?? ""),
          httpStatus: Number(raw.http_status ?? 0),
          latencyMs: Number(raw.latency_ms ?? 0),
          errorKind: String(raw.error_kind ?? ""),
          errorMessage: String(raw.error_message ?? ""),
          stackTrace: String(raw.stack_trace ?? ""),
          attrsJson: JSON.stringify(raw.attrs ?? {}, null, 2),
        };
        setTailEntries((prev) => [entry, ...prev].slice(0, 200));
      } catch {
        // ignore malformed stream line
      }
    };
    return () => {
      es.close();
    };
  }, [liveTail]);

  const baseLogs = React.useMemo(
    () => logsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [logsQuery.data],
  );

  const filteredTail = React.useMemo(() => {
    if (tailEntries.length === 0) return [];
    const q = debouncedSearch.toLowerCase();
    return tailEntries.filter((entry) => {
      if (level && entry.level.toUpperCase() !== level.toUpperCase()) {
        return false;
      }
      if (category && entry.category !== category) {
        return false;
      }
      if (q) {
        const matchesText =
          entry.message.toLowerCase().includes(q) ||
          entry.httpPath.toLowerCase().includes(q) ||
          entry.errorMessage.toLowerCase().includes(q);
        if (!matchesText) return false;
      }
      return true;
    });
  }, [tailEntries, level, category, debouncedSearch]);

  const displayedLogs = React.useMemo(() => {
    if (filteredTail.length === 0) return baseLogs;
    const seen = new Set(filteredTail.map((e) => e.id));
    return [...filteredTail, ...baseLogs.filter((e) => !seen.has(e.id))];
  }, [baseLogs, filteredTail]);

  const baseTotal = logsQuery.data?.pages[0]?.totalCount ?? baseLogs.length;
  const totalCount = React.useMemo(() => {
    if (filteredTail.length === 0) return baseTotal;
    const baseIds = new Set(baseLogs.map((e) => e.id));
    const newTailCount = filteredTail.filter((e) => !baseIds.has(e.id)).length;
    return baseTotal + newTailCount;
  }, [baseTotal, baseLogs, filteredTail]);

  return {
    liveTail,
    setLiveTail,
    selectedLog,
    setSelectedLog,
    searchValue,
    setSearchValue,
    filterValues,
    setFilterValues,
    logsQuery,
    displayedLogs,
    totalCount,
  };
}

export function SystemLogsPage() {
  const c = useSystemLogsController();
  const isError = Boolean(c.logsQuery.error);
  const errorMessage =
    c.logsQuery.error instanceof Error ? c.logsQuery.error.message : undefined;
  const isRefreshing = c.logsQuery.isFetching && !c.logsQuery.isFetchingNextPage;

  return (
    <SettingsTablePage<SystemLogEntry>
      title="Live & DB Logs"
      description="Structured platform, HTTP, GraphQL, security, and module logs"
      data={c.displayedLogs}
      columns={SYSTEM_LOG_COLUMNS}
      filters={LOG_FILTERS}
      getRowId={(r) => r.id}
      isLoading={c.logsQuery.isLoading}
      isError={isError}
      errorMessage={errorMessage}
      onRefresh={() => void c.logsQuery.refetch()}
      isRefreshing={isRefreshing}
      searchPlaceholder="Search message, path, or error..."
      mode="infinite"
      totalCount={c.totalCount}
      hasMore={Boolean(c.logsQuery.hasNextPage)}
      isLoadingMore={c.logsQuery.isFetchingNextPage}
      onLoadMore={() => {
        if (c.logsQuery.hasNextPage && !c.logsQuery.isFetchingNextPage) {
          void c.logsQuery.fetchNextPage();
        }
      }}
      serverFiltered
      searchValue={c.searchValue}
      onSearchChange={c.setSearchValue}
      filterValues={c.filterValues}
      onFilterApply={c.setFilterValues}
      onFilterReset={() => c.setFilterValues({})}
      onRowClick={(row) => c.setSelectedLog(row)}
      extraActions={
        <Button
          type="button"
          size="sm"
          variant={c.liveTail ? "default" : "outline"}
          onClick={() => c.setLiveTail((v) => !v)}
          className="h-7 gap-1.5 text-xs cursor-pointer"
        >
          <Pulse className="size-3.5" />
          <span>{c.liveTail ? "Live Tail On" : "Live Tail"}</span>
        </Button>
      }
      sidePanelOpen={Boolean(c.selectedLog)}
      sidePanel={
        <LogDetailSidePanel
          selectedLog={c.selectedLog}
          onClose={() => c.setSelectedLog(null)}
        />
      }
    />
  );
}
