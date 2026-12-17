import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AppIcon,
  Badge,
  Button,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  EntityPage,
  FormEngine,
  Input,
  WorkspacePageLayout,
  toast,
  type ColumnDef,
  type FilterDefinition,
  type FilterValues,
  type FormFieldConfig,
} from "@platform/ui";
import { PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import {
  createReportTemplate,
  deleteReportTemplate,
  fetchReportTemplates,
  type ReportTemplate,
} from "../api";

const SAMPLE_TYPST = `#let data = json("data.json")
#set page(margin: 20pt, flipped: true)
#set text(size: 9pt)

= #data.title
Generated: #data.generated_at | Total rows: #data.row_count

#table(
  columns: data.headers.len(),
  inset: 5pt,
  ..data.headers.map(h => strong(h)),
  ..data.rows.map(r => data.headers.map(h => str(r.at(h, default: "")))).flatten()
)
`;

const TEMPLATE_FILTERS: FilterDefinition[] = [
  {
    id: "format",
    label: "Format",
    type: "select",
    options: [
      { label: "Typst PDF (.typ)", value: "typst" },
      { label: "Microsoft Word (.docx)", value: "docx" },
      { label: "OpenDocument (.odt)", value: "odt" },
    ],
  },
];

interface TemplateFormValues {
  id: string;
  name: string;
  format: "docx" | "odt" | "typst";
  typstSource: string;
  fileBase64: string;
  fileName: string;
}

export function TemplatesPage() {
  const qc = useQueryClient();
  const templatesQuery = useQuery({
    queryKey: ["reporting", "templates"],
    queryFn: fetchReportTemplates,
  });

  const [search, setSearch] = React.useState("");
  const [filterValues, setFilterValues] = React.useState<FilterValues>({});
  const [isFilterOpen, setIsFilterOpen] = React.useState(false);

  const [editing, setEditing] = React.useState<TemplateFormValues | null>(null);
  const [isNew, setIsNew] = React.useState(false);
  const [confirmDelete, setConfirmDelete] =
    React.useState<ReportTemplate | null>(null);

  const openCreate = React.useCallback(() => {
    setIsNew(true);
    setEditing({
      id: "",
      name: "",
      format: "typst",
      typstSource: SAMPLE_TYPST,
      fileBase64: "",
      fileName: "",
    });
  }, []);

  const openEdit = React.useCallback((t: ReportTemplate) => {
    const normalizedFormat = (t.format || "typst").toLowerCase() as
      | "docx"
      | "odt"
      | "typst";
    setIsNew(false);
    setEditing({
      id: t.id,
      name: t.name,
      format: normalizedFormat,
      typstSource: t.typstSource || SAMPLE_TYPST,
      fileBase64: "",
      fileName: "",
    });
  }, []);

  const closePanel = React.useCallback(() => {
    setEditing(null);
    setIsNew(false);
  }, []);

  const saveMutation = useMutation({
    mutationFn: (values: TemplateFormValues) =>
      createReportTemplate({
        id: values.id || undefined,
        name: values.name.trim(),
        format: values.format,
        fileBase64:
          values.format === "typst"
            ? undefined
            : values.fileBase64 || undefined,
        typstSource: values.format === "typst" ? values.typstSource : undefined,
      }),
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ["reporting", "templates"] });
      toast.success(`Template "${created.name}" saved`);
      closePanel();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteReportTemplate,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["reporting", "templates"] });
      setConfirmDelete(null);
      toast.success("Template deleted");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const formFields = React.useMemo<FormFieldConfig<TemplateFormValues>[]>(
    () => [
      {
        name: "name",
        label: "Template Name",
        type: "text",
        placeholder: "e.g. Monthly Executive PDF",
        required: true,
        validation: {
          required: "Template name is required.",
        },
      },
      {
        name: "format",
        label: "Format",
        type: "select",
        required: true,
        options: [
          { label: "Typst PDF (.typ)", value: "typst" },
          { label: "Microsoft Word (.docx)", value: "docx" },
          { label: "OpenDocument Text (.odt)", value: "odt" },
        ],
      },
      {
        name: "typstSource",
        label: "Typst Source (reads data.json)",
        type: "textarea",
        rows: 14,
        visibleWhen: { field: "format", operator: "equals", value: "typst" },
      },
      {
        name: "fileBase64",
        label: "Template File (.docx / .odt)",
        description:
          "Supports {{report.title}} and {{#each rows}}...{{/each}} placeholders.",
        type: "custom",
        visibleWhen: {
          field: "format",
          operator: "notEquals",
          value: "typst",
        },
        render: ({ onChange, form }) => {
          const currentFormat = form.watch("format");
          const currentFileName = form.watch("fileName");
          return (
            <div className="space-y-1.5">
              <Input
                type="file"
                accept={currentFormat === "docx" ? ".docx" : ".odt"}
                className="h-9 text-xs"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  form.setValue("fileName", file.name);
                  const reader = new FileReader();
                  reader.onload = () => {
                    const res =
                      typeof reader.result === "string" ? reader.result : "";
                    const comma = res.indexOf(",");
                    onChange(comma >= 0 ? res.slice(comma + 1) : res);
                  };
                  reader.readAsDataURL(file);
                }}
              />
              {currentFileName && (
                <div className="text-[11px] text-muted-foreground">
                  Selected: {currentFileName}
                </div>
              )}
            </div>
          );
        },
      },
    ],
    [],
  );

  const filteredTemplates = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const fmtFilter =
      typeof filterValues.format === "string" ? filterValues.format : "";
    return (templatesQuery.data ?? []).filter((t) => {
      if (fmtFilter && t.format.toLowerCase() !== fmtFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) || t.format.toLowerCase().includes(q)
      );
    });
  }, [templatesQuery.data, search, filterValues]);

  const columns = React.useMemo<ColumnDef<ReportTemplate>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        accessorFn: (t) => t.name,
        cell: ({ row }) => (
          <span className="text-xs font-medium text-foreground">
            {row.original.name}
          </span>
        ),
      },
      {
        id: "format",
        header: "Format",
        accessorFn: (t) => t.format,
        cell: ({ row }) => (
          <Badge variant="outline" className="text-[11px] uppercase">
            {row.original.format}
          </Badge>
        ),
      },
      {
        id: "updatedAt",
        header: "Updated",
        accessorFn: (t) => t.updatedAt,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {new Date(row.original.updatedAt).toLocaleString()}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div
            className="flex items-center justify-end gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Edit template"
              onClick={() => openEdit(row.original)}
            >
              <AppIcon icon={PencilSimple} size="sm" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Delete template"
              className="text-destructive hover:text-destructive"
              onClick={() => setConfirmDelete(row.original)}
            >
              <AppIcon icon={Trash} size="sm" />
            </Button>
          </div>
        ),
      },
    ],
    [openEdit],
  );

  const sidePanel = (
    <DockedSidePanel>
      <DockedSidePanelHeader onClose={closePanel}>
        <DockedSidePanelTitle>
          {isNew ? "New Template" : "Edit Template"}
        </DockedSidePanelTitle>
        <DockedSidePanelDescription>
          Configure Typst PDF source or upload a .docx / .odt template.
        </DockedSidePanelDescription>
      </DockedSidePanelHeader>
      <DockedSidePanelBody className="p-4">
        {editing && (
          <FormEngine<any, TemplateFormValues>
            key={editing.id || "new-template"}
            fields={formFields}
            defaultValues={editing}
            view="plain"
            orientation="vertical"
            density="compact"
            syncWithUrl={false}
            onSubmit={async ({ data: values }) => {
              if (
                !values.id &&
                values.format !== "typst" &&
                !values.fileBase64
              ) {
                throw new Error("Please upload a .docx or .odt template file.");
              }
              await saveMutation.mutateAsync({ ...values, id: editing.id });
            }}
            footer={({ isSubmitting }) => (
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={closePanel}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting || saveMutation.isPending}
                >
                  {saveMutation.isPending
                    ? "Saving..."
                    : isNew
                      ? "Save Template"
                      : "Update Template"}
                </Button>
              </div>
            )}
          />
        )}
      </DockedSidePanelBody>
    </DockedSidePanel>
  );

  return (
    <>
      <EntityPage<ReportTemplate>
        title="Report Templates"
        description="Manage Microsoft Word (.docx), OpenDocument (.odt), and Typst (.typ) PDF templates"
        data={filteredTemplates}
        columns={columns}
        totalCount={filteredTemplates.length}
        getRowId={(t) => t.id}
        isLoading={templatesQuery.isLoading}
        isError={templatesQuery.isError}
        errorMessage={
          templatesQuery.error instanceof Error
            ? templatesQuery.error.message
            : undefined
        }
        onRefresh={() => void templatesQuery.refetch()}
        isRefreshing={templatesQuery.isFetching}
        onRowClick={openEdit}
        primaryAction={{
          label: "New Template",
          icon: <AppIcon icon={Plus} size="sm" />,
          onClick: openCreate,
        }}
        density="compact"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search templates by name or format..."
        filters={TEMPLATE_FILTERS}
        filterValues={filterValues}
        filterApplyMode="instant"
        isFilterOpen={isFilterOpen}
        onFilterOpenChange={setIsFilterOpen}
        onFilterApply={(next) => setFilterValues(next)}
        onFilterReset={() => setFilterValues({})}
        emptyTitle="No templates uploaded yet"
        emptyDescription="Create a Typst PDF template or upload a .docx / .odt template to format report exports."
        className="p-0 space-y-0"
      >
        <WorkspacePageLayout
          title="Report Templates"
          subtitle="Manage Microsoft Word (.docx), OpenDocument (.odt), and Typst (.typ) PDF templates"
          sidePanel={sidePanel}
          sidePanelOpen={Boolean(editing)}
          sidePanelWidthClass="w-full sm:w-[480px]"
          headerActions={
            <EntityPage.Toolbar className="w-auto justify-end gap-2" />
          }
        >
          <div className="flex w-full items-stretch flex-1 min-h-0">
            <EntityPage.Table className="flex-1 min-h-0" />
            <EntityPage.FilterPanel />
          </div>
        </WorkspacePageLayout>
      </EntityPage>

      <AlertDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove template <strong>{confirmDelete?.name}</strong>.
              Reports referencing it will fall back to default output.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (confirmDelete) {
                  deleteMutation.mutate(confirmDelete.id);
                }
              }}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
