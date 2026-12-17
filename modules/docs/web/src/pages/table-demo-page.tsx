import * as React from "react";
import {
  EntityPage,
  toast,
  type FilterValues,
  type TableDensity,
} from "@platform/ui";
import { PeekDrawer } from "@platform/ui";
import { FormSectionCard } from "@platform/ui";
import { useEntityUrlFilters } from "@platform/ui";
import { Button } from "@platform/ui";
import { ButtonGroup } from "@platform/ui";
import {
  ComponentPreview,
  DocsCallout,
  DocsCodeBlock,
  DocsPageHeader,
  DocsPageLayout,
  DocsPager,
  DocsSection,
  DocsStep,
  DocsSteps,
  type TocItem,
} from "../components/docs-shell";
import {
  ALL_FILTER_TYPES,
  BASIC_FILTERS,
  COLUMNS_DENSITY_CODE,
  DEMO_INVOICES,
  DEMO_INVOICE_COLUMNS,
  FILTERS_CODE,
  LIFECYCLE_CODE,
  PAGINATION_CODE,
  QUICK_START_COLUMNS,
  QUICK_START_IMPORTS,
  QUICK_START_RENDER,
  SELECTION_PEEK_CODE,
  URL_SYNC_CODE,
  filterAndSortInvoices,
  type InvoiceRecord,
} from "./table-examples";
import { TableApiReference } from "./table-api-reference";

const CURRENCY_FMT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const TOC_ITEMS: TocItem[] = [
  { id: "quick-start", label: "Quick Start" },
  { id: "columns-density", label: "Columns, Sorting & Density" },
  { id: "table-filters", label: "Table Filters & Apply Modes" },
  { id: "url-sync", label: "URL State Sync" },
  { id: "pagination", label: "Pagination vs. Infinite Scroll" },
  { id: "selection-peek", label: "Selection, Batch & Peek" },
  { id: "lifecycle", label: "Lifecycle States" },
  { id: "api-reference", label: "API Reference" },
];

function PreviewFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-[460px] w-full overflow-hidden rounded-lg border border-border/70 bg-background">
      {children}
    </div>
  );
}

function ColumnsDensityPreview() {
  const [density, setDensity] = React.useState<TableDensity>("standard");
  const [sortBy, setSortBy] = React.useState("invoiceNumber");
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("asc");
  const [search, setSearch] = React.useState("");
  const deferredSearch = React.useDeferredValue(search);
  const [page, setPage] = React.useState(1);
  const pageSize = 8;

  const sorted = React.useMemo(
    () =>
      filterAndSortInvoices(DEMO_INVOICES, {
        searchQuery: deferredSearch,
        filterValues: {},
        sortBy,
        sortOrder,
      }),
    [deferredSearch, sortBy, sortOrder],
  );
  const paged = sorted.slice((page - 1) * pageSize, page * pageSize);

  return (
    <ComponentPreview
      code={COLUMNS_DENSITY_CODE}
      codeTitle="columns-density.tsx"
      toolbar={
        <ButtonGroup>
          <Button
            type="button"
            size="xs"
            variant={density === "standard" ? "default" : "outline"}
            onClick={() => setDensity("standard")}
            className="cursor-pointer"
          >
            Standard
          </Button>
          <Button
            type="button"
            size="xs"
            variant={density === "compact" ? "default" : "outline"}
            onClick={() => setDensity("compact")}
            className="cursor-pointer"
          >
            Compact
          </Button>
        </ButtonGroup>
      }
    >
      <PreviewFrame>
        <EntityPage
          data={paged}
          columns={DEMO_INVOICE_COLUMNS}
          totalCount={sorted.length}
          density={density}
          onDensityChange={setDensity}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={(col, dir) => {
            setSortBy(col);
            setSortOrder(dir);
            setPage(1);
          }}
          searchValue={search}
          onSearchChange={(q) => {
            setSearch(q);
            setPage(1);
          }}
          searchPlaceholder="Search invoices or customers..."
          page={page}
          pageSize={pageSize}
          totalPages={Math.max(1, Math.ceil(sorted.length / pageSize))}
          onPageChange={setPage}
        />
      </PreviewFrame>
    </ComponentPreview>
  );
}

