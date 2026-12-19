import * as React from "react";
import {
  User,
  Moon,
  Sun,
  SignOut as LogOut,
  Check,
  Keyboard,
  CaretRight,
} from "@phosphor-icons/react";
import {
  AppIcon,
  Button,
  Drawer,
  DrawerContent,
  KbdShortcut,
  cn,
  toast,
} from "@platform/ui";
import type { UserPresenceStatus } from "@platform/web-sdk";
import {
  USER_PRESENCE_OPTIONS,
  getPresenceOption,
  updateUserProfile,
} from "../lib/user-presence";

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
  onStatusUpdated?: () => Promise<void> | void;
  isDark?: boolean;
  userEmail: string;
  userDisplayName?: string;
  userAvatarUrl?: string;
  userStatus?: UserPresenceStatus;
  userRole: string;
}

function UserMenuHeader({
  resolvedName,
  initials,
  userEmail,
  userAvatarUrl,
  userRole,
  currentPresence,
}: {
  resolvedName: string;
  initials: string;
  userEmail: string;
  userAvatarUrl?: string;
  userRole: string;
  currentPresence: ReturnType<typeof getPresenceOption>;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-border/70 p-2.5">
      <div className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
        {userAvatarUrl ? (
          <img
            src={userAvatarUrl}
            alt={resolvedName}
            className="size-10 rounded-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
        <span
          className={cn(
            "absolute bottom-0 right-0 size-2.5 rounded-full ring-2 ring-popover",
            currentPresence.dotClass,
          )}
          title={currentPresence.label}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm md:text-xs font-semibold text-foreground">
            {resolvedName}
          </p>
          <span className="inline-flex items-center rounded bg-primary/15 px-1.5 py-0.5 text-[10px] md:text-[9px] font-medium text-foreground capitalize">
            {userRole}
          </span>
        </div>
        <p className="truncate text-xs md:text-[11px] text-foreground/70 md:text-muted-foreground">
          {userEmail}
        </p>
      </div>
    </div>
  );
}

function UserStatusSubmenu({
  isDesktop,
  open,
  setOpen,
  currentPresence,
  updatingStatus,
  onSelectStatus,
}: {
  isDesktop: boolean;
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  currentPresence: ReturnType<typeof getPresenceOption>;
  updatingStatus: boolean;
  onSelectStatus: (status: UserPresenceStatus) => void;
}) {
  const optionsList = USER_PRESENCE_OPTIONS.map((opt) => {
    const active = opt.value === currentPresence.value;
    return (
      <Button
        key={opt.value}
        type="button"
        variant="ghost"
        size="sm"
        disabled={updatingStatus}
        onClick={() => onSelectStatus(opt.value)}
        className={cn(
          "w-full justify-between gap-2 font-normal h-9 md:h-8 text-sm md:text-xs",
          active
            ? "bg-muted/70 font-medium text-foreground"
            : "text-foreground/90 md:text-muted-foreground hover:text-foreground",
        )}
      >
        <span className="flex items-center gap-2">
          <span className={cn("size-2 rounded-full", opt.dotClass)} />
          <span>{opt.label}</span>
        </span>
        {active && <AppIcon icon={Check} size="xs" color="default" />}
      </Button>
    );
  });

  return (
    <div
      className="relative"
      onMouseEnter={() => {
        if (isDesktop) setOpen(true);
      }}
      onMouseLeave={() => {
        if (isDesktop) setOpen(false);
      }}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full justify-between gap-2.5 font-normal text-foreground/90 md:text-muted-foreground hover:text-foreground h-10 md:h-8 text-sm md:text-xs"
      >
        <span className="flex items-center gap-2.5">
          <span
            className={cn("size-2.5 rounded-full", currentPresence.dotClass)}
          />
          <span>Status: {currentPresence.label}</span>
        </span>
        <AppIcon
          icon={CaretRight}
          size="xs"
          color="muted"
          className={cn("transition-transform", !isDesktop && open && "rotate-90")}
        />
      </Button>

      {open && isDesktop && (
        <div className="absolute left-full top-0 z-50 pl-1.5">
          <div className="w-48 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-2xl">
            {optionsList}
          </div>
        </div>
      )}

      {open && !isDesktop && (
        <div className="mt-0.5 space-y-0.5 rounded-lg border border-border/60 bg-muted/30 p-1">
          {optionsList}
        </div>
      )}
    </div>
  );
}

export function UserMenuPopover({
  isOpen,
  onClose,
  onToggleTheme,
  onOpenSettings,
  onOpenShortcuts,
  onSignOut,
  onStatusUpdated,
  isDark,
  userEmail,
  userDisplayName,
  userAvatarUrl,
  userStatus = "online",
  userRole,
}: UserMenuPopoverProps) {
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const onCloseRef = React.useRef(onClose);
  const isDesktop = useIsDesktop();
  const [updatingStatus, setUpdatingStatus] = React.useState(false);
  const [statusSubOpen, setStatusSubOpen] = React.useState(false);

  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const effectiveStatusSubOpen = isOpen && statusSubOpen;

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

  const resolvedName =
    userDisplayName?.trim() || userEmail.split("@")[0] || "Account";
  const initials = resolvedName.slice(0, 2).toUpperCase();
  const currentPresence = getPresenceOption(userStatus);

  const handleSelectStatus = async (nextStatus: UserPresenceStatus) => {
    if (updatingStatus) return;
    if (nextStatus === userStatus) {
      setStatusSubOpen(false);
      return;
    }
    setUpdatingStatus(true);
    try {
      await updateUserProfile({ presenceStatus: nextStatus });
      await onStatusUpdated?.();
      setStatusSubOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update status",
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const menuContent = (
    <>
      <UserMenuHeader
        resolvedName={resolvedName}
        initials={initials}
        userEmail={userEmail}
        userAvatarUrl={userAvatarUrl}
        userRole={userRole}
        currentPresence={currentPresence}
      />

      <div className="space-y-0.5 p-1 text-sm md:text-xs">
        <UserStatusSubmenu
          isDesktop={isDesktop}
          open={effectiveStatusSubOpen}
          setOpen={setStatusSubOpen}
          currentPresence={currentPresence}
          updatingStatus={updatingStatus}
          onSelectStatus={(nextStatus) => void handleSelectStatus(nextStatus)}
        />

        {onOpenSettings && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onOpenSettings}
            className="w-full justify-start gap-2.5 font-normal text-foreground/90 md:text-muted-foreground hover:text-foreground h-10 md:h-8 text-sm md:text-xs"
          >
            <AppIcon icon={User} size="sm" color="inherit" />
            <span>Profile & Personal Settings</span>
          </Button>
        )}

        {onToggleTheme && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onToggleTheme}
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
        )}

        {onOpenShortcuts && (
          <Button
            type="button"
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
      </div>

      <div className="my-1 border-t border-border/60" />

      <div className="p-1">
        <Button
          type="button"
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
