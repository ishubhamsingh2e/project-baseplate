import * as React from "react";
import { Link, useLocation } from "react-router";
import {
  useCan,
  type ModuleDef,
  type ModuleMenuAction,
  type ModuleNavAction,
  type ModuleNavChildItem,
  type ModuleNavItem,
} from "@platform/web-sdk";
import { keyNavEntries } from "./nav-keys";
import {
  AppIcon,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  cn,
} from "@platform/ui";
import {
  ArrowSquareOut,
  DotsThree,
  List as MenuIcon,
  Minus,
  Plus,
} from "@phosphor-icons/react";

function resolveTarget(moduleId: string, to?: string): string {
  if (!to) return `/${moduleId}`;
  return to.startsWith("/") ? `/${moduleId}${to}` : `/${moduleId}/${to}`;
}

function PermittedHeaderMenu({ actions }: { actions: ModuleMenuAction[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Module actions"
        className="flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer outline-none"
      >
        <AppIcon icon={MenuIcon} size="md" color="inherit" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {actions.map((act, idx) => (
          <PermittedMenuAction
            key={act.id}
            action={act}
            showSeparator={Boolean(act.separatorBefore && idx > 0)}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PermittedMenuAction({
  action,
  showSeparator,
}: {
  action: ModuleMenuAction;
  showSeparator: boolean;
}) {
  const allowed = useCan(action.permission);
  if (!allowed) return null;
  return (
    <>
      {showSeparator && <DropdownMenuSeparator />}
      <DropdownMenuItem
        variant={action.destructive ? "destructive" : "default"}
        onClick={action.onClick}
        className="gap-2 text-xs cursor-pointer"
      >
        {action.icon && <span className="shrink-0">{action.icon}</span>}
        <span>{action.label}</span>
      </DropdownMenuItem>
    </>
  );
}

function NavAccessories({
  badge,
  action,
  menu,
  external,
}: {
  badge?: string | number;
  action?: ModuleNavAction;
  menu?: ModuleMenuAction[];
  external?: boolean;
}) {
  if (badge === undefined && !action && (!menu || menu.length === 0) && !external) {
    return null;
  }

  return (
    <div
      className="ml-auto flex shrink-0 items-center gap-1"
      onClick={(e) => e.stopPropagation()}
    >
      {badge !== undefined && (
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-normal leading-none text-muted-foreground">
          {badge}
        </span>
      )}

      {action && (
        <button
          type="button"
          title={action.label}
          aria-label={action.label}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            action.onClick();
          }}
          className="flex size-5 items-center justify-center rounded text-muted-foreground/80 hover:bg-background hover:text-foreground cursor-pointer"
        >
          {action.icon ?? <AppIcon icon={Plus} size="xs" color="inherit" />}
        </button>
      )}

      {menu && menu.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Item actions"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="flex size-5 items-center justify-center rounded text-muted-foreground/80 hover:bg-background hover:text-foreground cursor-pointer outline-none"
          >
            <AppIcon icon={DotsThree} size="sm" weight="bold" color="inherit" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-40">
            {menu.map((act, idx) => (
              <PermittedMenuAction
                key={act.id}
                action={act}
                showSeparator={Boolean(act.separatorBefore && idx > 0)}
              />
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {external && <AppIcon icon={ArrowSquareOut} size="sm" color="subtle" />}
    </div>
  );
}

function NavChildRow({
  moduleId,
  item,
}: {
  moduleId: string;
  item: ModuleNavChildItem;
}) {
  const allowed = useCan(item.permission);
  const location = useLocation();
  if (!allowed) return null;

  const target = resolveTarget(moduleId, item.to);
  const isActive = location.pathname === target;

  return (
    <Link
      to={target}
      className={cn(
        "group flex h-7 items-center rounded-md pl-8 pr-2 text-xs font-normal transition-colors",
        isActive
          ? "bg-muted text-foreground"
          : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
      )}
    >
      <span className="truncate">{item.label}</span>
      <NavAccessories
        badge={item.badge}
        action={item.action}
        menu={item.menu}
        external={item.external}
      />
    </Link>
  );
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

function CollapsibleNavRow({
  moduleId,
  item,
}: {
  moduleId: string;
  item: ModuleNavItem;
}) {
  const allowed = useCan(item.permission);
  const location = useLocation();
  const children = item.children ?? [];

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
  const open =
    openState.path === location.pathname
      ? openState.open
      : Boolean(item.defaultOpen ?? hasActiveChild);
  const setOpen = React.useCallback(
    (next: boolean) => {
      setOpenState({ path: location.pathname, open: next });
    },
    [location.pathname],
  );

  if (!allowed) return null;

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="space-y-0.5">
      <CollapsibleTrigger
        className={cn(
          "flex h-7.5 w-full items-center gap-2 rounded-md px-2 text-xs font-normal cursor-pointer transition-colors outline-none",
          hasActiveChild
            ? "text-foreground"
            : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
        )}
      >
        {item.icon && (
          <span
            className={cn(
              "flex size-4 shrink-0 items-center justify-center",
              hasActiveChild
                ? "text-primary-foreground dark:text-primary"
                : "text-current",
            )}
          >
            {renderNavIcon(item.icon, hasActiveChild)}
          </span>
        )}
        <span className="truncate text-left">{item.label}</span>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {item.badge !== undefined && (
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-normal leading-none text-muted-foreground">
              {item.badge}
            </span>
          )}
          {open ? (
            <AppIcon icon={Minus} size="xs" color="muted" />
          ) : (
            <AppIcon icon={Plus} size="xs" color="muted" />
          )}
        </div>
      </CollapsibleTrigger>

      <CollapsibleContent className="space-y-0.5">
        {children.map((child) => (
          <NavChildRow key={child.to} moduleId={moduleId} item={child} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

function PrimaryNavRow({
  moduleId,
  item,
}: {
  moduleId: string;
  item: ModuleNavItem;
}) {
  const allowed = useCan(item.permission);
  const location = useLocation();
  if (!allowed) return null;

  const target = resolveTarget(moduleId, item.to);
  const isActive = location.pathname === target;

  return (
    <Link
      to={target}
      className={cn(
        "group flex h-7.5 items-center gap-2 rounded-md px-2 text-xs font-normal transition-colors",
        isActive
          ? "bg-muted text-foreground"
          : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
      )}
    >
      {item.icon && (
        <span
          className={cn(
            "flex size-4 shrink-0 items-center justify-center",
            isActive
              ? "text-primary-foreground dark:text-primary"
              : "text-current",
          )}
        >
          {renderNavIcon(item.icon, isActive)}
        </span>
      )}
      <span className="truncate">{item.label}</span>
      <NavAccessories
        badge={item.badge}
        action={item.action}
        menu={item.menu}
        external={item.external}
      />
    </Link>
  );
}

export function ModuleSidebar({
  module,
  isCollapsed,
}: {
  module: ModuleDef;
  isCollapsed: boolean;
}) {
  const headerActions = module.headerActions ?? [];
  const keyedNav = React.useMemo(() => keyNavEntries(module.nav), [module.nav]);

  return (
    <div
      inert={isCollapsed || undefined}
      aria-hidden={isCollapsed}
      className={cn(
        "relative z-10 h-full shrink-0 overflow-hidden rounded-lg bg-card transition-[width,margin,padding,opacity,border-color] duration-160 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width,opacity] motion-reduce:transition-none",
        isCollapsed
          ? "w-0 ml-0 pl-0 opacity-0 border-0 pointer-events-none"
          : "w-73 -ml-15 pl-15 opacity-100 border shadow-2xs",
      )}
    >
      <div
        className={cn(
          "flex h-full w-58 min-w-58 flex-col transition-transform duration-160 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none",
          isCollapsed ? "-translate-x-4" : "translate-x-0",
        )}
      >
        <div key={module.id} className="flex h-full flex-col animate-page-enter">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-border/40 px-3">
            <h2 className="text-[13px] font-medium font-heading tracking-tight text-foreground truncate">
              {module.name ?? module.id}
            </h2>
            {headerActions.length > 0 && (
              <PermittedHeaderMenu actions={headerActions} />
            )}
          </div>

          <nav className="flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-0.5">
            {keyedNav.map(({ entry, key, hasPrevious }) => {
              if (entry.type === "separator") {
                return (
                  <hr key={key} className="my-1.5 border-0 h-px bg-border/60" />
                );
              }

              const hasChildren = Boolean(
                entry.children && entry.children.length > 0,
              );
              return (
                <React.Fragment key={key}>
                  {entry.separatorBefore && hasPrevious && (
                    <hr className="my-1.5 border-0 h-px bg-border/60" />
                  )}
                  {hasChildren ? (
                    <CollapsibleNavRow moduleId={module.id} item={entry} />
                  ) : (
                    <PrimaryNavRow moduleId={module.id} item={entry} />
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>
      </div>
    </div>
  );
}
