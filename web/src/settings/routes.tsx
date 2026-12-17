import { Navigate, type RouteObject } from "react-router";
import { RequirePermission } from "./components/SettingsFormPage";
import { PersonalSettingsPage } from "./pages/PersonalSettingsPage";
import { SystemSettingsPage } from "./pages/SystemSettingsPage";
import { ModulesSettingsPage } from "./pages/ModulesSettingsPage";
import { AuthPoliciesPage } from "./pages/AuthPoliciesPage";
import { AuthProvidersPage } from "./pages/AuthProvidersPage";
import { ConnectionsSettingsPage } from "./pages/ConnectionsSettingsPage";
import { RolesPermissionsPage } from "./pages/RolesPermissionsPage";
import { UserAccessPage } from "./pages/UserAccessPage";
import { NotificationsSettingsPage } from "./pages/NotificationsSettingsPage";
import { WebhooksSettingsPage } from "./pages/WebhooksSettingsPage";
import { StorageSettingsPage } from "./pages/StorageSettingsPage";
import { ReportingSettingsPage } from "./pages/ReportingSettingsPage";
import { AuditLogPage } from "./pages/AuditLogPage";
import { JobsStatusPage } from "./pages/JobsStatusPage";
import { LogManagementPage } from "./pages/LogManagementPage";
import { SystemLogsPage } from "./pages/SystemLogsPage";
import { LogArchivesPage } from "./pages/LogArchivesPage";
import { ScheduledTasksPage } from "./pages/ScheduledTasksPage";
import { TaskRunsPage } from "./pages/TaskRunsPage";
import { UpdatesPluginsPage } from "./pages/UpdatesPluginsPage";

export const settingsRoutes: RouteObject[] = [
  { index: true, element: <Navigate to="/settings/personal" replace /> },
  { path: "personal", element: <PersonalSettingsPage /> },
  {
    path: "system",
    element: (
      <RequirePermission permission="system.config.read">
        <SystemSettingsPage />
      </RequirePermission>
    ),
  },
  {
    path: "modules",
    element: (
      <RequirePermission permission="system.modules.manage">
        <ModulesSettingsPage />
      </RequirePermission>
    ),
  },
  {
    path: "updates",
    element: (
      <RequirePermission permission="system.updates.read">
        <UpdatesPluginsPage />
      </RequirePermission>
    ),
  },
  {
    path: "auth/policies",
    element: (
      <RequirePermission permission="auth.policies.read">
        <AuthPoliciesPage />
      </RequirePermission>
    ),
  },
  {
    path: "auth/providers",
    element: (
      <RequirePermission permission="auth.providers.read">
        <AuthProvidersPage />
      </RequirePermission>
    ),
  },
  {
    path: "auth/roles",
    element: (
      <RequirePermission permission="auth.roles.read">
        <RolesPermissionsPage />
      </RequirePermission>
    ),
  },
  {
    path: "auth/users",
    element: (
      <RequirePermission permission="auth.roles.read">
        <UserAccessPage />
      </RequirePermission>
    ),
  },
  {
    path: "services/notifications",
    element: (
      <RequirePermission permission="platform.notifications.manage">
        <NotificationsSettingsPage />
      </RequirePermission>
    ),
  },
  {
    path: "services/webhooks",
    element: (
      <RequirePermission permission="platform.webhooks.manage">
        <WebhooksSettingsPage />
      </RequirePermission>
    ),
  },
  {
    path: "services/connections",
    element: (
      <RequirePermission permission="platform.connections.read">
        <ConnectionsSettingsPage />
      </RequirePermission>
    ),
  },
  {
    path: "services/storage",
    element: (
      <RequirePermission permission="platform.files.manage">
        <StorageSettingsPage />
      </RequirePermission>
    ),
  },
  {
    path: "services/reporting",
    element: (
      <RequirePermission permission="platform.reporting.manage">
        <ReportingSettingsPage />
      </RequirePermission>
    ),
  },
  {
    path: "operations/audit",
    element: (
      <RequirePermission permission="platform.audit.read">
        <AuditLogPage />
      </RequirePermission>
    ),
  },
  {
    path: "operations/jobs",
    element: (
      <RequirePermission permission="platform.jobs.read">
        <JobsStatusPage />
      </RequirePermission>
    ),
  },
  {
    path: "operations/logs",
    element: (
      <RequirePermission permission="platform.logs.manage">
        <LogManagementPage />
      </RequirePermission>
    ),
  },
  {
    path: "operations/system-logs",
    element: (
      <RequirePermission permission="platform.logs.read">
        <SystemLogsPage />
      </RequirePermission>
    ),
  },
  {
    path: "operations/log-archives",
    element: (
      <RequirePermission permission="platform.logs.read">
        <LogArchivesPage />
      </RequirePermission>
    ),
  },
  {
    path: "operations/scheduler",
    element: (
      <RequirePermission permission="platform.scheduler.read">
        <ScheduledTasksPage />
      </RequirePermission>
    ),
  },
  {
    path: "operations/task-runs",
    element: (
      <RequirePermission permission="platform.scheduler.read">
        <TaskRunsPage />
      </RequirePermission>
    ),
  },
];
