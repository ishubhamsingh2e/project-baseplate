import * as React from "react";
import { useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCan } from "@platform/web-sdk";
import {
  AppIcon,
  Button,
  Card,
  CardContent,
  WorkspacePageLayout,
  toast,
  useUnsavedChangesGuard,
} from "@platform/ui";
import { Eye, FloppyDisk, Play } from "@phosphor-icons/react";
import {
  buildSqlParamValues,
  createReportTemplate,
  extractSqlParams,
  fetchDbCatalog,
  fetchReportTemplates,
  fetchSavedReports,
  fileToBase64,
  inspectUploadedTemplate,
  parseOutputFormats,
  parseParamsSchema,
  previewSqlPdf,
  previewSqlReport,
  saveReport,
  type ExportFormat,
  type ReportOutputConfig,
  type ReportParamDef,
  type TemplateInspectionResult,
} from "../api";
import { ReportTemplateChooserStep } from "../components/report-editor/ReportTemplateChooserStep";
import {
  ReportEditorSidePanel,
  type EditorSidePanelTab,
} from "../components/report-editor/ReportEditorSidePanel";
import { ReportEditorWorkspace } from "../components/report-editor/ReportEditorWorkspace";

const DEFAULT_SQL = `SELECT
  table_schema,
  table_name
FROM information_schema.tables
WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
ORDER BY table_schema, table_name`;

