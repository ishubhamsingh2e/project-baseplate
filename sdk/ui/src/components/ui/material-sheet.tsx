import * as React from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { X as XIcon } from "@phosphor-icons/react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";
import { AppIcon } from "@/components/ui/icon";

export interface MaterialSheetProps extends SheetPrimitive.Root.Props {
  /**
   * Whether clicking outside the sheet closes it.
   * Set to `false` to require an explicit close action or Escape key.
   * @default true
   */
  closeOnOutsideClick?: boolean;
}

/**
 * Floating Material Design 3 sheet built on Base UI Dialog.
 * Supports background blur, rounded corners, `m-2` viewport margin,
 * 2/5 default width, Material 3 surface/scrim tokens, and optional outside-click lock.
 */
function MaterialSheet({
  closeOnOutsideClick = true,
  disablePointerDismissal,
  ...props
}: MaterialSheetProps) {
  return (
    <SheetPrimitive.Root
      data-slot="material-sheet"
      disablePointerDismissal={disablePointerDismissal ?? !closeOnOutsideClick}
      {...props}
    />
  );
}

function MaterialSheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return (
    <SheetPrimitive.Trigger data-slot="material-sheet-trigger" {...props} />
  );
}

function MaterialSheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="material-sheet-close" {...props} />;
}

function MaterialSheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="material-sheet-portal" {...props} />;
}

function MaterialSheetOverlay({
  className,
  ...props
}: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="material-sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-transparent transition-opacity duration-[var(--motion-duration-short4)] ease-[var(--motion-easing-standard)] data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

function MaterialSheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
}) {
  return (
    <MaterialSheetPortal>
      <MaterialSheetOverlay />
      <SheetPrimitive.Popup
        data-slot="material-sheet-content"
        data-side={side}
        className={cn(
          "fixed z-50 m-2 flex flex-col overflow-hidden rounded-lg border border-border bg-popover bg-clip-padding text-xs/relaxed text-popover-foreground shadow-lg will-change-[translate,opacity] transition-[translate,transform,opacity] duration-[var(--motion-duration-medium3)] ease-[var(--motion-easing-emphasized-decelerate)] data-ending-style:duration-[var(--motion-duration-medium1)] data-ending-style:ease-[var(--motion-easing-emphasized-accelerate)] motion-reduce:transition-none",
          "data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-[calc(100%-1rem)] data-[side=right]:w-[calc(100%-1rem)] data-[side=right]:sm:w-2/5 data-[side=right]:data-ending-style:translate-x-full data-[side=right]:data-starting-style:translate-x-full",
          "data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-[calc(100%-1rem)] data-[side=left]:w-[calc(100%-1rem)] data-[side=left]:sm:w-2/5 data-[side=left]:data-ending-style:-translate-x-full data-[side=left]:data-starting-style:-translate-x-full",
          "data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:w-[calc(100%-1rem)] data-[side=top]:data-ending-style:-translate-y-full data-[side=top]:data-starting-style:-translate-y-full",
          "data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:w-[calc(100%-1rem)] data-[side=bottom]:data-ending-style:translate-y-full data-[side=bottom]:data-starting-style:translate-y-full",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="material-sheet-close"
            render={
              <Button
                type="button"
                variant="ghost"
                className="absolute top-3.5 right-3.5 z-10 text-muted-foreground hover:text-foreground"
                size="icon-sm"
                aria-label="Close"
              />
            }
          >
            <AppIcon icon={XIcon} size="md" color="inherit" />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </MaterialSheetPortal>
  );
}

function MaterialSheetHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="material-sheet-header"
      className={cn(
        "flex shrink-0 flex-col gap-1 border-b border-border px-5 py-4 pr-12",
        className,
      )}
      {...props}
    />
  );
}

function MaterialSheetFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="material-sheet-footer"
      className={cn(
        "mt-auto flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3",
        className,
      )}
      {...props}
    />
  );
}

function MaterialSheetTitle({
  className,
  ...props
}: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="material-sheet-title"
      className={cn(
        "font-heading text-sm font-medium text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function MaterialSheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="material-sheet-description"
      className={cn("text-xs/relaxed text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  MaterialSheet,
  MaterialSheetTrigger,
  MaterialSheetClose,
  MaterialSheetContent,
  MaterialSheetHeader,
  MaterialSheetFooter,
  MaterialSheetTitle,
  MaterialSheetDescription,
};