function FiltersPreview() {
  const [applyMode, setApplyMode] = React.useState<"instant" | "staged">(
    "instant",
  );
  const [filterOpen, setFilterOpen] = React.useState(true);
  const [filterValues, setFilterValues] = React.useState<FilterValues>({});
  const deferredFilterValues = React.useDeferredValue(filterValues);
  const [search, setSearch] = React.useState("");
  const deferredSearch = React.useDeferredValue(search);
  const [page, setPage] = React.useState(1);
  const pageSize = 8;

  const filtered = React.useMemo(
    () =>
      filterAndSortInvoices(DEMO_INVOICES, {
        searchQuery: deferredSearch,
        filterValues: deferredFilterValues,
        sortBy: "invoiceNumber",
        sortOrder: "asc",
      }),
    [deferredSearch, deferredFilterValues],
  );
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <ComponentPreview
      code={FILTERS_CODE}
      codeTitle="table-filters.tsx"
      toolbar={
        <ButtonGroup>
          <Button
            type="button"
            size="xs"
            variant={applyMode === "instant" ? "default" : "outline"}
            onClick={() => setApplyMode("instant")}
            className="cursor-pointer"
          >
            Instant
          </Button>
          <Button
            type="button"
            size="xs"
            variant={applyMode === "staged" ? "default" : "outline"}
            onClick={() => setApplyMode("staged")}
            className="cursor-pointer"
          >
            Staged
          </Button>
        </ButtonGroup>
      }
      submittedPayload={
        Object.keys(filterValues).length > 0 ? filterValues : undefined
      }
    >
      <PreviewFrame>
        <EntityPage
          data={paged}
          columns={DEMO_INVOICE_COLUMNS}
          totalCount={filtered.length}
          filters={ALL_FILTER_TYPES}
          filterValues={filterValues}
          filterApplyMode={applyMode}
          isFilterOpen={filterOpen}
          onFilterOpenChange={setFilterOpen}
          onFilterApply={(next) => {
            setFilterValues(next);
            setPage(1);
          }}
          onFilterReset={() => {
            setFilterValues({});
            setPage(1);
          }}
          searchValue={search}
          onSearchChange={(q) => {
            setSearch(q);
            setPage(1);
          }}
          searchPlaceholder="Search invoices or customers..."
          page={page}
          pageSize={pageSize}
          totalPages={Math.max(1, Math.ceil(filtered.length / pageSize))}
          onPageChange={setPage}
        />
      </PreviewFrame>
    </ComponentPreview>
  );
}

function UrlSyncPreview() {
  const url = useEntityUrlFilters(BASIC_FILTERS, {
    defaultPageSize: 6,
    defaultSortBy: "invoiceNumber",
    defaultSortOrder: "asc",
    defaultFilterOpen: false,
  });
  const deferredSearch = React.useDeferredValue(url.searchQuery);
  const deferredFilterValues = React.useDeferredValue(url.filterValues);

  const filtered = React.useMemo(
    () =>
      filterAndSortInvoices(DEMO_INVOICES, {
        searchQuery: deferredSearch,
        filterValues: deferredFilterValues,
        sortBy: url.sortBy,
        sortOrder: url.sortOrder,
      }),
    [deferredSearch, deferredFilterValues, url.sortBy, url.sortOrder],
  );
  const paged = filtered.slice(
    (url.page - 1) * url.pageSize,
    url.page * url.pageSize,
  );

  return (
    <ComponentPreview
      code={URL_SYNC_CODE}
      codeTitle="url-sync.tsx"
      toolbar={
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={url.resetAll}
          className="cursor-pointer font-mono text-[11px]"
        >
          Reset URL Params
        </Button>
      }
      submittedPayload={{
        q: url.searchQuery || undefined,
        page: url.page,
        sortBy: url.sortBy,
        sortOrder: url.sortOrder,
        filters: url.filterValues,
      }}
    >
      <PreviewFrame>
        <EntityPage
          data={paged}
          columns={DEMO_INVOICE_COLUMNS}
          totalCount={filtered.length}
          searchValue={url.searchQuery}
          onSearchChange={url.setSearchQuery}
          searchPlaceholder="Search invoices or customers..."
          filters={BASIC_FILTERS}
          filterValues={url.filterValues}
          filterApplyMode="instant"
          isFilterOpen={url.isFilterOpen}
          onFilterOpenChange={url.setIsFilterOpen}
          onFilterApply={url.applyFilters}
          onFilterReset={url.resetFilters}
          sortBy={url.sortBy}
          sortOrder={url.sortOrder}
          onSortChange={url.setSort}
          page={url.page}
          pageSize={url.pageSize}
          totalPages={Math.max(1, Math.ceil(filtered.length / url.pageSize))}
          onPageChange={url.setPage}
        />
      </PreviewFrame>
    </ComponentPreview>
  );
}

