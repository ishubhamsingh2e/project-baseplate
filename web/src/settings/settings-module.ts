import * as React from "react";
import type { ModuleDef, ModuleNavEntry, ModuleNavItem } from "@platform/web-sdk";
import { AppIcon } from "@platform/ui";
import {
  Clock,
  Cube,
  PlugsConnected,
  Pulse,
  ShieldCheck,
  Sliders,
  UserCircle,
} from "@phosphor-icons/react";

function canAccess(permissions: string[], required?: string): boolean {
  if (!required) return true;
  return permissions.includes("*") || permissions.includes(required);
}

export function buildSettingsModule(
  modules: ModuleDef[],
  permissions: string[],
): ModuleDef {
  const rawNav: ModuleNavItem[] = [
    {
      label: "Personal & Preferences",
      to: "personal",
      icon: React.createElement(AppIcon, {
        icon: UserCircle,
        size: 18,
        color: "inherit",
      }),
    },
    {
      label: "Security & Access",
      icon: React.createElement(AppIcon, {
        icon: ShieldCheck,
        size: 18,
        color: "inherit",
      }),
      defaultOpen: true,
      children: [
        {
          label: "User Access",
          to: "auth/users",
          permission: "auth.roles.read",
        },
        {
          label: "Roles & Permissions",
          to: "auth/roles",
          permission: "auth.roles.read",
        },
        {
          label: "Auth Policies",
          to: "auth/policies",
          permission: "auth.policies.read",
        },
        {
          label: "Identity Providers",
          to: "auth/providers",
          permission: "auth.providers.read",
        },
        {
          label: "Audit Logs",
          to: "operations/audit",
          permission: "platform.audit.read",
        },
      ],
    },
    {
      label: "System & Platform",
      icon: React.createElement(AppIcon, {
        icon: Sliders,
        size: 18,
        color: "inherit",
      }),
      defaultOpen: true,
      children: [
        {
          label: "General & Runtime",
          to: "system",
          permission: "system.config.read",
        },
        {
          label: "Installed Modules",
          to: "modules",
          permission: "system.modules.manage",
        },
        {
          label: "Plugins & Updates",
          to: "updates",
          permission: "system.updates.read",
        },
        {
          label: "File Storage",
          to: "services/storage",
          permission: "platform.files.manage",
        },
        {
          label: "Reporting Defaults",
          to: "services/reporting",
          permission: "platform.reporting.manage",
        },
      ],
    },
    {
      label: "Integrations & Messaging",
      icon: React.createElement(AppIcon, {
        icon: PlugsConnected,
        size: 18,
        color: "inherit",
      }),
      children: [
        {
          label: "Service Connections",
          to: "services/connections",
          permission: "platform.connections.read",
        },
        {
          label: "Notifications & SMTP",
          to: "services/notifications",
          permission: "platform.notifications.manage",
        },
        {
          label: "Webhooks",
          to: "services/webhooks",
          permission: "platform.webhooks.manage",
        },
      ],
    },
    {
      label: "Logs & Observability",
      icon: React.createElement(AppIcon, {
        icon: Pulse,
        size: 18,
        color: "inherit",
      }),
      children: [
        {
          label: "Live & DB Logs",
          to: "operations/system-logs",
          permission: "platform.logs.read",
        },
        {
          label: "Stashed Archives",
          to: "operations/log-archives",
          permission: "platform.logs.read",
        },
        {
          label: "Log Management",
          to: "operations/logs",
          permission: "platform.logs.manage",
        },
      ],
    },
    {
      label: "Jobs & Automation",
      icon: React.createElement(AppIcon, {
        icon: Clock,
        size: 18,
        color: "inherit",
      }),
      children: [
        {
          label: "Scheduled Tasks",
          to: "operations/scheduler",
          permission: "platform.scheduler.read",
        },
        {
          label: "Task Run History",
          to: "operations/task-runs",
          permission: "platform.scheduler.read",
        },
        {
          label: "Background Jobs",
          to: "operations/jobs",
          permission: "platform.jobs.read",
        },
      ],
    },
  ];

  const moduleSettings = modules.flatMap((mod) => mod.settings ?? []);
  if (moduleSettings.length > 0) {
    rawNav.push({
      label: "Modules",
      icon: React.createElement(AppIcon, {
        icon: Cube,
        size: 18,
        color: "inherit",
      }),
      children: moduleSettings.map((item) => ({
        label: item.label,
        to: item.to ?? "",
        badge: item.badge,
        permission: item.permission,
      })),
    });
  }

  const nav: ModuleNavEntry[] = [];
  for (const item of rawNav) {
    if (!canAccess(permissions, item.permission)) continue;
    if (item.children) {
      const visibleChildren = item.children.filter((c) =>
        canAccess(permissions, c.permission),
      );
      if (visibleChildren.length === 0) continue;
      nav.push({ ...item, children: visibleChildren });
    } else {
      nav.push(item);
    }
  }

  return {
    id: "settings",
    name: "Settings",
    nav,
    routes: [],
  };
}
