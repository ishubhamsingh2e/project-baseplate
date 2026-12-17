import * as React from "react";
import {
  User,
  Gear as Settings,
  Moon,
  Sun,
  SignOut as LogOut,
  Shield,
  Check,
  Buildings as Building2,
  Keyboard,
} from "@phosphor-icons/react";
import {
  AppIcon,
  Button,
  Drawer,
  DrawerContent,
  KbdShortcut,
} from "@platform/ui";
import { themeConfig } from "@theme-config";

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = React.useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 768px)").matches
      : true,
  );
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isDesktop;
}

interface UserMenuPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  onToggleTheme?: () => void;
  onOpenSettings?: () => void;
  onOpenShortcuts?: () => void;
  onSignOut?: () => void;
  isDark?: boolean;
  userEmail?: string;
  userRole?: string;
}

export function UserMenuPopover({
  isOpen,
  onClose,
  onToggleTheme,
  onOpenSettings,
  onOpenShortcuts,
  onSignOut,
  isDark,
  userEmail = "admin@baseplate.local",
  userRole = "Admin",
}: UserMenuPopoverProps) {
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const onCloseRef = React.useRef(onClose);
  const isDesktop = useIsDesktop();

  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('[data-user-menu-trigger="true"]')) {
        return;
      }
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        onCloseRef.current();
      }
    }
    if (isOpen && isDesktop) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen, isDesktop]);

  const displayName = userEmail.split("@")[0] || "Workspace Admin";
  const initials = displayName.slice(0, 2).toUpperCase();

  const menuContent = (
    <>
      <div className="flex items-center gap-3 border-b border-border/70 p-2.5">
        <div className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
          {initials}
          <span className="absolute bottom-0 right-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-popover" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm md:text-xs font-semibold text-foreground">
              {displayName}
            </p>
            <span className="inline-flex items-center rounded bg-primary/15 px-1.5 py-0.5 text-[10px] md:text-[9px] font-medium text-foreground">
              {userRole}
            </span>
          </div>
          <p className="truncate text-xs md:text-[11px] text-foreground/70 md:text-muted-foreground">
            {userEmail}
          </p>
        </div>
      </div>

      <div className="p-1">
        <div className="px-2 py-1 text-[11px] md:text-[10px] font-semibold tracking-wider text-foreground/60 md:text-muted-foreground uppercase">
          Workspace
        </div>
        <div className="flex items-center justify-between rounded-lg px-2 py-2 md:py-1.5 text-sm md:text-xs font-medium text-foreground hover:bg-muted/60">
          <div className="flex items-center gap-2 truncate">
            <AppIcon icon={Building2} size="sm" color="muted" />
            <span className="truncate">{themeConfig.appName}</span>
          </div>
          <AppIcon icon={Check} size="sm" color="default" />
        </div>
      </div>

      <div className="my-1 border-t border-border/60" />

      <div className="space-y-0.5 p-1 text-sm md:text-xs">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => (onOpenSettings ? onOpenSettings() : onClose())}
          className="w-full justify-start gap-2.5 font-normal text-foreground/90 md:text-muted-foreground hover:text-foreground h-10 md:h-8 text-sm md:text-xs"
        >
          <AppIcon icon={User} size="sm" color="inherit" />
          <span>Profile & Account</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => (onOpenSettings ? onOpenSettings() : onClose())}
          className="w-full justify-start gap-2.5 font-normal text-foreground/90 md:text-muted-foreground hover:text-foreground h-10 md:h-8 text-sm md:text-xs"
        >
          <AppIcon icon={Settings} size="sm" color="inherit" />
          <span>Workspace Preferences</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => onToggleTheme?.()}
          className="w-full justify-between gap-2.5 font-normal text-foreground/90 md:text-muted-foreground hover:text-foreground h-10 md:h-8 text-sm md:text-xs"
        >
          <div className="flex items-center gap-2.5">
            <AppIcon icon={isDark ? Sun : Moon} size="sm" color="inherit" />
            <span>Theme: {isDark ? "Dark" : "Light"}</span>
          </div>
          <span className="text-xs md:text-[10px] text-foreground/65 md:text-muted-foreground font-mono">
            Toggle
          </span>
        </Button>

        {onOpenShortcuts && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onClose();
              onOpenShortcuts();
            }}
            className="w-full justify-between gap-2.5 font-normal text-foreground/90 md:text-muted-foreground hover:text-foreground h-10 md:h-8 text-sm md:text-xs"
          >
            <div className="flex items-center gap-2.5">
              <AppIcon icon={Keyboard} size="sm" color="inherit" />
              <span>Keyboard Shortcuts</span>
            </div>
            <KbdShortcut combo="mod+/" size="xs" />
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="w-full justify-start gap-2.5 font-normal text-foreground/90 md:text-muted-foreground hover:text-foreground h-10 md:h-8 text-sm md:text-xs"
        >
          <AppIcon icon={Shield} size="sm" color="inherit" />
          <span>Security & Sessions</span>
        </Button>
      </div>

      <div className="my-1 border-t border-border/60" />

      <div className="p-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onClose();
            onSignOut?.();
          }}
          className="w-full justify-start gap-2.5 font-medium md:font-normal text-sm md:text-xs text-destructive hover:bg-destructive/10 h-10 md:h-8"
        >
          <AppIcon icon={LogOut} size="sm" color="danger" />
          <span>Sign Out</span>
        </Button>
      </div>
    </>
  );

  if (!isDesktop) {
    return (
      <Drawer
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        showSwipeHandle
      >
        <DrawerContent className="max-h-[85dvh] pb-[calc(1rem+env(safe-area-inset-bottom))] font-sans">
          <div className="overflow-y-auto p-2">{menuContent}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  if (!isOpen) return null;

  return (
    <div
      ref={popoverRef}
      className="fixed bottom-4 left-18 z-50 w-72 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl font-sans"
    >
      {menuContent}
    </div>
  );
}