function PaginationPreview() {
  const [mode, setMode] = React.useState<"paged" | "infinite">("paged");
  const [page, setPage] = React.useState(1);
  const [infiniteLimit, setInfiniteLimit] = React.useState(10);
  const pageSize = 8;

  const visibleRows = React.useMemo(() => {
    if (mode === "infinite") {
      return DEMO_INVOICES.slice(0, infiniteLimit);
    }
    return DEMO_INVOICES.slice((page - 1) * pageSize, page * pageSize);
  }, [mode, page, infiniteLimit]);

  return (
    <ComponentPreview
      code={PAGINATION_CODE}
      codeTitle="pagination-modes.tsx"
      toolbar={
        <ButtonGroup>
          <Button
            type="button"
            size="xs"
            variant={mode === "paged" ? "default" : "outline"}
            onClick={() => setMode("paged")}
            className="cursor-pointer"
          >
            Paged
          </Button>
          <Button
            type="button"
            size="xs"
            variant={mode === "infinite" ? "default" : "outline"}
            onClick={() => setMode("infinite")}
            className="cursor-pointer"
          >
            Infinite Scroll
          </Button>
        </ButtonGroup>
      }
    >
      <PreviewFrame>
        <EntityPage
          data={visibleRows}
          columns={DEMO_INVOICE_COLUMNS}
          totalCount={DEMO_INVOICES.length}
          mode={mode}
          page={page}
          pageSize={pageSize}
          totalPages={Math.ceil(DEMO_INVOICES.length / pageSize)}
          onPageChange={setPage}
          hasMore={infiniteLimit < DEMO_INVOICES.length}
          onLoadMore={() =>
            setInfiniteLimit((prev) => Math.min(prev + 8, DEMO_INVOICES.length))
          }
        />
      </PreviewFrame>
    </ComponentPreview>
  );
}

