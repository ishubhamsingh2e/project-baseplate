import { useState, useEffect, useId } from "react";
import {
  Funnel as Filter,
  MagnifyingGlass as Search,
  X,
  ArrowCounterClockwise as RotateCcw,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { DateRangePickerField } from "@/components/engine/form-engine/fields/date-range-picker-field";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { MultiSelectDropdown } from "./multi-select-dropdown";
import type { FilterDefinition, FilterValues } from "./types";
import { countActiveFilterValues } from "./utils";

export interface TypedFilterPanelProps {
  filters: FilterDefinition[];
  values: FilterValues;
  onApply: (stagedValues: FilterValues) => void;
  onReset?: () => void;
  onClose?: () => void;
  title?: string;
  applyMode?: "staged" | "instant";
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  className?: string;
  isLoading?: boolean;
}

export function TypedFilterPanelSkeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <aside
      className={cn(
        "sticky top-0 w-full shrink-0 flex flex-col rounded-lg border border-border/80 bg-card p-4 lg:w-72 shadow-xs max-h-full font-sans select-none",
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <Skeleton className="size-3.5 rounded" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <Skeleton className="h-3 w-10" />
      </div>

      <div className="flex flex-col gap-4 py-3 px-1.5 -mx-1.5 flex-1 overflow-y-auto">
        <div className="flex flex-col gap-1.5 text-xs">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-8 w-full rounded-md" />
        </div>

        <div className="flex flex-col gap-1.5 text-xs border-t border-border/60 pt-3">
          <Skeleton className="h-3 w-24" />
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <Skeleton className="size-3.5 rounded-full" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="size-3.5 rounded-full" />
              <Skeleton className="h-3 w-24" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="size-3.5 rounded-full" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 text-xs border-t border-border/60 pt-3">
          <Skeleton className="h-3 w-28" />
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <Skeleton className="size-3.5 rounded-[3px]" />
              <Skeleton className="h-3 w-24" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="size-3.5 rounded-[3px]" />
              <Skeleton className="h-3 w-18" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 text-xs border-t border-border/60 pt-3">
          <Skeleton className="h-3 w-24" />
          <div className="grid grid-cols-2 gap-2 p-0.5">
            <Skeleton className="h-8 w-full rounded-md" />
            <Skeleton className="h-8 w-full rounded-md" />
          </div>
        </div>
      </div>

      <div className="border-t border-border/60 pt-3 shrink-0">
        <Skeleton className="h-8 w-full rounded-md" />
      </div>
    </aside>
  );
}

function SelectFilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "select" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  return (
    <Select
      value={currentVal ?? "all"}
      onValueChange={(val: string | null) =>
        onChange(!val || val === "all" ? undefined : val)
      }
    >
      <SelectTrigger className="h-8 w-full text-xs bg-background">
        <SelectValue placeholder={filter.placeholder || "Select option..."} />
      </SelectTrigger>
      <SelectContent className="w-60">
        <SelectItem value="all">
          All {filter.label}
          {typeof filter.totalCount === "number"
            ? ` (${filter.totalCount})`
            : ""}
        </SelectItem>
        {filter.options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            <div className="flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-2">
                {opt.color && (
                  <span className={cn("size-2 rounded-full", opt.color)} />
                )}
                <span>{opt.label}</span>
              </div>
              {typeof opt.count === "number" && (
                <span className="font-mono text-[10px] text-muted-foreground">
                  ({opt.count})
                </span>
              )}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MultiSelectDropdownControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<
    FilterDefinition,
    { type: "multi-select" | "multi-select-dropdown" }
  >;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  const selectedList: string[] = Array.isArray(currentVal)
    ? currentVal
    : typeof currentVal === "string" && currentVal
      ? currentVal.split(",").filter(Boolean)
      : [];

  return (
    <div className="space-y-1.5">
      <MultiSelectDropdown
        options={filter.options}
        selectedValues={selectedList}
        onChange={onChange}
        placeholder={filter.placeholder || `Select ${filter.label}...`}
        searchPlaceholder={
          filter.searchPlaceholder || `Search ${filter.label.toLowerCase()}...`
        }
        maxDisplay={filter.maxDisplay}
      />
      {selectedList.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {selectedList.map((val) => {
            const opt = filter.options.find((o) => o.value === val);
            return (
              <Badge
                key={val}
                variant="default"
                className="cursor-pointer gap-1 rounded-[3px] px-1.5 py-0 font-mono text-[9px]"
                onClick={() => {
                  const next = selectedList.filter((item) => item !== val);
                  onChange(next.length > 0 ? next : undefined);
                }}
                title="Click to remove filter"
              >
                <span>{opt?.label || val}</span>
                <X className="size-2.5 opacity-70 hover:opacity-100" />
              </Badge>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MultiSelectCheckboxesControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "multi-select" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  const currentList: string[] = Array.isArray(currentVal) ? currentVal : [];
  const currentSet = new Set(currentList);

  return (
    <div className="flex flex-col gap-1.5 pt-0.5">
      {filter.options.map((opt) => {
        const isChecked = currentSet.has(opt.value);
        const toggleCheck = () => {
          if (isChecked) {
            const next = currentList.filter((x) => x !== opt.value);
            onChange(next.length > 0 ? next : undefined);
          } else {
            onChange([...currentList, opt.value]);
          }
        };

        return (
          <div
            key={opt.value}
            role="button"
            tabIndex={0}
            onClick={toggleCheck}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleCheck();
              }
            }}
            className="flex items-center justify-between rounded px-2 py-1 text-xs hover:bg-muted/50 cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2">
              <Checkbox checked={isChecked} onCheckedChange={toggleCheck} />
              {opt.color && (
                <span className={cn("size-2 rounded-full", opt.color)} />
              )}
              <span
                className={cn(
                  "text-xs transition-colors",
                  isChecked
                    ? "font-semibold text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {opt.label}
              </span>
            </div>
            {typeof opt.count === "number" && (
              <span className="text-[10px] font-mono text-muted-foreground">
                {opt.count}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function RadioFilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "radio" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  return (
    <RadioGroup
      value={currentVal ?? "all"}
      onValueChange={(val: string | null) =>
        onChange(!val || val === "all" ? undefined : val)
      }
      className="gap-1.5 pt-0.5"
    >
      <label className="flex items-center justify-between rounded px-2 py-1 text-xs hover:bg-muted/50 cursor-pointer transition-colors">
        <span className="flex items-center gap-2">
          <RadioGroupItem value="all" />
          <span
            className={cn(
              "text-xs",
              (currentVal ?? "all") === "all"
                ? "font-semibold text-foreground"
                : "text-muted-foreground",
            )}
          >
            All
          </span>
        </span>
        {typeof filter.totalCount === "number" && (
          <span className="font-mono text-[10px] text-muted-foreground">
            {filter.totalCount}
          </span>
        )}
      </label>
      {filter.options.map((opt) => (
        <label
          key={opt.value}
          className="flex items-center justify-between rounded px-2 py-1 text-xs hover:bg-muted/50 cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-2">
            <RadioGroupItem value={opt.value} />
            {opt.color && (
              <span className={cn("size-2 rounded-full", opt.color)} />
            )}
            <span
              className={cn(
                "text-xs",
                currentVal === opt.value
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {opt.label}
            </span>
          </span>
          {typeof opt.count === "number" && (
            <span className="font-mono text-[10px] text-muted-foreground">
              {opt.count}
            </span>
          )}
        </label>
      ))}
    </RadioGroup>
  );
}

function NumberRangeFilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "number-range" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 p-0.5">
      <Input
        type="number"
        placeholder={filter.minPlaceholder || "Min"}
        value={currentVal?.min ?? ""}
        onChange={(e) => {
          const nextMin =
            e.target.value !== "" ? Number(e.target.value) : undefined;
          const nextMax = currentVal?.max;
          onChange(
            nextMin === undefined && nextMax === undefined
              ? undefined
              : { min: nextMin, max: nextMax },
          );
        }}
        className="h-8 text-xs bg-background font-mono"
      />
      <Input
        type="number"
        placeholder={filter.maxPlaceholder || "Max"}
        value={currentVal?.max ?? ""}
        onChange={(e) => {
          const nextMax =
            e.target.value !== "" ? Number(e.target.value) : undefined;
          const nextMin = currentVal?.min;
          onChange(
            nextMin === undefined && nextMax === undefined
              ? undefined
              : { min: nextMin, max: nextMax },
          );
        }}
        className="h-8 text-xs bg-background font-mono"
      />
    </div>
  );
}

function SliderRangeFilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "slider-range" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  const boundMin = filter.min ?? 0;
  const boundMax = filter.max ?? 100;
  const step = filter.step ?? 1;
  const activeMin = currentVal?.min ?? boundMin;
  const activeMax = currentVal?.max ?? boundMax;

  const updateRange = (nextMin: number, nextMax: number) => {
    const clampedMin = Math.max(boundMin, Math.min(nextMin, nextMax));
    const clampedMax = Math.min(boundMax, Math.max(nextMax, clampedMin));
    onChange(
      clampedMin === boundMin && clampedMax === boundMax
        ? undefined
        : { min: clampedMin, max: clampedMax },
    );
  };

  return (
    <div className="space-y-2 p-0.5">
      <div className="flex items-center gap-2 font-mono text-xs">
        <Input
          type="number"
          min={boundMin}
          max={boundMax}
          step={step}
          value={activeMin}
          placeholder={
            filter.minPlaceholder || `${boundMin}${filter.unit || ""}`
          }
          onChange={(e) => {
            const parsed = Number(e.target.value);
            updateRange(Number.isNaN(parsed) ? boundMin : parsed, activeMax);
          }}
          className="h-7 text-center text-xs bg-background font-mono"
        />
        <span className="text-muted-foreground">-</span>
        <Input
          type="number"
          min={boundMin}
          max={boundMax}
          step={step}
          value={activeMax}
          placeholder={
            filter.maxPlaceholder || `${boundMax}${filter.unit || ""}`
          }
          onChange={(e) => {
            const parsed = Number(e.target.value);
            updateRange(activeMin, Number.isNaN(parsed) ? boundMax : parsed);
          }}
          className="h-7 text-center text-xs bg-background font-mono"
        />
      </div>
      <Slider
        min={boundMin}
        max={boundMax}
        step={step}
        value={[activeMin, activeMax]}
        onValueChange={(vals) => {
          if (Array.isArray(vals) && vals.length >= 2) {
            updateRange(vals[0], vals[1]);
          }
        }}
        className="py-1"
      />
    </div>
  );
}

function TextFilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "text" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  return (
    <div className="p-0.5">
      <Input
        type="text"
        placeholder={filter.placeholder || "Enter keyword..."}
        value={currentVal || ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="h-8 text-xs bg-background font-mono"
      />
    </div>
  );
}

function DateRangeFilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "date-range" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  return (
    <DateRangePickerField
      value={currentVal}
      enableTime={filter.enableTime}
      placeholder={filter.placeholder || "Select date range..."}
      onChange={(nextRange) => {
        if (typeof nextRange === "object" && (nextRange.from || nextRange.to)) {
          onChange(nextRange);
        } else {
          onChange(undefined);
        }
      }}
    />
  );
}

function BooleanFilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "boolean" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  return (
    <label className="flex items-center justify-between rounded-md border border-border/60 bg-background px-2.5 py-2 cursor-pointer">
      <span className="text-xs text-foreground">
        {filter.trueLabel || "Enabled only"}
      </span>
      <Switch
        checked={Boolean(currentVal)}
        onCheckedChange={(checked) => onChange(checked ? true : undefined)}
      />
    </label>
  );
}

function MultiSelectFilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: Extract<FilterDefinition, { type: "multi-select" }>;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  if (filter.variant === "dropdown") {
    return (
      <MultiSelectDropdownControl
        filter={filter}
        currentVal={currentVal}
        onChange={onChange}
      />
    );
  }
  return (
    <MultiSelectCheckboxesControl
      filter={filter}
      currentVal={currentVal}
      onChange={onChange}
    />
  );
}

const FILTER_RENDERERS: Record<
  FilterDefinition["type"],
  React.ComponentType<{
    filter: any;
    currentVal: any;
    onChange: (val: any) => void;
  }>
> = {
  select: SelectFilterControl,
  "multi-select-dropdown": MultiSelectDropdownControl,
  "multi-select": MultiSelectFilterControl,
  radio: RadioFilterControl,
  text: TextFilterControl,
  "number-range": NumberRangeFilterControl,
  "slider-range": SliderRangeFilterControl,
  "date-range": DateRangeFilterControl,
  boolean: BooleanFilterControl,
};

function FilterControl({
  filter,
  currentVal,
  onChange,
}: {
  filter: FilterDefinition;
  currentVal: any;
  onChange: (val: any) => void;
}) {
  const Renderer = FILTER_RENDERERS[filter.type];
  return Renderer ? (
    <Renderer filter={filter} currentVal={currentVal} onChange={onChange} />
  ) : null;
}

function FilterFieldRow({
  filter,
  currentVal,
  showDivider,
  onChange,
}: {
  filter: FilterDefinition;
  currentVal: any;
  showDivider: boolean;
  onChange: (val: any) => void;
}) {
  const isFieldActive =
    currentVal !== undefined &&
    currentVal !== "" &&
    currentVal !== null &&
    currentVal !== "all" &&
    (!Array.isArray(currentVal) || currentVal.length > 0);

  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 text-xs",
        showDivider && "border-t border-border/60 pt-3",
      )}
    >
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          <span>{filter.label}</span>
          {isFieldActive && (
            <span className="size-1.5 rounded-full bg-primary" />
          )}
        </label>
        {isFieldActive && (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-[10px] text-muted-foreground hover:text-foreground font-mono cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {filter.description && (
        <p className="text-[11px] text-muted-foreground">
          {filter.description}
        </p>
      )}

      <FilterControl
        filter={filter}
        currentVal={currentVal}
        onChange={onChange}
      />
    </div>
  );
}

function TypedSearchFilterField({
  searchPlaceholder,
  searchValue,
  onSearchChange,
}: {
  searchPlaceholder: string;
  searchValue?: string;
  onSearchChange: (val: string) => void;
}) {
  const inputId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-[11px] font-medium text-muted-foreground"
      >
        Search
      </label>
      <InputGroup className="h-8 bg-background">
        <InputGroupAddon align="inline-start">
          <Search className="size-3.5 text-muted-foreground pointer-events-none" />
        </InputGroupAddon>
        <InputGroupInput
          id={inputId}
          placeholder={searchPlaceholder}
          value={searchValue ?? ""}
          onChange={(e) => onSearchChange(e.target.value)}
          className="font-mono text-xs text-foreground placeholder:text-muted-foreground"
        />
        {searchValue ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              onClick={() => onSearchChange("")}
              className="cursor-pointer"
              title="Clear search"
              aria-label="Clear search"
            >
              <X className="size-3 text-muted-foreground hover:text-foreground" />
            </InputGroupButton>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
    </div>
  );
}

export function TypedFilterPanel({
  filters,
  values,
  onApply,
  onReset,
  onClose,
  title = "Filters",
  applyMode = "staged",
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  className,
  isLoading = false,
}: TypedFilterPanelProps) {
  const [stagedValues, setStagedValues] = useState<FilterValues>(() => ({
    ...values,
  }));

  useEffect(() => {
    setStagedValues({ ...values });
  }, [values]);

  if (isLoading) {
    return <TypedFilterPanelSkeleton className={className} />;
  }

  const setField = (id: string, val: any) => {
    const next = { ...stagedValues };
    if (val === undefined || val === "" || val === null || val === false) {
      delete next[id];
    } else {
      next[id] = val;
    }
    setStagedValues(next);
    if (applyMode === "instant") {
      onApply(next);
    }
  };

  const activeCount =
    countActiveFilterValues(stagedValues) + (searchValue?.trim() ? 1 : 0);

  const handleReset = () => {
    setStagedValues({});
    onSearchChange?.("");
    if (onReset) {
      onReset();
    } else {
      onApply({});
    }
  };

  return (
    <aside
      className={cn(
        "sticky top-0 w-full shrink-0 flex flex-col rounded-lg border border-border/80 bg-card p-4 lg:w-72 shadow-xs max-h-full font-sans select-none",
        className,
      )}
    >
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5 shrink-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Filter className="size-3.5 text-primary" />
          <span>{title}</span>
          {activeCount > 0 && (
            <span className="rounded-sm bg-primary/10 border border-primary/20 px-1.5 py-0.2 font-mono text-[10px] text-primary font-bold">
              {activeCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1 text-[11px] font-mono text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              title="Reset all filter fields"
            >
              <RotateCcw className="size-2.5" />
              <span>Reset</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground cursor-pointer p-0.5 rounded transition-colors"
              title="Close Filters"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4 py-3 px-1.5 -mx-1.5 flex-1 overflow-y-auto">
        {onSearchChange && (
          <TypedSearchFilterField
            searchPlaceholder={searchPlaceholder}
            searchValue={searchValue}
            onSearchChange={onSearchChange}
          />
        )}
        {filters.map((filter, idx) => (
          <FilterFieldRow
            key={filter.id}
            filter={filter}
            currentVal={stagedValues[filter.id]}
            showDivider={Boolean(onSearchChange) || idx > 0}
            onChange={(val) => setField(filter.id, val)}
          />
        ))}
      </div>

      {applyMode === "staged" && (
        <div className="border-t border-border/60 pt-3 shrink-0">
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => onApply(stagedValues)}
            className="w-full h-8 text-xs font-semibold shadow-2xs cursor-pointer"
          >
            Apply Filters
          </Button>
        </div>
      )}
    </aside>
  );
}
