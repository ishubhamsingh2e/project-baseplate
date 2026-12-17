import type { ColumnDef } from "@tanstack/react-table";
import type {
  FilterDefinition,
  FilterValues,
} from "@platform/ui";
import { Badge } from "@platform/ui";

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  customer: string;
  region: "north-america" | "europe" | "apac";
  status: "paid" | "pending" | "overdue" | "draft";
  amount: number;
  itemsCount: number;
  tags: string[];
  dueDate: string;
  approved: boolean;
}

const CUSTOMERS = [
  "Horizon Components Ltd.",
  "Northstar Logistics",
  "Apex Medical Supply",
  "Redwood Timber Co.",
  "Vanguard Manufacturing",
  "Cobalt Retail Group",
  "Meridian Energy Corp.",
  "Atlas Freight Systems",
  "Silverline Packaging",
  "Pacific Precision Tools",
  "Summit Food Distributors",
  "CrestviewBio Labs",
];

const CURRENCY_FMT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export const DEMO_INVOICES: InvoiceRecord[] = Array.from(
  { length: 36 },
  (_, idx) => {
    const regions: InvoiceRecord["region"][] = [
      "north-america",
      "europe",
      "apac",
    ];
    const statuses: InvoiceRecord["status"][] = [
      "paid",
      "paid",
      "pending",
      "overdue",
      "draft",
    ];
    const tagPool = [
      "Enterprise",
      "Net-30",
      "Auto-Pay",
      "Tax-Exempt",
      "Recurring",
      "Priority",
    ];
    const region = regions[idx % regions.length];
    const status = statuses[idx % statuses.length];
    return {
      id: `inv_${1001 + idx}`,
      invoiceNumber: `INV-2026-${String(1041 + idx)}`,
      customer: CUSTOMERS[idx % CUSTOMERS.length],
      region,
      status,
      amount: 1250 + ((idx * 1875) % 46500),
      itemsCount: 1 + (idx % 12),
      tags: [
        tagPool[idx % tagPool.length],
        tagPool[(idx + 2) % tagPool.length],
      ],
      dueDate: `2026-12-${String((idx % 20) + 1).padStart(2, "0")}`,
      approved: idx % 4 !== 0,
    };
  },
);

const STATUS_DOT: Record<InvoiceRecord["status"], string> = {
  paid: "bg-emerald-500",
  pending: "bg-amber-500",
  overdue: "bg-rose-500",
  draft: "bg-zinc-400",
};

const REGION_LABEL: Record<InvoiceRecord["region"], string> = {
  "north-america": "North America",
  europe: "Europe",
  apac: "APAC",
};

export const DEMO_INVOICE_COLUMNS: ColumnDef<InvoiceRecord>[] = [
  {
    accessorKey: "invoiceNumber",
    header: "Invoice #",
    cell: ({ getValue }) => (
      <span className="font-mono font-medium text-foreground">
        {getValue<string>()}
      </span>
    ),
  },
  {
    accessorKey: "customer",
    header: "Customer",
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <span
          className={`size-2 shrink-0 rounded-full ${STATUS_DOT[row.original.status]}`}
        />
        <span className="font-medium text-foreground">
          {row.original.customer}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "region",
    header: "Region",
    cell: ({ getValue }) => (
      <span className="text-xs text-muted-foreground">
        {REGION_LABEL[getValue<InvoiceRecord["region"]>()]}
      </span>
    ),
  },
  {
    accessorKey: "amount",
    header: "Amount",
    cell: ({ getValue }) => (
      <span className="font-mono font-semibold tabular-nums text-foreground">
        {CURRENCY_FMT.format(getValue<number>())}
      </span>
    ),
  },
  {
    accessorKey: "itemsCount",
    header: "Line Items",
    cell: ({ getValue }) => (
      <span className="font-mono text-xs tabular-nums">
        {getValue<number>()}
      </span>
    ),
  },
  {
    accessorKey: "tags",
    header: "Terms & Tags",
    enableSorting: false,
    cell: ({ getValue }) => (
      <div className="flex flex-wrap gap-1">
        {getValue<string[]>().map((tag) => (
          <Badge
            key={tag}
            variant="outline"
            className="rounded-[3px] px-1.5 py-0 font-mono text-[9px] text-muted-foreground"
          >
            {tag}
          </Badge>
        ))}
      </div>
    ),
  },
  {
    accessorKey: "dueDate",
    header: "Due Date",
    cell: ({ getValue }) => (
      <span className="font-mono text-xs text-muted-foreground">
        {getValue<string>()}
      </span>
    ),
  },
];

