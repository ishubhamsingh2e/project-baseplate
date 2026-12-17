import * as React from "react";
import { useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
  FormSectionCard,
  Input,
  Label,
  LazyCodeEditorField,
  MasterFormLayout,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StickyActionBar,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
  WorkspacePageLayout,
  toast,
  useUnsavedChangesGuard,
} from "@platform/ui";
import {
  ArrowRight,
  CalendarBlank,
  Eye,
  FileArrowUp,
  FloppyDisk,
  Play,
  Trash,
} from "@phosphor-icons/react";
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
  type ReportParamType,
  type TemplateInspectionResult,
} from "../api";
import { PreviewGrid } from "../components/PreviewGrid";
import { ReportParamInput } from "../components/ReportParamInput";

const DEFAULT_SQL = `SELECT
  table_schema,
  table_name
FROM information_schema.tables
WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
ORDER BY table_schema, table_name`;

const PARAM_TYPE_OPTIONS: { value: ReportParamType; label: string }[] = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "date", label: "Date" },
  { value: "date_range", label: "Date Range" },
  { value: "boolean", label: "Boolean" },
  { value: "select", label: "Select (Options)" },
  { value: "sql_select", label: "SQL Lookup" },
  { value: "user", label: "User Picker" },
];

export function ReportEditorPage() {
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

  // Step 1 upload state
  const [selectedExistingTemplateId, setSelectedExistingTemplateId] =
    React.useState("");
  const [uploadFileName, setUploadFileName] = React.useState("");
  const [uploadFileBase64, setUploadFileBase64] = React.useState("");
  const [uploadTemplateName, setUploadTemplateName] = React.useState("");
  const [inspection, setInspection] =
    React.useState<TemplateInspectionResult | null>(null);

  // Inputs, outputs & schema UI state
  const [paramDefs, setParamDefs] = React.useState<ReportParamDef[]>([]);
  const [testValues, setTestValues] = React.useState<Record<string, string>>(
    {},
  );
  const [activeSidePanel, setActiveSidePanel] = React.useState<
    "schema" | "inputs" | "outputs" | "details"
  >("inputs");
  const [schemaSearch, setSchemaSearch] = React.useState("");
  const [isDirty, setIsDirty] = React.useState(false);
  const [resultTab, setResultTab] = React.useState<"data" | "pdf">("data");
  const [pdfPreviewUrl, setPdfPreviewUrl] = React.useState<string | null>(null);
  const insertSqlRef = React.useRef<((snippet: string) => void) | null>(null);
  const loadedReportId = React.useRef<string | null>(null);

  const { allowNavigation } = useUnsavedChangesGuard(isDirty);

  React.useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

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

  // Load existing report when editing
  React.useEffect(() => {
    if (!id) return;
    if (loadedReportId.current === id) return;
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

  // Auto-sync detected SQL params into paramDefs while preserving existing config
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

  const inspectMutation = useMutation({
    mutationFn: ({ fileName, b64 }: { fileName: string; b64: string }) =>
      inspectUploadedTemplate(fileName, b64),
    onSuccess: (res) => {
      setInspection(res);
      if (!res.valid) {
        toast.error(res.errorMessage || "Unsupported template file");
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const uploadAndUseTemplateMutation = useMutation({
    mutationFn: async () => {
      if (!inspection?.valid) {
        throw new Error("Upload a valid .docx, .odt, or .typ template first");
      }
      const fmt = inspection.format as "docx" | "odt" | "typst";
      const created = await createReportTemplate({
        name: uploadTemplateName.trim() || uploadFileName,
        format: fmt,
        fileBase64: fmt === "typst" ? undefined : uploadFileBase64,
        typstSource: fmt === "typst" ? inspection.typstSource : undefined,
      });
      return created;
    },
    onSuccess: (created) => {
      toast.success(
        `Template "${created.name}" (${created.format.toUpperCase()}) ready`,
      );
      void qc.invalidateQueries({ queryKey: ["reporting", "templates"] });
      const fmt: ExportFormat =
        created.format === "typst" ? "pdf" : created.format;
      setOutputFormats([{ format: fmt, templateId: created.id }]);
      setExpectedPlaceholders(inspection?.placeholders ?? []);
      setStep("editor");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const pdfOutputConfig = React.useMemo(
    () => outputFormats.find((o) => o.format === "pdf"),
    [outputFormats],
  );

  const previewMutation = useMutation({
    mutationFn: () => {
      const compiled = buildSqlParamValues(paramDefs, testValues);
      return previewSqlReport(sqlText, JSON.stringify(compiled));
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const pdfPreviewMutation = useMutation({
    mutationFn: async () => {
      const compiled = buildSqlParamValues(paramDefs, testValues);
      const res = await previewSqlPdf(
        sqlText,
        JSON.stringify(compiled),
        pdfOutputConfig?.templateId ?? null,
        name.trim() || "Report Preview",
      );
      const bin = atob(res.pdfBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return URL.createObjectURL(
        new Blob([bytes], { type: "application/pdf" }),
      );
    },
    onSuccess: (nextUrl) => {
      setPdfPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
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
        description: description.trim(),
        mode: "sql",
        sqlText,
        paramsSchemaJson: JSON.stringify(paramDefs),
        defaultFormat: normalizedOutputs[0].format,
        templateId: normalizedOutputs[0].templateId ?? null,
        outputFormatsJson: JSON.stringify(normalizedOutputs),
        tags,
        isShared: true,
      });
    },
    onSuccess: (saved) => {
      toast.success("SQL report saved");
      setIsDirty(false);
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
    const b64 = await fileToBase64(file);
    setUploadFileBase64(b64);
    inspectMutation.mutate({ fileName: file.name, b64 });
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

  if (!canAuthorSql) {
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

  // Step 1: Select or Upload Template, or Skip (CSV)
  if (step === "template") {
    return (
      <MasterFormLayout
        maxWidth="full"
        header={
          <StickyActionBar
            title="New SQL Report — Choose Template"
            subtitle="Upload a DOCX, ODT, or Typst template (auto-inferred), pick an existing template, or skip to use CSV."
            primaryAction={{
              id: "skip-csv",
              label: "Skip (Use CSV)",
              variant: "secondary",
              icon: <AppIcon icon={ArrowRight} size="sm" />,
              onClick: () => {
                setOutputFormats([{ format: "csv", templateId: null }]);
                setExpectedPlaceholders([]);
                setStep("editor");
              },
            }}
          />
        }
      >
        <div className="space-y-4">
          <FormSectionCard
            title="Upload Template File"
            description="Supports .docx, .odt, and .typ / .typst. Format and placeholders are inferred automatically."
          >
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-border bg-muted/20 p-6 text-center transition hover:bg-muted/40">
                <AppIcon icon={FileArrowUp} size="md" color="muted" />
                <span className="mt-2 text-xs font-medium">
                  {uploadFileName || "Click to choose a template file"}
                </span>
                <span className="mt-0.5 text-[11px] text-muted-foreground">
                  .docx, .odt, .typ, .typst
                </span>
                <input
                  type="file"
                  accept=".docx,.odt,.typ,.typst"
                  className="hidden"
                  disabled={!canManageTemplates}
                  onChange={(e) => {
                    void handleFilePicked(e.target.files?.[0]);
                  }}
                />
              </label>

              {inspectMutation.isPending && (
                <p className="text-xs text-muted-foreground">
                  Inspecting file format and placeholders...
                </p>
              )}

              {inspection && (
                <div className="space-y-2 rounded-md border border-border bg-muted/20 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Inferred Type</span>
                    <Badge
                      variant={inspection.valid ? "default" : "destructive"}
                      className="uppercase"
                    >
                      {inspection.valid ? inspection.format : "Invalid"}
                    </Badge>
                  </div>
                  {!inspection.valid && (
                    <p className="text-destructive">
                      {inspection.errorMessage}
                    </p>
                  )}
                  {inspection.valid && inspection.placeholders.length > 0 && (
                    <div className="space-y-1">
                      <span className="text-[11px] text-muted-foreground">
                        Detected placeholders ({inspection.placeholders.length}
                        ):
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {inspection.placeholders.map((ph) => (
                          <Badge
                            key={ph}
                            variant="outline"
                            className="font-mono text-[10px]"
                          >
                            {ph}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {inspection?.valid && (
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-55 flex-1 space-y-1">
                    <Label className="text-xs">Template Name</Label>
                    <Input
                      value={uploadTemplateName}
                      onChange={(e) => setUploadTemplateName(e.target.value)}
                      placeholder="e.g. Monthly Statement"
                      className="h-8 text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 gap-1.5"
                    disabled={uploadAndUseTemplateMutation.isPending}
                    onClick={() => uploadAndUseTemplateMutation.mutate()}
                  >
                    <span>
                      {uploadAndUseTemplateMutation.isPending
                        ? "Saving Template..."
                        : `Use ${inspection.format.toUpperCase()} Template`}
                    </span>
                    <AppIcon icon={ArrowRight} size="sm" />
                  </Button>
                </div>
              )}
            </div>
          </FormSectionCard>

          <FormSectionCard
            title="Existing Saved Template"
            description="Reuse a template already saved in this workspace."
          >
            {templates.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                No saved templates yet. Upload one above or skip to use CSV.
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-60 flex-1 space-y-1">
                  <Label className="text-xs">Template</Label>
                  <Select
                    value={selectedExistingTemplateId}
                    onValueChange={(v) =>
                      setSelectedExistingTemplateId(v ?? "")
                    }
                  >
                    <SelectTrigger className="h-8 w-full text-xs">
                      <SelectValue placeholder="Choose a saved template..." />
                    </SelectTrigger>
                    <SelectContent>
                      {templates.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name} ({t.format.toUpperCase()})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5"
                  disabled={!selectedExistingTemplateId}
                  onClick={() => {
                    const chosen = templates.find(
                      (t) => t.id === selectedExistingTemplateId,
                    );
                    if (!chosen) return;
                    const fmt: ExportFormat =
                      chosen.format === "typst" ? "pdf" : chosen.format;
                    setOutputFormats([{ format: fmt, templateId: chosen.id }]);
                    setExpectedPlaceholders([]);
                    setStep("editor");
                  }}
                >
                  <span>Continue with Template</span>
                  <AppIcon icon={ArrowRight} size="sm" />
                </Button>
              </div>
            )}
          </FormSectionCard>
        </div>
      </MasterFormLayout>
    );
  }

  // Step 2: WorkspacePageLayout with always-open right DockedSidePanel and tabs inside sidebar
  return (
    <WorkspacePageLayout
      title={name || (isNew ? "New SQL Report" : "Edit SQL Report")}
      subtitle={`SQL Report · Outputs: ${outputFormats.map((o) => o.format.toUpperCase()).join(", ")}`}
      contentClassName="p-3 sm:p-4"
      sidePanelOpen
      sidePanel={
        <DockedSidePanel>
          <DockedSidePanelHeader>
            <DockedSidePanelTitle>
              {activeSidePanel === "schema"
                ? "Database Schema"
                : activeSidePanel === "inputs"
                  ? "Report Inputs"
                  : activeSidePanel === "outputs"
                    ? "Output Formats & Templates"
                    : "Report Details"}
            </DockedSidePanelTitle>
            <DockedSidePanelDescription>
              {activeSidePanel === "schema"
                ? "Click a table or column to insert into your SQL query."
                : activeSidePanel === "inputs"
                  ? "Configure :param input types and test values."
                  : activeSidePanel === "outputs"
                    ? "Enable output formats and assign a template for each."
                    : "Set report name, description, and tags."}
            </DockedSidePanelDescription>
          </DockedSidePanelHeader>

          <div className="border-b border-border px-3 py-2">
            <Tabs
              value={activeSidePanel}
              onValueChange={(v) =>
                setActiveSidePanel(
                  v as "schema" | "inputs" | "outputs" | "details",
                )
              }
            >
              <TabsList className="grid h-8 w-full grid-cols-4">
                <TabsTrigger value="schema" className="px-1 text-[11px]">
                  Schema
                </TabsTrigger>
                <TabsTrigger value="inputs" className="px-1 text-[11px]">
                  Inputs ({paramDefs.length})
                </TabsTrigger>
                <TabsTrigger value="outputs" className="px-1 text-[11px]">
                  Outputs ({outputFormats.length})
                </TabsTrigger>
                <TabsTrigger value="details" className="px-1 text-[11px]">
                  Details
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <DockedSidePanelBody className="space-y-3">
            {activeSidePanel === "schema" && (
              <>
                <Input
                  value={schemaSearch}
                  onChange={(e) => setSchemaSearch(e.target.value)}
                  placeholder="Filter tables or columns..."
                  className="h-8 text-xs"
                />
                {loadingCatalog ? (
                  <p className="text-xs text-muted-foreground">
                    Loading database schema...
                  </p>
                ) : filteredCatalog.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No matching tables found.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {filteredCatalog.map((t) => (
                      <div
                        key={`${t.schema}.${t.name}`}
                        className="rounded-md border border-border bg-card p-2.5 text-xs"
                      >
                        <button
                          type="button"
                          className="text-left font-mono font-semibold text-foreground hover:text-primary"
                          title="Insert table name at cursor"
                          onClick={() => {
                            const snippet = `${t.schema}.${t.name}`;
                            if (insertSqlRef.current) {
                              insertSqlRef.current(snippet);
                            } else {
                              setSqlText((prev) => `${prev}\n${snippet}`);
                            }
                            setIsDirty(true);
                          }}
                        >
                          {t.schema}.{t.name}
                        </button>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {t.columns.map((c) => (
                            <Badge
                              key={c.name}
                              variant="outline"
                              className="cursor-pointer font-mono text-[10px] hover:bg-muted"
                              title={`${c.name} (${c.dataType})`}
                              onClick={() => {
                                if (insertSqlRef.current) {
                                  insertSqlRef.current(c.name);
                                } else {
                                  setSqlText((prev) => `${prev} ${c.name}`);
                                }
                                setIsDirty(true);
                              }}
                            >
                              {c.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeSidePanel === "inputs" && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Auto-detected from <code>:param</code>
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1 px-2 text-[11px]"
                    onClick={handleAddDateRange}
                  >
                    <AppIcon icon={CalendarBlank} size="sm" />
                    <span>+ Date Range</span>
                  </Button>
                </div>

                {paramDefs.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                    Add <code>:param</code> or <code>{"{{param}}"}</code>{" "}
                    placeholders in your SQL to configure user inputs here.
                  </div>
                ) : (
                  paramDefs.map((param, idx) => (
                    <div
                      key={`${param.key}-${idx}`}
                      className="space-y-2 rounded-md border border-border bg-card p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-primary">
                          :{param.key}
                        </span>
                        <div className="flex items-center gap-2">
                          <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            <span>Req</span>
                            <Switch
                              checked={Boolean(param.required)}
                              onCheckedChange={(checked) =>
                                updateParamDef(idx, { required: checked })
                              }
                            />
                          </label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 px-1 text-destructive"
                            onClick={() => removeParamDef(idx)}
                          >
                            <AppIcon icon={Trash} size="sm" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-[11px]">Label</Label>
                          <Input
                            value={param.label}
                            onChange={(e) =>
                              updateParamDef(idx, { label: e.target.value })
                            }
                            className="h-7 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Type</Label>
                          <Select
                            value={param.type}
                            onValueChange={(v) =>
                              updateParamDef(idx, {
                                type: (v || "text") as ReportParamType,
                              })
                            }
                          >
                            <SelectTrigger className="h-7 w-full text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PARAM_TYPE_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {param.type === "select" && (
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            Options (comma-separated)
                          </Label>
                          <Input
                            value={(param.options ?? []).join(", ")}
                            onChange={(e) => {
                              setIsDirty(true);
                              updateParamDef(idx, {
                                options: e.target.value
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              });
                            }}
                            placeholder="open, closed, pending"
                            className="h-7 text-xs"
                          />
                        </div>
                      )}

                      {param.type === "sql_select" && (
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            Lookup SQL (col 1 = value, col 2 = label)
                          </Label>
                          <Input
                            value={param.lookupSql ?? ""}
                            onChange={(e) => {
                              setIsDirty(true);
                              updateParamDef(idx, {
                                lookupSql: e.target.value,
                              });
                            }}
                            placeholder="SELECT DISTINCT service, service FROM platform.system_logs ORDER BY 1"
                            className="h-7 font-mono text-xs"
                          />
                        </div>
                      )}

                      {param.type === "user" && (
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            Bind SQL Value As
                          </Label>
                          <Select
                            value={param.userValueField || "id"}
                            onValueChange={(v) =>
                              updateParamDef(idx, {
                                userValueField: v === "email" ? "email" : "id",
                              })
                            }
                          >
                            <SelectTrigger className="h-7 w-full text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="id">User ID (UUID)</SelectItem>
                              <SelectItem value="email">User Email</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {param.type === "date_range" && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-[11px]">
                              Start SQL Param
                            </Label>
                            <Input
                              value={param.startParam || `${param.key}_start`}
                              onChange={(e) =>
                                updateParamDef(idx, {
                                  startParam: e.target.value,
                                })
                              }
                              className="h-7 font-mono text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px]">End SQL Param</Label>
                            <Input
                              value={param.endParam || `${param.key}_end`}
                              onChange={(e) =>
                                updateParamDef(idx, {
                                  endParam: e.target.value,
                                })
                              }
                              className="h-7 font-mono text-xs"
                            />
                          </div>
                        </div>
                      )}

                      <div className="border-t border-border/60 pt-2">
                        <ReportParamInput
                          param={{
                            ...param,
                            label: `Test (${param.label || param.key})`,
                          }}
                          value={testValues[param.key] ?? ""}
                          onChange={(val) => {
                            setTestValues((prev) => ({
                              ...prev,
                              [param.key]: val,
                            }));
                            updateParamDef(idx, { defaultValue: val });
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {activeSidePanel === "outputs" && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">
                    Assign templates per format
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => setStep("template")}
                  >
                    Upload Template
                  </Button>
                </div>
                {(
                  [
                    { format: "csv", label: "CSV (.csv)", tmplFmt: null },
                    { format: "xlsx", label: "Excel (.xlsx)", tmplFmt: null },
                    { format: "ods", label: "ODS (.ods)", tmplFmt: null },
                    { format: "pdf", label: "PDF (.pdf)", tmplFmt: "typst" },
                    {
                      format: "docx",
                      label: "Word (.docx)",
                      tmplFmt: "docx",
                    },
                    { format: "odt", label: "ODT (.odt)", tmplFmt: "odt" },
                  ] as const
                ).map((opt) => {
                  const existing = outputFormats.find(
                    (o) => o.format === opt.format,
                  );
                  const enabled = Boolean(existing);
                  const matchingTemplates = opt.tmplFmt
                    ? templates.filter((t) => t.format === opt.tmplFmt)
                    : [];
                  return (
                    <div
                      key={opt.format}
                      className="space-y-2 rounded-md border border-border bg-card p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{opt.label}</span>
                        <Switch
                          checked={enabled}
                          onCheckedChange={(checked) => {
                            setOutputFormats((prev) => {
                              if (checked) {
                                if (prev.some((o) => o.format === opt.format)) {
                                  return prev;
                                }
                                return [
                                  ...prev,
                                  {
                                    format: opt.format,
                                    templateId:
                                      matchingTemplates[0]?.id ?? null,
                                  },
                                ];
                              }
                              const next = prev.filter(
                                (o) => o.format !== opt.format,
                              );
                              return next.length > 0 ? next : prev;
                            });
                          }}
                        />
                      </div>
                      {enabled && opt.tmplFmt && (
                        <Select
                          value={existing?.templateId || "__none__"}
                          onValueChange={(v) => {
                            const tid = !v || v === "__none__" ? null : v;
                            setOutputFormats((prev) =>
                              prev.map((o) =>
                                o.format === opt.format
                                  ? { ...o, templateId: tid }
                                  : o,
                              ),
                            );
                          }}
                        >
                          <SelectTrigger className="h-7 w-full text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {opt.format === "pdf" && (
                              <SelectItem value="__none__">
                                Built-in Typst Table
                              </SelectItem>
                            )}
                            {matchingTemplates.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  );
                })}
              </>
            )}

            {activeSidePanel === "details" && (
              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <Label className="text-[11px]">Report Name</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Report name"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Description</Label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Description (optional)"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px]">Tags</Label>
                  <Input
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        const nextTag = tagDraft.replace(/,/g, "").trim();
                        if (nextTag && !tags.includes(nextTag)) {
                          setTags((prev) => [...prev, nextTag]);
                        }
                        setTagDraft("");
                      }
                    }}
                    placeholder="Type tag & press Enter"
                    className="h-8 text-xs"
                  />
                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {tags.map((t) => (
                        <Badge
                          key={t}
                          variant="secondary"
                          className="cursor-pointer gap-1 px-2 text-[11px]"
                          onClick={() =>
                            setTags((prev) => prev.filter((item) => item !== t))
                          }
                        >
                          <span>{t}</span>
                          <span className="text-muted-foreground">×</span>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </DockedSidePanelBody>
        </DockedSidePanel>
      }
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          {id && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => navigate(`/reporting/view/${id}`)}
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
            disabled={previewMutation.isPending || pdfPreviewMutation.isPending}
            onClick={runPreview}
          >
            <AppIcon icon={Play} size="sm" />
            <span>
              {previewMutation.isPending || pdfPreviewMutation.isPending
                ? "Running..."
                : "Run Query"}
            </span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 gap-1.5"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            <AppIcon icon={FloppyDisk} size="sm" />
            <span>{saveMutation.isPending ? "Saving..." : "Save Report"}</span>
          </Button>
        </div>
      }
    >
      {/* Top-Down Split sized to fit viewport without outer page scroll */}
      <div className="h-[calc(100vh-11.75rem)] min-h-105 overflow-hidden rounded-lg border border-border bg-card">
        <ResizablePanelGroup orientation="vertical">
          <ResizablePanel defaultSize="55%" minSize="25%">
            <div className="flex h-full min-h-0 flex-col">
              {expectedPlaceholders.length > 0 && (
                <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border bg-muted/20 px-3 py-1.5">
                  <span className="text-[11px] text-muted-foreground">
                    Template fields:
                  </span>
                  {expectedPlaceholders.map((ph) => (
                    <Badge
                      key={ph}
                      variant="outline"
                      className="font-mono text-[10px]"
                    >
                      {ph}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="min-h-0 flex-1 overflow-hidden">
                <LazyCodeEditorField
                  value={sqlText}
                  onChange={(val) => {
                    setSqlText(val);
                    setIsDirty(true);
                  }}
                  language="sql"
                  sqlSchema={sqlSchema}
                  height="100%"
                  hideToolbar
                  onRunShortcut={runPreview}
                  onInsertReady={(fn) => {
                    insertSqlRef.current = fn;
                  }}
                  className="h-full rounded-none border-0"
                />
              </div>
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          <ResizablePanel defaultSize="45%" minSize="20%">
            <div className="flex h-full min-h-0 flex-col overflow-hidden">
              {pdfOutputConfig && (
                <div className="flex shrink-0 items-center justify-end border-b border-border bg-muted/20 px-3 py-1">
                  <Tabs
                    value={resultTab}
                    onValueChange={(v) => setResultTab(v as "data" | "pdf")}
                  >
                    <TabsList className="h-7">
                      <TabsTrigger value="data" className="h-6 px-2 text-xs">
                        Data Table
                      </TabsTrigger>
                      <TabsTrigger value="pdf" className="h-6 px-2 text-xs">
                        PDF Preview
                      </TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>
              )}
              <div className="min-h-0 flex-1 overflow-hidden">
                {pdfOutputConfig && resultTab === "pdf" ? (
                  pdfPreviewMutation.isPending ? (
                    <div className="m-3 rounded-md border border-border p-8 text-center text-xs text-muted-foreground">
                      Compiling Typst PDF preview...
                    </div>
                  ) : pdfPreviewMutation.error ? (
                    <div className="m-3 rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                      PDF preview failed. Adjust your query or template and try
                      again.
                    </div>
                  ) : pdfPreviewUrl ? (
                    <iframe
                      title="Editor PDF Preview"
                      src={pdfPreviewUrl}
                      className="h-full w-full bg-white"
                    />
                  ) : (
                    <div className="m-3 rounded-md border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                      Click Run Query (or Cmd/Ctrl+Enter) to compile PDF
                      preview.
                    </div>
                  )
                ) : (
                  <PreviewGrid
                    data={previewMutation.data}
                    isLoading={previewMutation.isPending}
                    error={previewMutation.error as Error | null}
                  />
                )}
              </div>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </WorkspacePageLayout>
  );
}
