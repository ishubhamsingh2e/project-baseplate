import { executeGraphQL } from "@platform/web-sdk";

export interface DbColumn {
  name: string;
  dataType: string;
  nullable: boolean;
}

export interface DbForeignKey {
  constraintName: string;
  fromSchema: string;
  fromTable: string;
  fromColumn: string;
  toSchema: string;
  toTable: string;
  toColumn: string;
}

export interface DbTable {
  schema: string;
  name: string;
  columns: DbColumn[];
  foreignKeys: DbForeignKey[];
}

export interface QueryPreviewResult {
  headers: string[];
  keys: string[];
  rows: string[][];
  totalShown: number;
  hasMore?: boolean;
}

export interface PdfPreviewResult {
  pdfBase64: string;
  rowCount: number;
}

export interface TemplateInspectionResult {
  format: string;
  valid: boolean;
  errorMessage: string;
  placeholders: string[];
  typstSource: string;
}

export type ReportParamType =
  | "text"
  | "number"
  | "date"
  | "date_range"
  | "boolean"
  | "select"
  | "sql_select"
  | "user";

export interface ReportParamDef {
  key: string;
  label: string;
  type: ReportParamType;
  required?: boolean;
  defaultValue?: string;
  options?: string[];
  lookupSql?: string;
  userValueField?: "id" | "email";
  startParam?: string;
  endParam?: string;
}

export interface LookupOption {
  value: string;
  label: string;
}

export interface ReportOutputConfig {
  format: ExportFormat;
  templateId?: string | null;
}

export interface SavedReport {
  id: string;
  name: string;
  description: string;
  mode: "sql";
  specJson: string;
  sqlText: string;
  paramsSchemaJson: string;
  defaultFormat: string;
  templateId?: string | null;
  outputFormatsJson: string;
  tags: string[];
  createdBy: string;
  isShared: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  format: "docx" | "odt" | "typst";
  fileKey: string;
  typstSource: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReportRun {
  id: string;
  savedReportId?: string | null;
  title: string;
  mode: string;
  format: string;
  templateId?: string | null;
  status: "pending" | "running" | "completed" | "failed";
  rowCount: number;
  fileKey: string;
  fileSize: number;
  downloadUrl: string;
  errorMessage: string;
  requestedBy: string;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

export interface DirectoryUser {
  id: string;
  email: string;
}

export type ExportFormat = "csv" | "xlsx" | "ods" | "docx" | "odt" | "pdf";

export function parseOutputFormats(
  raw?: string | null,
  fallbackFormat?: string,
  fallbackTemplateId?: string | null,
): ReportOutputConfig[] {
  if (raw && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid: ReportOutputConfig[] = [];
        for (const item of parsed) {
          if (item && typeof item === "object") {
            const obj = item as Partial<ReportOutputConfig>;
            if (obj.format) {
              valid.push({
                format: obj.format,
                templateId: obj.templateId ?? null,
              });
            }
          }
        }
        if (valid.length > 0) return valid;
      }
    } catch {
      // fallback below
    }
  }
  const fmt = (fallbackFormat || "csv").toLowerCase();
  const normalized: ExportFormat =
    fmt === "typst"
      ? "pdf"
      : fmt === "excel"
        ? "xlsx"
        : (fmt as ExportFormat);
  return [{ format: normalized, templateId: fallbackTemplateId ?? null }];
}

export function extractSqlParams(sql: string): string[] {
  const names = new Set<string>();
  const cleaned = sql
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/::[a-zA-Z0-9_]+/g, "");
  const re =
    /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}|:([a-zA-Z_][a-zA-Z0-9_]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const key = m[1] || m[2];
    if (key) names.add(key);
  }
  return Array.from(names);
}

