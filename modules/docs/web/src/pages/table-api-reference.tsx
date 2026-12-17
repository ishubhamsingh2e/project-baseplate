import * as React from "react";
import { DocsApiTable, type DocsApiRow } from "../components/docs-api-table";

const ENTITY_PAGE_PROPS: DocsApiRow[] = [
  {
    prop: "data",
    type: "TData[]",
    defaultVal: "required",
    description:
      "Rows rendered in the table body. Supports server-paged slices or accumulated infinite-scroll arrays.",
  },
  {
    prop: "columns",
    type: "ColumnDef<TData, any>[]",
    defaultVal: "required",
    description:
      "TanStack Table v8 column definitions for headers, cell formatters, and sortability.",
  },
  {
    prop: "totalCount",
    type: "number",
    defaultVal: "data.length",
    description:
      "Total matching record count reported by the server or local filter pipeline.",
  },
  {
    prop: "getRowId",
    type: "(row: TData) => string",
    defaultVal: "row.id",
    description:
      "Stable row key resolver used for selection checkboxes and batch actions.",
  },
  {
    prop: "onRowClick",
    type: "(row: TData) => void",
    defaultVal: "—",
    description:
      "Row click callback, commonly wired to open a PeekDrawer inspector.",
  },
  {
    prop: "sortBy / sortOrder",
    type: 'string / "asc" | "desc"',
    defaultVal: '"" / "asc"',
    description: "Controlled active sort column key and direction.",
  },
  {
    prop: "onSortChange",
    type: '(sortBy: string, order: "asc" | "desc") => void',
    defaultVal: "—",
    description: "Invoked when a sortable column header is clicked.",
  },
  {
    prop: "density / onDensityChange",
    type: '"standard" | "compact"',
    defaultVal: '"standard"',
    description:
      "Controls row height and cell padding via the toolbar density switcher.",
  },
  {
    prop: "searchValue / onSearchChange",
    type: "string / (q: string) => void",
    defaultVal: '""',
    description: "Controlled search input inside the table toolbar.",
  },
  {
    prop: "filters / filterValues",
    type: "FilterDefinition[] / FilterValues",
    defaultVal: "[] / {}",
    description:
      "Declarative filter schema and active filter state rendered in the slide-over FilterPanel.",
  },
  {
    prop: "filterApplyMode",
    type: '"instant" | "staged"',
    defaultVal: '"staged"',
    description:
      '"instant" applies changes on every input; "staged" buffers edits until the user clicks Apply.',
  },
  {
    prop: "onFilterApply / onFilterReset",
    type: "(values: FilterValues) => void / () => void",
    defaultVal: "—",
    description:
      "Callbacks fired when filters are applied or cleared from the FilterPanel.",
  },
  {
    prop: "isFilterOpen / onFilterOpenChange",
    type: "boolean / (open: boolean) => void",
    defaultVal: "false",
    description: "Controls visibility of the right-hand FilterPanel drawer.",
  },
  {
    prop: "mode",
    type: '"paged" | "infinite"',
    defaultVal: '"paged"',
    description:
      "Switches between numbered page controls and Load More / infinite scroll.",
  },
  {
    prop: "page / pageSize / totalPages",
    type: "number",
    defaultVal: "1 / 25 / 1",
    description:
      "Controlled pagination state passed to the footer pager when mode is paged.",
  },
  {
    prop: "onPageChange / hasMore / onLoadMore",
    type: "callbacks & boolean",
    defaultVal: "—",
    description:
      "Pagination navigation callback or infinite-scroll continuation handlers.",
  },
  {
    prop: "batchActions",
    type: "BatchActionItem<TData>[]",
    defaultVal: "[]",
    description:
      "Actions shown in the floating selection bar when one or more rows are checked.",
  },
  {
    prop: "onExportCsv / exportFileName",
    type: "callback / string",
    defaultVal: "built-in CSV",
    description:
      "Exports visible columns for selected or current rows to a downloaded CSV file.",
  },
  {
    prop: "isTableLoading / isError / onRetry",
    type: "boolean / boolean / () => void",
    defaultVal: "false",
    description:
      "Granular loading skeleton, error banner, and retry action states.",
  },
  {
    prop: "emptyTitle / emptyDescription / emptyAction",
    type: "string / string / PrimaryAction",
    defaultVal: "defaults",
    description:
      "Custom empty-state heading, copy, and call-to-action when data is empty.",
  },
];

