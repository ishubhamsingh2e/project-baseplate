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
  type UserPresenceStatus,
} from "@platform/web-sdk";
import { getPresenceOption } from "../lib/user-presence";
import { themeConfig } from "@theme-config";
import {
  Bell,
  BookBookmark,
  Cube,
  ChartBar,
  Gear,
  Keyboard,
  Moon,
  Power,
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

function getModuleRailIcon(moduleId: string) {
  if (moduleId === "docs") return BookBookmark;
  if (moduleId === "reporting") return ChartBar;
  if (moduleId === "system") return Gear;
  return Cube;
}

function showNotificationToast(
  entry: NotificationEntry,
  navigate: (to: string) => void,
) {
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
}

function LayoutHeaderRight({
  isNotificationsRoute,
  unreadCount,
  isShortcutsOpen,
  isDark,
  canRestart,
  isRestarting,
  onOpenNotifications,
  onOpenShortcuts,
  onToggleTheme,
  onOpenRestart,
}: {
  isNotificationsRoute: boolean;
  unreadCount: number;
  isShortcutsOpen: boolean;
  isDark: boolean;
  canRestart: boolean;
  isRestarting: boolean;
  onOpenNotifications: () => void;
  onOpenShortcuts: () => void;
  onToggleTheme: () => void;
  onOpenRestart: () => void;
}) {
  return (
    <div className="flex items-center gap-1 pr-1">
      <Button
        data-notification-trigger="true"
        variant="ghost"
        size="icon-sm"
        onClick={onOpenNotifications}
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
        onClick={onOpenShortcuts}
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
        onClick={onToggleTheme}
        title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        className="size-8 rounded-lg text-muted-foreground hover:bg-background/80 hover:text-foreground cursor-pointer"
      >
        <AppIcon icon={isDark ? Sun : Moon} size={15} color="muted" />
      </Button>
      {canRestart && (
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={isRestarting}
          onClick={onOpenRestart}
          title="Restart application"
          aria-label="Restart application"
          className="size-8 rounded-lg text-muted-foreground hover:bg-background/80 hover:text-foreground cursor-pointer"
        >
          <AppIcon
            icon={Power}
            size={15}
            color="muted"
            className={isRestarting ? "animate-pulse" : undefined}
          />
        </Button>
      )}
    </div>
  );
}

function LayoutNavigationRail({
  activeModules,
  sidebarModule,
  sidebarHasNav,
  isSidebarCollapsed,
  isSettingsRoute,
  isUserMenuOpen,
  userInitials,
  userEmail,
  userAvatarUrl,
  userStatus,
  onSelectModule,
  onSelectSettings,
  onToggleUserMenu,
}: {
  activeModules: ModuleDef[];
  sidebarModule?: ModuleDef;
  sidebarHasNav: boolean;
  isSidebarCollapsed: boolean;
  isSettingsRoute: boolean;
  isUserMenuOpen: boolean;
  userInitials: string;
  userEmail: string;
  userAvatarUrl?: string;
  userStatus?: UserPresenceStatus;
  onSelectModule: (moduleId: string) => void;
  onSelectSettings: () => void;
  onToggleUserMenu: () => void;
}) {
  return (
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

        <div className="flex-1 w-full overflow-y-auto overflow-x-hidden no-scrollbar py-1 flex flex-col items-center gap-1.5">
          {activeModules.map((mod) => {
            const isActive = sidebarModule?.id === mod.id;
            const IconComponent = getModuleRailIcon(mod.id);
            return (
              <Tooltip key={mod.id}>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant={isActive ? "secondary" : "ghost"}
                    size="icon-lg"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectModule(mod.id);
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
                  onSelectSettings();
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
                    sidebarModule?.id === "settings" ? "duotone" : "regular"
                  }
                  color={sidebarModule?.id === "settings" ? "primary" : "muted"}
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
                  onClick={onToggleUserMenu}
                  aria-label="User Account Menu"
                  aria-expanded={isUserMenuOpen}
                  className={cn(
                    "relative rounded-lg bg-muted text-[11px] font-semibold text-foreground cursor-pointer ring-1 ring-border/70 hover:ring-foreground/30",
                    isUserMenuOpen && "ring-2 ring-primary/40",
                  )}
                >
                  {userAvatarUrl ? (
                    <img
                      src={userAvatarUrl}
                      alt={userEmail}
                      className="size-full rounded-lg object-cover"
                    />
                  ) : (
                    <span>{userInitials}</span>
                  )}
                  <span
                    className={cn(
                      "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-card",
                      getPresenceOption(userStatus).dotClass,
                    )}
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={10}>
                <span>{userEmail}</span>
              </TooltipContent>
            </Tooltip>
          </div>
        </div>
      </aside>

      {sidebarHasNav && sidebarModule && (
        <ModuleSidebar module={sidebarModule} isCollapsed={isSidebarCollapsed} />
      )}
    </aside>
  );
}

function LayoutRightPanel({
  isLg,
  rightPanelOpen,
  setRightPanelOpen,
  rightPanelAnimate,
  rightPanelWidthClass,
  setRightPanelEl,
}: {
  isLg: boolean;
  rightPanelOpen: boolean;
  setRightPanelOpen: (open: boolean) => void;
  rightPanelAnimate: boolean;
  rightPanelWidthClass: string;
  setRightPanelEl: (el: HTMLDivElement | null) => void;
}) {
  if (isLg) {
    return (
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
    );
  }
  return (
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
  );
}

function RestartApplicationDialog({
  open,
  onOpenChange,
  isRestarting,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isRestarting: boolean;
  onConfirm: () => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Restart Application</DialogTitle>
          <DialogDescription>
            Active requests will be drained and the host process will restart.
            Connected clients will briefly reconnect.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRestarting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={isRestarting}
            onClick={() => void onConfirm()}
          >
            {isRestarting ? "Restarting..." : "Restart Now"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function useLayoutController(modules: ModuleDef[]) {
  const isLg = useIsLargeScreen();
  const { loading, user, logout, refresh } = useAuth();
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
        showNotificationToast(entry, navigate);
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

  const [mobileNavPath, setMobileNavPath] = React.useState<string | null>(null);
  const isMobileNavOpen = mobileNavPath === location.pathname;
  const setIsMobileNavOpen = React.useCallback(
    (open: boolean) => {
      setMobileNavPath(open ? location.pathname : null);
    },
    [location.pathname],
  );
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

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    const meta = document.getElementById("app-theme-color");
    if (meta) meta.setAttribute("content", isDark ? "#09090b" : "#ffffff");
    try {
      localStorage.setItem("baseplate_theme", isDark ? "dark" : "light");
    } catch {
      // ignore
    }
    setFavicon(isDark);
  }, [isDark]);

  const toggleTheme = React.useCallback(() => {
    setIsDark((prev) => !prev);
  }, []);

  React.useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isSidebarCollapsed));
    } catch {
      // ignore
    }
  }, [isSidebarCollapsed]);

  const setSidebarCollapsed = React.useCallback((collapsed: boolean) => {
    setIsSidebarCollapsed(collapsed);
  }, []);

  const toggleSidebar = React.useCallback(() => {
    setIsSidebarCollapsed((prev) => !prev);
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
    staleTime: 10_000,
    refetchOnWindowFocus: false,
  });

  const activeModules = React.useMemo(
    () =>
      readyModuleIds
        ? modules.filter((m) => readyModuleIds.has(m.id))
        : modules,
    [modules, readyModuleIds],
  );

  const isSettingsRoute = location.pathname.startsWith("/settings");
  const isNotificationsRoute =
    location.pathname.startsWith("/notifications");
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

  const defaultBrowsedModuleId = isSettingsRoute
    ? "settings"
    : (routeModule?.id ?? null);
  const [moduleOverride, setModuleOverride] = React.useState<{
    path: string;
    id: string;
  } | null>(null);
  const browsedModuleId =
    moduleOverride?.path === location.pathname
      ? moduleOverride.id
      : defaultBrowsedModuleId;
  const setBrowsedModuleId = React.useCallback(
    (id: string) => {
      setModuleOverride({ path: location.pathname, id });
    },
    [location.pathname],
  );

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
      setBrowsedModuleId,
      setIsMobileNavOpen,
      setSidebarCollapsed,
      toggleSidebar,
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
  }, [
    browsedModuleId,
    isSidebarCollapsed,
    setBrowsedModuleId,
    setSidebarCollapsed,
    toggleSidebar,
  ]);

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

  const requiresMfaSetup = Boolean(
    user?.requireMfa &&
    !user?.totpEnabled &&
    location.pathname !== "/settings/personal",
  );
  const userInitials = (
    user?.displayName?.trim() ||
    user?.email?.split("@")[0] ||
    "AD"
  )
    .slice(0, 2)
    .toUpperCase();

  return {
    isLg,
    loading,
    user,
    requiresMfaSetup,
    userInitials,
    logout,
    refresh,
    location,
    navigate,
    isDark,
    toggleTheme,
    isSidebarCollapsed,
    setSidebarCollapsed,
    toggleSidebar,
    isUserMenuOpen,
    setIsUserMenuOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    isRestartOpen,
    setIsRestartOpen,
    isRestarting,
    canRestart,
    unreadCount,
    handleRestartApp,
    isMobileNavOpen,
    setIsMobileNavOpen,
    setRightPanelEl,
    rightPanelOpen,
    setRightPanelOpen,
    rightPanelAnimate,
    rightPanelWidthClass,
    rightPanelSlotValue,
    searchInputRef,
    activeModules,
    isSettingsRoute,
    isNotificationsRoute,
    disabledRouteModule,
    routeModule,
    setBrowsedModuleId,
    sidebarModule,
    sidebarHasNav,
    handleSelectModule,
    handleSelectSettings,
  };
}

