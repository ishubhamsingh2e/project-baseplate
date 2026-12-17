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
  type ReportParamDef,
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

function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function ReportViewerFiltersPanel({
  reportId,
  selectedFormat,
  onSelectFormat,
  outputConfigs,
  paramDefs,
  paramValues,
  onChangeParam,
}: {
  reportId?: string;
  selectedFormat: ExportFormat;
  onSelectFormat: (fmt: ExportFormat) => void;
  outputConfigs: ReturnType<typeof parseOutputFormats>;
  paramDefs: ReportParamDef[];
  paramValues: Record<string, string>;
  onChangeParam: (key: string, nextVal: string) => void;
}) {
  return (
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
              onSelectFormat((v || "csv") as ExportFormat);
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
                reportId={reportId}
                value={paramValues[param.key] ?? ""}
                onChange={(nextVal) => onChangeParam(param.key, nextVal)}
              />
            ))
          )}
        </div>
      </DockedSidePanelBody>
    </DockedSidePanel>
  );
}

function ReportViewerHeaderActions({
  canExport,
  hasReport,
  isExportPending,
  onExport,
  activeRun,
}: {
  canExport: boolean;
  hasReport: boolean;
  isExportPending: boolean;
  onExport: () => void;
  activeRun: { status: string; downloadUrl?: string | null } | undefined;
}) {
  const isRunning =
    activeRun &&
    (activeRun.status === "pending" || activeRun.status === "running");
  const isCompleted =
    activeRun && activeRun.status === "completed" && activeRun.downloadUrl;
  const isFailed = activeRun && activeRun.status === "failed";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canExport && (
        <Button
          type="button"
          size="sm"
          className="h-8 gap-1.5"
          disabled={!hasReport || isExportPending}
          onClick={onExport}
        >
          <AppIcon icon={DownloadSimple} size="sm" />
          <span>{isExportPending ? "Exporting..." : "Download"}</span>
        </Button>
      )}

      {isRunning && (
        <Badge variant="secondary" className="h-8 gap-1.5 px-2.5 text-xs">
          <SpinnerGap className="size-3.5 animate-spin" />
          <span>Preparing...</span>
        </Badge>
      )}

      {isCompleted && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 border-emerald-500/40 text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
          onClick={() => triggerDownloadUrl(activeRun.downloadUrl!)}
        >
          <CheckCircle className="size-3.5" />
          <span>Download Ready</span>
        </Button>
      )}

      {isFailed && (
        <Badge variant="destructive" className="h-8 px-2.5 text-xs">
          Export Failed
        </Badge>
      )}
    </div>
  );
}

function ReportPdfPreviewBody({
  isPending,
  hasError,
  pdfUrl,
}: {
  isPending: boolean;
  hasError: boolean;
  pdfUrl: string | null;
}) {
  if (isPending) {
    return (
      <div className="flex h-full items-center justify-center rounded-md border border-border text-xs text-muted-foreground">
        Compiling PDF preview...
      </div>
    );
  }
  if (hasError) {
    return (
      <div className="flex h-full items-center justify-center rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
        PDF preview failed. Adjust parameters and try again.
      </div>
    );
  }
  if (!pdfUrl) {
    return (
      <div className="flex h-full items-center justify-center rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
        Fill in all required parameters on the right to load the PDF preview.
      </div>
    );
  }
  return (
    <object
      data={pdfUrl}
      type="application/pdf"
      aria-label="PDF Report Preview"
      className="h-full min-h-105 w-full rounded-md border border-border bg-white"
    >
      <div className="p-6 text-center text-xs text-muted-foreground">
        PDF preview unavailable in this browser.
      </div>
    </object>
  );
}

