import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { CaretUpDown as ChevronsUpDown, X } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import type { FilterOption } from "./types";

export interface MultiSelectDropdownProps {
  options: FilterOption[];
  selectedValues?: string[];
  onChange: (values: string[] | undefined) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  maxDisplay?: number;
  disabled?: boolean;
  className?: string;
}

export function MultiSelectDropdown({
  options,
  selectedValues = [],
  onChange,
  placeholder = "Select options...",
  searchPlaceholder = "Search options...",
  emptyMessage = "No matching options",
  disabled = false,
  className,
}: MultiSelectDropdownProps) {
  const [open, setOpen] = React.useState(false);

  const selectedCount = selectedValues.length;

  const handleToggle = (val: string) => {
    const isSelected = selectedValues.includes(val);
    if (isSelected) {
      const next = selectedValues.filter((v) => v !== val);
      onChange(next.length > 0 ? next : undefined);
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const handleSelectAll = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onChange(options.map((o) => o.value));
  };

  const handleClearAll = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onChange(undefined);
  };

  // Find labels for selected options
  const firstSelectedOption = options.find(
    (o) => o.value === selectedValues[0],
  );

  return (
    <div className="relative w-full">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              disabled={disabled}
              className={cn(
                "w-full justify-between h-8 px-2.5 text-xs font-normal bg-background hover:bg-muted/40 border-border/80 text-foreground transition-all",
                selectedCount === 0 && "text-muted-foreground",
                className,
              )}
            />
          }
        >
          <div className="flex items-center gap-1.5 min-w-0 overflow-hidden pr-1">
            {selectedCount === 0 ? (
              <span className="truncate text-muted-foreground">
                {placeholder}
              </span>
            ) : selectedCount === 1 ? (
              <div className="flex items-center gap-1.5 truncate">
                {firstSelectedOption?.color && (
                  <span
                    className={cn(
                      "size-2 rounded-full shrink-0",
                      firstSelectedOption.color,
                    )}
                  />
                )}
                <span className="truncate font-medium text-foreground">
                  {firstSelectedOption?.label || selectedValues[0]}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="truncate font-medium text-foreground">
                  {firstSelectedOption?.label || selectedValues[0]}
                </span>
                <Badge
                  variant="secondary"
                  className="rounded-sm px-1 py-0 text-[10px] font-mono shrink-0 h-4 bg-muted/80 text-foreground font-semibold"
                >
                  +{selectedCount - 1}
                </Badge>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0 ml-1">
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="p-0.5 text-muted-foreground hover:text-foreground rounded cursor-pointer transition-colors"
                title="Clear selection"
                aria-label="Clear selection"
              >
                <X className="size-3" />
              </button>
            )}
            <ChevronsUpDown className="size-3.5 text-muted-foreground/60" />
          </div>
        </PopoverTrigger>

        <PopoverContent
          align="start"
          side="bottom"
          sideOffset={4}
          className="w-64 p-0 gap-0 shadow-lg border-border/80 z-50 bg-popover"
        >
          <Command className="rounded-md">
            <CommandInput
              placeholder={searchPlaceholder}
              className="h-8 text-xs font-sans"
            />

            {/* Quick Action Sub-bar */}
            <div className="flex items-center justify-between border-b border-border/50 px-2 py-1 text-[11px] font-mono text-muted-foreground bg-muted/20">
              <span>
                {selectedCount} / {options.length} selected
              </span>
              <div className="flex items-center gap-2">
                {selectedCount < options.length && (
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="text-primary hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                )}
                {selectedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <CommandList className="max-h-56 overflow-y-auto p-1">
              <CommandEmpty className="p-3 text-center text-xs text-muted-foreground">
                {emptyMessage}
              </CommandEmpty>
              <CommandGroup>
                {(() => {
                  const selectedSet = new Set(selectedValues);
                  return options.map((opt) => {
                    const isChecked = selectedSet.has(opt.value);
                    return (
                      <CommandItem
                        key={opt.value}
                        value={opt.value + " " + opt.label}
                        onSelect={() => handleToggle(opt.value)}
                        className="cursor-pointer text-xs flex items-center justify-between py-1.5 px-2 rounded hover:bg-muted/60"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <Checkbox
                            checked={isChecked}
                            className="pointer-events-none size-3.5"
                          />
                          {opt.color && (
                            <span
                              className={cn(
                                "size-2 rounded-full shrink-0",
                                opt.color,
                              )}
                            />
                          )}
                          <span
                            className={cn(
                              "truncate text-xs transition-colors",
                              isChecked
                                ? "font-semibold text-foreground"
                                : "text-muted-foreground",
                            )}
                          >
                            {opt.label}
                          </span>
                        </div>
                        {typeof opt.count === "number" && (
                          <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                            {opt.count}
                          </span>
                        )}
                      </CommandItem>
                    );
                  });
                })()}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