export const BASIC_FILTERS: FilterDefinition[] = [
  {
    id: "region",
    type: "select",
    label: "Region",
    options: [
      { label: "North America", value: "north-america" },
      { label: "Europe", value: "europe" },
      { label: "APAC", value: "apac" },
    ],
  },
  {
    id: "status",
    type: "radio",
    label: "Payment Status",
    options: [
      { label: "Paid", value: "paid" },
      { label: "Pending", value: "pending" },
      { label: "Overdue", value: "overdue" },
      { label: "Draft", value: "draft" },
    ],
  },
];

export const ALL_FILTER_TYPES: FilterDefinition[] = [
  {
    id: "region",
    type: "select",
    label: "Region (select)",
    placeholder: "All regions",
    options: [
      { label: "North America", value: "north-america", count: 12 },
      { label: "Europe", value: "europe", count: 12 },
      { label: "APAC", value: "apac", count: 12 },
    ],
  },
  {
    id: "status",
    type: "radio",
    label: "Payment Status (radio)",
    options: [
      { label: "Paid", value: "paid" },
      { label: "Pending", value: "pending" },
      { label: "Overdue", value: "overdue" },
      { label: "Draft", value: "draft" },
    ],
  },
  {
    id: "tags",
    type: "multi-select-dropdown",
    label: "Terms & Tags (multi-select-dropdown)",
    placeholder: "Select billing tags...",
    options: [
      { label: "Enterprise", value: "Enterprise" },
      { label: "Net-30", value: "Net-30" },
      { label: "Auto-Pay", value: "Auto-Pay" },
      { label: "Tax-Exempt", value: "Tax-Exempt" },
      { label: "Recurring", value: "Recurring" },
      { label: "Priority", value: "Priority" },
    ],
  },
  {
    id: "customer",
    type: "text",
    label: "Customer Name (text)",
    placeholder: "Filter by customer...",
  },
  {
    id: "amount",
    type: "slider-range",
    label: "Invoice Amount (slider-range)",
    min: 0,
    max: 50000,
    step: 500,
    unit: "$",
  },
  {
    id: "itemsCount",
    type: "number-range",
    label: "Line Items (number-range)",
    minPlaceholder: "Min",
    maxPlaceholder: "Max",
    suffix: "items",
  },
  {
    id: "dueDate",
    type: "date-range",
    label: "Due Date Window (date-range)",
  },
  {
    id: "approved",
    type: "boolean",
    label: "Approval (boolean)",
    trueLabel: "Controller approved only",
  },
];

