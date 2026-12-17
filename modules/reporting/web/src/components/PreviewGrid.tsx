import * as React from "react";
import {
  Badge,
  EntityPage,
  toast,
  type ColumnDef,
} from "@platform/ui";
import type { QueryPreviewResult } from "../api";

interface PreviewGridProps {
  data?: QueryPreviewResult;
  isLoading?: boolean;
  isLoadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  error?: Error | null;
}

type PreviewRow = Record<string, string> & { __rowId: string };

const BATCH_SIZE = 50;

export function PreviewGrid({
  data,
  isLoading,
  isLoadingMore,
  hasMore: externalHasMore,
  onLoadMore: externalOnLoadMore,
  error,
}: PreviewGridProps) {
  const [pagination, setPagination] = React.useState<{
    headers: string[] | undefined;
    visibleCount: number;
  }>({ headers: data?.headers, visibleCount: BATCH_SIZE });
  const visibleCount =
    pagination.headers === data?.headers ? pagination.visibleCount : BATCH_SIZE;
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    if (error) {
      toast.error(error.message, { id: `preview-error:${error.message}` });
    }
  }, [error]);

  const columns = React.useMemo<ColumnDef<PreviewRow>[]>(() => {
    if (!data) return [];
    return data.headers.map((header, idx) => {
      const key = `col_${idx}`;
      return {
        id: key,
        accessorKey: key,
        header,
        enableSorting: false,
        cell: ({ row }) => (
          <span className="block max-w-xs truncate font-mono text-xs">
            {row.original[key] ?? ""}
          </span>
        ),
      };
    });
  }, [data]);

  const allRows = React.useMemo<PreviewRow[]>(() => {
    if (!data) return [];
    return data.rows.map((cells, rIdx) => {
      const rec: PreviewRow = { __rowId: String(rIdx) };
      data.headers.forEach((_, cIdx) => {
        rec[`col_${cIdx}`] = cells[cIdx] ?? "";
      });
      return rec;
    });
  }, [data]);

  const filteredRows = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allRows;
    return allRows.filter((row) =>
      Object.entries(row).some(
        ([k, v]) => k !== "__rowId" && v.toLowerCase().includes(q),
      ),
    );
  }, [allRows, search]);

  if (error) {
    return (
      <div className="m-3 rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
        Preview failed. Adjust your query or parameters and try again.
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="m-3 rounded-md border border-border p-8 text-center text-xs text-muted-foreground">
        Loading report preview...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="m-3 rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
        Configure parameters to load the report preview.
      </div>
    );
  }

  const isServerInfinite = Boolean(externalOnLoadMore);
  const visibleRows = isServerInfinite
    ? filteredRows
    : filteredRows.slice(0, visibleCount);
  const hasMore = isServerInfinite
    ? Boolean(externalHasMore)
    : visibleRows.length < filteredRows.length;

  const handleLoadMore = () => {
    if (externalOnLoadMore) {
      externalOnLoadMore();
    } else {
      setPagination((prev) => {
        const current =
          prev.headers === data?.headers ? prev.visibleCount : BATCH_SIZE;
        return {
          headers: data?.headers,
          visibleCount: Math.min(filteredRows.length, current + BATCH_SIZE),
        };
      });
    }
  };

  return (
    <EntityPage<PreviewRow>
      data={visibleRows}
      columns={columns}
      totalCount={filteredRows.length}
      getRowId={(r) => r.__rowId}
      density="compact"
      mode="infinite"
      hasMore={hasMore}
      isLoadingMore={isLoadingMore}
      onLoadMore={handleLoadMore}
      enableSelection={false}
      searchValue={search}
      onSearchChange={(q) => {
        setSearch(q);
        setPagination({ headers: data?.headers, visibleCount: BATCH_SIZE });
      }}
      searchPlaceholder="Filter preview rows..."
      emptyTitle="Query returned 0 rows."
      emptyDescription="Adjust your query or parameters to view matching rows."
      className="flex h-full min-h-0 flex-col gap-2 space-y-0 p-0"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[10px]">
            {allRows.length}
            {hasMore ? "+" : ""} rows
          </Badge>
          <span>{data.headers.length} columns</span>
        </div>
        <EntityPage.Toolbar className="w-auto justify-end gap-2 p-0" />
      </div>
      <EntityPage.Table className="min-h-0 flex-1" />
    </EntityPage>
  );
}
