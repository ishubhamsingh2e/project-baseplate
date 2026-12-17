import * as React from "react";
import { useParams, useSearchParams } from "react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCan } from "@platform/web-sdk";
import {
  AppIcon,
  Badge,
  Button,
  Card,
  CardContent,
  DockedSidePanel,
  DockedSidePanelBody,
  DockedSidePanelDescription,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
  WorkspacePageLayout,
  toast,
} from "@platform/ui";
import {
  CheckCircle,
  DownloadSimple,
  FilePdf,
  SpinnerGap,
  Table as TableIcon,
} from "@phosphor-icons/react";
import {
  buildSqlParamValues,
  fetchReportRuns,
  fetchReportTemplates,
  fetchSavedReports,
  hasAllRequiredDefaults,
  parseOutputFormats,
  parseParamsSchema,
  previewSavedReportPdf,
  runReportExport,
  runSavedReportPreview,
  triggerDownloadUrl,
  type ExportFormat,
  type QueryPreviewResult,
} from "../api";
import { PreviewGrid } from "../components/PreviewGrid";
import { ReportParamInput } from "../components/ReportParamInput";

const FORMAT_LABELS: Record<ExportFormat, string> = {
  csv: "CSV (.csv)",
  xlsx: "Excel (.xlsx)",
  ods: "ODS (.ods)",
  docx: "Word (.docx)",
  odt: "ODT (.odt)",
  pdf: "PDF (.pdf)",
};