export function parseParamsSchema(raw?: string | null): ReportParamDef[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: ReportParamDef[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && item.trim()) {
        out.push({
          key: item.trim(),
          label: item.trim(),
          type: "text",
        });
      } else if (item && typeof item === "object") {
        const obj = item as Partial<ReportParamDef>;
        if (!obj.key) continue;
        out.push({
          key: obj.key,
          label: obj.label || obj.key,
          type: obj.type || "text",
          required: Boolean(obj.required),
          defaultValue: obj.defaultValue ?? "",
          options: Array.isArray(obj.options) ? obj.options : undefined,
          lookupSql: typeof obj.lookupSql === "string" ? obj.lookupSql : undefined,
          userValueField: obj.userValueField === "email" ? "email" : "id",
          startParam: obj.startParam,
          endParam: obj.endParam,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function parseDateRangeValue(raw?: string): {
  from?: string;
  to?: string;
} {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as { from?: string; to?: string };
    if (parsed && typeof parsed === "object") {
      return { from: parsed.from, to: parsed.to };
    }
  } catch {
    // Fallback to "from..to"
  }
  const parts = raw.split("..");
  if (parts.length === 2) {
    return { from: parts[0] || undefined, to: parts[1] || undefined };
  }
  return { from: raw || undefined };
}

export function buildSqlParamValues(
  defs: ReportParamDef[],
  rawValues: Record<string, string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const def of defs) {
    const raw = rawValues[def.key] ?? def.defaultValue ?? "";
    if (def.type === "date_range") {
      const range = parseDateRangeValue(raw);
      const startKey = def.startParam || `${def.key}_start`;
      const endKey = def.endParam || `${def.key}_end`;
      out[startKey] = range.from || null;
      out[endKey] = range.to || null;
      continue;
    }
    if (def.type === "boolean") {
      out[def.key] = raw === "true";
      continue;
    }
    if (def.type === "number") {
      out[def.key] = raw === "" ? null : Number(raw);
      continue;
    }
    out[def.key] = raw === "" ? null : raw;
  }
  return out;
}

export function hasAllRequiredDefaults(
  defs: ReportParamDef[],
  values: Record<string, string>,
): boolean {
  for (const def of defs) {
    if (!def.required) continue;
    const raw = (values[def.key] ?? def.defaultValue ?? "").trim();
    if (def.type === "date_range") {
      const range = parseDateRangeValue(raw);
      if (!range.from || !range.to) return false;
    } else if (!raw) {
      return false;
    }
  }
  return true;
}

export function triggerDownloadUrl(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function fetchDirectoryUsers(
  query?: string,
): Promise<DirectoryUser[]> {
  const qs = query ? `?q=${encodeURIComponent(query)}` : "";
  const resp = await fetch(`/api/system/directory/users${qs}`, {
    credentials: "include",
  });
  if (!resp.ok) {
    throw new Error(`Failed to load users (${resp.status})`);
  }
  return (await resp.json()) as DirectoryUser[];
}

export async function fetchDbCatalog(): Promise<DbTable[]> {
  const res = await executeGraphQL<{ dbCatalog: DbTable[] }>(
    "reporting",
    `query DbCatalog {
      dbCatalog {
        schema
        name
        columns { name dataType nullable }
        foreignKeys { constraintName fromSchema fromTable fromColumn toSchema toTable toColumn }
      }
    }`,
  );
  return res.dbCatalog;
}

export async function previewSqlReport(
  sqlText: string,
  paramsJson?: string,
): Promise<QueryPreviewResult> {
  const res = await executeGraphQL<{ previewSqlReport: QueryPreviewResult }>(
    "reporting",
    `query PreviewSql($sqlText: String!, $paramsJson: String) {
      previewSqlReport(sqlText: $sqlText, paramsJson: $paramsJson) {
        headers
        keys
        rows
        totalShown
      }
    }`,
    { sqlText, paramsJson },
  );
  return res.previewSqlReport;
}

export async function runSavedReportPreview(
  id: string,
  paramsJson?: string,
  limit = 50,
  offset = 0,
): Promise<QueryPreviewResult> {
  const res = await executeGraphQL<{
    runSavedReportPreview: QueryPreviewResult;
  }>(
    "reporting",
    `query RunSavedReportPreview($id: ID!, $paramsJson: String, $limit: Int, $offset: Int) {
      runSavedReportPreview(id: $id, paramsJson: $paramsJson, limit: $limit, offset: $offset) {
        headers
        keys
        rows
        totalShown
        hasMore
      }
    }`,
    { id, paramsJson, limit, offset },
  );
  return res.runSavedReportPreview;
}

export async function previewSavedReportPdf(
  id: string,
  paramsJson?: string,
  templateId?: string | null,
): Promise<PdfPreviewResult> {
  const res = await executeGraphQL<{
    previewSavedReportPdf: PdfPreviewResult;
  }>(
    "reporting",
    `query PreviewSavedReportPdf($id: ID!, $paramsJson: String, $templateId: String) {
      previewSavedReportPdf(id: $id, paramsJson: $paramsJson, templateId: $templateId) {
        pdfBase64
        rowCount
      }
    }`,
    { id, paramsJson, templateId: templateId ?? undefined },
  );
  return res.previewSavedReportPdf;
}

export async function previewSqlPdf(
  sqlText: string,
  paramsJson?: string,
  templateId?: string | null,
  title?: string,
): Promise<PdfPreviewResult> {
  const res = await executeGraphQL<{ previewSqlPdf: PdfPreviewResult }>(
    "reporting",
    `query PreviewSqlPdf($sqlText: String!, $paramsJson: String, $templateId: String, $title: String) {
      previewSqlPdf(sqlText: $sqlText, paramsJson: $paramsJson, templateId: $templateId, title: $title) {
        pdfBase64
        rowCount
      }
    }`,
    { sqlText, paramsJson, templateId: templateId ?? undefined, title },
  );
  return res.previewSqlPdf;
}

export async function previewParamLookup(input: {
  reportId?: string;
  paramKey?: string;
  sqlText?: string;
  search?: string;
}): Promise<LookupOption[]> {
  const res = await executeGraphQL<{ previewParamLookup: LookupOption[] }>(
    "reporting",
    `query PreviewParamLookup($reportId: ID, $paramKey: String, $sqlText: String, $search: String) {
      previewParamLookup(reportId: $reportId, paramKey: $paramKey, sqlText: $sqlText, search: $search) {
        value
        label
      }
    }`,
    input,
  );
  return res.previewParamLookup;
}

export async function inspectUploadedTemplate(
  fileName: string,
  fileBase64: string,
): Promise<TemplateInspectionResult> {
  const res = await executeGraphQL<{
    inspectUploadedTemplate: TemplateInspectionResult;
  }>(
    "reporting",
    `query InspectUploadedTemplate($fileName: String!, $fileBase64: String!) {
      inspectUploadedTemplate(fileName: $fileName, fileBase64: $fileBase64) {
        format
        valid
        errorMessage
        placeholders
        typstSource
      }
    }`,
    { fileName, fileBase64 },
  );
  return res.inspectUploadedTemplate;
}

export async function fetchSavedReports(): Promise<SavedReport[]> {
  const res = await executeGraphQL<{ savedReports: SavedReport[] }>(
    "reporting",
    `query SavedReports {
      savedReports {
        id name description mode specJson sqlText paramsSchemaJson
        defaultFormat templateId outputFormatsJson tags createdBy isShared createdAt updatedAt
      }
    }`,
  );
  return res.savedReports;
}

export async function saveReport(input: {
  id?: string;
  name: string;
  description?: string;
  mode: "sql";
  specJson?: string;
  sqlText?: string;
  paramsSchemaJson?: string;
  defaultFormat?: string;
  templateId?: string | null;
  outputFormatsJson?: string;
  tags?: string[];
  isShared?: boolean;
}): Promise<SavedReport> {
  const res = await executeGraphQL<{ saveReport: SavedReport }>(
    "reporting",
    `mutation SaveReport($input: SaveReportInput!) {
      saveReport(input: $input) {
        id name description mode specJson sqlText paramsSchemaJson
        defaultFormat templateId outputFormatsJson tags createdBy isShared createdAt updatedAt
      }
    }`,
    { input },
  );
  return res.saveReport;
}

export async function deleteReport(id: string): Promise<boolean> {
  const res = await executeGraphQL<{ deleteReport: boolean }>(
    "reporting",
    `mutation DeleteReport($id: ID!) { deleteReport(id: $id) }`,
    { id },
  );
  return res.deleteReport;
}

export async function fetchReportTemplates(): Promise<ReportTemplate[]> {
  const res = await executeGraphQL<{ reportTemplates: ReportTemplate[] }>(
    "reporting",
    `query ReportTemplates {
      reportTemplates {
        id name description format fileKey typstSource createdBy createdAt updatedAt
      }
    }`,
  );
  return res.reportTemplates;
}

export async function createReportTemplate(input: {
  id?: string;
  name: string;
  description?: string;
  format: "docx" | "odt" | "typst";
  fileBase64?: string;
  typstSource?: string;
}): Promise<ReportTemplate> {
  const res = await executeGraphQL<{ createReportTemplate: ReportTemplate }>(
    "reporting",
    `mutation CreateTemplate($input: CreateTemplateInput!) {
      createReportTemplate(input: $input) {
        id name description format fileKey typstSource createdBy createdAt updatedAt
      }
    }`,
    { input },
  );
  return res.createReportTemplate;
}

export async function deleteReportTemplate(id: string): Promise<boolean> {
  const res = await executeGraphQL<{ deleteReportTemplate: boolean }>(
    "reporting",
    `mutation DeleteTemplate($id: ID!) { deleteReportTemplate(id: $id) }`,
    { id },
  );
  return res.deleteReportTemplate;
}

export async function fetchReportRuns(limit = 50): Promise<ReportRun[]> {
  const res = await executeGraphQL<{ reportRuns: ReportRun[] }>(
    "reporting",
    `query ReportRuns($limit: Int) {
      reportRuns(limit: $limit) {
        id savedReportId title mode format templateId status rowCount
        fileKey fileSize downloadUrl errorMessage requestedBy
        startedAt completedAt createdAt
      }
    }`,
    { limit },
  );
  return res.reportRuns;
}

export async function runReportExport(input: {
  savedReportId?: string;
  title: string;
  mode: "sql";
  specJson?: string;
  sqlText?: string;
  paramsJson?: string;
  format?: string;
  templateId?: string | null;
}): Promise<ReportRun> {
  const res = await executeGraphQL<{ runReportExport: ReportRun }>(
    "reporting",
    `mutation RunReportExport($input: RunReportExportInput!) {
      runReportExport(input: $input) {
        id savedReportId title mode format templateId status rowCount
        fileKey fileSize downloadUrl errorMessage requestedBy
        startedAt completedAt createdAt
      }
    }`,
    { input },
  );
  return res.runReportExport;
}

export async function seedSampleReports(): Promise<number> {
  const res = await executeGraphQL<{ seedSampleReports: number }>(
    "reporting",
    `mutation SeedSampleReports { seedSampleReports }`,
  );
  return res.seedSampleReports;
}
