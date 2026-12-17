# Project Baseplate

> **Build ERPs, internal tools, and data-intensive apps in days—not months.**

[![Go 1.24+](https://img.shields.io/badge/Go-1.24+-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![PostgreSQL 16+](https://img.shields.io/badge/PostgreSQL-16+-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)

Every business application ends up rebuilding the same plumbing: auth, MFA/SSO, custom roles, multi-tenant isolation, audit trails, background jobs, CSV imports, reporting, and data tables. **Project Baseplate** ships all of that as a single, production-ready foundation—so your team writes **100% domain logic** from day one.

---

## Architecture at a Glance

![System Architecture](./docs/assets/architecture.png)

---

## What You Get Out of the Box

| Pillar | Included Capabilities |
| :--- | :--- |
| **Identity & Access** | Argon2id auth, cookie sessions + CSRF, API keys, TOTP MFA, OIDC SSO, and full **User Access** + **Custom Role Builder** |
| **Multi-Tenant Security** | PostgreSQL **Row-Level Security (RLS)**, universal soft-delete (`deleted_at`), and SHA-256 hash-chained **Audit Logs** |
| **UI Engines (`@platform/ui`)** | `EntityPage` (paged & infinite scroll), `FormEngine`, `WorkspacePageLayout`, `DockedSidePanel`, `DashboardPage` / `BentoGrid`, `ImportWizard`, ECharts |
| **Reporting (`modules/reporting`)** | Parameterized SQL builder, auto-loading infinite scroll previews, Typst PDF previews, `.docx`/`.odt`/`.typ` templates, async exports |
| **Real-Time & Jobs** | River worker queues, `platform.import_jobs`, native OS task scheduler, live SSE notifications with bulk inbox actions |
| **Observability & Docs** | Infinite-scroll **Live Logs**, log archives, routed file storage, and in-app **Documentation + GraphQL Explorer** |

---

## Quick Start

> **Requires:** Go `1.24+`, Node.js + `pnpm`, PostgreSQL `16+`, and Redis / Valkey.

```bash
# 1. Check prerequisites & bootstrap .env + dependencies
go run ./tools/bp doctor && go run ./tools/bp setup

# 2. Create your superadmin account
go run ./tools/bp admin create --email admin@example.com --password <secret> --tenant-slug default

# 3. Start host, Vite shell, and module hot-reload
go run ./tools/bp dev
```

---

## Everyday `bp` CLI

```bash
go run ./tools/bp scaffold inventory              # Scaffold a new Go + React module
go run ./tools/bp migrate create add_custom_idx   # Create a numbered SQL migration
go run ./tools/bp gen                             # Run Protobuf & gqlgen codegen
go run ./tools/bp test                            # Run typechecks, go vet, and tests
go run ./tools/bp build                           # Build exploded dist/ artifacts
```

*Repository Map &amp; Production Deployment*

| Path | Purpose |
| :--- | :--- |
| [`host/`](./host) | Core Go server, auth/MFA/SSO, RBAC, audit, scheduler, logging, connectors, storage, gateway |
| [`modules/reporting/`](./modules/reporting) | SQL report builder, Typst/DOCX/ODT/CSV/XLSX engine, and React UI |
| [`modules/docs/`](./modules/docs) | In-app SDK/UI documentation hub and GraphQL Explorer |
| [`sdk/go/`](./sdk/go) | Go module runtime, `WithTenantTx`, pagination, notify, and render helpers |
| [`sdk/ui/`](./sdk/ui) | `@platform/ui` — Tier 1 primitives and Tier 2 ERP composite widgets |
| [`sdk/web/`](./sdk/web) | `@platform/web-sdk` — `defineModule`, `useAuth`, `useCan`, `executeGraphQL`, SSE hooks |
| [`web/`](./web) | Host React 19 SPA shell, Notifications Inbox, and System Settings |
| [`tools/bp/`](./tools/bp) | `bp` developer & operations CLI |
| [`tools/pluginctl/`](./tools/pluginctl) | Scheduled task runner & plugin utility |

**Running in Production (`dist/`):**

```bash
cd dist && ./host serve
```