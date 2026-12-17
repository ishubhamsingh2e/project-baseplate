# CLAUDE.md

Read and follow [AGENTS.md](./AGENTS.md) and [docs/AI/PROJECT_VISION.md](./docs/AI/PROJECT_VISION.md) before proposing, designing, or writing code in this repository.

## Quick Reminder of Project Aim

**Project Baseplate** is a reusable full-stack **ERP & data-intensive application platform** (Go 1.24 + PostgreSQL 16+ + Redis + RabbitMQ + `gqlgen` + React 19 SPA embedded via `//go:embed`).

The purpose of building this platform comprehensively is **maximum speed on future ERP and dashboard projects**:
- **Backend Toolkit**: Auth + dynamic RBAC/ABAC + custom role builder with DB permission sync, bounded worker pools & concurrency, unified reporting package, centralized structured logging + hash-chained audit logs, end-to-end type safety, modular DAG loader, transactional outbox, and RLS multi-tenancy.
- **Frontend Toolkit**: Tier 1 Shadcn primitives (`frontend/src/components/ui/`) + Tier 2 ERP engine widgets (`frontend/src/components/engine/`) with uniform lifecycles (loading/error/empty/resize/cleanup/dirty-tab guard/URL sync), lazy-loaded charts & heavy modules, and live WebSocket (`graphql-ws`) event streaming.

> Note: The active backend is **Go 1.24**, not Rust. Ignore legacy Rust/Axum/SQLx references in older `docs/architecture/01..11` files; treat [docs/architecture/00_modular_erp_go_spec.md](./docs/architecture/00_modular_erp_go_spec.md) and [docs/AI/SYSTEM_CONTEXT.md](./docs/AI/SYSTEM_CONTEXT.md) as authoritative.