function useReportEditorController() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const canAuthorSql = useCan("reporting.sql.execute");
  const canManageTemplates = useCan("reporting.templates.manage");

  const [step, setStep] = React.useState<"template" | "editor">(
    isNew ? "template" : "editor",
  );
  const [name, setName] = React.useState("New SQL Report");
  const [description, setDescription] = React.useState("");
  const [sqlText, setSqlText] = React.useState(DEFAULT_SQL);
  const [outputFormats, setOutputFormats] = React.useState<
    ReportOutputConfig[]
  >([{ format: "csv", templateId: null }]);
  const [tags, setTags] = React.useState<string[]>([]);
  const [tagDraft, setTagDraft] = React.useState("");
  const [expectedPlaceholders, setExpectedPlaceholders] = React.useState<
    string[]
  >([]);

  const [selectedExistingTemplateId, setSelectedExistingTemplateId] =
    React.useState("");
  const [uploadFileName, setUploadFileName] = React.useState("");
  const [uploadFileBase64, setUploadFileBase64] = React.useState("");
  const [uploadTemplateName, setUploadTemplateName] = React.useState("");
  const [inspection, setInspection] =
    React.useState<TemplateInspectionResult | null>(null);
  const [inspectingTemplate, setInspectingTemplate] = React.useState(false);

  const [paramDefs, setParamDefs] = React.useState<ReportParamDef[]>([]);
  const [testValues, setTestValues] = React.useState<Record<string, string>>(
    {},
  );
  const [activeSidePanel, setActiveSidePanel] =
    React.useState<EditorSidePanelTab>("inputs");
  const [schemaSearch, setSchemaSearch] = React.useState("");
  const [isDirty, setIsDirty] = React.useState(false);
  const [resultTab, setResultTab] = React.useState<"data" | "pdf">("data");
  const [pdfPreviewBlob, setPdfPreviewBlob] = React.useState<Blob | null>(null);
  const [pdfObjectUrlState, setPdfObjectUrlState] = React.useState<{
    blob: Blob;
    url: string;
  } | null>(null);
  const insertSqlRef = React.useRef<((snippet: string) => void) | null>(null);
  const loadedReportId = React.useRef<string | null>(null);

  const { allowNavigation } = useUnsavedChangesGuard(isDirty);

  React.useEffect(() => {
    if (!pdfPreviewBlob) return;
    const url = URL.createObjectURL(pdfPreviewBlob);
    setPdfObjectUrlState({ blob: pdfPreviewBlob, url });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pdfPreviewBlob]);

  const pdfPreviewUrl =
    pdfPreviewBlob && pdfObjectUrlState?.blob === pdfPreviewBlob
      ? pdfObjectUrlState.url
      : null;

  const { data: savedReports = [] } = useQuery({
    queryKey: ["reporting", "saved"],
    queryFn: fetchSavedReports,
  });

  const { data: templates = [] } = useQuery({
    queryKey: ["reporting", "templates"],
    queryFn: fetchReportTemplates,
  });

  const { data: catalog = [], isLoading: loadingCatalog } = useQuery({
    queryKey: ["reporting", "catalog"],
    queryFn: fetchDbCatalog,
    enabled: step === "editor",
  });

  const sqlSchema = React.useMemo(() => {
    const schemaMap: Record<string, string[]> = {};
    for (const t of catalog) {
      const cols = t.columns.map((c) => c.name);
      schemaMap[`${t.schema}.${t.name}`] = cols;
      if (!schemaMap[t.name]) {
        schemaMap[t.name] = cols;
      }
    }
    return schemaMap;
  }, [catalog]);

  React.useEffect(() => {
    if (!id || loadedReportId.current === id) return;
    const found = savedReports.find((r) => r.id === id);
    if (!found) return;
    loadedReportId.current = id;
    setStep("editor");
    setName(found.name);
    setDescription(found.description);
    setSqlText(found.sqlText || DEFAULT_SQL);
    setOutputFormats(
      parseOutputFormats(
        found.outputFormatsJson,
        found.defaultFormat,
        found.templateId,
      ),
    );
    setTags(found.tags ?? []);
    const parsedDefs = parseParamsSchema(found.paramsSchemaJson);
    setParamDefs(parsedDefs);
    const defaults: Record<string, string> = {};
    for (const d of parsedDefs) {
      if (d.defaultValue) defaults[d.key] = d.defaultValue;
    }
    setTestValues(defaults);
    setIsDirty(false);
  }, [id, savedReports]);

  const detectedSqlParams = React.useMemo(
    () => extractSqlParams(sqlText),
    [sqlText],
  );

  React.useEffect(() => {
    setParamDefs((prev) => {
      const coveredByDateRange = new Set<string>();
      for (const d of prev) {
        if (d.type === "date_range") {
          coveredByDateRange.add(d.startParam || `${d.key}_start`);
          coveredByDateRange.add(d.endParam || `${d.key}_end`);
        }
      }
      const next = [...prev];
      const existingKeys = new Set(prev.map((p) => p.key));
      let changed = false;
      for (const sqlKey of detectedSqlParams) {
        if (existingKeys.has(sqlKey) || coveredByDateRange.has(sqlKey))
          continue;
        next.push({
          key: sqlKey,
          label: sqlKey.replace(/_/g, " "),
          type: "text",
          required: false,
          defaultValue: "",
        });
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [detectedSqlParams]);

  const uploadAndUseTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!inspection?.valid) {
        throw new Error("Upload a valid .docx, .odt, or .typ template first");
      }
      const fmt = inspection.format as "docx" | "odt" | "typst";
      return createReportTemplate({
        name: uploadTemplateName.trim() || uploadFileName,
        format: fmt,
        fileBase64: fmt === "typst" ? undefined : uploadFileBase64,
        typstSource: fmt === "typst" ? inspection.typstSource : undefined,
      });
    },
    onSuccess: (created) => {
      void qc.invalidateQueries({ queryKey: ["reporting", "templates"] });
      const fmt: ExportFormat =
        created.format === "typst" ? "pdf" : created.format;
      setOutputFormats([{ format: fmt, templateId: created.id }]);
      setExpectedPlaceholders(inspection?.placeholders ?? []);
      setStep("editor");
      toast.success(`Template "${created.name}" ready`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const compiledTestParamsJson = React.useMemo(
    () => JSON.stringify(buildSqlParamValues(paramDefs, testValues)),
    [paramDefs, testValues],
  );

  const previewMutation = useMutation({
    mutationFn: () => previewSqlReport(sqlText, compiledTestParamsJson),
    onError: (err: Error) => toast.error(err.message),
  });

  const pdfOutputConfig = React.useMemo(
    () => outputFormats.find((o) => o.format === "pdf"),
    [outputFormats],
  );

  const pdfPreviewMutation = useMutation({
    mutationFn: async () => {
      const res = await previewSqlPdf(
        sqlText,
        compiledTestParamsJson,
        pdfOutputConfig?.templateId ?? null,
        name.trim() || "Untitled Report",
      );
      const bin = atob(res.pdfBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return new Blob([bytes], { type: "application/pdf" });
    },
    onSuccess: (nextBlob) => {
      setPdfPreviewBlob(nextBlob);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const runPreview = React.useCallback(() => {
    if (pdfOutputConfig && resultTab === "pdf") {
      pdfPreviewMutation.mutate();
    } else {
      previewMutation.mutate();
    }
  }, [pdfOutputConfig, pdfPreviewMutation, previewMutation, resultTab]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const normalizedOutputs =
        outputFormats.length > 0
          ? outputFormats
          : [{ format: "csv" as ExportFormat, templateId: null }];
      return saveReport({
        id,
        name: name.trim() || "Untitled SQL Report",
        description,
        mode: "sql",
        sqlText,
        paramsSchemaJson: JSON.stringify(paramDefs),
        defaultFormat: normalizedOutputs[0].format,
        templateId: normalizedOutputs[0].templateId ?? null,
        outputFormatsJson: JSON.stringify(normalizedOutputs),
        tags,
      });
    },
    onSuccess: (saved) => {
      setIsDirty(false);
      toast.success(`Saved report "${saved.name}"`);
      void qc.invalidateQueries({ queryKey: ["reporting", "saved"] });
      if (!id) {
        allowNavigation();
        navigate(`/reporting/edit/${saved.id}`, { replace: true });
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleFilePicked = async (file?: File) => {
    if (!file) return;
    setUploadFileName(file.name);
    setUploadTemplateName(file.name.replace(/\.[^.]+$/, ""));
    setInspection(null);
    setInspectingTemplate(true);
    try {
      const b64 = await fileToBase64(file);
      setUploadFileBase64(b64);
      const res = await inspectUploadedTemplate(file.name, b64);
      setInspection(res);
      if (!res.valid) {
        toast.error(res.errorMessage || "Unsupported template file");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to inspect template",
      );
    } finally {
      setInspectingTemplate(false);
    }
  };

  const handleAddDateRange = () => {
    const startDefault = detectedSqlParams[0] || "start_date";
    const endDefault = detectedSqlParams[1] || "end_date";
    const baseKey = `range_${paramDefs.length + 1}`;
    setParamDefs((prev) => [
      ...prev,
      {
        key: baseKey,
        label: "Date Range",
        type: "date_range",
        required: false,
        startParam: startDefault,
        endParam: endDefault,
      },
    ]);
  };

  const updateParamDef = (idx: number, patch: Partial<ReportParamDef>) => {
    setParamDefs((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const removeParamDef = (idx: number) => {
    setParamDefs((prev) => prev.filter((_, i) => i !== idx));
  };

  const filteredCatalog = React.useMemo(() => {
    const q = schemaSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (t) =>
        `${t.schema}.${t.name}`.toLowerCase().includes(q) ||
        t.columns.some((c) => c.name.toLowerCase().includes(q)),
    );
  }, [catalog, schemaSearch]);

  const handleInsertSnippet = (snippet: string, separator: "\n" | " " = " ") => {
    if (insertSqlRef.current) {
      insertSqlRef.current(snippet);
    } else {
      setSqlText((prev) => `${prev}${separator}${snippet}`);
    }
    setIsDirty(true);
  };

  return {
    id,
    isNew,
    navigate,
    canAuthorSql,
    canManageTemplates,
    step,
    setStep,
    name,
    setName,
    description,
    setDescription,
    sqlText,
    setSqlText,
    outputFormats,
    setOutputFormats,
    tags,
    setTags,
    tagDraft,
    setTagDraft,
    expectedPlaceholders,
    setExpectedPlaceholders,
    selectedExistingTemplateId,
    setSelectedExistingTemplateId,
    uploadFileName,
    inspectingTemplate,
    inspection,
    uploadTemplateName,
    setUploadTemplateName,
    paramDefs,
    testValues,
    setTestValues,
    activeSidePanel,
    setActiveSidePanel,
    schemaSearch,
    setSchemaSearch,
    setIsDirty,
    resultTab,
    setResultTab,
    pdfPreviewUrl,
    insertSqlRef,
    templates,
    loadingCatalog,
    sqlSchema,
    filteredCatalog,
    uploadAndUseTemplateMutation,
    previewMutation,
    pdfOutputConfig,
    pdfPreviewMutation,
    runPreview,
    saveMutation,
    handleFilePicked,
    handleAddDateRange,
    updateParamDef,
    removeParamDef,
    handleInsertSnippet,
  };
}

export function ReportEditorPage() {
  const c = useReportEditorController();

  if (!c.canAuthorSql) {
    return (
      <WorkspacePageLayout title="SQL Report" contentClassName="p-4 sm:p-6">
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            You need the <code>reporting.sql.execute</code> permission to author
            SQL reports.
          </CardContent>
        </Card>
      </WorkspacePageLayout>
    );
  }

  if (c.step === "template") {
    return (
      <ReportTemplateChooserStep
        canManageTemplates={c.canManageTemplates}
        uploadFileName={c.uploadFileName}
        inspectingTemplate={c.inspectingTemplate}
        inspection={c.inspection}
        uploadTemplateName={c.uploadTemplateName}
        setUploadTemplateName={c.setUploadTemplateName}
        isUploadingTemplate={c.uploadAndUseTemplateMutation.isPending}
        onFilePicked={(file) => void c.handleFilePicked(file)}
        onUploadAndUse={() => c.uploadAndUseTemplateMutation.mutate()}
        templates={c.templates}
        selectedExistingTemplateId={c.selectedExistingTemplateId}
        setSelectedExistingTemplateId={c.setSelectedExistingTemplateId}
        onCompleteStep={(outputs) => {
          c.setOutputFormats(outputs);
          c.setExpectedPlaceholders([]);
          c.setStep("editor");
        }}
      />
    );
  }

  const running =
    c.previewMutation.isPending || c.pdfPreviewMutation.isPending;

  return (
    <WorkspacePageLayout
      title={c.name || (c.isNew ? "New SQL Report" : "Edit SQL Report")}
      subtitle={`SQL Report · Outputs: ${c.outputFormats.map((o) => o.format.toUpperCase()).join(", ")}`}
      contentClassName="p-3 sm:p-4"
      sidePanelOpen
      sidePanel={
        <ReportEditorSidePanel
          activeSidePanel={c.activeSidePanel}
          setActiveSidePanel={c.setActiveSidePanel}
          schemaSearch={c.schemaSearch}
          setSchemaSearch={c.setSchemaSearch}
          loadingCatalog={c.loadingCatalog}
          filteredCatalog={c.filteredCatalog}
          onInsertSnippet={c.handleInsertSnippet}
          paramDefs={c.paramDefs}
          testValues={c.testValues}
          onAddDateRange={c.handleAddDateRange}
          onUpdateParamDef={c.updateParamDef}
          onRemoveParamDef={c.removeParamDef}
          onUpdateTestValue={(key, idx, val) => {
            c.setTestValues((prev) => ({ ...prev, [key]: val }));
            c.updateParamDef(idx, { defaultValue: val });
          }}
          outputFormats={c.outputFormats}
          setOutputFormats={c.setOutputFormats}
          templates={c.templates}
          onOpenTemplateStep={() => c.setStep("template")}
          name={c.name}
          setName={c.setName}
          description={c.description}
          setDescription={c.setDescription}
          tags={c.tags}
          setTags={c.setTags}
          tagDraft={c.tagDraft}
          setTagDraft={c.setTagDraft}
        />
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          {c.id && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => c.navigate(`/reporting/view/${c.id}`)}
            >
              <AppIcon icon={Eye} size="sm" />
              <span>Open Viewer</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
            disabled={running}
            onClick={c.runPreview}
          >
            <AppIcon icon={Play} size="sm" />
            <span>{running ? "Running..." : "Run Query"}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5"
            disabled={c.saveMutation.isPending}
            onClick={() => c.saveMutation.mutate()}
          >
            <AppIcon icon={FloppyDisk} size="sm" />
            <span>
              {c.saveMutation.isPending ? "Saving..." : "Save Report"}
            </span>
          </Button>
        </div>
      }
    >
      <ReportEditorWorkspace
        expectedPlaceholders={c.expectedPlaceholders}
        sqlText={c.sqlText}
        sqlSchema={c.sqlSchema}
        onSqlChange={(val) => {
          c.setSqlText(val);
          c.setIsDirty(true);
        }}
        onRunPreview={c.runPreview}
        insertSqlRef={c.insertSqlRef}
        hasPdfOutput={Boolean(c.pdfOutputConfig)}
        resultTab={c.resultTab}
        setResultTab={c.setResultTab}
        pdfPending={c.pdfPreviewMutation.isPending}
        pdfHasError={Boolean(c.pdfPreviewMutation.error)}
        pdfPreviewUrl={c.pdfPreviewUrl}
        previewData={c.previewMutation.data}
        previewLoading={c.previewMutation.isPending}
        previewError={c.previewMutation.error as Error | null}
      />
    </WorkspacePageLayout>
  );
}
