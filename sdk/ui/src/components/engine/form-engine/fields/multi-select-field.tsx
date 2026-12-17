import { useId, useMemo, useState } from "react";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  CaretDown as ChevronDown,
  X,
  MagnifyingGlass as Search,
} from "@phosphor-icons/react";
import type { SelectOption } from "../types";
import { cn } from "@/lib/utils";

export interface MultiSelectFieldProps {
  id?: string;
  value: string[] | undefined;
  onChange: (value: string[]) => void;
  options?: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  inputHeight?: string;
}

const DEFAULT_VALUES: string[] = [];
const DEFAULT_OPTIONS: SelectOption[] = [];

export function MultiSelectField({
  id,
  value = DEFAULT_VALUES,
  onChange,
  options = DEFAULT_OPTIONS,
  placeholder = "Select options...",
  disabled = false,
  className,
}: MultiSelectFieldProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const listboxId = useId();

  const selectedValues = useMemo(
    () => (Array.isArray(value) ? value : []),
    [value],
  );
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const toggleOption = (val: string) => {
    if (selectedSet.has(val)) {
      onChange(selectedValues.filter((v) => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const removeOption = (val: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(selectedValues.filter((v) => v !== val));
  };

  const filteredOptions = options.filter((opt) =>
    opt.label.toLowerCase().includes(search.toLowerCase()),
  );

  const selectedOptions = options.filter((opt) => selectedSet.has(opt.value));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        nativeButton={false}
        render={
          <div
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            tabIndex={disabled ? -1 : 0}
            onKeyDown={(e) => {
              if (disabled) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setOpen((prev) => !prev);
              }
            }}
            className={cn(
              "flex min-h-8 h-auto w-full items-center justify-between gap-1.5 rounded-md border border-input bg-background px-2 py-1 text-xs transition-colors cursor-pointer outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30",
              disabled && "opacity-50 pointer-events-none",
              className,
            )}
          />
        }
      >
        <div className="flex flex-wrap items-center gap-1 min-w-0 flex-1 py-0.5">
          {selectedOptions.length === 0 ? (
            <span className="text-muted-foreground text-xs">{placeholder}</span>
          ) : (
            selectedOptions.map((opt) => (
              <span
                key={opt.value}
                className="inline-flex items-center gap-1 font-sans text-[11px] font-normal px-2 py-0.5 bg-muted text-foreground border border-border/50 rounded shrink-0 select-none"
              >
                <span>{opt.label}</span>
                <button
                  type="button"
                  onClick={(e) => removeOption(opt.value, e)}
                  className="text-muted-foreground hover:text-destructive cursor-pointer ml-0.5 p-0.5 rounded-sm"
                  title={`Remove ${opt.label}`}
                  aria-label={`Remove ${opt.label}`}
                >
                  <X className="size-2.5" />
                </button>
              </span>
            ))
          )}
        </div>
        <ChevronDown className="size-3.5 text-muted-foreground shrink-0 self-center ml-1" />
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={4}
        className="w-(--anchor-width) min-w-(--anchor-width) p-2 bg-popover shadow-md border border-border font-sans"
        style={{
          width: "var(--anchor-width)",
          minWidth: "var(--anchor-width)",
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      >
        <div className="relative mb-2">
          <Search className="absolute left-2 top-2 size-3 text-muted-foreground" />
          <Input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="h-7 text-xs pl-7 font-sans"
          />
        </div>

        <div className="flex items-center justify-between px-1 pb-1 mb-1 border-b border-border/60 text-[11px] text-muted-foreground">
          <button
            type="button"
            onClick={() => onChange(options.map((o) => o.value))}
            className="hover:text-foreground hover:underline cursor-pointer"
          >
            Select All
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            className="hover:text-foreground hover:underline cursor-pointer"
          >
            Clear All
          </button>
        </div>

        <div
          id={listboxId}
          role="listbox"
          className="max-h-48 overflow-y-auto space-y-1"
        >
          {filteredOptions.length === 0 ? (
            <p className="p-2 text-center text-xs text-muted-foreground">
              No options found
            </p>
          ) : (
            filteredOptions.map((opt) => {
              const isChecked = selectedSet.has(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isChecked}
                  onClick={() => toggleOption(opt.value)}
                  className="flex w-full items-center gap-2 p-1.5 rounded-md hover:bg-muted/50 cursor-pointer text-xs text-left"
                >
                  <Checkbox checked={isChecked} />
                  <span className="flex-1 truncate">{opt.label}</span>
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
