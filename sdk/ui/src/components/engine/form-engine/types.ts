import type { ReactNode } from "react";
import type {
  DefaultValues,
  FieldValues,
  Path,
  UseFormReturn,
} from "react-hook-form";
import type { z } from "zod";
import type { FormCondition } from "./conditions";

/**
 * Pluggable Encryption Provider Interface
 */
export interface FormEncryptionProvider {
  /**
   * Encrypt a plaintext string or serializable data payload.
   * Returns base64 or hex ciphertext (includes IV / salt).
   */
  encrypt: (data: unknown) => Promise<string>;

  /**
   * Decrypt ciphertext back to plaintext or parsed object.
   */
  decrypt: (ciphertext: string) => Promise<unknown>;

  /**
   * Provider identifier (e.g. 'aes-256-gcm', 'kms', 'custom')
   */
  name: string;
}

/**
 * Orientation: Horizontal (label on left) vs Vertical (label on top)
 */
export type FormOrientation = "horizontal" | "vertical";

/**
 * Layout / Density:
 * - "relaxed" (default): Spacious layout with field labels on the left
 * - "compact": Data-dense layout with field labels on top
 */
export type FormDensity = "compact" | "relaxed";
export type FormLayoutMode = FormDensity;

/**
 * Options layout for radio, radio-cards, and checkbox groups
 */
export type FormOptionsLayout = "vertical" | "horizontal";

/**
 * Comprehensive Field Input Types
 */
export type FormFieldType =
  | "text"
  | "email"
  | "password"
  | "number"
  | "currency"
  | "percentage"
  | "stepper"
  | "tel"
  | "url"
  | "slug"
  | "textarea"
  | "markdown"
  | "wysiwyg"
  | "richtext"
  | "code"
  | "select"
  | "native-select"
  | "multi-select"
  | "combobox"
  | "checkbox"
  | "checkbox-group"
  | "switch"
  | "radio"
  | "radio-cards"
  | "slider"
  | "rating"
  | "date"
  | "time"
  | "datetime-local"
  | "date-range"
  | "datetime-range"
  | "otp"
  | "file"
  | "files"
  | "multi-file"
  | "tags"
  | "json"
  | "readonly"
  | "computed"
  | "custom";

export interface SelectOption {
  label: string;
  value: string;
  description?: string;
  icon?: ReactNode;
  disabled?: boolean;
  badge?: string;
}

export interface ValidationRuleWithMessage<TValue> {
  value: TValue;
  message?: string;
}

/**
 * Declarative JSON-friendly validation rules compiled to Zod at runtime & typed at compile time.
 */
export interface FormFieldValidation {
  required?: boolean | string;
  min?: number | ValidationRuleWithMessage<number>;
  max?: number | ValidationRuleWithMessage<number>;
  minLength?: number | ValidationRuleWithMessage<number>;
  maxLength?: number | ValidationRuleWithMessage<number>;
  pattern?: string | RegExp | ValidationRuleWithMessage<string | RegExp>;
  email?: boolean | string;
  url?: boolean | string;
  integer?: boolean | string;
  minItems?: number | ValidationRuleWithMessage<number>;
  maxItems?: number | ValidationRuleWithMessage<number>;
  refine?: (
    value: unknown,
    values: Record<string, unknown>,
  ) => boolean | string;
}

/**
 * Configuration for an individual form field
 */
export interface FormFieldConfig<
  TFieldValues extends FieldValues = FieldValues,