const FILTER_TYPE_ROWS: DocsApiRow[] = [
  {
    prop: '"select"',
    type: "options: FilterOption[]",
    defaultVal: "placeholder?",
    description: "Single-select dropdown with optional item counts.",
  },
  {
    prop: '"radio"',
    type: "options: FilterOption[]",
    defaultVal: "—",
    description: "Vertical radio group for mutually exclusive enum choices.",
  },
  {
    prop: '"multi-select"',
    type: 'options, variant?: "checkbox" | "dropdown"',
    defaultVal: '"checkbox"',
    description:
      "Multi-value checkbox list or searchable popover dropdown with selected badges.",
  },
  {
    prop: '"multi-select-dropdown"',
    type: "options, searchPlaceholder?, maxDisplay?",
    defaultVal: "maxDisplay: 2",
    description:
      "Dedicated searchable multi-select popover for large tag/category lists.",
  },
  {
    prop: '"text"',
    type: "placeholder?",
    defaultVal: '""',
    description: "Free-text substring filter field inside the filter panel.",
  },
  {
    prop: '"number-range"',
    type: "minPlaceholder?, maxPlaceholder?, prefix?, suffix?",
    defaultVal: "{ min, max }",
    description:
      "Dual numeric min/max inputs with optional unit prefix/suffix.",
  },
  {
    prop: '"slider-range"',
    type: "min?, max?, step?, unit?",
    defaultVal: "0–100, step 1",
    description: "Dual-thumb range slider synchronized with numeric bounds.",
  },
  {
    prop: '"date-range"',
    type: "enableTime?, placeholder?",
    defaultVal: "{ from, to }",
    description: "Calendar date-range picker outputting ISO date boundaries.",
  },
  {
    prop: '"boolean"',
    type: "trueLabel?",
    defaultVal: "false",
    description: "Single toggle/checkbox switch for boolean flags.",
  },
];

const URL_HOOK_ROWS: DocsApiRow[] = [
  {
    prop: "searchQuery / setSearchQuery",
    type: "string / (q: string | null) => void",
    defaultVal: '""',
    description: "URL-synced ?q= search query string.",
  },
  {
    prop: "filterValues / applyFilters / resetFilters",
    type: "FilterValues / callbacks",
    defaultVal: "{}",
    description:
      "Typed filter object parsed from nuqs params derived from FilterDefinition[].",
  },
  {
    prop: "sortBy / sortOrder / setSort",
    type: 'string / "asc" | "desc"',
    defaultVal: "options",
    description: "URL-synced ?sortBy= and ?sortOrder= query parameters.",
  },
  {
    prop: "page / pageSize / setPage / setPageSize",
    type: "number / setters",
    defaultVal: "1 / 25",
    description: "URL-synced ?page= and ?pageSize= pagination state.",
  },
  {
    prop: "isFilterOpen / setIsFilterOpen",
    type: "boolean / setter",
    defaultVal: "false",
    description: "Persists ?filters=true/false open state across reloads.",
  },
  {
    prop: "hasActiveFilters / resetAll",
    type: "boolean / () => void",
    defaultVal: "false",
    description:
      "Indicates whether any search or filter is active and resets all URL params.",
  },
];

export const TableApiReference = React.memo(function TableApiReference() {
  return (
    <div>
      <DocsApiTable
        title="EntityPage Props"
        subtitle="Primary table, toolbar, filter panel, pagination, and batch-action props exported from @/components/engine/entity-page."
        rows={ENTITY_PAGE_PROPS}
      />
      <DocsApiTable
        title="FilterDefinition Types"
        subtitle="All 9 declarative filter controls rendered by TypedFilterPanel inside EntityPage."
        rows={FILTER_TYPE_ROWS}
      />
      <DocsApiTable
        title="useEntityUrlFilters(filters, options)"
        subtitle="Return values from @/hooks/use-entity-url-filters for bookmarkable nuqs URL synchronization."
        rows={URL_HOOK_ROWS}
      />
    </div>
  );
});