function SelectionPeekPreview() {
  const [selectedInvoice, setSelectedInvoice] =
    React.useState<InvoiceRecord | null>(null);
  const rows = DEMO_INVOICES.slice(0, 8);

  return (
    <ComponentPreview code={SELECTION_PEEK_CODE} codeTitle="selection-peek.tsx">
      <PreviewFrame>
        <EntityPage
          data={rows}
          columns={DEMO_INVOICE_COLUMNS}
          totalCount={rows.length}
          getRowId={(r) => r.id}
          enableExport
          exportFileName="customer-invoices"
          onRowClick={setSelectedInvoice}
          batchActions={[
            {
              label: "Mark as Paid",
              onClick: (selected) =>
                toast.success(`Marked ${selected.length} invoice(s) as paid`),
            },
            {
              label: "Void Invoices",
              variant: "destructive",
              onClick: (selected) =>
                toast.error(`Voided ${selected.length} invoice(s)`),
            },
          ]}
        />
      </PreviewFrame>

      <PeekDrawer
        open={Boolean(selectedInvoice)}
        onOpenChange={(open) => {
          if (!open) setSelectedInvoice(null);
        }}
        title={selectedInvoice?.customer ?? ""}
        entityId={selectedInvoice?.invoiceNumber}
        description="Customer invoice ledger entry"
        statusBadge={
          selectedInvoice
            ? {
                label: selectedInvoice.status,
                variant:
                  selectedInvoice.status === "paid"
                    ? "default"
                    : selectedInvoice.status === "overdue"
                      ? "destructive"
                      : "secondary",
              }
            : undefined
        }
      >
        {selectedInvoice && (
          <div className="space-y-4">
            <FormSectionCard title="Billing Summary">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-muted-foreground block">
                    Total Amount
                  </span>
                  <span className="font-mono font-semibold">
                    {CURRENCY_FMT.format(selectedInvoice.amount)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">
                    Line Items
                  </span>
                  <span className="font-mono font-medium">
                    {selectedInvoice.itemsCount} items
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Due Date</span>
                  <span className="font-mono font-medium">
                    {selectedInvoice.dueDate}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">
                    Controller Approved
                  </span>
                  <span className="font-mono font-medium">
                    {selectedInvoice.approved ? "Approved" : "Pending Review"}
                  </span>
                </div>
              </div>
            </FormSectionCard>
          </div>
        )}
      </PeekDrawer>
    </ComponentPreview>
  );
}

function LifecyclePreview() {
  const [simState, setSimState] = React.useState<
    "normal" | "loading" | "empty" | "error"
  >("normal");
  const rows = DEMO_INVOICES.slice(0, 6);

  return (
    <ComponentPreview
      code={LIFECYCLE_CODE}
      codeTitle="lifecycle-states.tsx"
      toolbar={
        <ButtonGroup>
          {(["normal", "loading", "empty", "error"] as const).map((state) => (
            <Button
              key={state}
              type="button"
              size="xs"
              variant={simState === state ? "default" : "outline"}
              onClick={() => setSimState(state)}
              className="capitalize cursor-pointer"
            >
              {state}
            </Button>
          ))}
        </ButtonGroup>
      }
    >
      <PreviewFrame>
        <EntityPage
          data={simState === "empty" ? [] : rows}
          columns={DEMO_INVOICE_COLUMNS}
          totalCount={simState === "empty" ? 0 : rows.length}
          isTableLoading={simState === "loading"}
          isError={simState === "error"}
          errorMessage="Failed to load customer invoices."
          onRetry={() => setSimState("normal")}
          emptyTitle="No matching invoices"
          emptyDescription="Try clearing active filters or expanding your search."
          emptyAction={{
            label: "Reset State",
            onClick: () => setSimState("normal"),
          }}
        />
      </PreviewFrame>
    </ComponentPreview>
  );
}

export function TableDemoPage() {
  return (
    <DocsPageLayout toc={TOC_ITEMS}>
      <DocsPageHeader
        category="Data Table Engine"
        title="EntityPage & Filters"
        description="Unified TanStack Table v8 workspace with declarative 9-type FilterPanel, instant/staged apply modes, nuqs URL synchronization, paged or infinite scroll, batch actions, CSV export, and PeekDrawer row inspection."
        badges={[
          "EntityPage",
          "TanStack Table v8",
          "TypedFilterPanel",
          "useEntityUrlFilters",
        ]}
      />

      <DocsSection
        id="quick-start"
        title="Quick Start"
        description="Compose ColumnDef definitions, a FilterDefinition[] array, and useEntityUrlFilters to ship a complete server-ready table view."
      >
        <DocsSteps>
          <DocsStep
            step={1}
            title="Import EntityPage and useEntityUrlFilters"
            description="All table, filter panel, and URL synchronization primitives live in the Tier 2 engine and hooks."
          >
            <DocsCodeBlock
              code={QUICK_START_IMPORTS}
              language="tsx"
              title="imports.tsx"
              lineNumbers={false}
            />
          </DocsStep>
          <DocsStep
            step={2}
            title="Declare columns and filter schema"
            description="Use standard TanStack ColumnDef for columns and typed FilterDefinition objects for the slide-over filter drawer."
          >
            <DocsCodeBlock
              code={QUICK_START_COLUMNS}
              language="tsx"
              title="schema.ts"
            />
          </DocsStep>
          <DocsStep
            step={3}
            title="Wire EntityPage to your query"
            description="Pass url state directly into your GraphQL/REST query variables and bind EntityPage callbacks."
          >
            <DocsCodeBlock
              code={QUICK_START_RENDER}
              language="tsx"
              title="page.tsx"
            />
          </DocsStep>
        </DocsSteps>
      </DocsSection>

      <DocsSection
        id="columns-density"
        title="Columns, Sorting & Density"
        description="Switch between standard and compact row density, toggle column visibility from the toolbar, and handle controlled server or client sorting."
      >
        <ColumnsDensityPreview />
      </DocsSection>

      <DocsSection
        id="table-filters"
        title="Table Filters & Apply Modes"
        description="TypedFilterPanel renders 9 built-in filter controls from a declarative FilterDefinition[] schema and supports both instant updates and staged Apply/Reset workflows."
      >
        <FiltersPreview />
        <DocsCallout title="Filter Apply Modes">
          Use <code>filterApplyMode=&quot;instant&quot;</code> for fast local or
          debounced filtering, and{" "}
          <code>filterApplyMode=&quot;staged&quot;</code> when combining
          multiple heavy backend predicates before firing a GraphQL query.
        </DocsCallout>
      </DocsSection>

      <DocsSection
        id="url-sync"
        title="URL State Sync"
        description="useEntityUrlFilters inspects your FilterDefinition[] array and automatically generates typed nuqs query parsers for search, filters, sorting, and pagination."
      >
        <UrlSyncPreview />
      </DocsSection>

      <DocsSection
        id="pagination"
        title="Pagination vs. Infinite Scroll"
        description="Toggle between classic numbered page controls and append-only infinite scroll using the mode prop without changing column or filter code."
      >
        <PaginationPreview />
      </DocsSection>

      <DocsSection
        id="selection-peek"
        title="Selection, Batch Actions & Row Inspection"
        description="Select rows to reveal the floating BatchActionBar, export visible columns to CSV, or click any row to inspect details inside a PeekDrawer."
      >
        <SelectionPeekPreview />
      </DocsSection>

      <DocsSection
        id="lifecycle"
        title="Lifecycle States"
        description="Built-in skeleton loading, configurable empty states with call-to-action buttons, and error banners with retry callbacks."
      >
        <LifecyclePreview />
      </DocsSection>

      <DocsSection
        id="api-reference"
        title="API Reference"
        description="Complete prop reference for EntityPage, FilterDefinition types, and useEntityUrlFilters."
      >
        <TableApiReference />
      </DocsSection>

      <DocsPager
        prev={{ label: "Form Builder", to: "/docs/form" }}
        next={{ label: "Charts & Streaming", to: "/docs/realtime-charts" }}
      />
    </DocsPageLayout>
  );
}
