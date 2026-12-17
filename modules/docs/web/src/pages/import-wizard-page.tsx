import * as React from "react";
import { ImportWizard, toast, type ImportTargetField } from "@platform/ui";
import {
  ComponentPreview,
  DocsCallout,
  DocsCodeBlock,
  DocsPageHeader,
  DocsPageLayout,
  DocsSection,
  type TocItem,
} from "../components/docs-shell";
import { DocsApiTable, type DocsApiRow } from "../components/docs-api-table";

const TOC: TocItem[] = [
  { id: "live-wizard", label: "Interactive ImportWizard" },
  { id: "backend-jobs", label: "Backend Import Jobs" },
  { id: "api-reference", label: "API Reference" },
];

const TARGET_FIELDS: ImportTargetField[] = [
  { key: "email", label: "Email Address", required: true },
  { key: "userType", label: "Account Type", required: false },
  { key: "role", label: "Initial Role", required: false },
];

const IMPORT_PROPS: DocsApiRow[] = [
  {
    prop: "entityLabel",
    type: "string",
    description: "Human-readable name of the target entity (e.g. 'Users', 'Products').",
  },
  {
    prop: "targetFields",
    type: "ImportTargetField[]",
    description: "Target schema fields ({ key, label, required? }) for interactive CSV column mapping.",
  },
  {
    prop: "onSubmit",
    type: "(payload: ImportSubmitPayload) => Promise<void>",
    description: "Receives { fileName, mapping, rows } after required field validation passes.",
  },
  {
    prop: "maxPreviewRows",
    type: "number",
    defaultVal: "5",
    description: "Maximum sample rows displayed in the preview table before submission.",
  },
];

const IMPORT_CODE = `import { ImportWizard, type ImportTargetField } from "@platform/ui";

const FIELDS: ImportTargetField[] = [
  { key: "email", label: "Email Address", required: true },
  { key: "userType", label: "Account Type" },
  { key: "role", label: "Initial Role" },
];

export function UserImportModal() {
  return (
    <ImportWizard
      entityLabel="Users"
      targetFields={FIELDS}
      onSubmit={async ({ fileName, mapping, rows }) => {
        await submitImportJob({ fileName, mapping, rows });
      }}
    />
  );
}`;

export function ImportWizardPage() {
  return (
    <DocsPageLayout toc={TOC}>
      <DocsPageHeader
        title="Import Wizard & Bulk Jobs"
        description="Client-side CSV parser, interactive column mapper, required-field validation, and backend platform.import_jobs pipeline."
      />

      <DocsCallout title="End-to-End Bulk Ingestion">
        <code>ImportWizard</code> handles CSV parsing and column mapping in the
        browser, while <code>host/internal/jobs/import.go</code> tracks queued,
        running, failed, and completed jobs in{" "}
        <code>platform.import_jobs</code> (migration{" "}
        <code>015_platform_import_jobs.sql</code>).
      </DocsCallout>

      <DocsSection
        id="live-wizard"
        title="Interactive ImportWizard"
        description="Upload any CSV file to test header auto-detection, column mapping, and preview."
      >
        <ComponentPreview code={IMPORT_CODE} codeTitle="import-wizard.tsx">
          <ImportWizard
            entityLabel="Users"
            targetFields={TARGET_FIELDS}
            onSubmit={async (payload) => {
              toast.success(
                `Simulated import of ${payload.rows.length} row(s) from ${payload.fileName}`,
              );
            }}
          />
        </ComponentPreview>
      </DocsSection>

      <DocsSection
        id="backend-jobs"
        title="Backend Import Jobs"
        description="PostgreSQL-backed job tracking with tenant isolation and worker pool execution."
      >
        <DocsCodeBlock
          language="sql"
          title="015_platform_import_jobs.sql"
          code={`CREATE TABLE IF NOT EXISTS platform.import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES platform.tenants(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  total_rows INT NOT NULL DEFAULT 0,
  processed_rows INT NOT NULL DEFAULT 0,
  error_count INT NOT NULL DEFAULT 0
);`}
        />
      </DocsSection>

      <DocsSection
        id="api-reference"
        title="API Reference"
        description="Props for ImportWizard."
      >
        <DocsApiTable title="ImportWizardProps" rows={IMPORT_PROPS} />
      </DocsSection>
    </DocsPageLayout>
  );
}
