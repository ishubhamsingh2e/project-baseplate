import * as React from "react";
import { Link, useLocation } from "react-router";
import {
  useCan,
  type ModuleDef,
  type ModuleNavChildItem,
  type ModuleNavItem,
  type UserPresenceStatus,
} from "@platform/web-sdk";
import { getPresenceOption } from "../lib/user-presence";
import { keyNavEntries } from "./nav-keys";
import {
  AppIcon,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  PlatformIcon,
  cn,
} from "@platform/ui";
import {
  ArrowSquareOut,
  Bell,
  BookBookmark,
  ChartBar,
  CaretDown,
  CaretRight,
  Check,
  Cube,
  Gear,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";

function resolveTarget(moduleId: string, to?: string): string {
  if (!to) return `/${moduleId}`;
  return to.startsWith("/") ? `/${moduleId}${to}` : `/${moduleId}/${to}`;
}

function getModuleIcon(moduleId: string) {
  if (moduleId === "docs") return BookBookmark;
  if (moduleId === "reporting") return ChartBar;
  if (moduleId === "system" || moduleId === "settings") return Gear;
  return Cube;
}

function renderNavIcon(icon: React.ReactNode, active: boolean): React.ReactNode {
  if (!React.isValidElement<{ weight?: string }>(icon)) {
    return icon;
  }
  if (typeof icon.type === "string") return icon;
  return React.cloneElement(icon, {
    weight: active ? "duotone" : "regular",
  });
}

function MobileNavChildRow({
  moduleId,
  item,
  onNavigate,
}: {
  moduleId: string;
  item: ModuleNavChildItem;
  onNavigate: () => void;
}) {
  const allowed = useCan(item.permission);
  const location = useLocation();
  if (!allowed) return null;

  const target = resolveTarget(moduleId, item.to);
  const isActive = location.pathname === target;

  return (
    <Link
      to={target}
      onClick={onNavigate}
      className={cn(
        "flex min-h-10 items-center gap-2 rounded-lg pl-10 pr-3 py-2 text-sm transition-colors",
        isActive
          ? "bg-muted font-medium text-foreground"
          : "text-foreground/80 hover:bg-muted/50 hover:text-foreground",
      )}
    >
      <span className="truncate">{item.label}</span>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {item.badge !== undefined && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-normal leading-none text-muted-foreground">
            {item.badge}
          </span>
        )}
        {item.external && (
          <AppIcon icon={ArrowSquareOut} size="sm" color="subtle" />
        )}
      </div>
    </Link>
  );
}

function resolveCollapsibleOpen(
  openState: { path: string; open: boolean },
  pathname: string,
  defaultOpen: boolean | undefined,
  hasActiveChild: boolean,
  q: string,
  visibleCount: number,
): boolean {
  const pathOpen =
    openState.path === pathname
      ? openState.open
      : Boolean(defaultOpen ?? hasActiveChild);
  return pathOpen || (Boolean(q) && visibleCount > 0);
}

