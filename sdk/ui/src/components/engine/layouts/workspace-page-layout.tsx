import * as React from "react";
import { createPortal } from "react-dom";
import {
  StickyActionBar,
  type StickyActionBarAction,
  type StickyActionBarProps,
} from "@/components/engine/action-bar";
import { cn } from "@/lib/utils";
import { WorkspaceSidePanelSlotContext } from "./workspace-side-panel-context";

export type WorkspaceSplitRatio = "5-7" | "6-6" | "7-5" | "8-4";

export interface WorkspacePageLayoutProps {
  /** Page title rendered in the pinned StickyActionBar. */
  title: React.ReactNode;
  /** Optional subtitle rendered under the title in StickyActionBar. */
  subtitle?: React.ReactNode;
  /** Optional status badge in StickyActionBar. */
  statusBadge?: StickyActionBarProps["statusBadge"];
  /** Optional primary action in StickyActionBar. */
  primaryAction?: StickyActionBarAction;
  /** Optional secondary actions in StickyActionBar. */
  secondaryActions?: StickyActionBarAction[];
  /** Custom right-side controls in StickyActionBar (e.g. Sheet triggers, mode toggles). */
  headerActions?: React.ReactNode;
  /** Optional full-width toolbar strip directly beneath StickyActionBar. */
  toolbar?: React.ReactNode;
  /** Left column content when using a two-column split layout. */
  left?: React.ReactNode;
  /** Sticky right column content when using a two-column split layout. */
  right?: React.ReactNode;
  /** Column ratio on `lg` screens when `left` and `right` are provided. Defaults to `"6-6"`. */
  splitRatio?: WorkspaceSplitRatio;
  /** Single-column content when `left`/`right` are not used. */
  children?: React.ReactNode;
  /** Max width constraint for the inner work area. Defaults to `"full"`. */
  maxWidth?: "full" | "7xl" | "6xl" | "5xl";
  /** Header presentation style. `"bar"` renders the pinned StickyActionBar; `"editorial"` renders a borderless page header with right-aligned action buttons. */
  headerVariant?: "bar" | "editorial";
  /** Optional docked right-hand inspector column that shrinks the main body when open. */
  sidePanel?: React.ReactNode;
  /** Controls whether the docked `sidePanel` column is expanded. */
  sidePanelOpen?: boolean;
  /** Width utility classes applied to the docked `sidePanel` column. Defaults to `"w-[26rem] xl:w-[30rem]"`. */
  sidePanelWidthClass?: string;
  className?: string;
  contentClassName?: string;
}

const SPLIT_GRID_CLASSES: Record<
  WorkspaceSplitRatio,
  { left: string; right: string }
> = {
  "5-7": { left: "lg:col-span-5", right: "lg:col-span-7" },
  "6-6": { left: "lg:col-span-6", right: "lg:col-span-6" },
  "7-5": { left: "lg:col-span-7", right: "lg:col-span-5" },
  "8-4": { left: "lg:col-span-8", right: "lg:col-span-4" },
};

const MAX_WIDTH_CLASSES: Record<
  NonNullable<WorkspacePageLayoutProps["maxWidth"]>,
  string
> = {
  full: "max-w-none",
  "7xl": "max-w-7xl",
  "6xl": "max-w-6xl",
  "5xl": "max-w-5xl",
};

function WorkspaceBodyContent({
  left,
  right,
  splitRatio,
  children,
  asideStickyClass,
}: {
  left?: React.ReactNode;
  right?: React.ReactNode;
  splitRatio: WorkspaceSplitRatio;
  children?: React.ReactNode;
  asideStickyClass: string;
}) {
  const split = SPLIT_GRID_CLASSES[splitRatio];
  if (left === undefined && right === undefined) {
    return <>{children}</>;
  }
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      <div className={cn("min-w-0 space-y-4", split.left)}>{left}</div>
      <aside className={cn("min-w-0 space-y-4", asideStickyClass, split.right)}>
        {right}
      </aside>
    </div>
  );
}

function WorkspaceSidePanelRenderer({
  sidePanel,
  sidePanelOpen,
  sidePanelWidthClass,
  slotHostEl,
  useExternalSlot,
}: {
  sidePanel: React.ReactNode;
  sidePanelOpen: boolean;
  sidePanelWidthClass: string;
  slotHostEl: HTMLElement | null | undefined;
  useExternalSlot: boolean;
}) {
  if (sidePanel === undefined) return null;
  if (useExternalSlot) {
    return slotHostEl ? createPortal(sidePanel, slotHostEl) : null;
  }
  return (
    <aside
      aria-hidden={!sidePanelOpen}
      className={cn(
        "shrink-0 overflow-hidden bg-background will-change-[width,opacity] lg:transition-[width,opacity] lg:duration-(--motion-duration-medium3) lg:ease-(--motion-easing-emphasized-decelerate) motion-reduce:transition-none",
        sidePanelOpen
          ? cn(
              "fixed inset-0 z-40 h-dvh max-sm:w-full! pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:inset-y-0 sm:right-0 sm:left-auto sm:border-l sm:shadow-2xl lg:static lg:inset-auto lg:z-auto lg:h-full lg:pt-0 lg:pb-0 lg:border-l lg:border-border lg:shadow-none lg:opacity-100",
              sidePanelWidthClass,
            )
          : "hidden lg:block lg:w-0 lg:border-l-0 lg:opacity-0 lg:pointer-events-none lg:duration-(--motion-duration-medium1) lg:ease-(--motion-easing-emphasized-accelerate)",
      )}
    >
      <div className={cn("h-full max-sm:w-full!", sidePanelWidthClass)}>
        {sidePanel}
      </div>
    </aside>
  );
}

