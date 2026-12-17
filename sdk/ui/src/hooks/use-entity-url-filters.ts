import { useMemo, useCallback } from "react";
import {
  useQueryStates,
  parseAsString,
  parseAsInteger,
  parseAsFloat,
  parseAsBoolean,
  parseAsArrayOf,
  parseAsStringLiteral,
} from "nuqs";
import type {
  FilterDefinition,
  FilterValues,
} from "@/components/engine/filter-panel";

export interface UseEntityUrlFiltersOptions {
  defaultPageSize?: number;
  defaultSortBy?: string;
  defaultSortOrder?: "asc" | "desc";
  defaultFilterOpen?: boolean;
}

export interface UseEntityUrlFiltersResult {
  searchQuery: string;
  setSearchQuery: (q: string | null) => void;
  page: number;
  setPage: (page: number) => void;
  pageSize: number;
  setPageSize: (size: number) => void;
  sortBy: string;
  sortOrder: "asc" | "desc";
  setSort: (sortBy: string, sortOrder: "asc" | "desc") => void;
  isFilterOpen: boolean;
  setIsFilterOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  filterValues: FilterValues;
  applyFilters: (staged: FilterValues) => void;
  resetFilters: () => void;
  resetAll: () => void;
  hasActiveFilters: boolean;
}

/**
 * Derives nuqs-backed URL query parameter state from a FilterDefinition[] array
 * so list pages get shareable deep-linked search, pagination, sorting, and filter state
 * without repetitive useQueryState boilerplate.
 */
