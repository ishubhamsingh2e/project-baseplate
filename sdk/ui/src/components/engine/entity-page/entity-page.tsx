import type { EntityPageProps } from "./types";
import { EntityPageProvider } from "./entity-page-context";
import { EntityPageHeader } from "./entity-page-header";
import { EntityPageMetrics } from "./entity-page-metrics";
import { EntityPageToolbar } from "./entity-page-toolbar";
import { EntityPageTable } from "./entity-page-table";
import { EntityPageFilterPanel } from "./entity-page-filter-panel";
import { ShortcutScope } from "@/components/engine/shortcuts";
import { cn } from "@/lib/utils";

export function EntityPage<TData>({
  children,
  className,
  ...props
}: EntityPageProps<TData>) {
  return (
    <ShortcutScope
      name="entity-page"
      priority={20}
      description="Entity list view, table, and filter workspace"
      className="h-full w-full"
    >
      <EntityPageProvider props={props as any}>
        <div
          className={cn(
            "flex h-full w-full flex-col p-3 sm:p-0 space-y-2.5 sm:space-y-3 font-sans select-none overflow-hidden",
            className,
          )}
        >
          {children ? (
            children
          ) : (
            <>
              <EntityPageHeader />
              <EntityPageMetrics />
              <EntityPageToolbar />
              <div className="flex w-full items-start gap-4 flex-1 min-h-0">
                <EntityPageTable />
                <EntityPageFilterPanel />
              </div>
            </>
          )}
        </div>
      </EntityPageProvider>
    </ShortcutScope>
  );
}

EntityPage.Header = EntityPageHeader;
EntityPage.Metrics = EntityPageMetrics;
EntityPage.Toolbar = EntityPageToolbar;
EntityPage.Table = EntityPageTable;
EntityPage.FilterPanel = EntityPageFilterPanel;