> {
  name: Path<TFieldValues>;
  label: string;
  type?: FormFieldType;
  placeholder?: string;
  description?: string;
  helpText?: string;
  colSpan?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
  fullWidth?: boolean;
  options?: SelectOption[];
  optionsLayout?: FormOptionsLayout;
  readOnly?: boolean;
  disabled?: boolean;
  required?: boolean;
  defaultValue?: unknown;
  validation?: FormFieldValidation;

  /**
   * Conditional visibility expression or predicate.
   * When hidden, validation is skipped and value is omitted from submit payload.
   */
  visibleWhen?: FormCondition<TFieldValues>;

  /**
   * Calculative-only field configuration:
   * - Evaluated live in frontend using formula string (e.g. "{qty} * {price}") or callback
   * - Rendered read-only and excluded from validation and backend submit payload
   */
  compute?: string | ((values: TFieldValues) => string | number);
  computed?: boolean;
  excludeFromSubmit?: boolean;
  format?: "currency" | "percentage" | "number" | "text";
  precision?: number;

  /**
   * Hide the field label when rendered (e.g. inside compact table cells).
   */
  hideLabel?: boolean;

  /**
   * Flag indicating whether field contains sensitive data.
   * Strictly excluded from URL query parameters and can be encrypted.
   */
  isSensitive?: boolean;

  /**
   * Explicitly exclude this field from URL synchronization.
   */
  excludeFromUrl?: boolean;

  /**
   * Extra props passed to specific input controls
   */
  min?: number;
  max?: number;
  step?: number;
  rows?: number;
  maxLength?: number;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSizeBytes?: number;
  uploadMode?: "on-submit" | "on-select";
  onUpload?: (file: File) => Promise<unknown>;
  showStepper?: boolean;
  showStrengthMeter?: boolean;
  showCountryCode?: boolean;
  countryCodes?: string[];
  defaultCountryCode?: string;
  range?: boolean;
  codeLanguage?: "json" | "javascript" | "html" | "css" | "sql" | "markdown";
  editorPreset?: "minimal" | "standard" | "comprehensive";
  className?: string;
  currencySymbol?: string;
  otpLength?: number;
  enableTime?: boolean;
  badge?: string;
  /**
   * Optional node rendered on the right side of the field's label row
   */
  labelAction?: ReactNode;
  /**
   * Override whether the required asterisk (*) is shown next to the label
   */
  showRequiredIndicator?: boolean;

  /**
   * Custom renderer hook for type === 'custom'
   */
  render?: (props: {
    field: FormFieldConfig<TFieldValues>;
    form: UseFormReturn<TFieldValues>;
    value: any;
    onChange: (val: any) => void;
    error?: string;
    orientation?: FormOrientation;
    density?: FormDensity;
  }) => ReactNode;
}

/**
 * Field Row: Either a single field or an array/tuple of fields rendered side-by-side on the same row.
 */
export type FormRowItem<TFieldValues extends FieldValues = FieldValues> =
  FormFieldConfig<TFieldValues> | FormFieldConfig<TFieldValues>[];

/**
 * Visual Field Group inside a Section (Shadcn FieldSet + FieldLegend hierarchy)
 */
export interface FormFieldGroup<
  TFieldValues extends FieldValues = FieldValues,
> {
  id: string;
  title?: string;
  description?: string;
  columns?: 1 | 2;
  visibleWhen?: FormCondition<TFieldValues>;
  fields: FormRowItem<TFieldValues>[];
}

/**
 * Section / Fieldset Container
 */
export interface FormFieldset<TFieldValues extends FieldValues = FieldValues> {
  id: string;
  title?: string;
  description?: string;
  /**
   * Layout columns within the section card: 1 or 2 columns format
   */
  columns?: 1 | 2;
  /**
   * Conditional visibility for the entire section
   */
  visibleWhen?: FormCondition<TFieldValues>;
  /**
   * List of rows or fields.
   * If an item is an array (e.g. [first_name, last_name]), they are rendered side-by-side on one row.
   */
  fields: FormRowItem<TFieldValues>[];
  /**
   * Optional visual field groups inside this section for stronger visual hierarchy
   */
  groups?: FormFieldGroup<TFieldValues>[];
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  classes?: string[];
  badge?: string;
  icon?: ReactNode;
}

export type FormSectionDefinition<
  TFieldValues extends FieldValues = FieldValues,
> = FormFieldset<TFieldValues>;

/**
 * Inline Config (TabularInline & StackedInline for repeated child collections)
 */
export interface FormInlineConfig<
  TFieldValues extends FieldValues = FieldValues,
> {
  id: string;
  name: Path<TFieldValues>;
  title: string;
  description?: string;
  type: "tabular" | "stacked";
  fields: FormFieldConfig<any>[];
  minRows?: number;
  maxRows?: number;
  canAdd?: boolean;
  canDelete?: boolean;
  defaultRowValue?: Record<string, any>;
  badge?: string;
}

/**
 * Step configuration for multi-part wizard views
 */
export interface FormStepConfig<
  TFieldValues extends FieldValues = FieldValues,
> {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  visibleWhen?: FormCondition<TFieldValues>;
  fieldsets: FormFieldset<TFieldValues>[];
  inlines?: FormInlineConfig<TFieldValues>[];
  fieldsToValidate?: Path<TFieldValues>[];
}

/**
 * Declarative JSON Form Definition
 */
export interface FormDefinition<
  TFieldValues extends FieldValues = FieldValues,