export function useEntityUrlFilters(
  filters: FilterDefinition[],
  options: UseEntityUrlFiltersOptions = {},
): UseEntityUrlFiltersResult {
  const {
    defaultPageSize = 25,
    defaultSortBy = "",
    defaultSortOrder = "desc",
    defaultFilterOpen = false,
  } = options;

  const parsers = useMemo(() => {
    const map: Record<string, any> = {
      q: parseAsString.withDefault(""),
      page: parseAsInteger.withDefault(1),
      pageSize: parseAsInteger.withDefault(defaultPageSize),
      sortBy: parseAsString.withDefault(defaultSortBy),
      sortOrder: parseAsStringLiteral(["asc", "desc"] as const).withDefault(
        defaultSortOrder,
      ),
      filters: parseAsBoolean.withDefault(defaultFilterOpen),
    };

    for (const f of filters) {
      switch (f.type) {
        case "select":
        case "radio":
        case "text":
          map[f.id] = parseAsString.withDefault("");
          break;
        case "multi-select":
        case "multi-select-dropdown":
          map[f.id] = parseAsArrayOf(parseAsString).withDefault([]);
          break;
        case "boolean":
          map[f.id] = parseAsBoolean;
          break;
        case "number-range":
        case "slider-range":
          map[`${f.id}Min`] = parseAsFloat;
          map[`${f.id}Max`] = parseAsFloat;
          break;
        case "date-range":
          map[`${f.id}From`] = parseAsString.withDefault("");
          map[`${f.id}To`] = parseAsString.withDefault("");
          break;
      }
    }

    return map;
  }, [
    filters,
    defaultPageSize,
    defaultSortBy,
    defaultSortOrder,
    defaultFilterOpen,
  ]);

  const [state, setState] = useQueryStates(parsers, { shallow: false });

  const filterValues: FilterValues = useMemo(() => {
    const vals: FilterValues = {};
    for (const f of filters) {
      if (f.type === "select" || f.type === "radio" || f.type === "text") {
        const v = state[f.id];
        if (typeof v === "string" && v !== "") vals[f.id] = v;
      } else if (
        f.type === "multi-select" ||
        f.type === "multi-select-dropdown"
      ) {
        const v = state[f.id];
        if (Array.isArray(v) && v.length > 0) vals[f.id] = v;
      } else if (f.type === "boolean") {
        const v = state[f.id];
        if (typeof v === "boolean") vals[f.id] = v;
      } else if (f.type === "number-range" || f.type === "slider-range") {
        const min = state[`${f.id}Min`];
        const max = state[`${f.id}Max`];
        if (
          (min !== null && min !== undefined) ||
          (max !== null && max !== undefined)
        ) {
          vals[f.id] = {
            min: min ?? undefined,
            max: max ?? undefined,
          };
        }
      } else if (f.type === "date-range") {
        const from = state[`${f.id}From`];
        const to = state[`${f.id}To`];
        if (from || to) {
          vals[f.id] = {
            from: from || undefined,
            to: to || undefined,
          };
        }
      }
    }
    return vals;
  }, [filters, state]);

  const setSearchQuery = useCallback(
    (q: string | null) => {
      void setState({ q: q || null, page: 1 });
    },
    [setState],
  );

  const setPage = useCallback(
    (page: number) => {
      void setState({ page: page <= 1 ? null : page });
    },
    [setState],
  );

  const setPageSize = useCallback(
    (pageSize: number) => {
      void setState({
        pageSize: pageSize === defaultPageSize ? null : pageSize,
        page: 1,
      });
    },
    [setState, defaultPageSize],
  );

  const setSort = useCallback(
    (sortBy: string, sortOrder: "asc" | "desc") => {
      void setState({
        sortBy: sortBy === defaultSortBy ? null : sortBy,
        sortOrder: sortOrder === defaultSortOrder ? null : sortOrder,
        page: 1,
      });
    },
    [setState, defaultSortBy, defaultSortOrder],
  );

  const setIsFilterOpen = useCallback(
    (open: boolean | ((prev: boolean) => boolean)) => {
      void setState((prev: Record<string, any>) => {
        const nextOpen =
          typeof open === "function" ? open(Boolean(prev.filters)) : open;
        return { filters: nextOpen === defaultFilterOpen ? null : nextOpen };
      });
    },
    [setState, defaultFilterOpen],
  );

  const applyFilters = useCallback(
    (staged: FilterValues) => {
      const patch: Record<string, any> = { page: 1 };

      for (const f of filters) {
        const val = staged[f.id];
        if (f.type === "select" || f.type === "radio" || f.type === "text") {
          patch[f.id] = val && val !== "all" ? String(val) : null;
        } else if (
          f.type === "multi-select" ||
          f.type === "multi-select-dropdown"
        ) {
          patch[f.id] = Array.isArray(val) && val.length > 0 ? val : null;
        } else if (f.type === "boolean") {
          patch[f.id] = typeof val === "boolean" ? val : null;
        } else if (f.type === "number-range" || f.type === "slider-range") {
          patch[`${f.id}Min`] =
            val?.min !== undefined && val?.min !== "" ? Number(val.min) : null;
          patch[`${f.id}Max`] =
            val?.max !== undefined && val?.max !== "" ? Number(val.max) : null;
        } else if (f.type === "date-range") {
          patch[`${f.id}From`] = val?.from ? String(val.from) : null;
          patch[`${f.id}To`] = val?.to ? String(val.to) : null;
        }
      }

      void setState(patch);
    },
    [filters, setState],
  );

  const resetFilters = useCallback(() => {
    const patch: Record<string, any> = { page: 1 };
    for (const f of filters) {
      if (f.type === "number-range" || f.type === "slider-range") {
        patch[`${f.id}Min`] = null;
        patch[`${f.id}Max`] = null;
      } else if (f.type === "date-range") {
        patch[`${f.id}From`] = null;
        patch[`${f.id}To`] = null;
      } else {
        patch[f.id] = null;
      }
    }
    void setState(patch);
  }, [filters, setState]);

  const resetAll = useCallback(() => {
    const patch: Record<string, any> = { q: null, page: 1 };
    for (const f of filters) {
      if (f.type === "number-range" || f.type === "slider-range") {
        patch[`${f.id}Min`] = null;
        patch[`${f.id}Max`] = null;
      } else if (f.type === "date-range") {
        patch[`${f.id}From`] = null;
        patch[`${f.id}To`] = null;
      } else {
        patch[f.id] = null;
      }
    }
    void setState(patch);
  }, [filters, setState]);

  const hasActiveFilters = useMemo(() => {
    return (
      Boolean(state.q) ||
      Object.keys(filterValues).length > 0 ||
      (Number(state.page) || 1) > 1
    );
  }, [state.q, state.page, filterValues]);

  return {
    searchQuery: (state.q as string) || "",
    setSearchQuery,
    page: (state.page as number) || 1,
    setPage,
    pageSize: (state.pageSize as number) || defaultPageSize,
    setPageSize,
    sortBy: (state.sortBy as string) || defaultSortBy,
    sortOrder: (state.sortOrder as "asc" | "desc") || defaultSortOrder,
    setSort,
    isFilterOpen: Boolean(state.filters),
    setIsFilterOpen,
    filterValues,
    applyFilters,
    resetFilters,
    resetAll,
    hasActiveFilters,
  };
}