/**
 * Reusable Settings-style workspace layout with a pinned `StickyActionBar`,
 * optional sub-toolbar strip, and a `bg-muted/40` scrollable content canvas
 * supporting both single-column and sticky two-column splits.
 */
export function WorkspacePageLayout({
  title,
  subtitle,
  statusBadge,
  primaryAction,
  secondaryActions,
  headerActions,
  toolbar,
  left,
  right,
  splitRatio = "6-6",
  children,
  maxWidth = "full",
  headerVariant = "editorial",
  sidePanel,
  sidePanelOpen = false,
  sidePanelWidthClass = "w-[26rem] xl:w-[30rem]",
  className,
  contentClassName,
}: WorkspacePageLayoutProps) {
  const sidePanelSlot = React.useContext(WorkspaceSidePanelSlotContext);
  const useExternalSlot = Boolean(sidePanelSlot);
  const isFirstSidePanelSyncRef = React.useRef(true);

  React.useEffect(() => {
    if (!sidePanelSlot) return;
    const animate = !isFirstSidePanelSyncRef.current;
    isFirstSidePanelSyncRef.current = false;
    sidePanelSlot.setWidthClass(sidePanelWidthClass);
    sidePanelSlot.setOpen(Boolean(sidePanel !== undefined && sidePanelOpen), {
      animate,
    });
  }, [sidePanelSlot, sidePanel, sidePanelOpen, sidePanelWidthClass]);

  React.useEffect(() => {
    if (!sidePanelSlot) return;
    return () => {
      isFirstSidePanelSyncRef.current = true;
      sidePanelSlot.setOpen(false, { animate: false });
    };
  }, [sidePanelSlot]);

  if (headerVariant === "editorial") {
    return (
      <div
        data-slot="workspace-page-layout"
        className={cn(
          "flex h-full flex-1 flex-row overflow-hidden bg-background font-sans",
          className,
        )}
      >
        <div className="min-w-0 flex-1 overflow-y-auto">
          <div
            className={cn(
              "mx-auto w-full p-3 sm:p-4",
              MAX_WIDTH_CLASSES[maxWidth],
              contentClassName,
            )}
          >
            <StickyActionBar
              title={title}
              subtitle={subtitle}
              statusBadge={statusBadge}
              primaryAction={primaryAction}
              secondaryActions={secondaryActions}
              rightContent={headerActions}
              className="static z-auto p-0!"
            />

            {toolbar && <div className="mt-4">{toolbar}</div>}

            <div className={toolbar ? "mt-4" : "mt-6"}>
              <WorkspaceBodyContent
                left={left}
                right={right}
                splitRatio={splitRatio}
                asideStickyClass="lg:sticky lg:top-4"
              >
                {children}
              </WorkspaceBodyContent>
            </div>
          </div>
        </div>

        <WorkspaceSidePanelRenderer
          sidePanel={sidePanel}
          sidePanelOpen={sidePanelOpen}
          sidePanelWidthClass={sidePanelWidthClass}
          slotHostEl={sidePanelSlot?.hostEl}
          useExternalSlot={useExternalSlot}
        />
      </div>
    );
  }

  return (
    <div
      data-slot="workspace-page-layout"
      className={cn(
        "flex h-full flex-1 flex-col overflow-hidden bg-background font-sans",
        className,
      )}
    >
      <div className="shrink-0">
        <StickyActionBar
          title={title}
          subtitle={subtitle}
          statusBadge={statusBadge}
          primaryAction={primaryAction}
          secondaryActions={secondaryActions}
          rightContent={headerActions}
        />
      </div>

      {toolbar && (
        <div className="shrink-0 border-b border-border bg-card px-4 py-2.5">
          {toolbar}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto bg-muted/40">
        <div
          className={cn(
            "mx-auto p-3 sm:p-4",
            MAX_WIDTH_CLASSES[maxWidth],
            contentClassName,
          )}
        >
          <WorkspaceBodyContent
            left={left}
            right={right}
            splitRatio={splitRatio}
            asideStickyClass="self-start lg:sticky lg:top-4"
          >
            {children}
          </WorkspaceBodyContent>
        </div>
      </div>
    </div>
  );
}
