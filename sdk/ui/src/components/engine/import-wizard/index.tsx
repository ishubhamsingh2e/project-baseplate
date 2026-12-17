import * as React from "react";
import { CheckCircle, UploadSimple, WarningCircle } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface ImportTargetField {
  key: string;
  label: string;
  required?: boolean;
}

export interface ImportSubmitPayload {
  fileName: string;
  mapping: Record<string, string>;
  rows: Record<string, string>[];
}

export interface ImportWizardProps {
  entityLabel: string;
  targetFields: ImportTargetField[];
  onSubmit: (payload: ImportSubmitPayload) => Promise<void>;
  maxPreviewRows?: number;
}

function parseCSVLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCSV(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }
  const headers = parseCSVLine(lines[0]);
  const rows = lines.slice(1).map(parseCSVLine);
  return { headers, rows };
}

/**
 * Reusable 3-step CSV import wizard (upload, column mapping, dry-run validation preview).
 */
export function ImportWizard({
  entityLabel,
  targetFields,
  onSubmit,
  maxPreviewRows = 8,
}: ImportWizardProps) {
  const [fileName, setFileName] = React.useState("");
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [rawRows, setRawRows] = React.useState<string[][]>([]);
  const [mapping, setMapping] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);

  const loadFile = (file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCSV(typeof reader.result === "string" ? reader.result : "");
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      const auto: Record<string, string> = {};
      for (const tf of targetFields) {
        const hit = parsed.headers.find(
          (h) =>
            h.toLowerCase() === tf.key.toLowerCase() ||
            h.toLowerCase() === tf.label.toLowerCase(),
        );
        if (hit) auto[tf.key] = hit;
      }
      setMapping(auto);
    };
    reader.readAsText(file);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
  };

  const mappedRecords = React.useMemo(() => {
    const idxMap: Record<string, number> = {};
    headers.forEach((h, i) => {
      idxMap[h] = i;
    });
    return rawRows.map((row) => {
      const obj: Record<string, string> = {};
      for (const tf of targetFields) {
        const col = mapping[tf.key];
        const idx = col ? idxMap[col] : -1;
        obj[tf.key] = idx >= 0 ? (row[idx] ?? "") : "";
      }
      return obj;
    });
  }, [headers, rawRows, mapping, targetFields]);

  const validation = React.useMemo(() => {
    let invalidRows = 0;
    const missingRequiredFields = targetFields.filter(
      (f) => f.required && !mapping[f.key],
    );
    for (const rec of mappedRecords) {
      const missing = targetFields.some(
        (f) => f.required && !String(rec[f.key] ?? "").trim(),
      );
      if (missing) invalidRows++;
    }
    return {
      totalRows: mappedRecords.length,
      invalidRows,
      validRows: Math.max(0, mappedRecords.length - invalidRows),
      missingRequiredFields,
    };
  }, [mappedRecords, targetFields, mapping]);

  const handleRunImport = async () => {
    setSubmitting(true);
    try {
      await onSubmit({ fileName, mapping, rows: mappedRecords });
      setFileName("");
      setHeaders([]);
      setRawRows([]);
      setMapping({});
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Bulk Import — {entityLabel}
          </h3>
          <p className="text-xs text-muted-foreground">
            Upload a CSV dataset, map columns, and validate rows before queuing.
          </p>
        </div>
        {fileName && <Badge variant="outline">{fileName}</Badge>}
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">CSV Dataset</Label>
        <label
          className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-6 text-center transition-colors hover:border-foreground/30 hover:bg-muted/40"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) loadFile(file);
          }}
        >
          <UploadSimple className="size-5 text-muted-foreground" />
          <span className="text-xs font-medium text-foreground">
            {fileName ? `Selected: ${fileName}` : "Click or drag a CSV file here"}
          </span>
          <span className="text-[11px] text-muted-foreground">
            Supports .csv files with a header row
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFile}
            className="sr-only"
          />
        </label>
      </div>

      {headers.length > 0 && (
        <>
          <div className="space-y-2">
            <div className="text-xs font-medium text-foreground">
              Column Mapping
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {targetFields.map((tf) => (
                <div
                  key={tf.key}
                  className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                >
                  <span className="text-xs font-medium">
                    {tf.label}
                    {tf.required && (
                      <span className="ml-0.5 text-destructive">*</span>
                    )}
                  </span>
                  <Select
                    value={mapping[tf.key] ?? "__none__"}
                    onValueChange={(v) =>
                      setMapping((prev) => ({
                        ...prev,
                        [tf.key]: v === "__none__" ? "" : (v ?? ""),
                      }))
                    }
                  >
                    <SelectTrigger className="h-7 w-44 text-xs">
                      <SelectValue placeholder="Unmapped" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— Unmapped —</SelectItem>
                      {headers.map((h) => (
                        <SelectItem key={h} value={h}>
                          {h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-md bg-muted/30 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1 text-foreground">
              <CheckCircle className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              {validation.validRows} valid row(s)
            </span>
            {validation.invalidRows > 0 && (
              <span className="inline-flex items-center gap-1 text-destructive">
                <WarningCircle className="size-3.5" />
                {validation.invalidRows} row(s) missing required fields
              </span>
            )}
            <span className="text-muted-foreground">
              Total: {validation.totalRows}
            </span>
          </div>

          <div className="max-h-56 overflow-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  {targetFields.map((tf) => (
                    <TableHead key={tf.key} className="text-xs">
                      {tf.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(() => {
                  const counts = new Map<string, number>();
                  return mappedRecords.slice(0, maxPreviewRows).map((row) => {
                    const sig = targetFields
                      .map((tf) => row[tf.key] ?? "")
                      .join("\u0000");
                    const n = (counts.get(sig) ?? 0) + 1;
                    counts.set(sig, n);
                    const rowKey = `${sig}#${n}`;
                    return (
                      <TableRow key={rowKey}>
                        {targetFields.map((tf) => (
                          <TableCell key={tf.key} className="text-xs">
                            {row[tf.key] || "—"}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  });
                })()}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              disabled={
                submitting ||
                validation.totalRows === 0 ||
                validation.missingRequiredFields.length > 0
              }
              onClick={() => void handleRunImport()}
            >
              <UploadSimple className="size-3.5" />
              <span>
                {submitting
                  ? "Queueing Import..."
                  : `Import ${validation.validRows} Row(s)`}
              </span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
