export type FilterType =
  | "select"
  | "multi-select"
  | "multi-select-dropdown"
  | "radio"
  | "text"
  | "number-range"
  | "slider-range"
  | "date-range"
  | "boolean";

export interface FilterOption {
  label: string;
  value: string;
  color?: string;
  count?: number;
}

export interface BaseFilterDefinition {
  id: string;
  label: string;
  description?: string;
}

export interface SelectFilterDefinition extends BaseFilterDefinition {
  type: "select";
  options: FilterOption[];
  placeholder?: string;
  totalCount?: number;
}

export interface MultiSelectFilterDefinition extends BaseFilterDefinition {
  type: "multi-select";
  options: FilterOption[];
  variant?: "checkbox" | "dropdown";
  placeholder?: string;
  searchPlaceholder?: string;
  maxDisplay?: number;
}

export interface MultiSelectDropdownFilterDefinition extends BaseFilterDefinition {
  type: "multi-select-dropdown";
  options: FilterOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  maxDisplay?: number;
}

export interface RadioFilterDefinition extends BaseFilterDefinition {
  type: "radio";
  options: FilterOption[];
  totalCount?: number;
}

export interface TextFilterDefinition extends BaseFilterDefinition {
  type: "text";
  placeholder?: string;
}

export interface NumberRangeFilterDefinition extends BaseFilterDefinition {
  type: "number-range";
  minPlaceholder?: string;
  maxPlaceholder?: string;
  prefix?: string;
  suffix?: string;
}

export interface SliderRangeFilterDefinition extends BaseFilterDefinition {
  type: "slider-range";
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  minPlaceholder?: string;
  maxPlaceholder?: string;
}

export interface DateRangeFilterDefinition extends BaseFilterDefinition {
  type: "date-range";
  enableTime?: boolean;
  placeholder?: string;
}

export interface BooleanFilterDefinition extends BaseFilterDefinition {
  type: "boolean";
  trueLabel?: string;
}

export type FilterDefinition =
  | SelectFilterDefinition
  | MultiSelectFilterDefinition
  | MultiSelectDropdownFilterDefinition
  | RadioFilterDefinition
  | TextFilterDefinition
  | NumberRangeFilterDefinition
  | SliderRangeFilterDefinition
  | DateRangeFilterDefinition
  | BooleanFilterDefinition;

export type FilterValues = Record<string, any>;
