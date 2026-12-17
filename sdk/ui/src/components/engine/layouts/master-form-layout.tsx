import * as React from "react";
import { cn } from "@/lib/utils";

export interface MasterFormLayoutProps {
  /**
   * Pinned / Sticky top header (typically <StickyActionBar />)
   */
  header?: React.ReactNode;

  /**
   * Optional horizontal sub-navigation tabs (e.g. Overview, Lines, Audit Log)
   */
  tabs?: React.ReactNode;

  /**
   * Primary form canvas (70% width on desktop)
   * Holds form cards, editable line items table, notes, and attachments.
   */
  children: React.ReactNode;

  /**
   * Secondary sticky summary rail (30% width on desktop)
   * Holds live totals, taxes, approval card, audit timestamps, and quick shortcuts.
   */
  sidebar?: React.ReactNode;

  /**
   * Max width constraint for the scrollable canvas
   */
  maxWidth?: "full" | "7xl" | "6xl" | "5xl";

  /**
   * Additional custom class names
   */
  className?: string;
  contentClassName?: string;
}

export function MasterFormLayout({
  header,
  tabs,
  children,
  sidebar,
  maxWidth = "full",
  className,
  contentClassName,
}: MasterFormLayoutProps) {
  const maxWidthClass = {
    full: "max-w-none",
    "7xl": "max-w-7xl",
    "6xl": "max-w-6xl",
    "5xl": "max-w-5xl",
  }[maxWidth];

  return (
    <div
      data-slot="master-form-layout"
      className={cn(
        "flex flex-1 flex-col h-full overflow-hidden bg-background font-sans",
        className,
      )}
    >
      {/* 1. Pinned Sticky Header */}
      {header && <div className="shrink-0">{header}</div>}

      {/* 2. Optional Sub-navigation Tabs */}
      {tabs && (
        <div className="shrink-0 border-b border-border bg-card">{tabs}</div>
      )}

      {/* 3. Scrollable Work Area */}
      <div className="flex-1 overflow-y-auto bg-background">
        <div
          className={cn(
            "mx-auto px-4 pt-0.5 pb-4",
            maxWidthClass,
            contentClassName,
          )}
        >
          {sidebar ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Form Canvas: 70% width (8 columns of 12) */}
              <div className="lg:col-span-8 space-y-6 min-w-0">{children}</div>

              {/* Right Sticky Summary Rail: 30% width (4 columns of 12) */}
              <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-6 self-start min-w-0">
                {sidebar}
              </aside>
            </div>
          ) : (
            <div className="space-y-6 max-w-4xl">{children}</div>
          )}
        </div>
      </div>
    </div>
  );
}
