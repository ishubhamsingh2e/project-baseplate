import * as React from "react";
import { useNavigate } from "react-router";
import {
  useAuth,
  useCan,
  type AuthUser,
  type ModuleDef,
  type ModuleNavEntry,
  type ModuleNavItem,
} from "@platform/web-sdk";

function canAccess(user: AuthUser | null, permission?: string): boolean {
  if (!permission) return true;
  if (!user) return false;
  return user.permissions.includes("*") || user.permissions.includes(permission);
}
import {
  CaretDown,
  CaretRight as ChevronRight,
  ArrowLeft,
  ArrowRight,
  Check,
  SidebarSimple,
} from "@phosphor-icons/react";
import {
  AppIcon,
  Button,
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  cn,
} from "@platform/ui";

function resolveModulePath(moduleId: string, to: string): string {
  const clean = to.replace(/^\/+/, "");
  return clean ? `/${moduleId}/${clean}` : `/${moduleId}`;
}

function NavDropdownEntry({
  entry,
  moduleId,
  pathname,
  onNavigate,
}: {
  entry: ModuleNavEntry;
  moduleId: string;
  pathname: string;
  onNavigate: (path: string) => void;
}) {
  if (entry.type === "separator") {
    return <DropdownMenuSeparator />;
  }
  return (
    <NavDropdownItem
      item={entry}
      moduleId={moduleId}
      pathname={pathname}
      onNavigate={onNavigate}
    />
  );
}

function NavDropdownChild({
  label,
  to,
  permission,
  moduleId,
  pathname,
  onNavigate,
}: {
  label: string;
  to: string;
  permission?: string;
  moduleId: string;
  pathname: string;
  onNavigate: (path: string) => void;
}) {
  const allowed = useCan(permission);
  if (!allowed) return null;
  const href = resolveModulePath(moduleId, to);
  const active = pathname === href;
  return (
    <DropdownMenuItem
      onClick={() => onNavigate(href)}
      className={cn("justify-between gap-2", active && "font-medium")}
    >
      <span className="truncate">{label}</span>
      {active && <AppIcon icon={Check} size="xs" color="primary" />}
    </DropdownMenuItem>
  );
}

