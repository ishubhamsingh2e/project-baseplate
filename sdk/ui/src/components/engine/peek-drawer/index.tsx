import * as React from "react";
import {
  Drawer,
  DrawerContent,
} from "@/components/ui/drawer";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useShortcut, useShortcutScope } from "@/hooks/use-shortcut";
import { ArrowSquareOut as ExternalLink, X } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface PeekDrawerProps {
  /**
   * Controlled open state
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;

  /**
   * Title & Entity identity
   */
  title: string;
  entityId?: string;
  description?: string;
  statusBadge?: {
    label: string;
    variant?: "default" | "secondary" | "outline" | "destructive";
    className?: string;
  };

  /**
   * Full record navigation callback
   */
  onOpenFullRecord?: () => void;
  openFullRecordLabel?: string;

  /**
   * Main peek preview content
   */
  children: React.ReactNode;

  /**
   * Optional footer actions
   */
  footer?: React.ReactNode;

  /**
   * Drawer width size
   */
  size?: "md" | "lg" | "xl" | "2xl";

  className?: string;
}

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

export function PeekDrawer({
  open,
  onOpenChange,
  title,
  entityId,
  description,
  statusBadge,
  onOpenFullRecord,
  openFullRecordLabel = "Open Full Tab",
  children,
  footer,
  size = "lg",
  className,
}: PeekDrawerProps) {
  const isDesktop = useIsDesktop();
  useShortcutScope("peek-drawer", {
    active: open,
    priority: 100,
    exclusive: true,
    description: "Inspecting record inside Peek Drawer",
  });

  useShortcut({
    id: "peek-drawer.close",
    combo: "escape",
    label: "Close Peek Drawer",
    category: "Navigation",
    scope: "peek-drawer",
    enableOnFormTags: true,
    enabled: open,
    source: "PeekDrawer",
    handler: () => onOpenChange(false),
  });

  const sizeClass = {
    md: "sm:max-w-md w-full",
    lg: "sm:max-w-xl w-full",
    xl: "sm:max-w-2xl w-full",
    "2xl": "sm:max-w-3xl w-full",
  }[size];

  const headerToolbar = (
    <div className="p-4 border-b border-border bg-muted/20 shrink-0 text-left">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {entityId && (
            <span className="font-mono text-xs font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20 shrink-0">
              {entityId}
            </span>
          )}
          {statusBadge && (
            <Badge
              variant={statusBadge.variant || "secondary"}
              className={cn(
                "text-[10px] uppercase font-mono px-1.5 py-0.2 shrink-0",
                statusBadge.className,
              )}
            >
              {statusBadge.label}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenFullRecord && (
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenFullRecord}
              className="h-7 px-2.5 text-xs font-medium gap-1 text-primary hover:bg-primary/10 hover:text-primary"
            >
              <span>{openFullRecordLabel}</span>
              <ExternalLink className="size-3" />
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => onOpenChange(false)}
            className="size-7 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close drawer"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="mt-2">
        <h2 className="text-base font-bold tracking-tight text-foreground overflow-x-auto no-scrollbar whitespace-nowrap">
          {title}
        </h2>
        {description && (
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
    </div>
  );

  const peekBody = (
    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
      {children}
    </div>
  );

  if (!isDesktop) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
        <DrawerContent
          className={cn(
            "flex h-[88dvh] max-h-[88dvh] flex-col p-0 gap-0 bg-card pb-[env(safe-area-inset-bottom)]",
            className,
          )}
        >
          {headerToolbar}
          {peekBody}
          {footer && (
            <div className="p-4 border-t border-border bg-muted/10 shrink-0 flex flex-row items-center justify-end gap-2">
              {footer}
            </div>
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className={cn(
          "flex h-full flex-col p-0 gap-0 border-l border-border bg-card shadow-2xl",
          sizeClass,
          className,
        )}
      >
        {/* 1. Header Toolbar */}
        <SheetHeader className="p-0">{headerToolbar}</SheetHeader>
        <SheetTitle className="sr-only">{title}</SheetTitle>
        {description && (
          <SheetDescription className="sr-only">{description}</SheetDescription>
        )}

        {/* 2. Scrollable Peek Content */}
        {peekBody}

        {/* 3. Optional Footer Actions */}
        {footer && (
          <SheetFooter className="p-4 border-t border-border bg-muted/10 shrink-0 mt-0 flex flex-row items-center justify-end gap-2">
            {footer}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