function base64ToBlobUrl(b64: string, mime: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

export function ReportViewerPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const canExport = useCan("reporting.export");

  const { data: reports = [], isLoading: loadingReports } = useQuery({
    queryKey: ["reporting", "saved"],
    queryFn: fetchSavedReports,
  });

  const { data: templates = [] } = useQuery({
    queryKey: ["reporting", "templates"],
    queryFn: fetchReportTemplates,
  });

  const report = React.useMemo(
    () => reports.find((r) => r.id === id),
    [id, reports],
  );

  const outputConfigs = React.useMemo(
    () =>
      report
        ? parseOutputFormats(
            report.outputFormatsJson,
            report.defaultFormat,
            report.templateId,
          )
        : [],
    [report],
  );

  const paramDefs = React.useMemo(
    () => parseParamsSchema(report?.paramsSchemaJson),
    [report?.paramsSchemaJson],
  );

  const [paramValues, setParamValues] = React.useState<Record<string, string>>(
    {},
  );
  const [selectedFormat, setSelectedFormat] =
    React.useState<ExportFormat>("csv");
  const [previewTab, setPreviewTab] = React.useState<"pdf" | "data">("data");
  const [pdfUrl, setPdfUrl] = React.useState<string | null>(null);
  const [activeRunId, setActiveRunId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!report) return;
    const defaults: Record<string, string> = {};
    for (const def of paramDefs) {
      const urlVal = searchParams.get(def.key);
      if (urlVal !== null) {
        defaults[def.key] = urlVal;
      } else if (def.defaultValue !== undefined && def.defaultValue !== "") {
        defaults[def.key] = def.defaultValue;
      } else if (def.type === "boolean") {
        defaults[def.key] = "false";
      }
    }
    setParamValues(defaults);
    const firstFmt = outputConfigs[0]?.format ?? "csv";
    setSelectedFormat(firstFmt);
    setPreviewTab(firstFmt === "pdf" ? "pdf" : "data");
  }, [report, paramDefs, outputConfigs]);

  React.useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  const activeOutputConfig = React.useMemo(
    () =>
      outputConfigs.find((o) => o.format === selectedFormat) ??
      outputConfigs[0],
    [outputConfigs, selectedFormat],
  );

  const activeTemplate = React.useMemo(
    () => templates.find((t) => t.id === activeOutputConfig?.templateId),
    [activeOutputConfig?.templateId, templates],
  );

  const isPdfSelected = selectedFormat === "pdf";

  const [previewData, setPreviewData] = React.useState<
    QueryPreviewResult | undefined
  >();
  const [previewError, setPreviewError] = React.useState<Error | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = React.useState(false);
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const previewGenRef = React.useRef(0);

  const compiledParamsJson = React.useMemo(
    () => JSON.stringify(buildSqlParamValues(paramDefs, paramValues)),
    [paramDefs, paramValues],
  );
  const canAutoPreview = Boolean(
    report && hasAllRequiredDefaults(paramDefs, paramValues),
  );

  const pdfPreviewMutation = useMutation({
    mutationFn: async () => {
      if (!report) throw new Error("Report not found");
      const res = await previewSavedReportPdf(
        report.id,
        compiledParamsJson,
        activeOutputConfig?.templateId ?? null,
      );
      return base64ToBlobUrl(res.pdfBase64, "application/pdf");
    },
    onSuccess: (nextUrl) => {
      setPdfUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Auto-load preview on initial load and whenever parameters or format change
  React.useEffect(() => {
    if (!report || !canAutoPreview) {
      setPreviewData(undefined);
      setPreviewError(null);
      return;
    }

    const gen = ++previewGenRef.current;
    const timer = window.setTimeout(() => {
      if (isPdfSelected && previewTab === "pdf") {
        pdfPreviewMutation.mutate();
        return;
      }
      setIsLoadingPreview(true);
      setPreviewError(null);
      void runSavedReportPreview(report.id, compiledParamsJson, 50, 0)
        .then((res) => {
          if (gen !== previewGenRef.current) return;
          setPreviewData(res);
        })
        .catch((err: unknown) => {
          if (gen !== previewGenRef.current) return;
          const e =
            err instanceof Error ? err : new Error("Failed to load preview");
          setPreviewError(e);
          toast.error(e.message);
        })
        .finally(() => {
          if (gen === previewGenRef.current) {
            setIsLoadingPreview(false);
          }
        });
    }, 250);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    report?.id,
    canAutoPreview,
    compiledParamsJson,
    isPdfSelected,
    previewTab,
    activeOutputConfig?.templateId,
  ]);

  const handleLoadMore = React.useCallback(() => {
    if (
      !report ||
      !previewData?.hasMore ||
      isLoadingPreview ||
      isLoadingMore
    ) {
      return;
    }
    const gen = previewGenRef.current;
    setIsLoadingMore(true);
    void runSavedReportPreview(
      report.id,
      compiledParamsJson,
      50,
      previewData.rows.length,
    )
      .then((res) => {
        if (gen !== previewGenRef.current) return;
        setPreviewData((prev) =>
          prev
            ? {
                ...res,
                rows: [...prev.rows, ...res.rows],
                totalShown: prev.rows.length + res.rows.length,
              }
            : res,
        );
      })
      .catch((err: unknown) => {
        const e =
          err instanceof Error ? err : new Error("Failed to load more rows");
        toast.error(e.message);
      })
      .finally(() => {
        if (gen === previewGenRef.current) {
          setIsLoadingMore(false);
        }
      });
  }, [
    report,
    previewData,
    isLoadingPreview,
    isLoadingMore,
    compiledParamsJson,
  ]);

  const { data: runs = [] } = useQuery({
    queryKey: ["reporting", "runs", activeRunId],
    queryFn: () => fetchReportRuns(20),
    enabled: Boolean(activeRunId),
    refetchInterval: (query) => {
      const list = query.state.data ?? [];
      const match = list.find((r) => r.id === activeRunId);
      if (
        match &&
        (match.status === "completed" || match.status === "failed")
      ) {
        return false;
      }
      return 2000;
    },
  });

  const activeRun = React.useMemo(
    () => (activeRunId ? runs.find((r) => r.id === activeRunId) : undefined),
    [activeRunId, runs],
  );

  React.useEffect(() => {
    if (activeRun?.status === "failed") {
      toast.error(activeRun.errorMessage || "Export failed", {
        id: `run-error:${activeRun.id}`,
      });
    }
  }, [activeRun]);

  const exportMutation = useMutation({
    mutationFn: () => {
      if (!report) throw new Error("Report not found");
      if (!hasAllRequiredDefaults(paramDefs, paramValues)) {
        throw new Error("Fill in all required parameters before downloading");
      }
      const compiledParams = buildSqlParamValues(paramDefs, paramValues);
      return runReportExport({
        savedReportId: report.id,
        title: report.name,
        mode: "sql",
        paramsJson: JSON.stringify(compiledParams),
        format: selectedFormat,
        templateId: activeOutputConfig?.templateId ?? null,
      });
    },
    onSuccess: (run) => {
      setActiveRunId(run.id);
      toast.success("Export queued — preparing download");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (!loadingReports && !report) {
    return (
      <WorkspacePageLayout title="Report" contentClassName="p-4 sm:p-6">
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Report not found.
          </CardContent>
        </Card>
      </WorkspacePageLayout>
    );
  }

  return (
    <WorkspacePageLayout
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span>{report?.name ?? "Loading..."}</span>
          {(report?.tags ?? []).map((tag) => (
            <Badge key={tag} variant="secondary" className="text-[11px]">
              {tag}
            </Badge>
          ))}
        </span>
      }
      subtitle={report?.description || undefined}
      contentClassName="p-4 sm:p-6"
      sidePanelOpen
      sidePanel={
        <DockedSidePanel>
          <DockedSidePanelHeader>
            <DockedSidePanelTitle>Filters &amp; Output</DockedSidePanelTitle>
            <DockedSidePanelDescription>
              Preview updates automatically when filters change.
            </DockedSidePanelDescription>
          </DockedSidePanelHeader>
          <DockedSidePanelBody className="space-y-4 p-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Output Format</Label>
              <Select
                value={selectedFormat}
                onValueChange={(v) => {
                  const fmt = (v || "csv") as ExportFormat;
                  setSelectedFormat(fmt);
                  setPreviewTab(fmt === "pdf" ? "pdf" : "data");
                }}
              >
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {outputConfigs.map((cfg) => (
                    <SelectItem key={cfg.format} value={cfg.format}>
                      {FORMAT_LABELS[cfg.format] ?? cfg.format.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-3 border-t border-border pt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Parameters
              </div>
              {paramDefs.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No parameters required.
                </div>
              ) : (
                paramDefs.map((param) => (
                  <ReportParamInput
                    key={param.key}
                    param={param}
                    reportId={report?.id}
                    value={paramValues[param.key] ?? ""}
                    onChange={(nextVal) => {
                      setParamValues((prev) => ({
                        ...prev,
                        [param.key]: nextVal,
                      }));
                      setSearchParams(
                        (prev) => {
                          const next = new URLSearchParams(prev);
                          if (nextVal) {
                            next.set(param.key, nextVal);
                          } else {
                            next.delete(param.key);
                          }
                          return next;
                        },
                        { replace: true },
                      );
                    }}
                  />
                ))
              )}
            </div>
          </DockedSidePanelBody>
        </DockedSidePanel>
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">

          {canExport && (
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5"
              disabled={!report || exportMutation.isPending}
              onClick={() => exportMutation.mutate()}
            >
              <AppIcon icon={DownloadSimple} size="sm" />
              <span>
                {exportMutation.isPending ? "Exporting..." : "Download"}
              </span>
            </Button>
          )}

          {activeRun &&
            (activeRun.status === "pending" ||
              activeRun.status === "running") && (
              <Badge variant="secondary" className="h-8 gap-1.5 px-2.5 text-xs">
                <SpinnerGap className="size-3.5 animate-spin" />
                <span>Preparing...</span>
              </Badge>
            )}

          {activeRun &&
            activeRun.status === "completed" &&
            activeRun.downloadUrl && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                onClick={() => triggerDownloadUrl(activeRun.downloadUrl)}
              >
                <CheckCircle className="size-3.5" />
                <span>Download Ready</span>
              </Button>
            )}

          {activeRun && activeRun.status === "failed" && (
            <Badge variant="destructive" className="h-8 px-2.5 text-xs">
              Export Failed
            </Badge>
          )}
        </div>
      }
    >
      {/* Report Output */}
      <section className="flex h-[calc(100dvh-12.5rem)] min-h-0 flex-col overflow-hidden">
        {(activeTemplate || isPdfSelected) && (
          <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {activeTemplate && (
                <Badge variant="outline" className="text-[11px]">
                  Template: {activeTemplate.name}
                </Badge>
              )}
            </div>

            {isPdfSelected && (
              <Tabs
                value={previewTab}
                onValueChange={(v) => setPreviewTab(v as "pdf" | "data")}
              >
                <TabsList className="h-7">
                  <TabsTrigger value="pdf" className="h-6 gap-1 px-2 text-xs">
                    <AppIcon icon={FilePdf} size="sm" />
                    <span>Document (PDF)</span>
                  </TabsTrigger>
                  <TabsTrigger value="data" className="h-6 gap-1 px-2 text-xs">
                    <AppIcon icon={TableIcon} size="sm" />
                    <span>Data Table</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-hidden">
          {isPdfSelected && previewTab === "pdf" ? (
            pdfPreviewMutation.isPending ? (
              <div className="flex h-full items-center justify-center rounded-md border border-border text-xs text-muted-foreground">
                Compiling PDF preview...
              </div>
            ) : pdfPreviewMutation.error ? (
              <div className="flex h-full items-center justify-center rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                PDF preview failed. Adjust parameters and try again.
              </div>
            ) : pdfUrl ? (
              <iframe
                title="PDF Report Preview"
                src={pdfUrl}
                className="h-full min-h-105 w-full rounded-md border border-border bg-white"
              />
            ) : (
              <div className="flex h-full items-center justify-center rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                Fill in all required parameters on the right to load the PDF preview.
              </div>
            )
          ) : !previewData && !isLoadingPreview && !previewError ? (
            <div className="flex h-full items-center justify-center rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              Fill in all required parameters on the right to load the report.
            </div>
          ) : (
            <PreviewGrid
              data={previewData}
              isLoading={isLoadingPreview}
              isLoadingMore={isLoadingMore}
              hasMore={Boolean(previewData?.hasMore)}
              onLoadMore={handleLoadMore}
              error={previewError}
            />
          )}
        </div>
      </section>
    </WorkspacePageLayout>
  );
}
