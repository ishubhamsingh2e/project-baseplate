import * as React from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import {
  AppIcon,
  PlatformIcon,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Drawer,
  DrawerContent,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  ShortcutCheatSheetDialog,
  PendingChordIndicator,
  WorkspaceSidePanelSlotContext,
  useShortcuts,
  setFavicon,
  toast,
  cn,
  type ShortcutDefinition,
} from "@platform/ui";
import {
  executeGraphQL,
  getCSRFCookie,
  resolveModuleEntryPath,
  useAuth,
  useCan,
  useNotifications,
  type NotificationEntry,
  type ModuleDef,
} from "@platform/web-sdk";
import { themeConfig } from "@theme-config";
import {
  ArrowsClockwise,
  Bell,
  BookBookmark,
  Cube,
  ChartBar,
  Gear,
  Keyboard,
  Moon,
  SidebarSimple,
  Sun,
} from "@phosphor-icons/react";
import { ShellHeader } from "./ShellHeader";
import { UserMenuPopover } from "./UserMenuPopover";
import { BreadcrumbsBar } from "./BreadcrumbsBar";
import { ModuleSidebar } from "./ModuleSidebar";
import { MobileNavDrawer } from "./MobileNavDrawer";
import { NotFoundPage } from "./ErrorPage";
import { buildSettingsModule } from "../settings/settings-module";

const SIDEBAR_STORAGE_KEY = "baseplate_sidebar_collapsed";

function getInitialSidebarCollapsed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function useIsLargeScreen(): boolean {
  const [isLg, setIsLg] = React.useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true,
  );
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsLg(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isLg;
}

