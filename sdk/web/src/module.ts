import type { ReactNode } from "react";
import type { RouteObject } from "react-router";

export interface ModuleMenuAction {
  id: string;
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  permission?: string;
  destructive?: boolean;
  separatorBefore?: boolean;
}

export interface ModuleNavAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
}

export interface ModuleNavChildItem {
  label: string;
  to: string;
  permission?: string;
  badge?: string | number;
  action?: ModuleNavAction;
  menu?: ModuleMenuAction[];
  external?: boolean;
}

export interface ModuleNavItem {
  type?: "item";
  label: string;
  to?: string;
  icon?: ReactNode;
  permission?: string;
  badge?: string | number;
  action?: ModuleNavAction;
  menu?: ModuleMenuAction[];
  external?: boolean;
  children?: ModuleNavChildItem[];
  defaultOpen?: boolean;
  separatorBefore?: boolean;
}

export interface ModuleNavSeparator {
  type: "separator";
}

export type ModuleNavEntry = ModuleNavItem | ModuleNavSeparator;

export interface ModuleDef {
  id: string;
  name?: string;
  icon?: string;
  headerActions?: ModuleMenuAction[];
  nav: ModuleNavEntry[];
  /**
   * Optional landing route for the module when clicked (required if `nav` is empty
   * and no `index: true` route is defined).
   */
  defaultRoute?: string;
  settings?: ModuleNavItem[];
  routes: RouteObject[];
}

export function resolveModuleEntryPath(def: ModuleDef): string {
  const base = `/${def.id.replace(/^\/+/, "")}`;
  if (def.defaultRoute && def.defaultRoute.trim() !== "") {
    const raw = def.defaultRoute.trim();
    return raw.startsWith("/") ? raw : `${base}/${raw.replace(/^\/+/, "")}`;
  }
  return base;
}

export function defineModule(def: ModuleDef): ModuleDef {
  if (def.nav.length === 0) {
    const hasIndexRoute = def.routes.some(
      (r) => Boolean(r.index) || r.path === "" || r.path === "/",
    );
    const hasDefaultRoute = Boolean(def.defaultRoute && def.defaultRoute.trim() !== "");
    if (!hasIndexRoute && !hasDefaultRoute) {
      throw new Error(
        `Module "${def.id}" has no navigation (nav: []) so it must define an index route or defaultRoute to load on module click.`,
      );
    }
  }
  return def;
}
