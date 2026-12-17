import { fetchSettingsNamespace, saveSettingsNamespace } from "../api";
import { SettingsFormPage } from "../components/SettingsFormPage";

interface ReportingSettingsData {
  defaultFormat: string;
  retentionDays: number;
  asyncRowThreshold: number;
  includeAuditHeaders: boolean;
}

export function ReportingSettingsPage() {
  return (
    <SettingsFormPage<ReportingSettingsData>
      title="Reporting Defaults"
      description="Default export formats, async thresholds, and saved report retention"
      queryKey="settings-reporting"
      load={() => fetchSettingsNamespace<ReportingSettingsData>("reporting")}
      save={(payload) => saveSettingsNamespace("reporting", payload)}
      writePermission="platform.reporting.manage"
      buildFieldsets={(_data, canWrite) => [
        {
          id: "reporting",
          title: "Export & Retention",
          fields: [
            {
              name: "defaultFormat",
              label: "Default Export Format",
              type: "select",
              disabled: !canWrite,
              options: [
                { label: "Excel (XLSX)", value: "xlsx" },
                { label: "CSV", value: "csv" },
                { label: "PDF", value: "pdf" },
              ],
            },
            {
              name: "retentionDays",
              label: "Saved Report Retention (Days)",
              type: "number",
              min: 1,
              max: 3650,
              disabled: !canWrite,
            },
            {
              name: "asyncRowThreshold",
              label: "Async Worker Row Threshold",
              type: "number",
              min: 100,
              max: 1000000,
              disabled: !canWrite,
            },
            {
              name: "includeAuditHeaders",
              label: "Include Audit Metadata Headers",
              type: "switch",
              disabled: !canWrite,
            },
          ],
        },
      ]}
    />
  );
}
