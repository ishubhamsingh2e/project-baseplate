import * as React from "react";
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@platform/ui";
import { DownloadSimple } from "@phosphor-icons/react";
import type { ExportFormat, ReportTemplate } from "../api";

interface FormatTemplatePickerProps {
  format: ExportFormat;
  templateId: string;
  templates: ReportTemplate[];
  onFormatChange: (fmt: ExportFormat) => void;
  onTemplateChange: (id: string) => void;
  onDownload: () => void;
  isExporting?: boolean;
  disabled?: boolean;
}

const FORMAT_OPTIONS: { value: ExportFormat; label: string }[] = [
  { value: "csv", label: "CSV (Default)" },
  { value: "xlsx", label: "Microsoft Excel (.xlsx)" },
  { value: "docx", label: "Microsoft Word Template (.docx)" },
  { value: "ods", label: "OpenDocument Spreadsheet (.ods)" },
  { value: "odt", label: "OpenDocument Text Template (.odt)" },
  { value: "pdf", label: "Typst PDF (.pdf)" },
];

export function FormatTemplatePicker({
  format,
  templateId,
  templates,
  onFormatChange,
  onTemplateChange,
  onDownload,
  isExporting,
  disabled,
}: FormatTemplatePickerProps) {
  const needsTemplate = format === "docx" || format === "odt";
  const matchingTemplates = React.useMemo(() => {
    const targetFmt = format === "pdf" ? "typst" : format;
    return templates.filter((t) => t.format === targetFmt);
  }, [templates, format]);

  const showTemplateSelect =
    format === "docx" || format === "odt" || format === "pdf";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={format}
        onValueChange={(val) => {
          const next = val as ExportFormat;
          onFormatChange(next);
          onTemplateChange("");
        }}
      >
        <SelectTrigger className="h-8 w-56 text-xs">
          <SelectValue placeholder="Format (CSV default)" />
        </SelectTrigger>
        <SelectContent>
          {FORMAT_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {showTemplateSelect && (
        <Select
          value={templateId || "__none__"}
          onValueChange={(val) => onTemplateChange(!val || val === "__none__" ? "" : val)}
        >
          <SelectTrigger className="h-8 w-52 text-xs">
            <SelectValue
              placeholder={
                needsTemplate ? "Select template (required)" : "Default Typst layout"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {!needsTemplate && (
              <SelectItem value="__none__">Built-in Typst Table</SelectItem>
            )}
            {matchingTemplates.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
            {matchingTemplates.length === 0 && needsTemplate && (
              <SelectItem value="__none__" disabled>
                No .{format} templates uploaded
              </SelectItem>
            )}
          </SelectContent>
        </Select>
      )}

      <Button
        type="button"
        size="sm"
        disabled={disabled || isExporting || (needsTemplate && !templateId)}
        onClick={onDownload}
        className="h-8 gap-1.5 text-xs cursor-pointer"
      >
        <DownloadSimple className="size-3.5" />
        <span>{isExporting ? "Queueing..." : "Download"}</span>
      </Button>
    </div>
  );
}
