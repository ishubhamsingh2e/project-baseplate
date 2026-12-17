import * as React from "react";
import { useEntityPage } from "./entity-page-context";
import {
  TypedFilterPanel,
  TypedFilterPanelSkeleton,
} from "@/components/engine/filter-panel";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

function useIsLargeScreen(): boolean {
  const [isLg, setIsLg] = React.useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true,
  );
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsLg(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isLg;
}

export interface EntityPageFilterPanelProps {
  className?: string;
  isLoading?: boolean;
}

function EntityPageFilterPanelComponent({
  className,
  isLoading: propIsLoading,
}: EntityPageFilterPanelProps) {
  const {
    isFilterOpen,
    setIsFilterOpen,
    filters,
    filterValues,
    onFilterApply,
    onFilterReset,
    filterApplyMode,
    isFilterLoading,
    searchValue,
    setSearchValue,
    searchPlaceholder,
  } = useEntityPage();

  const loading = propIsLoading ?? isFilterLoading ?? false;
  const isLg = useIsLargeScreen();

  const panelBody = loading ? (
    <TypedFilterPanelSkeleton className={className} />
  ) : (
    <TypedFilterPanel
      filters={filters ?? []}
      values={filterValues}
      applyMode={filterApplyMode}
      searchValue={searchValue}
      onSearchChange={setSearchValue}
      searchPlaceholder={searchPlaceholder}
      onApply={(stagedValues) => {
        if (onFilterApply) {
          onFilterApply(stagedValues);
        }
      }}
      onReset={onFilterReset}
      onClose={() => setIsFilterOpen(false)}
      className={cn("h-full", !isLg && "border-0 rounded-none shadow-none", className)}
    />
  );

  if (!isLg) {
    return (
      <Drawer
        open={isFilterOpen}
        onOpenChange={setIsFilterOpen}
        showSwipeHandle
      >
        <DrawerContent className="h-[85dvh] max-h-[85dvh] pb-[env(safe-area-inset-bottom)]">
          {panelBody}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <div
      inert={!isFilterOpen || undefined}
      aria-hidden={!isFilterOpen}
      className={cn(
        "h-full shrink-0 overflow-hidden transition-[width,opacity,margin] duration-160 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width,opacity] motion-reduce:transition-none",
        isFilterOpen
          ? "w-72 opacity-100 ml-2"
          : "w-0 opacity-0 ml-0 pointer-events-none",
      )}
    >
      <div
        className={cn(
          "h-full w-72 transition-transform duration-160 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none",
          isFilterOpen ? "translate-x-0" : "translate-x-4",
        )}
      >
        {panelBody}
      </div>
    </div>
  );
}

export const EntityPageFilterPanel = Object.assign(
  EntityPageFilterPanelComponent,
  {
    Skeleton: TypedFilterPanelSkeleton,
  },
);