function NavDropdownItem({
  item,
  moduleId,
  pathname,
  onNavigate,
}: {
  item: ModuleNavItem;
  moduleId: string;
  pathname: string;
  onNavigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const allowed = useCan(item.permission);
  if (!allowed) return null;

  if (item.children && item.children.length > 0) {
    const visibleChildren = item.children.filter((c) =>
      canAccess(user, c.permission),
    );
    if (visibleChildren.length === 0) return null;
    if (visibleChildren.length === 1) {
      const only = visibleChildren[0];
      const href = resolveModulePath(moduleId, only.to);
      const active = pathname === href;
      return (
        <DropdownMenuItem
          onClick={() => onNavigate(href)}
          className={cn("justify-between gap-2", active && "font-medium")}
        >
          <span className="flex items-center gap-2 min-w-0">
            {item.icon && <span className="shrink-0">{item.icon}</span>}
            <span className="truncate">{only.label}</span>
          </span>
          {active && <AppIcon icon={Check} size="xs" color="primary" />}
        </DropdownMenuItem>
      );
    }
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger className="gap-2">
          {item.icon && <span className="shrink-0">{item.icon}</span>}
          <span className="truncate">{item.label}</span>
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="min-w-48">
          {visibleChildren.map((child) => (
            <NavDropdownChild
              key={child.to}
              label={child.label}
              to={child.to}
              permission={child.permission}
              moduleId={moduleId}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    );
  }

  if (item.to === undefined) return null;
  const href = resolveModulePath(moduleId, item.to);
  const active = pathname === href;

  return (
    <DropdownMenuItem
      onClick={() => onNavigate(href)}
      className={cn("justify-between gap-2", active && "font-medium")}
    >
      <span className="flex items-center gap-2 min-w-0">
        {item.icon && <span className="shrink-0">{item.icon}</span>}
        <span className="truncate">{item.label}</span>
      </span>
      {active && <AppIcon icon={Check} size="xs" color="primary" />}
    </DropdownMenuItem>
  );
}

interface BreadcrumbsBarProps {
  module?: ModuleDef;
  pathname: string;
  onOpenMobileNav?: () => void;
}

export function BreadcrumbsBar({
  module,
  pathname,
  onOpenMobileNav,
}: BreadcrumbsBarProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const segments = pathname.split("?")[0].split("/").filter(Boolean);

  const moduleName = module?.name ?? module?.id ?? "Workspace";
  const moduleHref = module ? `/${module.id}` : "/";

  const relativePath = segments.slice(1).join("/");
  const findNavMatch = (): {
    parentGroup?: ModuleNavItem;
    matchedLabel?: string;
    matchedHref?: string;
  } => {
    for (const entry of module?.nav ?? []) {
      if (entry.type === "separator") continue;
      if (
        entry.to !== undefined &&
        entry.to.replace(/^\/+/, "") === relativePath
      ) {
        return {
          matchedLabel: entry.label,
          matchedHref: resolveModulePath(module!.id, entry.to),
        };
      }
      for (const child of entry.children ?? []) {
        if (child.to.replace(/^\/+/, "") === relativePath) {
          return {
            parentGroup: entry,
            matchedLabel: child.label,
            matchedHref: resolveModulePath(module!.id, child.to),
          };
        }
      }
    }
    return {};
  };

  const { parentGroup, matchedLabel, matchedHref } = findNavMatch();
  const pageSegment = segments[1];
  const subSegment = parentGroup ? undefined : segments[2];
  const pageLabel =
    matchedLabel ??
    pageSegment
      ?.replace(/[-_]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  const pageHref =
    matchedHref ??
    (module
      ? pageSegment
        ? `/${module.id}/${pageSegment}`
        : `/${module.id}`
      : "/");

  const subLabel = subSegment
    ?.replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const [historyIndex, setHistoryIndex] = React.useState<number>(0);
  const [maxHistoryIndex, setMaxHistoryIndex] = React.useState<number>(0);
  const [mobileModuleDrawerOpen, setMobileModuleDrawerOpen] =
    React.useState(false);
  const [mobileGroupDrawerOpen, setMobileGroupDrawerOpen] =
    React.useState(false);

  React.useEffect(() => {
    setMobileModuleDrawerOpen(false);
    setMobileGroupDrawerOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const idx =
        (window.history.state as { idx?: number } | null)?.idx ?? 0;
      setHistoryIndex(idx);
      setMaxHistoryIndex((prev) => Math.max(prev, idx));
    }
  }, [pathname]);

  const canGoBack = Boolean(subSegment) || historyIndex > 0;
  const canGoForward = maxHistoryIndex > historyIndex;

  const handleBack = () => {
    if (subSegment && matchedHref) {
      navigate(matchedHref);
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    }
  };

  const handleForward = () => {
    if (typeof window !== "undefined") {
      window.history.forward();
    }
  };

  return (
    <div className="flex min-h-12 md:min-h-7 md:h-7 w-full shrink-0 items-center border-b bg-background px-3 pt-[env(safe-area-inset-top)] md:pt-0 text-[13px] md:text-[11px] select-none text-muted-foreground font-sans">
      {onOpenMobileNav && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
          className="mr-2 size-9 md:size-7 md:hidden shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <AppIcon icon={SidebarSimple} size={20} color="inherit" />
        </Button>
      )}
      <div className="hidden sm:flex items-center gap-0.5 mr-2 shrink-0">
        <Button
          variant="ghost"
          size="icon-xs"
          disabled={!canGoBack}
          onClick={handleBack}
          className="size-5 p-0 text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          title={subSegment ? `Back to ${pageLabel}` : "Go back"}
          aria-label="Back"
        >
          <AppIcon icon={ArrowLeft} size="xs" color="inherit" />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          disabled={!canGoForward}
          onClick={handleForward}
          className="size-5 p-0 text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          title="Go forward"
          aria-label="Forward"
        >
          <AppIcon icon={ArrowRight} size="xs" color="inherit" />
        </Button>
      </div>

      <div className="flex flex-1 items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar whitespace-nowrap text-muted-foreground">
        {segments.length === 0 ? (
          <>
            <span className="font-normal text-[13px] md:text-[11px] text-muted-foreground shrink-0">
              Project Baseplate
            </span>
            <AppIcon icon={ChevronRight} size="xs" color="subtle" className="shrink-0" />
            <span className="text-foreground/80 font-normal text-[13px] md:text-[11px] shrink-0">
              Workspace
            </span>
          </>
        ) : (
          <>
            {module &&
            module.nav.filter(
              (e) => e.type !== "separator" && canAccess(user, e.permission),
            ).length > 1 ? (
              <>
                <Drawer
                  open={mobileModuleDrawerOpen}
                  onOpenChange={setMobileModuleDrawerOpen}
                  showSwipeHandle
                >
                  <DrawerTrigger
                    className="inline-flex md:hidden h-8 shrink-0 items-center gap-1 rounded-md px-1.5 font-normal text-[13px] text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer whitespace-nowrap outline-none"
                    title={`${moduleName} navigation`}
                  >
                    <span>{moduleName}</span>
                    <AppIcon icon={CaretDown} size="xs" color="subtle" />
                  </DrawerTrigger>
                  <DrawerContent className="max-h-[75dvh] pb-[calc(1rem+env(safe-area-inset-bottom))]">
                    <DrawerHeader className="border-b border-border/60 pb-3 text-left">
                      <DrawerTitle>{moduleName}</DrawerTitle>
                    </DrawerHeader>
                    <div className="flex flex-col gap-1 overflow-y-auto p-3">
                      {module.nav.map((entry, idx) => {
                        if (entry.type === "separator") {
                          return (
                            <div
                              key={`m-sep-${idx}`}
                              role="separator"
                              className="my-1.5 h-px bg-border/60"
                            />
                          );
                        }
                        if (!canAccess(user, entry.permission)) return null;
                        if (entry.children && entry.children.length > 0) {
                          const visibleChildren = entry.children.filter((c) =>
                            canAccess(user, c.permission),
                          );
                          if (visibleChildren.length === 0) return null;
                          return (
                            <div
                              key={entry.to ?? entry.label}
                              className="space-y-0.5 py-1"
                            >
                              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                {entry.label}
                              </div>
                              {visibleChildren.map((child) => {
                                const href = resolveModulePath(
                                  module.id,
                                  child.to,
                                );
                                const active = pathname === href;
                                return (
                                  <button
                                    key={child.to}
                                    type="button"
                                    onClick={() => {
                                      setMobileModuleDrawerOpen(false);
                                      navigate(href);
                                    }}
                                    className={cn(
                                      "flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer",
                                      active
                                        ? "bg-muted font-medium text-foreground"
                                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                                    )}
                                  >
                                    <span className="truncate">
                                      {child.label}
                                    </span>
                                    {active && (
                                      <AppIcon
                                        icon={Check}
                                        size="sm"
                                        color="default"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        }
                        if (entry.to === undefined) return null;
                        const href = resolveModulePath(module.id, entry.to);
                        const active = pathname === href;
                        return (
                          <button
                            key={entry.to}
                            type="button"
                            onClick={() => {
                              setMobileModuleDrawerOpen(false);
                              navigate(href);
                            }}
                            className={cn(
                              "flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer",
                              active
                                ? "bg-muted font-medium text-foreground"
                                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                            )}
                          >
                            <span className="truncate">{entry.label}</span>
                            {active && (
                              <AppIcon
                                icon={Check}
                                size="sm"
                                color="default"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </DrawerContent>
                </Drawer>

                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="hidden md:inline-flex h-5 shrink-0 items-center gap-1 rounded px-1 font-normal text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer whitespace-nowrap outline-none"
                    title={`${moduleName} navigation`}
                  >
                    <span>{moduleName}</span>
                    <AppIcon icon={CaretDown} size="xs" color="subtle" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="min-w-52 max-h-96 overflow-y-auto"
                  >
                    {module.nav.map((entry, idx) => (
                      <NavDropdownEntry
                        key={
                          entry.type === "separator"
                            ? `sep-${idx}`
                            : (entry.to ?? entry.label)
                        }
                        entry={entry}
                        moduleId={module.id}
                        pathname={pathname}
                        onNavigate={(path) => navigate(path)}
                      />
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => navigate(moduleHref)}
                className="h-8 md:h-5 shrink-0 px-1.5 md:px-1 font-normal text-[13px] md:text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer whitespace-nowrap"
                title={moduleName}
              >
                {moduleName}
              </Button>
            )}

            {parentGroup &&
              module &&
              (() => {
                const visibleChildren = (parentGroup.children ?? []).filter(
                  (c) => canAccess(user, c.permission),
                );
                return (
                  <>
                    <AppIcon icon={ChevronRight} size="xs" color="subtle" className="shrink-0" />
                    {visibleChildren.length > 1 ? (
                      <>
                        <Drawer
                          open={mobileGroupDrawerOpen}
                          onOpenChange={setMobileGroupDrawerOpen}
                          showSwipeHandle
                        >
                          <DrawerTrigger
                            className="inline-flex md:hidden h-8 shrink-0 items-center gap-1 rounded-md px-1.5 font-normal text-[13px] text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer whitespace-nowrap outline-none"
                            title={parentGroup.label}
                          >
                            <span>{parentGroup.label}</span>
                            <AppIcon
                              icon={CaretDown}
                              size="xs"
                              color="subtle"
                            />
                          </DrawerTrigger>
                          <DrawerContent className="max-h-[75dvh] pb-[calc(1rem+env(safe-area-inset-bottom))]">
                            <DrawerHeader className="border-b border-border/60 pb-3 text-left">
                              <DrawerTitle>{parentGroup.label}</DrawerTitle>
                            </DrawerHeader>
                            <div className="flex flex-col gap-1 overflow-y-auto p-3">
                              {visibleChildren.map((child) => {
                                const href = resolveModulePath(
                                  module.id,
                                  child.to,
                                );
                                const active = pathname === href;
                                return (
                                  <button
                                    key={child.to}
                                    type="button"
                                    onClick={() => {
                                      setMobileGroupDrawerOpen(false);
                                      navigate(href);
                                    }}
                                    className={cn(
                                      "flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer",
                                      active
                                        ? "bg-muted font-medium text-foreground"
                                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                                    )}
                                  >
                                    <span className="truncate">
                                      {child.label}
                                    </span>
                                    {active && (
                                      <AppIcon
                                        icon={Check}
                                        size="sm"
                                        color="default"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </DrawerContent>
                        </Drawer>

                        <DropdownMenu>
                          <DropdownMenuTrigger
                            className="hidden md:inline-flex h-5 shrink-0 items-center gap-1 rounded px-1 font-normal text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/50 cursor-pointer whitespace-nowrap outline-none"
                            title={parentGroup.label}
                          >
                            <span>{parentGroup.label}</span>
                            <AppIcon
                              icon={CaretDown}
                              size="xs"
                              color="subtle"
                            />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            className="min-w-48"
                          >
                            {visibleChildren.map((child) => (
                              <NavDropdownChild
                                key={child.to}
                                label={child.label}
                                to={child.to}
                                permission={child.permission}
                                moduleId={module.id}
                                pathname={pathname}
                                onNavigate={(path) => navigate(path)}
                              />
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </>
                    ) : (
                      <span
                        className="shrink-0 px-1.5 md:px-1 font-normal text-[13px] md:text-[11px] text-muted-foreground whitespace-nowrap"
                        title={parentGroup.label}
                      >
                        {parentGroup.label}
                      </span>
                    )}
                  </>
                );
              })()}

            {(pageSegment || matchedLabel) && (
              <>
                <AppIcon icon={ChevronRight} size="xs" color="subtle" className="shrink-0" />
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => navigate(pageHref)}
                  className={cn(
                    "h-8 md:h-5 shrink-0 px-1.5 md:px-1 font-normal text-[13px] md:text-[11px] hover:text-foreground hover:bg-muted/50 cursor-pointer whitespace-nowrap",
                    !subSegment
                      ? "text-foreground font-medium"
                      : "text-muted-foreground",
                  )}
                  title={pageLabel}
                >
                  {pageLabel}
                </Button>
              </>
            )}

            {subSegment && (
              <>
                <AppIcon icon={ChevronRight} size="xs" color="subtle" className="shrink-0" />
                <span
                  className="shrink-0 text-foreground font-medium whitespace-nowrap"
                  title={subLabel}
                >
                  {subLabel}
                </span>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