export function filterAndSortInvoices(
  invoices: InvoiceRecord[],
  opts: {
    searchQuery: string;
    filterValues: FilterValues;
    sortBy: string;
    sortOrder: "asc" | "desc";
  },
): InvoiceRecord[] {
  let rows = [...invoices];
  const q = opts.searchQuery.trim().toLowerCase();
  if (q) {
    rows = rows.filter(
      (r) =>
        r.invoiceNumber.toLowerCase().includes(q) ||
        r.customer.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }
  const fv = opts.filterValues;
  if (fv.region) {
    rows = rows.filter((r) => r.region === fv.region);
  }
  if (fv.status) {
    rows = rows.filter((r) => r.status === fv.status);
  }
  if (fv.customer) {
    const cq = String(fv.customer).trim().toLowerCase();
    rows = rows.filter((r) => r.customer.toLowerCase().includes(cq));
  }
  if (fv.amount?.min !== undefined) {
    rows = rows.filter((r) => r.amount >= fv.amount.min);
  }
  if (fv.amount?.max !== undefined) {
    rows = rows.filter((r) => r.amount <= fv.amount.max);
  }
  if (fv.itemsCount?.min !== undefined) {
    rows = rows.filter((r) => r.itemsCount >= fv.itemsCount.min);
  }
  if (fv.itemsCount?.max !== undefined) {
    rows = rows.filter((r) => r.itemsCount <= fv.itemsCount.max);
  }
  if (Array.isArray(fv.tags) && fv.tags.length > 0) {
    rows = rows.filter((r) =>
      fv.tags.some((tag: string) => r.tags.includes(tag)),
    );
  }
  if (fv.dueDate?.from) {
    rows = rows.filter((r) => r.dueDate >= fv.dueDate.from);
  }
  if (fv.dueDate?.to) {
    rows = rows.filter((r) => r.dueDate <= fv.dueDate.to);
  }
  if (fv.approved) {
    rows = rows.filter((r) => r.approved);
  }

  rows.sort((a, b) => {
    const key = (opts.sortBy || "invoiceNumber") as keyof InvoiceRecord;
    const va = a[key];
    const vb = b[key];
    if (typeof va === "number" && typeof vb === "number") {
      return opts.sortOrder === "asc" ? va - vb : vb - va;
    }
    return opts.sortOrder === "asc"
      ? String(va).localeCompare(String(vb))
      : String(vb).localeCompare(String(va));
  });

  return rows;
}

export const QUICK_START_IMPORTS = `import type { ColumnDef } from "@tanstack/react-table";
import { EntityPage, type FilterDefinition } from "@platform/ui";
import { useEntityUrlFilters } from "@platform/ui";`;

export const QUICK_START_COLUMNS = `const columns: ColumnDef<InvoiceRecord>[] = [
  { accessorKey: "invoiceNumber", header: "Invoice #" },
  { accessorKey: "customer", header: "Customer" },
  { accessorKey: "amount", header: "Amount" },
  { accessorKey: "dueDate", header: "Due Date" },
];

const filters: FilterDefinition[] = [
  {
    id: "status",
    type: "select",
    label: "Payment Status",
    options: [
      { label: "Paid", value: "paid" },
      { label: "Pending", value: "pending" },
      { label: "Overdue", value: "overdue" },
    ],
  },
];`;

export const QUICK_START_RENDER = `const url = useEntityUrlFilters(filters, { defaultPageSize: 25 });
const { data, isLoading, refetch } = useInvoicesQuery({
  variables: {
    search: url.searchQuery,
    page: url.page,
    pageSize: url.pageSize,
    sortBy: url.sortBy,
    sortOrder: url.sortOrder,
    filters: url.filterValues,
  },
});

return (
  <EntityPage
    data={data?.items ?? []}
    columns={columns}
    totalCount={data?.totalCount ?? 0}
    isTableLoading={isLoading}
    searchValue={url.searchQuery}
    onSearchChange={url.setSearchQuery}
    sortBy={url.sortBy}
    sortOrder={url.sortOrder}
    onSortChange={url.setSort}
    filters={filters}
    filterValues={url.filterValues}
    onFilterApply={url.applyFilters}
    onFilterReset={url.resetFilters}
    isFilterOpen={url.isFilterOpen}
    onFilterOpenChange={url.setIsFilterOpen}
    page={url.page}
    pageSize={url.pageSize}
    onPageChange={url.setPage}
    onRefresh={() => void refetch()}
  />
);`;

export const COLUMNS_DENSITY_CODE = `const [density, setDensity] = React.useState<"standard" | "compact">("standard");
const [sortBy, setSortBy] = React.useState("invoiceNumber");
const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("asc");

<EntityPage
  data={invoices}
  columns={columns}
  totalCount={invoices.length}
  density={density}
  onDensityChange={setDensity}
  sortBy={sortBy}
  sortOrder={sortOrder}
  onSortChange={(col, dir) => {
    setSortBy(col);
    setSortOrder(dir);
  }}
  initialColumnVisibility={{ itemsCount: true, tags: true }}
/>`;

export const FILTERS_CODE = `const filters: FilterDefinition[] = [
  { id: "region", type: "select", label: "Region", options: [...] },
  { id: "status", type: "radio", label: "Payment Status", options: [...] },
  { id: "tags", type: "multi-select-dropdown", label: "Terms & Tags", options: [...] },
  { id: "customer", type: "text", label: "Customer Name" },
  { id: "amount", type: "slider-range", label: "Amount", min: 0, max: 50000, step: 500, unit: "$" },
  { id: "itemsCount", type: "number-range", label: "Line Items", suffix: "items" },
  { id: "dueDate", type: "date-range", label: "Due Date Window" },
  { id: "approved", type: "boolean", label: "Approval", trueLabel: "Controller approved only" },
];

<EntityPage
  data={invoices}
  columns={columns}
  filters={filters}
  filterValues={filterValues}
  filterApplyMode={applyMode} // "instant" | "staged"
  isFilterOpen={isFilterOpen}
  onFilterOpenChange={setIsFilterOpen}
  onFilterApply={setFilterValues}
  onFilterReset={() => setFilterValues({})}
/>`;

export const URL_SYNC_CODE = `// Derives nuqs parsers automatically from FilterDefinition[]
const url = useEntityUrlFilters(filters, {
  defaultPageSize: 6,
  defaultSortBy: "invoiceNumber",
  defaultSortOrder: "asc",
  defaultFilterOpen: false,
});

<EntityPage
  data={pagedInvoices}
  columns={columns}
  totalCount={filteredInvoices.length}
  searchValue={url.searchQuery}
  onSearchChange={url.setSearchQuery}
  filters={filters}
  filterValues={url.filterValues}
  onFilterApply={url.applyFilters}
  onFilterReset={url.resetFilters}
  isFilterOpen={url.isFilterOpen}
  onFilterOpenChange={url.setIsFilterOpen}
  sortBy={url.sortBy}
  sortOrder={url.sortOrder}
  onSortChange={url.setSort}
  page={url.page}
  pageSize={url.pageSize}
  onPageChange={url.setPage}
/>`;

export const PAGINATION_CODE = `// Switch seamlessly between paged and infinite scroll
<EntityPage
  data={visibleInvoices}
  columns={columns}
  totalCount={totalCount}
  mode={mode} // "paged" | "infinite"
  page={page}
  pageSize={pageSize}
  totalPages={Math.ceil(totalCount / pageSize)}
  onPageChange={setPage}
  hasMore={visibleInvoices.length < totalCount}
  onLoadMore={() => setLimit((prev) => prev + 8)}
/>`;

export const SELECTION_PEEK_CODE = `<EntityPage
  data={invoices}
  columns={columns}
  getRowId={(row) => row.id}
  onRowClick={(row) => setSelectedInvoice(row)}
  exportFileName="customer-invoices"
  batchActions={[
    {
      label: "Mark as Paid",
      onClick: (selected) => toast.success(\`Marked \${selected.length} invoice(s) paid\`),
    },
    {
      label: "Void Invoices",
      variant: "destructive",
      onClick: (selected) => toast.error(\`Voided \${selected.length} invoice(s)\`),
    },
  ]}
/>

<PeekDrawer
  open={Boolean(selectedInvoice)}
  onOpenChange={(open) => !open && setSelectedInvoice(null)}
  title={selectedInvoice?.customer ?? ""}
  entityId={selectedInvoice?.invoiceNumber}
  description="Customer invoice ledger entry"
>
  {/* Detailed invoice breakdown */}
</PeekDrawer>`;

export const LIFECYCLE_CODE = `<EntityPage
  data={simState === "empty" ? [] : invoices}
  columns={columns}
  isTableLoading={simState === "loading"}
  isError={simState === "error"}
  errorMessage="Failed to load customer invoices."
  onRetry={() => setSimState("normal")}
  emptyTitle="No matching invoices"
  emptyDescription="Try clearing active filters or expanding your search."
  emptyAction={{
    label: "Reset Filters",
    onClick: () => setSimState("normal"),
  }}
/>`;