function ReportViewerOutputSection({
  activeTemplateName,
  isPdfSelected,
  previewTab,
  onPreviewTabChange,
  pdfPending,
  pdfHasError,
  pdfUrl,
  previewData,
  isLoadingPreview,
  isLoadingMore,
  previewError,
  onLoadMore,
}: {
  activeTemplateName?: string;
  isPdfSelected: boolean;
  previewTab: "pdf" | "data";
  onPreviewTabChange: (tab: "pdf" | "data") => void;
  pdfPending: boolean;
  pdfHasError: boolean;
  pdfUrl: string | null;
  previewData?: QueryPreviewResult;
  isLoadingPreview: boolean;
  isLoadingMore: boolean;
  previewError: Error | null;
  onLoadMore: () => void;
}) {
  return (
    <section className="flex h-[calc(100dvh-12.5rem)] min-h-0 flex-col overflow-hidden">
      {(activeTemplateName || isPdfSelected) && (
        <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {activeTemplateName && (
              <Badge variant="outline" className="text-[11px]">
                Template: {activeTemplateName}
              </Badge>
            )}
          </div>

          {isPdfSelected && (
            <Tabs
              value={previewTab}
              onValueChange={(v) => onPreviewTabChange(v as "pdf" | "data")}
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
          <ReportPdfPreviewBody
            isPending={pdfPending}
            hasError={pdfHasError}
            pdfUrl={pdfUrl}
          />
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
            onLoadMore={onLoadMore}
            error={previewError}
          />
        )}
      </div>
    </section>
  );
}

function useReportViewerController() {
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
  const [pdfBlob, setPdfBlob] = React.useState<Blob | null>(null);
  const [pdfObjectUrlState, setPdfObjectUrlState] = React.useState<{
    blob: Blob;
    url: string;
  } | null>(null);
  const [activeRunId, setActiveRunId] = React.useState<string | null>(null);

  const pdfUrl =
    pdfBlob && pdfObjectUrlState?.blob === pdfBlob
      ? pdfObjectUrlState.url
      : null;

  const searchParamsKey = searchParams.toString();

  React.useEffect(() => {
    if (!report) return;
    const sp = new URLSearchParams(searchParamsKey);
    const defaults: Record<string, string> = {};
    for (const def of paramDefs) {
      const urlVal = sp.get(def.key);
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
  }, [report, paramDefs, outputConfigs, searchParamsKey]);

  React.useEffect(() => {
    if (!pdfBlob) return;
    const url = URL.createObjectURL(pdfBlob);
    setPdfObjectUrlState({ blob: pdfBlob, url });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pdfBlob]);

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
      return base64ToBlob(res.pdfBase64, "application/pdf");
    },
    onSuccess: (nextBlob) => {
      setPdfBlob(nextBlob);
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

  const handleChangeParam = React.useCallback(
    (key: string, nextVal: string) => {
      setParamValues((prev) => ({
        ...prev,
        [key]: nextVal,
      }));
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextVal) {
            next.set(key, nextVal);
          } else {
            next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const handleSelectFormat = React.useCallback((fmt: ExportFormat) => {
    setSelectedFormat(fmt);
    setPreviewTab(fmt === "pdf" ? "pdf" : "data");
  }, []);

  return {
    canExport,
    loadingReports,
    report,
    outputConfigs,
    paramDefs,
    paramValues,
    selectedFormat,
    previewTab,
    setPreviewTab,
    pdfUrl,
    activeTemplate,
    isPdfSelected,
    previewData,
    previewError,
    isLoadingPreview,
    isLoadingMore,
    handleLoadMore,
    activeRun,
    pdfPreviewMutation,
    exportMutation,
    handleChangeParam,
    handleSelectFormat,
  };
}

export function ReportViewerPage() {
  const {
    canExport,
    loadingReports,
    report,
    outputConfigs,
    paramDefs,
    paramValues,
    selectedFormat,
    previewTab,
    setPreviewTab,
    pdfUrl,
    activeTemplate,
    isPdfSelected,
    previewData,
    previewError,
    isLoadingPreview,
    isLoadingMore,
    handleLoadMore,
    activeRun,
    pdfPreviewMutation,
    exportMutation,
    handleChangeParam,
    handleSelectFormat,
  } = useReportViewerController();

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
        <ReportViewerFiltersPanel
          reportId={report?.id}
          selectedFormat={selectedFormat}
          onSelectFormat={handleSelectFormat}
          outputConfigs={outputConfigs}
          paramDefs={paramDefs}
          paramValues={paramValues}
          onChangeParam={handleChangeParam}
        />
      }
      headerActions={
        <ReportViewerHeaderActions
          canExport={canExport}
          hasReport={Boolean(report)}
          isExportPending={exportMutation.isPending}
          onExport={() => exportMutation.mutate()}
          activeRun={activeRun}
        />
      }
    >
      <ReportViewerOutputSection
        activeTemplateName={activeTemplate?.name}
        isPdfSelected={isPdfSelected}
        previewTab={previewTab}
        onPreviewTabChange={setPreviewTab}
        pdfPending={pdfPreviewMutation.isPending}
        pdfHasError={Boolean(pdfPreviewMutation.error)}
        pdfUrl={pdfUrl}
        previewData={previewData}
        isLoadingPreview={isLoadingPreview}
        isLoadingMore={isLoadingMore}
        previewError={previewError}
        onLoadMore={handleLoadMore}
      />
    </WorkspacePageLayout>
  );
}
