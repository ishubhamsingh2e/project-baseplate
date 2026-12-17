import * as React from "react";
import { Navigate } from "react-router";
import { defineModule } from "@platform/web-sdk";
import { AppIcon } from "@platform/ui";
import {
  ArrowClockwise,
  Cpu,
  Cube,
  Palette,
  PlugsConnected,
} from "@phosphor-icons/react";

export default defineModule({
  id: "docs",
  name: "Documentation",
  headerActions: [
    {
      id: "refresh-docs",
      label: "Reload Documentation",
      icon: React.createElement(AppIcon, {
        icon: ArrowClockwise,
        size: 14,
        weight: "light",
        color: "inherit",
      }),
      onClick: () => window.location.reload(),
    },
  ],
  nav: [
    {
      label: "GraphQL Explorer",
      to: "graphql",
      icon: React.createElement(AppIcon, {
        icon: PlugsConnected,
        size: 18,
        weight: "light",
        color: "inherit",
      }),
      permission: "docs.showcase.view",
    },
    {
      label: "Design & Foundations",
      icon: React.createElement(AppIcon, {
        icon: Palette,
        size: 18,
        weight: "light",
        color: "inherit",
      }),
      defaultOpen: true,
      permission: "docs.showcase.view",
      children: [
        {
          label: "Colors & Motion",
          to: "colors",
          permission: "docs.showcase.view",
        },
        {
          label: "Shortcut System",
          to: "shortcuts",
          permission: "docs.showcase.view",
        },
      ],
    },
    {
      label: "UI Engines & Components",
      icon: React.createElement(AppIcon, {
        icon: Cube,
        size: 18,
        weight: "light",
        color: "inherit",
      }),
      defaultOpen: true,
      permission: "docs.showcase.view",
      children: [
        {
          label: "Workspace & Layouts",
          to: "layouts",
          permission: "docs.showcase.view",
        },
        {
          label: "Form Engine",
          to: "forms",
          permission: "docs.showcase.view",
        },
        {
          label: "EntityPage & Table",
          to: "table",
          permission: "docs.showcase.view",
        },
        {
          label: "Dashboard & Bento Grid",
          to: "dashboard",
          permission: "docs.showcase.view",
        },
        {
          label: "Import Wizard",
          to: "import-wizard",
          permission: "docs.showcase.view",
        },
        {
          label: "Charts & Streaming",
          to: "charts",
          badge: "Live",
          permission: "docs.showcase.view",
        },
      ],
    },
    {
      label: "Platform & SDK",
      icon: React.createElement(AppIcon, {
        icon: Cpu,
        size: 18,
        weight: "light",
        color: "inherit",
      }),
      defaultOpen: true,
      permission: "docs.showcase.view",
      children: [
        {
          label: "Module SDK & Live Data",
          to: "sdk",
          permission: "docs.showcase.view",
        },
        {
          label: "Architecture & bp CLI",
          to: "platform",
          permission: "docs.showcase.view",
        },
      ],
    },
  ],
  routes: [
    {
      index: true,
      element: React.createElement(Navigate, { to: "graphql", replace: true }),
    },
    {
      path: "layouts",
      lazy: async () => ({
        Component: (await import("./pages/layouts-demo-page")).LayoutsDemoPage,
      }),
    },
    {
      path: "forms",
      lazy: async () => ({
        Component: (await import("./pages/form-demo-page")).FormDemoPage,
      }),
    },
    {
      path: "table",
      lazy: async () => ({
        Component: (await import("./pages/table-demo-page")).TableDemoPage,
      }),
    },
    {
      path: "dashboard",
      lazy: async () => ({
        Component: (await import("./pages/dashboard-demo-page")).DashboardDemoPage,
      }),
    },
    {
      path: "import-wizard",
      lazy: async () => ({
        Component: (await import("./pages/import-wizard-page")).ImportWizardPage,
      }),
    },
    {
      path: "charts",
      lazy: async () => ({
        Component: (await import("./pages/realtime-charts-page")).RealtimeChartsDemoPage,
      }),
    },
    {
      path: "shortcuts",
      lazy: async () => ({
        Component: (await import("./pages/shortcuts-demo-page")).ShortcutsDemoPage,
      }),
    },
    {
      path: "colors",
      lazy: async () => ({
        Component: (await import("./pages/colors-theme-page")).ColorsThemePage,
      }),
    },
    {
      path: "sdk",
      lazy: async () => ({
        Component: (await import("./pages/sdk-guide-page")).SdkGuidePage,
      }),
    },
    {
      path: "platform",
      lazy: async () => ({
        Component: (await import("./pages/platform-architecture-page")).PlatformArchitecturePage,
      }),
    },
    {
      path: "graphql",
      lazy: async () => ({
        Component: (await import("./pages/graphql-api-page")).GraphqlApiPage,
      }),
    },
  ],
});
