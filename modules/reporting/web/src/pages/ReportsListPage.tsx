import * as React from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCan } from "@platform/web-sdk";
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
  EntityPage,
  WorkspacePageLayout,
  toast,
  type ColumnDef,
} from "@platform/ui";
import {
  ClockCounterClockwise,
  FileText,
  PencilSimple,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import {
  deleteReport,
  fetchSavedReports,
  parseOutputFormats,
  parseParamsSchema,
  type SavedReport,
} from "../api";

export function ReportsListPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canAuthorSql = useCan("reporting.sql.execute");
  const [search, setSearch] = React.useState("");
  const [selectedTag, setSelectedTag] = React.useState<string>("");
  const [confirmDelete, setConfirmDelete] = React.useState<SavedReport | null>(
    null,
  );

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ["reporting", "saved"],
    queryFn: fetchSavedReports,
  });

  const deleteMutation = useMutation({
    mutationFn: deleteReport,
    onSuccess: () => {
      toast.success("Report deleted");
      setConfirmDelete(null);
      void qc.invalidateQueries({ queryKey: ["reporting", "saved"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const allTags = React.useMemo(() => {
    const set = new Set<string>();
    for (const r of reports) {
      for (const t of r.tags ?? []) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [reports]);

  const filteredReports = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (selectedTag && !(r.tags ?? []).includes(selectedTag)) {
        return false;
      }
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        (r.tags ?? []).some((t) => t.toLowerCase().includes(q)) ||
        parseOutputFormats(
          r.outputFormatsJson,
          r.defaultFormat,
          r.templateId,
        ).some((o) => o.format.toLowerCase().includes(q))
      );
    });
  }, [reports, search, selectedTag]);

  const columns = React.useMemo<ColumnDef<SavedReport>[]>(
    () => [
      {
        id: "name",
        header: "Report",
        accessorFn: (r) => r.name,
        cell: ({ row }) => (
          <div className="min-w-50 space-y-1">
            <div className="font-medium text-foreground">
              {row.original.name}
            </div>
            {row.original.description && (
              <div className="max-w-md truncate text-xs text-muted-foreground">
                {row.original.description}
              </div>
            )}
          </div>
        ),
      },
      {
        id: "tags",
        header: "Tags",
        enableSorting: false,
        cell: ({ row }) => {
          const tags = row.original.tags ?? [];
          if (tags.length === 0) {
            return <span className="text-xs text-muted-foreground">—</span>;
          }
          return (
            <div className="flex flex-wrap gap-1">
              {tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="text-[11px]">
                  {tag}
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        id: "outputs",
        header: "Outputs",
        enableSorting: false,
        cell: ({ row }) => {
          const outputs = parseOutputFormats(
            row.original.outputFormatsJson,
            row.original.defaultFormat,
            row.original.templateId,
          );
          return (
            <div className="flex flex-wrap items-center gap-1">
              {outputs.map((o) => (
                <Badge
                  key={o.format}
                  variant="outline"
                  className="text-[11px] uppercase"
                >
                  {o.format}
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        id: "inputs",
        header: "Parameters",
        accessorFn: (r) => parseParamsSchema(r.paramsSchemaJson).length,
        cell: ({ row }) => {
          const count = parseParamsSchema(row.original.paramsSchemaJson).length;
          return (
            <span className="text-xs text-muted-foreground">
              {count === 0 ? "None" : `${count} input${count === 1 ? "" : "s"}`}
            </span>
          );
        },
      },
      {
        id: "updatedAt",
        header: "Updated",
        accessorFn: (r) => r.updatedAt,
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {new Date(row.original.updatedAt).toLocaleDateString()}
          </span>
        ),
      },
      ...(canAuthorSql
        ? [
            {
              id: "actions",
              header: "",
              enableSorting: false,
              cell: ({ row }: { row: { original: SavedReport } }) => (
                <div
                  className="flex items-center justify-end gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    title="Edit Report"
                    onClick={() =>
                      navigate(`/reporting/edit/${row.original.id}`)
                    }
                  >
                    <AppIcon icon={PencilSimple} size="sm" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                    title="Delete Report"
                    onClick={() => setConfirmDelete(row.original)}
                  >
                    <AppIcon icon={Trash} size="sm" />
                  </Button>
                </div>
              ),
            } satisfies ColumnDef<SavedReport>,
          ]
        : []),
    ],
    [canAuthorSql, navigate],
  );

  return (
    <>
      <EntityPage<SavedReport>
        title="Reports"
        description="Select a report to configure parameters, preview output, and download."
        data={filteredReports}
        columns={columns}
        totalCount={filteredReports.length}
        getRowId={(r) => r.id}
        isLoading={isLoading}
        density="compact"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search reports by name, tag, or format..."
        onRowClick={(report) => navigate(`/reporting/view/${report.id}`)}
        primaryAction={
          canAuthorSql
            ? {
                label: "New Report",
                icon: <AppIcon icon={Plus} size="sm" />,
                onClick: () => navigate("/reporting/new"),
              }
            : undefined
        }
        extraActions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => navigate("/reporting/templates")}
            >
              <AppIcon icon={FileText} size="sm" />
              <span>Templates</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => navigate("/reporting/runs")}
            >
              <AppIcon icon={ClockCounterClockwise} size="sm" />
              <span>Downloads</span>
            </Button>
          </div>
        }
        emptyTitle="No reports yet"
        emptyDescription={
          canAuthorSql
            ? "Create a SQL report with custom parameters and output templates."
            : "Ask an administrator to publish a report."
        }
        emptyAction={
          canAuthorSql
            ? {
                label: "New Report",
                onClick: () => navigate("/reporting/new"),
              }
            : undefined
        }
        className="p-0 space-y-0"
      >
        <WorkspacePageLayout
          title="Reports"
          subtitle="Select a report to configure parameters, preview output, and download."
          headerActions={
            <EntityPage.Toolbar className="w-auto justify-end gap-2" />
          }
        >
          {allTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-4 pt-3 sm:px-6">
              <Button
                type="button"
                variant={selectedTag === "" ? "secondary" : "outline"}
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setSelectedTag("")}
              >
                All
              </Button>
              {allTags.map((tag) => (
                <Button
                  key={tag}
                  type="button"
                  variant={selectedTag === tag ? "secondary" : "outline"}
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  onClick={() =>
                    setSelectedTag((prev) => (prev === tag ? "" : tag))
                  }
                >
                  {tag}
                </Button>
              ))}
            </div>
          )}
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
            <AlertDialogTitle>Delete report?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove <strong>{confirmDelete?.name}</strong> from
              available reports. Historical downloads remain accessible.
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
