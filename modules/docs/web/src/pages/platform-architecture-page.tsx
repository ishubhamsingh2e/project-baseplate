import * as React from "react";
import {
  DocsCallout,
  DocsCodeBlock,
  DocsPageHeader,
  DocsPageLayout,
  DocsSection,
  type TocItem,
} from "../components/docs-shell";
import { DocsApiTable, type DocsApiRow } from "../components/docs-api-table";

const TOC: TocItem[] = [
  { id: "bp-cli", label: "bp CLI & Dev Workflow" },
  { id: "security-rls", label: "Security, RBAC & RLS" },
  { id: "operations", label: "Scheduler, Logging & Storage" },
  { id: "reporting", label: "Reporting & Connectors" },
];

const CLI_COMMANDS: DocsApiRow[] = [
  {
    prop: "bp dev",
    type: "CLI command",
    description:
      "Starts host + modules + Vite dev server with hot reload and automatic PostgreSQL migrations.",
  },
  {
    prop: "bp gen",
    type: "CLI command",
    description:
      "Runs Protobuf, gqlgen, and frontend GraphQL codegen across host and modules.",
  },
  {
    prop: "bp doctor",
    type: "CLI command",
    description:
      "Verifies Go, Node/pnpm, PostgreSQL, Redis, Typst, and local environment prerequisites.",
  },
  {
    prop: "bp scaffold <name>",
    type: "CLI command",
    description:
      "Scaffolds a new Go + React module wired into go.work, host registry, and Module Federation.",
  },
];

const PLATFORM_SUBSYSTEMS: DocsApiRow[] = [
  {
    prop: "Row-Level Security (RLS)",
    type: "013_enable_platform_rls.sql",
    description:
      "Enforces tenant_id isolation in PostgreSQL whenever app.tenant_id is set on the connection.",
  },
  {
    prop: "Universal Soft-Delete",
    type: "012_platform_soft_delete.sql",
    description:
      "Standard deleted_at columns across platform tables with audit trails and recovery safety.",
  },
  {
    prop: "User Access & Custom Roles",
    type: "Settings -> Security & Access",
    description:
      "Create/edit/disable/delete users, reset passwords, and assign custom permission matrices.",
  },
  {
    prop: "MFA (TOTP) & OIDC SSO",
    type: "014_auth_mfa_sso.sql",
    description:
      "Encrypted TOTP enrollment in Personal Settings and OIDC identity provider management.",
  },
  {
    prop: "Native Task Scheduler",
    type: "host/internal/platform/scheduler",
    description:
      "Cron + interval jobs synced with OS scheduling, tenant isolation, and live Task Runs history.",
  },
  {
    prop: "Structured Logs & Archives",
    type: "host/internal/platform/logging",
    description:
      "Infinite-scroll Live Logs, tamper-evident SHA-256 Audit Logs, and S3/local Log Archives.",
  },
  {
    prop: "Routed File Storage",
    type: "host/internal/platform/files",
    description:
      "Tenant-scoped uploads routed to local disk or S3-compatible buckets with signed access.",
  },
  {
    prop: "Reporting & Connectors",
    type: "modules/reporting + connectors",
    description:
      "Parameterized SQL reports, Typst PDF / DOCX / ODT / CSV / XLSX exports, and scheduled delivery.",
  },
];

export function PlatformArchitecturePage() {
  return (
    <DocsPageLayout toc={TOC}>
      <DocsPageHeader
        title="Platform Architecture & CLI"
        description="Reference for the bp CLI, multi-tenant PostgreSQL RLS, authentication, scheduler, logging, storage, and reporting."
      />

      <DocsCallout title="Go Modular Monolith + Federated React SPA">
        The host binary embeds the built React 19 SPA (
        <code>host/web/dist</code>) via <code>go:embed</code> and supervises
        isolated Go domain modules over gRPC while exposing a unified GraphQL
        gateway at <code>/graphql</code>.
      </DocsCallout>

      <DocsSection
        id="bp-cli"
        title="bp CLI & Dev Workflow"
        description="Use tools/bp for local development, code generation, diagnostics, and module scaffolding."
      >
        <DocsCodeBlock
          language="bash"
          title="bp-cli.sh"
          code={`# Check environment prerequisites
go run ./tools/bp doctor

# Start full-stack dev environment (host + modules + Vite)
go run ./tools/bp dev

# Regenerate Protobuf, gqlgen, and TypeScript GraphQL types
go run ./tools/bp gen`}
        />
        <DocsApiTable title="bp CLI Commands" rows={CLI_COMMANDS} />
      </DocsSection>

      <DocsSection
        id="security-rls"
        title="Security, RBAC & Multi-Tenant RLS"
        description="Built-in Argon2id hashing, custom roles, MFA/SSO, hash-chained audit logs, and PostgreSQL RLS."
      >
        <DocsApiTable
          title="Security & Isolation"
          rows={PLATFORM_SUBSYSTEMS.slice(0, 4)}
        />
      </DocsSection>

      <DocsSection
        id="operations"
        title="Scheduler, Logging & Storage"
        description="Operational subsystems exposed under Settings -> Observability & Operations."
      >
        <DocsApiTable
          title="Operational Subsystems"
          rows={PLATFORM_SUBSYSTEMS.slice(4, 7)}
        />
      </DocsSection>

      <DocsSection
        id="reporting"
        title="Reporting & Connectors"
        description="SQL report builder, template-driven PDF/DOCX/ODT exports, and external connector registry."
      >
        <DocsApiTable
          title="Reporting & Connectors"
          rows={PLATFORM_SUBSYSTEMS.slice(7)}
        />
      </DocsSection>
    </DocsPageLayout>
  );
}