> {
  id?: string;
  title?: string;
  description?: string;
  layout?: FormLayoutMode;
  columns?: 1 | 2;
  sections: FormFieldset<TFieldValues>[];
  sidebarSections?: FormFieldset<TFieldValues>[];
  inlines?: FormInlineConfig<TFieldValues>[];
  steps?: FormStepConfig<TFieldValues>[];
}

/**
 * Supported Presentation Views
 */
export type FormViewMode = "master" | "wizard" | "tabs" | "drawer" | "card" | "plain";

/**
 * Full Submission Payload
 */
export interface FormSubmitResult<TData = any> {
  data: TData;
  encryptedPayload?: string;
  formData: FormData;
  encryptionProvider?: string;
}

/**
 * Master Form Engine Props
 */
export interface FormEngineProps<
  T extends z.ZodTypeAny = z.ZodTypeAny,
  TValues extends FieldValues = z.infer<T> & FieldValues,
> {
  /**
   * Optional explicit Zod schema (compiled automatically if `definition` is provided)
   */
  schema?: T;

  /**
   * Declarative JSON form definition (compiled into Zod validation + layout automatically)
   */
  definition?: FormDefinition<TValues>;

  /**
   * Fieldsets for main content
   */
  fieldsets?: FormFieldset<TValues>[];

  /**
   * Fieldsets rendered in the right-hand sidebar rail
   */
  sidebarFieldsets?: FormFieldset<TValues>[];

  /**
   * Inlines (TabularInline / StackedInline)
   */
  inlines?: FormInlineConfig<TValues>[];

  /**
   * Sections alias (automatically converted to fieldsets)
   */
  sections?: FormFieldset<TValues>[];
  fields?: FormFieldConfig<TValues>[];

  /**
   * Steps configuration for 'wizard' multi-step view
   */
  steps?: FormStepConfig<TValues>[];

  /**
   * Initial or default values
   */
  defaultValues?: DefaultValues<TValues>;

  /**
   * Form-level column count override (1 or 2 columns)
   */
  columns?: 1 | 2;

  /**
   * Presentation View Layout
   */
  view?: FormViewMode;
  showViewSwitcher?: boolean;
  onViewChange?: (view: FormViewMode) => void;

  /**
   * Orientation: "horizontal" (label on left) vs "vertical" (label on top)
   */
  orientation?: FormOrientation;
  showOrientationSwitcher?: boolean;
  onOrientationChange?: (orientation: FormOrientation) => void;

  /**
   * Layout / Density: "relaxed" (default, label on left) vs "compact" (label on top)
   */
  layout?: FormLayoutMode;
  density?: FormDensity;
  showDensitySwitcher?: boolean;
  onDensityChange?: (density: FormDensity) => void;

  /**
   * URL Synchronization Settings
   */
  syncWithUrl?: boolean;
  urlSyncDebounceMs?: number;
  urlPrefix?: string;

  /**
   * Encryption Provider configuration
   */
  encryptionProvider?: FormEncryptionProvider;
  encryptOnSubmit?: boolean;

  /**
   * Lifecycle event callbacks
   */
  onSubmit: (result: FormSubmitResult<TValues>) => Promise<void> | void;
  onDirtyChange?: (isDirty: boolean) => void;
  onStepChange?: (stepIndex: number, step: FormStepConfig<TValues>) => void;

  /**
   * Form identity & imperative handle for developer-managed header/toolbar buttons
   */
  id?: string;
  formRef?: React.Ref<FormEngineHandle<TValues>>;
  title?: string;
  entityId?: string;
  className?: string;

  /**
   * Custom secondary / sticky sidebar node for 'master' view
   */
  sidebar?: ReactNode;

  /**
   * Custom sticky header replacement (e.g. StickyActionBar), or render function for plain/embedded forms
   */
  header?:
    | ReactNode
    | ((ctx: { form: UseFormReturn<TValues>; isSubmitting: boolean }) => ReactNode);

  /**
   * Optional footer rendered inside the <form> below the fields (e.g. submit buttons, links)
   */
  footer?:
    | ReactNode
    | ((ctx: { form: UseFormReturn<TValues>; isSubmitting: boolean }) => ReactNode);

  /**
   * Whether to show the required asterisk (*) on required field labels (default: true)
   */
  showRequiredIndicator?: boolean;
}

export interface FormEngineHandle<
  TFieldValues extends FieldValues = FieldValues,
> {
  submit: () => void;
  reset: (values?: DefaultValues<TFieldValues>) => void;
  form: UseFormReturn<TFieldValues>;
}