export function Layout({ modules }: { modules: ModuleDef[] }) {
  const isLg = useIsLargeScreen();
  const { loading, user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [isDark, setIsDark] = React.useState(() =>
    typeof document !== "undefined"
      ? document.documentElement.classList.contains("dark")
      : false,
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(
    getInitialSidebarCollapsed,
  );
  const [isUserMenuOpen, setIsUserMenuOpen] = React.useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = React.useState(false);
  const [isRestartOpen, setIsRestartOpen] = React.useState(false);
  const [isRestarting, setIsRestarting] = React.useState(false);
  const canRestart = useCan("system.runtime.restart");
  const seenToastIdsRef = React.useRef<Set<string>>(new Set());
  const { unreadCount } = useNotifications("unread", {
    onNotification: React.useCallback(
      (entry: NotificationEntry) => {
        if (seenToastIdsRef.current.has(entry.id)) return;
        seenToastIdsRef.current.add(entry.id);

        const actionUrl = entry.actionUrl?.trim();
        const isDownload =
          Boolean(actionUrl) &&
          (actionUrl.startsWith("/files/download") ||
            actionUrl.startsWith("http://") ||
            actionUrl.startsWith("https://"));

        const actionProps = actionUrl
          ? {
              children: isDownload ? "Download" : "View",
              onClick: () => {
                if (isDownload) {
                  const link = document.createElement("a");
                  link.href = actionUrl;
                  link.download = "";
                  link.rel = "noopener noreferrer";
                  document.body.appendChild(link);
                  link.click();
                  link.remove();
                } else {
                  navigate(actionUrl);
                }
              },
            }
          : undefined;

        const toastFn =
          entry.severity === "success"
            ? toast.success
            : entry.severity === "warning"
              ? toast.warning
              : entry.severity === "error"
                ? toast.error
                : toast.info;

        toastFn(entry.title, {
          id: entry.id,
          description: entry.body || undefined,
          actionProps,
        });
      },
      [navigate],
    ),
  });

  const handleRestartApp = React.useCallback(async () => {
    if (isRestarting) return;
    setIsRestarting(true);
    try {
      const csrf = getCSRFCookie();
      const res = await fetch("/api/system/restart", {
        method: "POST",
        credentials: "include",
        headers: csrf ? { "X-CSRF-Token": csrf } : undefined,
      });
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || `Restart failed (${res.status})`);
      }
      setIsRestartOpen(false);
      const toastId = toast.loading("Restarting application...");
      const deadline = Date.now() + 30_000;
      await new Promise((resolve) => window.setTimeout(resolve, 750));
      while (Date.now() < deadline) {
        try {
          const health = await fetch("/healthz", { cache: "no-store" });
          if (health.ok) {
            toast.success("Application restarted", { id: toastId });
            window.location.reload();
            return;
          }
        } catch {
          // Server is restarting; keep polling
        }
        await new Promise((resolve) => window.setTimeout(resolve, 500));
      }
      setIsRestarting(false);
      toast.error("Restart timed out waiting for server", { id: toastId });
    } catch (err) {
      setIsRestarting(false);
      toast.error(
        err instanceof Error ? err.message : "Failed to restart application",
      );
    }
  }, [isRestarting]);
  const [isMobileNavOpen, setIsMobileNavOpen] = React.useState(false);
  const [rightPanelEl, setRightPanelEl] = React.useState<HTMLDivElement | null>(
    null,
  );
  const [rightPanelOpen, setRightPanelOpen] = React.useState(false);
  const [rightPanelAnimate, setRightPanelAnimate] = React.useState(false);
  const [rightPanelWidthClass, setRightPanelWidthClass] = React.useState(
    "w-[26rem] xl:w-[30rem]",
  );
  const rightPanelSlotValue = React.useMemo(
    () => ({
      hostEl: rightPanelEl,
      setOpen: (open: boolean, options?: { animate?: boolean }) => {
        setRightPanelAnimate(options?.animate ?? true);
        setRightPanelOpen(open);
      },
      setWidthClass: setRightPanelWidthClass,
    }),
    [rightPanelEl],
  );
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const toggleTheme = React.useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      document.documentElement.style.colorScheme = next ? "dark" : "light";
      const meta = document.getElementById("app-theme-color");
      if (meta) meta.setAttribute("content", next ? "#09090b" : "#ffffff");
      try {
        localStorage.setItem("baseplate_theme", next ? "dark" : "light");
      } catch {
        // ignore
      }
      setFavicon(next);
      return next;
    });
  }, []);

  const setSidebarCollapsed = React.useCallback((collapsed: boolean) => {
    setIsSidebarCollapsed(collapsed);
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // ignore
    }
  }, []);

  const toggleSidebar = React.useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const { data: readyModuleIds } = useQuery({
    queryKey: ["system", "readyModules"],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await executeGraphQL<{
        readyModules: { id: string; version: string }[];
      }>("system", `query ReadyModules { readyModules { id version } }`);
      return new Set((res.readyModules ?? []).map((m) => m.id));
    },
  });

  const activeModules = React.useMemo(
    () =>
      readyModuleIds
        ? modules.filter((m) => readyModuleIds.has(m.id))
        : modules,
    [modules, readyModuleIds],
  );

  const isSettingsRoute = location.pathname.startsWith("/settings");
  const isNotificationsRoute = location.pathname.startsWith("/notifications");
  const disabledRouteModule = React.useMemo(
    () =>
      !isSettingsRoute && !isNotificationsRoute && readyModuleIds
        ? modules.find(
            (m) =>
              (location.pathname === `/${m.id}` ||
                location.pathname.startsWith(`/${m.id}/`)) &&
              !readyModuleIds.has(m.id),
          )
        : undefined,
    [
      isSettingsRoute,
      isNotificationsRoute,
      readyModuleIds,
      modules,
      location.pathname,
    ],
  );

  const settingsModule = React.useMemo(
    () => buildSettingsModule(activeModules, user?.permissions ?? []),
    [activeModules, user?.permissions],
  );
  const routeModule = isSettingsRoute
    ? settingsModule
    : disabledRouteModule
      ? undefined
      : (activeModules.find(
          (m) =>
            location.pathname === `/${m.id}` ||
            location.pathname.startsWith(`/${m.id}/`),
        ) ?? activeModules[0]);

  const [browsedModuleId, setBrowsedModuleId] = React.useState<string | null>(
    () => (isSettingsRoute ? "settings" : (routeModule?.id ?? null)),
  );

  React.useEffect(() => {
    setBrowsedModuleId(
      isSettingsRoute ? "settings" : (routeModule?.id ?? null),
    );
    setIsMobileNavOpen(false);
  }, [location.pathname, isSettingsRoute, routeModule?.id]);

  const sidebarModule = React.useMemo(() => {
    if (browsedModuleId === "settings") return settingsModule;
    if (browsedModuleId) {
      return (
        activeModules.find((m) => m.id === browsedModuleId) ?? routeModule
      );
    }
    return routeModule;
  }, [browsedModuleId, settingsModule, activeModules, routeModule]);

  const sidebarHasNav = Boolean(sidebarModule && sidebarModule.nav.length > 0);

  const handleSelectModule = React.useCallback(
    (moduleId: string) => {
      const targetModule = activeModules.find((m) => m.id === moduleId);
      if (!targetModule) return;

      const targetHasSidebar = targetModule.nav.length > 0;
      if (!targetHasSidebar) {
        setBrowsedModuleId(moduleId);
        setIsMobileNavOpen(false);
        navigate(resolveModuleEntryPath(targetModule));
        return;
      }

      if (browsedModuleId === moduleId) {
        toggleSidebar();
        return;
      }

      setBrowsedModuleId(moduleId);
      if (isSidebarCollapsed) {
        setSidebarCollapsed(false);
      }
    },
    [
      activeModules,
      browsedModuleId,
      isSidebarCollapsed,
      navigate,
      toggleSidebar,
      setSidebarCollapsed,
    ],
  );

  const handleSelectSettings = React.useCallback(() => {
    if (browsedModuleId === "settings") {
      toggleSidebar();
      return;
    }
    setBrowsedModuleId("settings");
    if (isSidebarCollapsed) {
      setSidebarCollapsed(false);
    }
  }, [browsedModuleId, isSidebarCollapsed, toggleSidebar, setSidebarCollapsed]);

  const globalShortcuts = React.useMemo<ShortcutDefinition[]>(() => {
    const core: ShortcutDefinition[] = [
      {
        id: "workspace.toggle-sidebar",
        combo: "mod+b",
        label: "Toggle Module Sidebar",
        category: "Workspace",
        scope: "global",
        enableOnFormTags: true,
        source: "Layout",
        handler: () => toggleSidebar(),
      },
      {
        id: "workspace.focus-search",
        combo: "mod+k",
        label: "Focus Global Search",
        category: "Workspace",
        scope: "global",
        enableOnFormTags: true,
        source: "Layout",
        handler: () => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        },
      },
      {
        id: "workspace.shortcut-guide",
        combo: ["?", "mod+/"],
        label: "Keyboard Shortcuts Guide",
        description:
          "Inspect registered shortcuts, active scopes, and overlap conflicts",
        category: "Help",
        scope: "global",
        bypassExclusive: true,
        source: "Layout",
        handler: () => setIsShortcutsOpen((prev) => !prev),
      },
    ];

    const moduleSwitchers: ShortcutDefinition[] = modules
      .slice(0, 9)
      .map((mod, idx) => ({
        id: `workspace.switch-module.${mod.id}`,
        combo: `mod+${idx + 1}`,
        label: `Switch to ${mod.name ?? mod.id}`,
        category: "Module Navigation",
        scope: "global",
        enableOnFormTags: true,
        source: "Layout",
        handler: () => handleSelectModule(mod.id),
      }));

    return [...core, ...moduleSwitchers];
  }, [modules, toggleSidebar, handleSelectModule]);

  useShortcuts(globalShortcuts);

  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Loading {themeConfig.appName}...
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{ from: `${location.pathname}${location.search}` }}
        replace
      />
    );
  }

  const userInitials = (user.email.split("@")[0] || "AD")
    .slice(0, 2)
    .toUpperCase();

  return (
    <TooltipProvider delay={120}>
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-muted text-foreground font-sans">
        {/* Fixed Top Shell Header */}
        <ShellHeader
          left={
            <div className="flex items-center gap-2 min-w-0 pl-1">
              {sidebarModule && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={toggleSidebar}
                  title={
                    isSidebarCollapsed
                      ? "Expand Sidebar (⌘B)"
                      : "Collapse Sidebar (⌘B)"
                  }
                  aria-label="Toggle Module Sidebar"
                  aria-pressed={!isSidebarCollapsed}
                >
                  <AppIcon
                    icon={SidebarSimple}
                    size={15}
                    weight={!isSidebarCollapsed ? "duotone" : "regular"}
                    color={!isSidebarCollapsed ? "default" : "muted"}
                  />
                </Button>
              )}
              <span className="truncate text-xs font-semibold tracking-tight text-foreground">
                {routeModule?.name ?? themeConfig.appName}
              </span>
            </div>
          }
          searchProps={{
            inputRef: searchInputRef,
            onTriggerCommand: () => {
              searchInputRef.current?.focus();
              searchInputRef.current?.select();
            },
          }}
          right={
            <div className="flex items-center gap-1 pr-1">
              <Button
                data-notification-trigger="true"
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setIsUserMenuOpen(false);
                  navigate("/notifications");
                }}
                title="Notifications"
                aria-label="Notifications"
                className={cn(
                  "relative size-8 rounded-lg cursor-pointer",
                  isNotificationsRoute
                    ? "bg-background text-foreground"
                    : "text-muted-foreground hover:bg-background/80 hover:text-foreground",
                )}
              >
                <AppIcon
                  icon={Bell}
                  size={15}
                  weight={isNotificationsRoute ? "duotone" : "regular"}
                  color={isNotificationsRoute ? "default" : "muted"}
                />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-emerald-500 ring-2 ring-muted" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setIsUserMenuOpen(false);
                  setIsShortcutsOpen(true);
                }}
                title="Keyboard shortcuts"
                aria-label="Keyboard shortcuts"
                className="size-8 rounded-lg text-muted-foreground hover:bg-background/80 hover:text-foreground cursor-pointer"
              >
                <AppIcon
                  icon={Keyboard}
                  size={15}
                  weight={isShortcutsOpen ? "duotone" : "regular"}
                  color={isShortcutsOpen ? "default" : "muted"}
                />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={toggleTheme}
                title={isDark ? "Switch to light mode" : "Switch to dark mode"}
                aria-label={
                  isDark ? "Switch to light mode" : "Switch to dark mode"
                }
                className="size-8 rounded-lg text-muted-foreground hover:bg-background/80 hover:text-foreground cursor-pointer"
              >
                <AppIcon icon={isDark ? Sun : Moon} size={15} color="muted" />
              </Button>
              {canRestart && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={isRestarting}
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setIsRestartOpen(true);
                  }}
                  title="Restart application"
                  aria-label="Restart application"
                  className="size-8 rounded-lg text-muted-foreground hover:bg-background/80 hover:text-foreground cursor-pointer"
                >
                  <AppIcon
                    icon={ArrowsClockwise}
                    size={15}
                    color="muted"
                    className={isRestarting ? "animate-spin" : undefined}
                  />
                </Button>
              )}
            </div>
          }
        />

        {/* Main Dock + Workspace Area */}
        <div className="relative flex flex-1 min-h-0 w-full overflow-hidden p-0 gap-0 md:px-2 md:pb-2 md:gap-1">
          {/* 1. Floating Dock (Icon Rail floating inside full-height Module Sidebar) */}
          <aside className="relative hidden md:flex h-full shrink-0 items-center">
            <aside
              aria-label="Primary Navigation Rail"
              className={cn(
                "relative z-30 flex w-13 shrink-0 flex-col items-center justify-between rounded-lg border bg-card py-2 text-foreground select-none font-sans transition-[height,margin,box-shadow] duration-160 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[height,margin] motion-reduce:transition-none",
                !sidebarHasNav || isSidebarCollapsed
                  ? "m-0 h-full shadow-2xs"
                  : "my-2 ml-2 mr-0 h-[calc(100%-1rem)]",
              )}
            >
              {/* Top: Brand Mark */}
              <div className="flex flex-col items-center w-full pb-3">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      to="/"
                      aria-label={`${themeConfig.appName} Workspace`}
                      className="flex items-center justify-center p-0 hover:bg-transparent"
                    >
                      <PlatformIcon />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={10}>
                    <span>{themeConfig.appName} Workspace</span>
                  </TooltipContent>
                </Tooltip>
              </div>

              {/* Middle: Floating Module Icons */}
              <div className="flex-1 w-full overflow-y-auto overflow-x-hidden no-scrollbar py-1 flex flex-col items-center gap-1.5">
                {activeModules.map((mod) => {
                  const isActive = sidebarModule?.id === mod.id;
                  const IconComponent =
                    mod.id === "docs"
                      ? BookBookmark
                      : mod.id === "reporting"
                        ? ChartBar
                        : mod.id === "system"
                          ? Gear
                          : Cube;
                  return (
                    <Tooltip key={mod.id}>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant={isActive ? "secondary" : "ghost"}
                          size="icon-lg"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            handleSelectModule(mod.id);
                          }}
                          aria-label={mod.name ?? mod.id}
                          aria-current={isActive ? "page" : undefined}
                          className={cn(
                            "cursor-pointer",
                            isActive
                              ? "bg-muted text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          <AppIcon
                            icon={IconComponent}
                            size="lg"
                            weight={isActive ? "duotone" : "regular"}
                            color={isActive ? "primary" : "muted"}
                            className={
                              isActive
                                ? "text-primary-foreground dark:text-primary"
                                : undefined
                            }
                          />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="right" sideOffset={10}>
                        <span>{mod.name ?? mod.id}</span>
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>

              {/* Bottom Utility Cluster: Settings & User Avatar */}
              <div className="flex flex-col items-center gap-1.5 pt-2.5 border-t border-border/50 w-8">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant={
                        sidebarModule?.id === "settings" ? "secondary" : "ghost"
                      }
                      size="icon-lg"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleSelectSettings();
                      }}
                      aria-label="Settings"
                      aria-current={isSettingsRoute ? "page" : undefined}
                      className={cn(
                        "cursor-pointer",
                        sidebarModule?.id === "settings"
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      <AppIcon
                        icon={Gear}
                        size="lg"
                        weight={
                          sidebarModule?.id === "settings"
                            ? "duotone"
                            : "regular"
                        }
                        color={
                          sidebarModule?.id === "settings" ? "primary" : "muted"
                        }
                        className={
                          sidebarModule?.id === "settings"
                            ? "text-primary-foreground dark:text-primary"
                            : undefined
                        }
                      />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={10}>
                    <span>Settings</span>
                  </TooltipContent>
                </Tooltip>

                <div className="pt-0.5">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        data-user-menu-trigger="true"
                        type="button"
                        variant="secondary"
                        size="icon-lg"
                        onClick={() => {
                          setIsUserMenuOpen((prev) => !prev);
                        }}
                        aria-label="User Account Menu"
                        aria-expanded={isUserMenuOpen}
                        className={cn(
                          "relative rounded-lg bg-muted text-[11px] font-semibold text-foreground cursor-pointer ring-1 ring-border/70 hover:ring-foreground/30",
                          isUserMenuOpen && "ring-2 ring-primary/40",
                        )}
                      >
                        <span>{userInitials}</span>
                        <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={10}>
                      <span>{user.email}</span>
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            </aside>

            {/* Full-Height Overlapping Module Sidebar */}
            {sidebarHasNav && sidebarModule && (
              <ModuleSidebar
                module={sidebarModule}
                isCollapsed={isSidebarCollapsed}
              />
            )}
          </aside>

          {/* 2. Floating Main Workspace Card with BreadcrumbsBar */}
          <WorkspaceSidePanelSlotContext.Provider value={rightPanelSlotValue}>
            <main className="relative flex flex-1 min-w-0 h-full flex-col overflow-hidden rounded-none border-0 md:rounded-lg md:border bg-background shadow-2xs">
              <BreadcrumbsBar
                module={routeModule}
                pathname={location.pathname}
                onOpenMobileNav={() => setIsMobileNavOpen(true)}
              />
              <div className="relative flex-1 overflow-auto bg-background pb-[env(safe-area-inset-bottom)] md:pb-0">
                <NuqsAdapter>
                  <div
                    key={location.pathname}
                    className="h-full w-full animate-page-enter"
                  >
                    {disabledRouteModule ? <NotFoundPage /> : <Outlet />}
                  </div>
                </NuqsAdapter>
              </div>
            </main>
          </WorkspaceSidePanelSlotContext.Provider>

          {/* 3. Right Side Panel: Docked sibling on lg+, Bottom Drawer on < lg */}
          {isLg ? (
            <aside
              inert={!rightPanelOpen || undefined}
              aria-hidden={!rightPanelOpen}
              className={cn(
                "h-full shrink-0 overflow-hidden rounded-lg bg-background will-change-[width,opacity] motion-reduce:transition-none",
                rightPanelAnimate &&
                  "transition-[width,margin,opacity,border-color] duration-(--motion-duration-medium3) ease-(--motion-easing-emphasized-decelerate)",
                rightPanelOpen
                  ? cn("opacity-100 border shadow-2xs", rightPanelWidthClass)
                  : cn(
                      "w-0 -ml-1 border-0 opacity-0 pointer-events-none",
                      rightPanelAnimate &&
                        "duration-(--motion-duration-medium1) ease-(--motion-easing-emphasized-accelerate)",
                    ),
              )}
            >
              <div
                ref={setRightPanelEl}
                className={cn("h-full", rightPanelWidthClass)}
              />
            </aside>
          ) : (
            <Drawer
              open={rightPanelOpen}
              onOpenChange={setRightPanelOpen}
              showSwipeHandle
            >
              <DrawerContent className="h-[85dvh] max-h-[85dvh] pb-[env(safe-area-inset-bottom)]">
                <div
                  ref={setRightPanelEl}
                  className="h-full w-full overflow-hidden"
                />
              </DrawerContent>
            </Drawer>
          )}
        </div>

        <MobileNavDrawer
          isOpen={isMobileNavOpen}
          onClose={() => setIsMobileNavOpen(false)}
          modules={activeModules}
          activeModule={sidebarModule}
          onSelectModule={(moduleId) => setBrowsedModuleId(moduleId)}
          onSelectSettings={() => setBrowsedModuleId("settings")}
          isNotificationsOpen={isNotificationsRoute}
          onToggleNotifications={() => {
            setIsUserMenuOpen(false);
            setIsMobileNavOpen(false);
            navigate("/notifications");
          }}
          isUserMenuOpen={isUserMenuOpen}
          onToggleUserMenu={() => {
            setIsUserMenuOpen((prev) => !prev);
          }}
          userInitials={userInitials}
        />

        <UserMenuPopover
          isOpen={isUserMenuOpen}
          onClose={() => setIsUserMenuOpen(false)}
          onToggleTheme={toggleTheme}
          onOpenSettings={() => {
            setIsUserMenuOpen(false);
            if (isSidebarCollapsed) {
              setSidebarCollapsed(false);
            }
            navigate("/settings/personal");
          }}
          onOpenShortcuts={() => {
            setIsUserMenuOpen(false);
            setIsShortcutsOpen(true);
          }}
          onSignOut={() => void logout()}
          isDark={isDark}
          userEmail={user.email}
          userRole={user.userType || "Admin"}
        />

        <ShortcutCheatSheetDialog
          open={isShortcutsOpen}
          onOpenChange={setIsShortcutsOpen}
        />

        {canRestart && (
          <Dialog open={isRestartOpen} onOpenChange={setIsRestartOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Restart Application</DialogTitle>
                <DialogDescription>
                  Active requests will be drained and the host process will
                  restart. Connected clients will briefly reconnect.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isRestarting}
                  onClick={() => setIsRestartOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isRestarting}
                  onClick={() => void handleRestartApp()}
                >
                  {isRestarting ? "Restarting..." : "Restart Now"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}

        <PendingChordIndicator />
      </div>
    </TooltipProvider>
  );
}