export function Layout({ modules }: { modules: ModuleDef[] }) {
  const c = useLayoutController(modules);

  if (c.loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Loading {themeConfig.appName}...
      </div>
    );
  }

  if (!c.user) {
    return (
      <Navigate
        to="/login"
        state={{ from: `${c.location.pathname}${c.location.search}` }}
        replace
      />
    );
  }

  if (c.requiresMfaSetup) {
    return <Navigate to="/settings/personal" replace />;
  }

  return (
    <TooltipProvider delay={120}>
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-muted text-foreground font-sans">
        <ShellHeader
          left={
            <div className="flex items-center gap-2 min-w-0 pl-1">
              {c.sidebarModule && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={c.toggleSidebar}
                  title={
                    c.isSidebarCollapsed
                      ? "Expand Sidebar (⌘B)"
                      : "Collapse Sidebar (⌘B)"
                  }
                  aria-label="Toggle Module Sidebar"
                  aria-pressed={!c.isSidebarCollapsed}
                >
                  <AppIcon
                    icon={SidebarSimple}
                    size={15}
                    weight={!c.isSidebarCollapsed ? "duotone" : "regular"}
                    color={!c.isSidebarCollapsed ? "default" : "muted"}
                  />
                </Button>
              )}
              <span className="truncate text-xs font-semibold tracking-tight text-foreground">
                {c.routeModule?.name ?? themeConfig.appName}
              </span>
            </div>
          }
          searchProps={{
            inputRef: c.searchInputRef,
            onTriggerCommand: () => {
              c.searchInputRef.current?.focus();
              c.searchInputRef.current?.select();
            },
          }}
          right={
            <LayoutHeaderRight
              isNotificationsRoute={c.isNotificationsRoute}
              unreadCount={c.unreadCount}
              isShortcutsOpen={c.isShortcutsOpen}
              isDark={c.isDark}
              canRestart={c.canRestart}
              isRestarting={c.isRestarting}
              onOpenNotifications={() => {
                c.setIsUserMenuOpen(false);
                c.navigate("/notifications");
              }}
              onOpenShortcuts={() => {
                c.setIsUserMenuOpen(false);
                c.setIsShortcutsOpen(true);
              }}
              onToggleTheme={c.toggleTheme}
              onOpenRestart={() => {
                c.setIsUserMenuOpen(false);
                c.setIsRestartOpen(true);
              }}
            />
          }
        />

        <div className="relative flex flex-1 min-h-0 w-full overflow-hidden p-0 gap-0 md:px-2 md:pb-2 md:gap-1">
          <LayoutNavigationRail
            activeModules={c.activeModules}
            sidebarModule={c.sidebarModule}
            sidebarHasNav={c.sidebarHasNav}
            isSidebarCollapsed={c.isSidebarCollapsed}
            isSettingsRoute={c.isSettingsRoute}
            isUserMenuOpen={c.isUserMenuOpen}
            userInitials={c.userInitials}
            userEmail={c.user.email}
            userAvatarUrl={c.user.avatarUrl}
            userStatus={c.user.presenceStatus}
            onSelectModule={c.handleSelectModule}
            onSelectSettings={c.handleSelectSettings}
            onToggleUserMenu={() => c.setIsUserMenuOpen((prev) => !prev)}
          />

          <WorkspaceSidePanelSlotContext.Provider value={c.rightPanelSlotValue}>
            <main className="relative flex flex-1 min-w-0 h-full flex-col overflow-hidden rounded-none border-0 md:rounded-lg md:border bg-background shadow-2xs">
              <BreadcrumbsBar
                module={c.routeModule}
                pathname={c.location.pathname}
                onOpenMobileNav={() => c.setIsMobileNavOpen(true)}
              />
              <div className="relative flex-1 overflow-auto bg-background pb-[env(safe-area-inset-bottom)] md:pb-0">
                <NuqsAdapter>
                  <div
                    key={c.location.pathname}
                    className="h-full w-full animate-page-enter"
                  >
                    {c.disabledRouteModule ? <NotFoundPage /> : <Outlet />}
                  </div>
                </NuqsAdapter>
              </div>
            </main>
          </WorkspaceSidePanelSlotContext.Provider>

          <LayoutRightPanel
            isLg={c.isLg}
            rightPanelOpen={c.rightPanelOpen}
            setRightPanelOpen={c.setRightPanelOpen}
            rightPanelAnimate={c.rightPanelAnimate}
            rightPanelWidthClass={c.rightPanelWidthClass}
            setRightPanelEl={c.setRightPanelEl}
          />
        </div>

        <MobileNavDrawer
          isOpen={c.isMobileNavOpen}
          onClose={() => c.setIsMobileNavOpen(false)}
          modules={c.activeModules}
          activeModule={c.sidebarModule}
          onSelectModule={(moduleId) => c.setBrowsedModuleId(moduleId)}
          onSelectSettings={() => c.setBrowsedModuleId("settings")}
          isNotificationsOpen={c.isNotificationsRoute}
          onToggleNotifications={() => {
            c.setIsUserMenuOpen(false);
            c.setIsMobileNavOpen(false);
            c.navigate("/notifications");
          }}
          isUserMenuOpen={c.isUserMenuOpen}
          onToggleUserMenu={() => c.setIsUserMenuOpen((prev) => !prev)}
          userInitials={c.userInitials}
          userAvatarUrl={c.user.avatarUrl}
          userStatus={c.user.presenceStatus}
        />

        <UserMenuPopover
          isOpen={c.isUserMenuOpen}
          onClose={() => c.setIsUserMenuOpen(false)}
          onToggleTheme={c.toggleTheme}
          onOpenSettings={() => {
            c.setIsUserMenuOpen(false);
            if (c.isSidebarCollapsed) {
              c.setSidebarCollapsed(false);
            }
            c.navigate("/settings/personal");
          }}
          onOpenShortcuts={() => {
            c.setIsUserMenuOpen(false);
            c.setIsShortcutsOpen(true);
          }}
          onSignOut={() => void c.logout()}
          onStatusUpdated={c.refresh}
          isDark={c.isDark}
          userEmail={c.user.email}
          userDisplayName={c.user.displayName}
          userAvatarUrl={c.user.avatarUrl}
          userStatus={c.user.presenceStatus}
          userRole={c.user.userType || "Admin"}
        />

        <ShortcutCheatSheetDialog
          open={c.isShortcutsOpen}
          onOpenChange={c.setIsShortcutsOpen}
        />

        {c.canRestart && (
          <RestartApplicationDialog
            open={c.isRestartOpen}
            onOpenChange={c.setIsRestartOpen}
            isRestarting={c.isRestarting}
            onConfirm={c.handleRestartApp}
          />
        )}

        <PendingChordIndicator />
      </div>
    </TooltipProvider>
  );
}
