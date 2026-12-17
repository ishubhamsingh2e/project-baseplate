import * as React from "react";
import { X as XIcon } from "@phosphor-icons/react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { AppIcon } from "@/components/ui/icon";

function DockedSidePanel({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="docked-side-panel"
      className={cn(
        "flex h-full flex-col bg-background text-xs/relaxed text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function DockedSidePanelHeader({
  className,
  children,
  onClose,
  ...props
}: React.ComponentProps<"div"> & {
  onClose?: () => void;
}) {
  return (
    <div
      data-slot="docked-side-panel-header"
      className={cn(
        "flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
      {onClose && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          className="shrink-0 text-muted-foreground hover:text-foreground"
          aria-label="Close panel"
        >
          <AppIcon icon={XIcon} size="md" color="inherit" />
        </Button>
      )}
    </div>
  );
}

function DockedSidePanelTitle({
  className,
  ...props
}: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="docked-side-panel-title"
      className={cn(
        "font-heading text-sm font-medium text-foreground truncate",
        className,
      )}
      {...props}
    />
  );
}

function DockedSidePanelDescription({
  className,
  ...props
}: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="docked-side-panel-description"
      className={cn("text-xs text-muted-foreground truncate", className)}
      {...props}
    />
  );
}

function DockedSidePanelBody({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="docked-side-panel-body"
      className={cn("min-h-0 flex-1 overflow-auto p-4", className)}
      {...props}
    />
  );
}

function DockedSidePanelFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="docked-side-panel-footer"
      className={cn(
        "mt-auto flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3",
        className,
      )}
      {...props}
    />
  );
}

export {
  DockedSidePanel,
  DockedSidePanelHeader,
  DockedSidePanelTitle,
  DockedSidePanelDescription,
  DockedSidePanelBody,
  DockedSidePanelFooter,
};
