import * as React from "react";

export type SortDirection = "ASC" | "DESC";

export type ServerFilterOp =
  | "eq"
  | "neq"
  | "contains"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "in";

export interface ServerFilterRule {
  field: string;
  op: ServerFilterOp;
  value: string | number | boolean | string[];
}

export interface ServerPageInput {
  cursor?: string;
  limit?: number;
  sortBy?: string;
  sortDir?: SortDirection;
  filterJson?: string;
}

export interface ServerPageInfo {
  nextCursor: string;
  hasMore: boolean;
  totalCount: number;
}

export function serializeServerFilters(rules: ServerFilterRule[]): string {
  const valid = rules.filter(
    (r) =>
      r.field.trim() !== "" &&
      r.value !== "" &&
      r.value !== undefined &&
      (!Array.isArray(r.value) || r.value.length > 0),
  );
  return valid.length > 0 ? JSON.stringify(valid) : "";
}

export interface UseServerPagedQueryStateOptions {
  defaultLimit?: number;
  defaultSortBy?: string;
  defaultSortDir?: SortDirection;
}

/**
 * Manages keyset-cursor pagination, server sorting, and serialized filter AST state for EntityPage.
 */
export function useServerPageState(
  options: UseServerPagedQueryStateOptions = {},
) {
  const [cursor, setCursor] = React.useState("");
  const [limit, setLimit] = React.useState(options.defaultLimit ?? 50);
  const [sortBy, setSortBy] = React.useState(options.defaultSortBy ?? "");
  const [sortDir, setSortDir] = React.useState<SortDirection>(
    options.defaultSortDir ?? "DESC",
  );
  const [rules, setRules] = React.useState<ServerFilterRule[]>([]);

  const pageInput = React.useMemo<ServerPageInput>(
    () => ({
      cursor: cursor || undefined,
      limit,
      sortBy: sortBy || undefined,
      sortDir,
      filterJson: serializeServerFilters(rules) || undefined,
    }),
    [cursor, limit, sortBy, sortDir, rules],
  );

  const resetCursorAndSetFilters = React.useCallback(
    (nextRules: ServerFilterRule[]) => {
      setCursor("");
      setRules(nextRules);
    },
    [],
  );

  const setSort = React.useCallback(
    (nextSortBy: string, nextSortDir: SortDirection) => {
      setCursor("");
      setSortBy(nextSortBy);
      setSortDir(nextSortDir);
    },
    [],
  );

  return {
    cursor,
    setCursor,
    limit,
    setLimit,
    sortBy,
    sortDir,
    setSort,
    rules,
    setRules: resetCursorAndSetFilters,
    pageInput,
  };
}
