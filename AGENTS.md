# AGENTS.md — Project Baseplate AI Project Memory

> **READ THIS FIRST IN EVERY SESSION.** This file defines the core problem this project solves, its target architecture, and non-negotiable standards so every AI coding agent stays aligned across sessions.

---

## 1. Project Aim & Problem Being Solved

**Project Baseplate** is a **reusable, battery-included full-stack platform and foundation** for building **data-intensive applications, real-time dashboards, and multi-domain ERPs at maximum speed**.

The creator builds many data-intensive applications and vertical ERPs. Rebuilding authentication, role management, background workers, reporting, logging, type-safe APIs, data tables, form engines, charts, and real-time streaming from scratch for every new project slows delivery down.

**The Core Goal:**
> Build a complete, production-grade **Backend + Frontend Platform Toolkit** inside this repository so that whenever a new ERP or data-intensive application is started, all foundational infrastructure, widgets, lifecycles, and pipelines are already solved—allowing developers and AI agents to focus **100% on domain logic and business workflows** with maximum velocity.

For the full capability matrix (what exists today vs. what needs to be completed), read [docs/AI/PROJECT_VISION.md](./docs/AI/PROJECT_VISION.md).

---

## 2. Authoritative Tech Stack (Ground Truth)

Always verify against the actual codebase (`go.mod`, `backend/`, `frontend/package.json`) and [docs/architecture/00_modular_erp_go_spec.md](./docs/architecture/00_modular_erp_go_spec.md):

- **Backend**: **Go `1.24+` (`CGO_ENABLED=0`)** modular monolith:
  - HTTP Router: `go-chi/chi/v5`
  - GraphQL & Subscriptions: `99designs/gqlgen` (`schema/schema.graphql`)
  - PostgreSQL Driver: `jackc/pgx/v5` (`pgxpool`, PostgreSQL 16+ with schema isolation, soft-delete triggers, RLS)
  - Cache & Realtime Pub/Sub: `redis/go-redis/v9`
  - Durable Event Bus: `rabbitmq/amqp091-go` + in-memory air-gapped fallback
  - Auth & Crypto: Argon2id (`golang.org/x/crypto/argon2`), JWT (`golang-jwt/jwt/v5`), AES-256-GCM config encryption (`enc:`)
  - Sandboxed Scripting & Precision Math: `dop251/goja`, `shopspring/decimal`
- **Frontend**: **React 19 SPA** (`frontend/`) embedded directly into the Go binary via `//go:embed` (`frontend/assets.go`):
  - Build & Tooling: Vite 8, TypeScript (strict), Bun
  - Routing & URL State: `@tanstack/react-router` (type-safe routes & Zod-validated search params), `nuqs`
  - Data & Streaming: `@apollo/client`, `graphql`, `graphql-ws`, `@graphql-codegen/cli`
  - UI & Composite Engines: Tailwind CSS v4, Shadcn UI (`@base-ui/react` / Radix), `@tanstack/react-table`, `@tanstack/react-virtual`, `react-hook-form`, `zod`, `zustand`, `echarts`, `sonner`

> **Important Legacy Docs Notice:** Earlier docs in `docs/architecture/01..11` and `docs/modules/*` still contain older Rust/Axum/SQLx/Cedar references from before the Go migration. **This project is Go + React 19.** Always follow `docs/architecture/00_modular_erp_go_spec.md`, `docs/AI/SYSTEM_CONTEXT.md`, and the actual code when implementing backend features.

---

## 3. Non-Negotiable Platform Pillars

Every feature or infrastructure package built here must strengthen these reusable pillars rather than introducing one-off application hacks:

### Backend Platform Toolkit (`backend/`)
1. **Auth, Dynamic RBAC/ABAC & Custom Role Making with DB Sync**:
   - Argon2id password hashing, JWT authentication + refresh/session rotation, optional TOTP/MFA.
   - Modules declare granular permissions (`system_permissions`) synced automatically to PostgreSQL on startup/migration.
   - Runtime **custom role builder** (`dynamic_roles`, `role_permissions`, `user_role_assignments`) with tenant/branch/department/own data scopes (`DataScope`) and policy evaluation—never hardcode role checks like `if role == "ADMIN"`.
2. **Worker Pools & Multithreading / Concurrency**:
   - Shared bounded goroutine worker pool & background job runner with queue backpressure, retries, timeouts, panic recovery, context propagation, and graceful shutdown draining.
   - Transactional Outbox relay workers publishing PostgreSQL `outbox_events` to RabbitMQ / Redis without dual-write races.
