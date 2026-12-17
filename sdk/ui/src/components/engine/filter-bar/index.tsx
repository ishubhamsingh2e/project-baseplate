import * as React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  MagnifyingGlass as Search,
  Funnel as Filter,
  X,
  ArrowCounterClockwise as RotateCcw,
  CaretDown as ChevronDown,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface FilterItemOption {
  label: string;
  value: string;
  count?: number;
}

export interface FacetFilter {
  id: string;
  label: string;
  options: FilterItemOption[];
  selectedValue?: string;
}

export interface FilterBarProps {
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;
  filters?: FacetFilter[];
  onFilterChange?: (filterId: string, value: string | undefined) => void;
  onClearAll?: () => void;
  activeFiltersCount?: number;
  extraControls?: React.ReactNode;
  className?: string;
}

export function FilterBar({
  searchQuery = "",
  onSearchChange,
  searchPlaceholder = "Filter records by name, ID, or keywords...",
  filters = [],
  onFilterChange,
  onClearAll,
  activeFiltersCount = 0,
  extraControls,
  className,
}: FilterBarProps) {
  return (
    <div
      data-slot="filter-bar"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 select-none font-sans py-1",
        className,
      )}
    >
      {/* 1. Left Search & Filter Facets */}
      <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
        {/* Search input with leading icon */}
        <div className="relative min-w-[200px] max-w-sm flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-8 pl-8 pr-7 text-xs bg-card shadow-2xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange?.("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="size-3" />
            </button>
          )}
        </div>

        {/* Facet Dropdowns */}
        {filters.map((facet) => {
          const selectedOption = facet.options.find(
            (o) => o.value === facet.selectedValue,
          );

          return (
            <DropdownMenu key={facet.id}>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                      "h-8 px-2.5 text-xs font-medium gap-1.5 bg-card shadow-2xs",
                      selectedOption &&
                        "border-primary/40 bg-primary/5 text-primary",
                    )}
                  />
                }
              >
                <Filter className="size-3 text-muted-foreground" />
                <span>{facet.label}</span>
                {selectedOption ? (
                  <Badge
                    variant="secondary"
                    className="ml-1 text-[10px] px-1 py-0 h-4 bg-primary/10 text-primary border-primary/20"
                  >
                    {selectedOption.label}
                  </Badge>
                ) : (
                  <ChevronDown className="size-3 text-muted-foreground/60" />
                )}
              </DropdownMenuTrigger>

              <DropdownMenuContent align="start" className="w-48">
                <DropdownMenuLabel className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
                  Filter by {facet.label}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => onFilterChange?.(facet.id, undefined)}
                  className="cursor-pointer text-xs flex items-center justify-between"
                >
                  <span>All {facet.label}</span>
                  {!facet.selectedValue && (
                    <span className="text-[10px] font-mono text-primary font-semibold">
                      ✓
                    </span>
                  )}
                </DropdownMenuItem>

                {facet.options.map((opt) => (
                  <DropdownMenuItem
                    key={opt.value}
                    onClick={() => onFilterChange?.(facet.id, opt.value)}
                    className="cursor-pointer text-xs flex items-center justify-between"
                  >
                    <span className="truncate">{opt.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.count !== undefined && (
                        <span className="font-mono text-[9px] text-muted-foreground bg-muted px-1 rounded">
                          {opt.count}
                        </span>
                      )}
                      {facet.selectedValue === opt.value && (
                        <span className="text-[10px] font-mono text-primary font-semibold">
                          ✓
                        </span>
                      )}
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        })}

        {/* Clear All Filters Button */}
        {activeFiltersCount > 0 && onClearAll && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearAll}
            className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
          >
            <RotateCcw className="size-3" />
            <span>Reset</span>
          </Button>
        )}
      </div>

      {/* 2. Right Custom Controls (View Mode, Density, Export, Columns) */}
      {extraControls && (
        <div className="flex items-center gap-2 shrink-0">{extraControls}</div>
      )}
    </div>
  );
}
