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
  { id: "define-module", label: "defineModule & Navigation" },
  { id: "single-page-modules", label: "Single-Page Modules" },
  { id: "auth-rbac", label: "Auth & RBAC Hooks" },
  { id: "live-streaming", label: "Live Streaming & Notifications" },
  { id: "go-sdk", label: "Go Module SDK" },
];

const WEB_SDK_EXPORTS: DocsApiRow[] = [
  {
    prop: "defineModule(def)",
    type: "ModuleDef",
    description: "Registers a Module Federation micro-frontend with routes, optional sidebar nav, and headerActions.",
  },
  {
    prop: "useAuth() / useCan(perm)",
    type: "{ user } / boolean",
    description: "Reads authenticated session principal and checks granular RBAC permissions (including '*' super-admin).",
  },
  {
    prop: "executeGraphQL(moduleId, query, vars)",
    type: "Promise<TData>",
    description: "Executes typed GraphQL operations against the host gateway (/graphql or module endpoints) with CSRF.",
  },
  {
    prop: "useLiveStream(url, events, onEvent)",
    type: "void",
    description: "Opens an SSE EventSource with credentials and automatically cleans up listeners on unmount.",
  },
  {
    prop: "useLiveQuery(key, fn, opts)",
    type: "UseQueryResult<TData>",
    description: "Wraps React Query and automatically refetches when matching SSE events arrive.",
  },
  {
    prop: "useNotifications(filter, opts)",
    type: "{ notifications, unreadCount, ... }",
    description: "Subscribes to /api/system/notifications/stream and manages read, star, and delete mutations.",
  },
];

export function SdkGuidePage() {
  return (
    <DocsPageLayout toc={TOC}>
      <DocsPageHeader
        title="Module SDK & Live Data"
        description="Build federated React modules with @platform/web-sdk and process-isolated Go backend services with sdk/go."
      />

      <DocsCallout title="Navigational vs Single-Page Modules">
        Modules that omit <code>nav</code> (or pass an empty array) hide the
        secondary module sidebar automatically and route clicks directly to
        the module&apos;s landing screen via <code>resolveModuleEntryPath</code>.
      </DocsCallout>

      <DocsSection
        id="define-module"
        title="defineModule & Navigation"
        description="Declare module routes, permissions, header actions, and optional sidebar items."
      >
        <DocsCodeBlock
          language="tsx"
          title="index.ts"
          code={`import { defineModule } from "@platform/web-sdk";

export default defineModule({
  id: "inventory",
  name: "Inventory",
  headerActions: [
    { id: "new-item", label: "New Item", onClick: () => {} },
  ],
  nav: [
    { label: "Catalog", to: "items", permission: "inventory.items.read" },
  ],
  routes: [
    { index: true, element: <Navigate to="items" replace /> },
    { path: "items", lazy: async () => ({ Component: (await import("./pages/Items")).ItemsPage }) },
  ],
});`}
        />
      </DocsSection>

      <DocsSection
        id="single-page-modules"
        title="Single-Page Modules (No Sidebar)"
        description="Omit nav when a module has a single dedicated screen; the shell takes users straight to the root route."
      >
        <DocsCodeBlock
          language="tsx"
          title="single-page-module.ts"
          code={`export default defineModule({
  id: "billing",
  name: "Billing",
  // Omit nav -> shell hides module sidebar & loads index route directly
  routes: [
    { index: true, lazy: async () => ({ Component: (await import("./pages/Billing")).BillingPage }) },
  ],
});`}
        />
      </DocsSection>

      <DocsSection
        id="auth-rbac"
        title="Auth & RBAC Hooks"
        description="Gate UI actions with useCan() and inspect the current principal with useAuth()."
      >
        <DocsCodeBlock
          language="tsx"
          title="rbac-guard.tsx"
          code={`import { useAuth, useCan } from "@platform/web-sdk";

function Toolbar() {
  const { user } = useAuth();
  const canWrite = useCan("auth.roles.write");
  return canWrite ? <Button>Add User</Button> : null;
}`}
        />
      </DocsSection>

      <DocsSection
        id="live-streaming"
        title="Live Streaming & Notifications"
        description="Use SSE hooks from @platform/web-sdk for real-time updates without manual EventSource boilerplate."
      >
        <DocsCodeBlock
          language="tsx"
          title="live-hooks.tsx"
          code={`import { useLiveQuery, useNotifications } from "@platform/web-sdk";

// 1. Auto-refresh any query on live SSE events
const logs = useLiveQuery(["system", "logs"], fetchLogs, {
  streamUrl: "/api/system/logs/stream",
  eventNames: ["log"],
});

// 2. Real-time user notifications & unread count
const { notifications, unreadCount, markRead } = useNotifications("unread");`}
        />
        <DocsApiTable title="@platform/web-sdk Exports" rows={WEB_SDK_EXPORTS} />
      </DocsSection>

      <DocsSection
        id="go-sdk"
        title="Go Module SDK (sdk/go)"
        description="Every Go module runs as an isolated gRPC + GraphQL process supervised by the host."
      >
        <DocsCodeBlock
          language="go"
          title="sdk-go-overview.go"
          code={`// sdk/go helpers:
// - sdk.Serve(...)              : gRPC + HTTP/GraphQL module bootstrap
// - sdk.PrincipalFromContext(c) : Extract verified TenantID, UserID, Permissions
// - sdk/go/notify               : Push real-time notifications to users/tenants
// - sdk/go/pagination           : Cursor & offset pagination helpers
// - sdk/go/render               : Typst PDF, DOCX, ODT, CSV, XLSX rendering`}
        />
      </DocsSection>
    </DocsPageLayout>
  );
}