3. **Comprehensive Reporting Engine Package**:
   - Unified module report disclosure via `contracts.ReportProvider` (`AvailableReports`, `ExecuteReport`).
   - Reusable backend reporting engine for tabular queries, chart/KPI aggregations, PDF/XLSX/CSV/template exports, synchronous previews, and async background report jobs executed via worker pools.
4. **Structured Logging & Tamper-Evident Audit Setup**:
   - Centralized `slog` setup configurable via `baseplate.yaml`/env (level, JSON/text format, request/trace/tenant/user/module attributes attached via `context.Context`).
   - Immutable SHA-256 hash-chained `audit_logs` for every mutation.
5. **End-to-End Type Safety**:
   - Strongly typed Go contracts (`backend/pkg/contracts`) → typed `gqlgen` schema (`schema/schema.graphql`) → generated React Apollo hooks & TS types (`frontend/codegen.ts` → `frontend/src/graphql/generated.ts`) → Zod schemas & TanStack Router typed params.
6. **Modular Engine & Multi-Tenant Compliance**:
   - Kahn topological dependency loader (`backend/internal/core/loader`), `ServiceContainer`, universal soft-delete (`deleted_at`), PostgreSQL RLS tenant isolation, encrypted YAML config (`enc:`), offline Ed25519 licensing.

### Frontend Platform Toolkit (`frontend/src/`)
1. **Standardized Widgets & Managed Component Lifecycles**:
   - **Tier 1 (`src/components/ui/*`)**: Domain-agnostic Shadcn primitives.
   - **Tier 2 (`src/components/engine/*`)**: Reusable ERP widgets (`DataGrid`, `FormEngine`, `EntityPage`, `FilterPanel`, `FilterBar`, `WorkflowStepper`, `PeekDrawer`, `ActionBar`, `BatchActionBar`, `LineItemsGrid`, `CurrencyInput`, `ComboboxAsync`, `FinancialSummary`, `charts/*`).
   - Every widget/component must enforce complete lifecycles: mount initialization, loading/error/empty states, `ResizeObserver`/listener cleanup, GraphQL subscription teardown, URL search-param synchronization, and page-level unsaved-changes protection (`useUnsavedChangesGuard`).
   - Views in `src/routes/` and `src/modules/` must compose Tier 2 engine components—never rebuild custom ad-hoc tables or raw forms.
2. **Graph & Heavy Widget Lazy Loading**:
   - Heavy visualization libraries (`echarts`, complex report/document viewers) and large module views must be code-split and lazy-loaded (`React.lazy` + `Suspense` / dynamic `import()`) with explicit loading skeletons and clean instance disposal (`dispose()`) on unmount.
3. **Event Streaming & Live Data**:
   - GraphQL Subscriptions over WebSocket (`graphql-ws` / `graphql-transport-ws`) connected to Redis Pub/Sub and backend `EventBus`.
   - Reusable live-data hooks that merge streamed events cleanly into Apollo Client cache, live tables, dashboard KPIs, queues, and notifications without memory leaks.
4. **Workspace Structure & Navigation**:
   - `RailManifest`-driven dynamic sidebar/module navigation (`contracts.RailManifest` served from `/api/v1/system/modules`), direct page-based routing with empty workspace fallback, and bookmarkable deep-linked URL state.

---

## 4. How AI Agents Must Work Here

1. **Think Platform-First**: When asked to build or fix something, ask: *"Should this live in a reusable core Go package (`backend/internal/core/` or `backend/pkg/`) or Tier 2 frontend engine (`frontend/src/components/engine/` / `src/lib/` / `src/hooks/`) so future ERPs inherit it automatically?"* If yes, build the reusable abstraction cleanly first.
2. **Never Bypass the Stack**:
   - No `any` or loose types in TypeScript; keep the Go → `schema.graphql` → `graphql-codegen` pipeline intact.
   - No raw `DELETE` queries on operational tables (use `deleted_at` soft delete).
   - No hardcoded role names or skipped tenant/branch scoping.
   - No Mermaid or ASCII diagrams in docs—use **PlantUML (`@startuml ... @enduml`) exclusively**.
3. **Key Reference Files**:
   - Strategic Vision & Toolkit Matrix: [docs/AI/PROJECT_VISION.md](./docs/AI/PROJECT_VISION.md)
   - AI System Context & Invariants: [docs/AI/SYSTEM_CONTEXT.md](./docs/AI/SYSTEM_CONTEXT.md)
   - Frontend Standards: [docs/AI/FRONTEND_AI_GUIDELINES.md](./docs/AI/FRONTEND_AI_GUIDELINES.md)
   - Go Platform Spec: [docs/architecture/00_modular_erp_go_spec.md](./docs/architecture/00_modular_erp_go_spec.md)
   - Task Orchestration: [Taskfile.yml](./Taskfile.yml)