function MobileCollapsibleNavRow({
  moduleId,
  item,
  searchQuery,
  onNavigate,
}: {
  moduleId: string;
  item: ModuleNavItem;
  searchQuery: string;
  onNavigate: () => void;
}) {
  const allowed = useCan(item.permission);
  const location = useLocation();
  const children = item.children ?? [];

  const q = searchQuery.trim().toLowerCase();
  const parentMatches = !q || item.label.toLowerCase().includes(q);
  const visibleChildren =
    q && !parentMatches
      ? children.filter((c) => c.label.toLowerCase().includes(q))
      : children;

  const hasActiveChild = children.some(
    (c) => location.pathname === resolveTarget(moduleId, c.to),
  );
  const [openState, setOpenState] = React.useState<{
    path: string;
    open: boolean;
  }>(() => ({
    path: location.pathname,
    open: Boolean(item.defaultOpen ?? hasActiveChild),
  }));

  const open = resolveCollapsibleOpen(
    openState,
    location.pathname,
    item.defaultOpen,
    hasActiveChild,
    q,
    visibleChildren.length,
  );
  const setOpen = React.useCallback(
    (next: boolean) => {
      setOpenState({ path: location.pathname, open: next });
    },
    [location.pathname],
  );

  if (!allowed || (q && !parentMatches && visibleChildren.length === 0)) {
    return null;
  }

  const triggerClass = cn(
    "flex min-h-10.5 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm cursor-pointer transition-colors outline-none",
    hasActiveChild
      ? "font-medium text-foreground"
      : "text-foreground/85 hover:bg-muted/50 hover:text-foreground",
  );

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="space-y-0.5">
      <CollapsibleTrigger className={triggerClass}>
        {item.icon && (
          <span
            className={cn(
              "flex size-5 shrink-0 items-center justify-center",
              hasActiveChild ? "text-foreground" : "text-current",
            )}
          >
            {renderNavIcon(item.icon, hasActiveChild)}
          </span>
        )}
        <span className="truncate text-left">{item.label}</span>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {item.badge !== undefined && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-normal leading-none text-muted-foreground">
              {item.badge}
            </span>
          )}
          <AppIcon
            icon={open ? CaretDown : CaretRight}
            size="sm"
            color="muted"
          />
        </div>
      </CollapsibleTrigger>

      <CollapsibleContent className="space-y-0.5">
        {visibleChildren.map((child) => (
          <MobileNavChildRow
            key={child.to}
            moduleId={moduleId}
            item={child}
            onNavigate={onNavigate}
          />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

function MobilePrimaryNavRow({
  moduleId,
  item,
  searchQuery,
  onNavigate,
}: {
  moduleId: string;
  item: ModuleNavItem;
  searchQuery: string;
  onNavigate: () => void;
}) {
  const allowed = useCan(item.permission);
  const location = useLocation();
  if (!allowed) return null;

  const q = searchQuery.trim().toLowerCase();
  if (q && !item.label.toLowerCase().includes(q)) return null;

  const target = resolveTarget(moduleId, item.to);
  const isActive = location.pathname === target;

  return (
    <Link
      to={target}
      onClick={onNavigate}
      className={cn(
        "flex min-h-10.5 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
        isActive
          ? "bg-muted font-medium text-foreground"
          : "text-foreground/80 hover:bg-muted/50 hover:text-foreground",
      )}
    >
      {item.icon && (
        <span
          className={cn(
            "flex size-5 shrink-0 items-center justify-center",
            isActive ? "text-foreground" : "text-current",
          )}
        >
          {renderNavIcon(item.icon, isActive)}
        </span>
      )}
      <span className="truncate">{item.label}</span>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {item.badge !== undefined && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-normal leading-none text-muted-foreground">
            {item.badge}
          </span>
        )}
        {item.external && (
          <AppIcon icon={ArrowSquareOut} size="sm" color="subtle" />
        )}
      </div>
    </Link>
  );
}

export interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  modules: ModuleDef[];
  activeModule: ModuleDef | undefined;
  onSelectModule: (moduleId: string) => void;
  onSelectSettings: () => void;
  isNotificationsOpen: boolean;
  onToggleNotifications: () => void;
  isUserMenuOpen: boolean;
  onToggleUserMenu: () => void;
  userInitials: string;
  userAvatarUrl?: string;
  userStatus?: UserPresenceStatus;
}

function MobileModuleSwitcherDrawer({
  isModuleDrawerOpen,
  setIsModuleDrawerOpen,
  modules,
  activeModule,
  isSettingsActive,
  onSelectModule,
  onSelectSettings,
}: {
  isModuleDrawerOpen: boolean;
  setIsModuleDrawerOpen: (open: boolean) => void;
  modules: ModuleDef[];
  activeModule?: ModuleDef;
  isSettingsActive: boolean;
  onSelectModule: (moduleId: string) => void;
  onSelectSettings: () => void;
}) {
  const ActiveModIcon = activeModule
    ? isSettingsActive
      ? Gear
      : getModuleIcon(activeModule.id)
    : undefined;

  return (
    <Drawer
      open={isModuleDrawerOpen}
      onOpenChange={setIsModuleDrawerOpen}
      showSwipeHandle
    >
      <DrawerTrigger
        aria-label="Switch module"
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-border/80 bg-background pl-1.5 pr-2.5 py-1 text-sm font-medium text-foreground shadow-2xs hover:bg-muted/40 cursor-pointer outline-none max-w-[calc(100%-3.5rem)]"
      >
        {ActiveModIcon ? (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
            <AppIcon icon={ActiveModIcon} size="md" weight="duotone" color="default" />
          </span>
        ) : (
          <span className="flex size-7 shrink-0 items-center justify-center">
            <PlatformIcon className="size-5.5 rounded-sm" />
          </span>
        )}
        <span className="truncate">
          {activeModule?.name ?? activeModule?.id ?? "Workspace"}
        </span>
        <AppIcon icon={CaretDown} size="xs" color="muted" className="shrink-0" />
      </DrawerTrigger>

      <DrawerContent className="max-h-[75dvh] pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <DrawerHeader className="border-b border-border/60 pb-3 text-left">
          <DrawerTitle>Modules</DrawerTitle>
        </DrawerHeader>
        <div className="flex flex-col gap-1 overflow-y-auto p-3">
          {modules.map((mod) => {
            const isSelected = activeModule?.id === mod.id && !isSettingsActive;
            const ModIcon = getModuleIcon(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => {
                  onSelectModule(mod.id);
                  setIsModuleDrawerOpen(false);
                }}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors cursor-pointer",
                  isSelected
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <AppIcon
                    icon={ModIcon}
                    size="md"
                    weight={isSelected ? "duotone" : "regular"}
                    color={isSelected ? "default" : "muted"}
                  />
                  <span className="truncate">{mod.name ?? mod.id}</span>
                </span>
                {isSelected && <AppIcon icon={Check} size="md" color="default" />}
              </button>
            );
          })}

          <hr className="my-1.5 border-0 h-px bg-border/60" />

          <button
            type="button"
            onClick={() => {
              onSelectSettings();
              setIsModuleDrawerOpen(false);
            }}
            className={cn(
              "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors cursor-pointer",
              isSettingsActive
                ? "bg-muted font-medium text-foreground"
                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
            )}
          >
            <span className="flex items-center gap-3 min-w-0">
              <AppIcon
                icon={Gear}
                size="md"
                weight={isSettingsActive ? "duotone" : "regular"}
                color={isSettingsActive ? "default" : "muted"}
              />
              <span>Settings</span>
            </span>
            {isSettingsActive && <AppIcon icon={Check} size="md" color="default" />}
          </button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function MobileNavBottomBar({
  isSettingsActive,
  isNotificationsOpen,
  isUserMenuOpen,
  userInitials,
  userAvatarUrl,
  userStatus,
  onSelectSettings,
  onToggleNotifications,
  onToggleUserMenu,
}: {
  isSettingsActive: boolean;
  isNotificationsOpen: boolean;
  isUserMenuOpen: boolean;
  userInitials: string;
  userAvatarUrl?: string;
  userStatus?: UserPresenceStatus;
  onSelectSettings: () => void;
  onToggleNotifications: () => void;
  onToggleUserMenu: () => void;
}) {
  return (
    <div className="flex min-h-14 shrink-0 items-center justify-between border-t border-border/60 bg-card px-4 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant={isSettingsActive ? "secondary" : "ghost"}
          size="icon"
          onClick={onSelectSettings}
          aria-label="Settings"
          className={cn(
            "size-9 rounded-lg cursor-pointer",
            isSettingsActive
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <AppIcon
            icon={Gear}
            size="lg"
            weight={isSettingsActive ? "duotone" : "regular"}
            color={isSettingsActive ? "default" : "muted"}
          />
        </Button>

        <Button
          data-notification-trigger="true"
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggleNotifications}
          aria-label="Notifications"
          className={cn(
            "relative size-9 rounded-lg cursor-pointer",
            isNotificationsOpen
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <AppIcon
            icon={Bell}
            size="lg"
            weight={isNotificationsOpen ? "duotone" : "regular"}
            color={isNotificationsOpen ? "default" : "muted"}
          />
          <span className="absolute top-2 right-2 size-2 rounded-full bg-emerald-500 ring-2 ring-card" />
        </Button>
      </div>

      <Button
        data-user-menu-trigger="true"
        type="button"
        variant="secondary"
        size="icon"
        onClick={onToggleUserMenu}
        aria-label="User Account Menu"
        aria-expanded={isUserMenuOpen}
        className={cn(
          "relative size-9 rounded-full bg-muted text-xs font-semibold text-foreground cursor-pointer ring-1 ring-border/70",
          isUserMenuOpen && "ring-2 ring-primary/40",
        )}
      >
        {userAvatarUrl ? (
          <img
            src={userAvatarUrl}
            alt="User avatar"
            className="size-full rounded-full object-cover"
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
    </div>
  );
}

export function MobileNavDrawer({
  isOpen,
  onClose,
  modules,
  activeModule,
  onSelectModule,
  onSelectSettings,
  isNotificationsOpen,
  onToggleNotifications,
  isUserMenuOpen,
  onToggleUserMenu,
  userInitials,
  userAvatarUrl,
  userStatus,
}: MobileNavDrawerProps) {
  const [rawSearchQuery, setSearchQuery] = React.useState("");
  const [rawModuleDrawerOpen, setIsModuleDrawerOpen] = React.useState(false);

  const searchQuery = isOpen ? rawSearchQuery : "";
  const isModuleDrawerOpen = isOpen && rawModuleDrawerOpen;

  const handleClose = React.useCallback(() => {
    setSearchQuery("");
    setIsModuleDrawerOpen(false);
    onClose();
  }, [onClose]);

  const handleEscapeClose = React.useEffectEvent(handleClose);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleEscapeClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const keyedNav = React.useMemo(
    () => (activeModule ? keyNavEntries(activeModule.nav) : []),
    [activeModule],
  );

  const isSettingsActive = activeModule?.id === "settings";

  return (
    <dialog
      open={isOpen}
      aria-modal={isOpen || undefined}
      aria-hidden={!isOpen}
      inert={!isOpen || undefined}
      aria-label="Mobile Navigation"
      className={cn(
        "fixed inset-0 z-50 m-0 flex h-dvh max-h-none w-full max-w-none flex-col border-0 p-0 bg-card text-foreground font-sans md:hidden transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none",
        isOpen ? "translate-x-0" : "-translate-x-full pointer-events-none",
      )}
    >
      {/* Top Bar: Module Switcher Pill (opens Bottom Drawer) + Close Button */}
      <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 px-4 pt-[calc(0.25rem+env(safe-area-inset-top))]">
        <MobileModuleSwitcherDrawer
          isModuleDrawerOpen={isModuleDrawerOpen}
          setIsModuleDrawerOpen={setIsModuleDrawerOpen}
          modules={modules}
          activeModule={activeModule}
          isSettingsActive={isSettingsActive}
          onSelectModule={onSelectModule}
          onSelectSettings={onSelectSettings}
        />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleClose}
          aria-label="Close navigation"
          className="size-10 shrink-0 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <AppIcon icon={X} size="lg" color="inherit" />
        </Button>
      </div>

      {/* Search Bar */}
      <div className="shrink-0 px-4 pt-2.5 pb-3">
        <div className="flex h-10 w-full items-center gap-2.5 rounded-lg border border-border/80 bg-muted/40 px-3 text-sm text-foreground focus-within:border-ring focus-within:bg-background transition-colors">
          <AppIcon icon={MagnifyingGlass} size={16} color="muted" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search modules, records…"
            aria-label="Search navigation"
            className="flex-1 min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/75 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <AppIcon icon={X} size="sm" color="inherit" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Navigation Tree */}
      <nav
        aria-label="Mobile Module Navigation"
        className="flex-1 overflow-y-auto px-3 py-1 flex flex-col gap-0.5"
      >
        {activeModule &&
          keyedNav.map(({ entry, key, hasPrevious }) => {
            if (entry.type === "separator") {
              if (searchQuery.trim()) return null;
              return (
                <hr key={key} className="my-2 border-0 h-px bg-border/60" />
              );
            }

            const hasChildren = Boolean(
              entry.children && entry.children.length > 0,
            );
            return (
              <React.Fragment key={key}>
                {entry.separatorBefore && hasPrevious && !searchQuery.trim() && (
                  <hr className="my-2 border-0 h-px bg-border/60" />
                )}
                {hasChildren ? (
                  <MobileCollapsibleNavRow
                    moduleId={activeModule.id}
                    item={entry}
                    searchQuery={searchQuery}
                    onNavigate={handleClose}
                  />
                ) : (
                  <MobilePrimaryNavRow
                    moduleId={activeModule.id}
                    item={entry}
                    searchQuery={searchQuery}
                    onNavigate={handleClose}
                  />
                )}
              </React.Fragment>
            );
          })}
      </nav>

      <MobileNavBottomBar
        isSettingsActive={isSettingsActive}
        isNotificationsOpen={isNotificationsOpen}
        isUserMenuOpen={isUserMenuOpen}
        userInitials={userInitials}
        userAvatarUrl={userAvatarUrl}
        userStatus={userStatus}
        onSelectSettings={onSelectSettings}
        onToggleNotifications={onToggleNotifications}
        onToggleUserMenu={onToggleUserMenu}
      />
    </dialog>
  );
}
