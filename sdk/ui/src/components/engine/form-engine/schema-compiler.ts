import { z } from "zod";
import type { DefaultValues, FieldValues } from "react-hook-form";
import { evaluateCondition, type FormCondition } from "./conditions";
import type {
  FormDefinition,
  FormFieldConfig,
  FormFieldGroup,
  FormFieldset,
  FormFieldType,
  FormFieldValidation,
  FormInlineConfig,
  FormRowItem,
  FormStepConfig,
  SelectOption,
} from "./types";

// ---------------------------------------------------------------------------
// Compile-Time Type Inference for Declarative JSON Form Definitions
// ---------------------------------------------------------------------------

export interface JsonFieldInput {
  readonly name: string;
  readonly label: string;
  readonly type?: FormFieldType;
  readonly placeholder?: string;
  readonly description?: string;
  readonly helpText?: string;
  readonly colSpan?: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
  readonly fullWidth?: boolean;
  readonly options?: readonly SelectOption[];
  readonly optionsLayout?: "vertical" | "horizontal";
  readonly readOnly?: boolean;
  readonly disabled?: boolean;
  readonly required?: boolean;
  readonly defaultValue?: unknown;
  readonly validation?: FormFieldValidation;
  readonly visibleWhen?: FormCondition<any>;
  readonly compute?: string | ((values: any) => string | number);
  readonly computed?: boolean;
  readonly excludeFromSubmit?: boolean;
  readonly format?: "currency" | "percentage" | "number" | "text";
  readonly precision?: number;
  readonly hideLabel?: boolean;
  readonly isSensitive?: boolean;
  readonly excludeFromUrl?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly rows?: number;
  readonly maxLength?: number;
  readonly accept?: string;
  readonly multiple?: boolean;
  readonly maxFiles?: number;
  readonly maxSizeBytes?: number;
  readonly uploadMode?: "on-submit" | "on-select";
  readonly onUpload?: (file: File) => Promise<unknown>;
  readonly showStepper?: boolean;
  readonly showStrengthMeter?: boolean;
  readonly showCountryCode?: boolean;
  readonly countryCodes?: readonly string[];
  readonly defaultCountryCode?: string;
  readonly range?: boolean;
  readonly codeLanguage?:
    "json" | "javascript" | "html" | "css" | "sql" | "markdown";
  readonly editorPreset?: "minimal" | "standard" | "comprehensive";
  readonly className?: string;
  readonly currencySymbol?: string;
  readonly otpLength?: number;
  readonly enableTime?: boolean;
  readonly badge?: string;
  readonly render?: FormFieldConfig<any>["render"];
}

export type JsonRowInput = JsonFieldInput | readonly JsonFieldInput[];

export interface JsonGroupInput {
  readonly id: string;
  readonly title?: string;
  readonly description?: string;
  readonly columns?: 1 | 2;
  readonly visibleWhen?: FormCondition<any>;
  readonly fields: readonly JsonRowInput[];
}

export interface JsonSectionInput {
  readonly id: string;
  readonly title?: string;
  readonly description?: string;
  readonly columns?: 1 | 2;
  readonly visibleWhen?: FormCondition<any>;
  readonly fields: readonly JsonRowInput[];
  readonly groups?: readonly JsonGroupInput[];
  readonly collapsible?: boolean;
  readonly defaultCollapsed?: boolean;
  readonly classes?: readonly string[];
  readonly badge?: string;
}

export interface JsonFormDefinitionInput {
  readonly id?: string;
  readonly title?: string;
  readonly description?: string;
  readonly layout?: "relaxed" | "compact";
  readonly columns?: 1 | 2;
  readonly sections: readonly JsonSectionInput[];
  readonly sidebarSections?: readonly JsonSectionInput[];
  readonly inlines?: readonly FormInlineConfig<any>[];
  readonly steps?: readonly FormStepConfig<any>[];
}

type InferFieldBaseValue<F extends JsonFieldInput> = F["type"] extends
  "number" | "currency" | "percentage" | "stepper" | "slider" | "rating"
  ? number
  : F["type"] extends "switch"
    ? boolean
    : F["type"] extends "checkbox-group" | "multi-select" | "tags"
      ? string[]
      : F["type"] extends "checkbox"
        ? F["options"] extends readonly SelectOption[]
          ? string[]
          : boolean
        : F["type"] extends "date-range" | "datetime-range"
          ? { from: string; to?: string }
          : F["type"] extends "file"
            ? File | string | null
            : F["type"] extends "files" | "multi-file"
              ? File[]
              : F["type"] extends "computed"
                ? string | number
                : string;

type ExtractRowFields<R> = R extends readonly (infer F extends JsonFieldInput)[]
  ? F
  : R extends JsonFieldInput
    ? R
    : never;

type ExtractGroupFields<G> = G extends { readonly fields: readonly (infer R)[] }
  ? ExtractRowFields<R>
  : never;

type ExtractSectionFields<S> =
  | (S extends { readonly fields: readonly (infer R)[] }
      ? ExtractRowFields<R>
      : never)
  | (S extends { readonly groups: readonly (infer G)[] }
      ? ExtractGroupFields<G>
      : never);

type ExtractAllDefinitionFields<TDef extends JsonFormDefinitionInput> =
  | ExtractSectionFields<TDef["sections"][number]>
  | (TDef["sidebarSections"] extends readonly (infer S)[]
      ? ExtractSectionFields<S>
      : never);

type IsComputedFieldType<F extends JsonFieldInput> =
  F["type"] extends "computed"
    ? true
    : F["computed"] extends true
      ? true
      : F["excludeFromSubmit"] extends true
        ? true
        : F["compute"] extends string | ((...args: any[]) => any)
          ? true
          : false;

type UnionToIntersection<U> = (U extends any ? (k: U) => void : never) extends (
  k: infer I,
) => void
  ? I
  : never;

type Prettify<T> = { [K in keyof T]: T[K] } & {};

export type InferFormValues<TDef extends JsonFormDefinitionInput> = Prettify<
  UnionToIntersection<
    ExtractAllDefinitionFields<TDef> extends infer F
      ? F extends JsonFieldInput
        ? { [K in F["name"]]: InferFieldBaseValue<F> }
        : never
      : never
  >
> &
  FieldValues;

export type InferSubmitValues<TDef extends JsonFormDefinitionInput> = Prettify<
  UnionToIntersection<
    ExtractAllDefinitionFields<TDef> extends infer F
      ? F extends JsonFieldInput
        ? IsComputedFieldType<F> extends true
          ? unknown
          : { [K in F["name"]]: InferFieldBaseValue<F> }
        : never
      : never
  >
> &
  FieldValues;

/**
 * Identity helper that preserves literal field names & types for compile-time inference
 * while validating the declarative JSON form definition structure.
 */
export function defineFormSchema<const TDef extends JsonFormDefinitionInput>(
  definition: TDef,
): TDef {
  return definition;
}

// ---------------------------------------------------------------------------
// Runtime Compiler (JSON Form Definition -> Zod Schema + Defaults + Fieldsets)
// ---------------------------------------------------------------------------

export function isComputedField(field?: FormFieldConfig<any>): boolean {
  if (!field) return false;
  return Boolean(
    field.type === "computed" ||
    field.computed ||
    field.compute !== undefined ||
    field.excludeFromSubmit,
  );
}

function getRowFields<TFieldValues extends FieldValues>(
  items: FormRowItem<TFieldValues>[] | undefined,
  values?: TFieldValues,
  filterVisible = false,
): FormFieldConfig<TFieldValues>[] {
  if (!items) return [];
  const list: FormFieldConfig<TFieldValues>[] = [];
  for (const item of items) {
    if (Array.isArray(item)) {
      for (const f of item) {
        if (
          !filterVisible ||
          !values ||
          evaluateCondition(f.visibleWhen, values)
        ) {
          list.push(f);
        }
      }
    } else if (item && typeof item === "object" && "name" in item) {
      if (
        !filterVisible ||
        !values ||
        evaluateCondition(item.visibleWhen, values)
      ) {
        list.push(item);
      }
    }
  }
  return list;
}

export function extractFieldsetFields<TFieldValues extends FieldValues>(
  fieldset: FormFieldset<TFieldValues>,
  values?: TFieldValues,
  filterVisible = false,
): FormFieldConfig<TFieldValues>[] {
  if (
    filterVisible &&
    values &&
    !evaluateCondition(fieldset.visibleWhen, values)
  ) {
    return [];
  }

  const direct = getRowFields(fieldset.fields, values, filterVisible);
  const fromGroups: FormFieldConfig<TFieldValues>[] = [];

  if (fieldset.groups) {
    for (const group of fieldset.groups) {
      if (
        filterVisible &&
        values &&
        !evaluateCondition(group.visibleWhen, values)
      ) {
        continue;
      }
      fromGroups.push(...getRowFields(group.fields, values, filterVisible));
    }
  }

  return [...direct, ...fromGroups];
}

function unwrapRule<T>(
  rule: T | { value: T; message?: string } | undefined,
): { value: T; message?: string } | undefined {
  if (rule === undefined) return undefined;
  if (
    typeof rule === "object" &&
    rule !== null &&
    "value" in rule &&
    !(rule instanceof RegExp)
  ) {
    return rule as { value: T; message?: string };
  }
  return { value: rule as T };
}

function isFieldRequired(field: FormFieldConfig<any>): {
  required: boolean;
  message: string;
} {
  const req = field.validation?.required ?? field.required;
  if (typeof req === "string") {
    return { required: true, message: req };
  }
  return {
    required: Boolean(req),
    message: `${field.label} is required`,
  };
}

const NUMERIC_TYPES = new Set<FormFieldType>([
  "number",
  "currency",
  "percentage",
  "stepper",
  "slider",
  "rating",
]);

const ARRAY_TYPES = new Set<FormFieldType>([
  "multi-select",
  "tags",
  "checkbox-group",
  "files",
  "multi-file",
]);

export function compileFieldZodSchema(
  field: FormFieldConfig<any>,
): z.ZodTypeAny {
  if (isComputedField(field)) {
    return z.any().optional();
  }

  const type: FormFieldType = field.type ?? "text";
  const v = field.validation;
  const { required, message: requiredMsg } = isFieldRequired(field);

  if (type === "slider" && field.range) {
    const pair = z.tuple([z.number(), z.number()]);
    return required ? pair : z.union([pair, z.number()]).optional();
  }

  if (NUMERIC_TYPES.has(type)) {
    let numSchema = z.number({
      required_error: requiredMsg,
      invalid_type_error: `${field.label} must be a valid number`,
    });

    const intRule = v?.integer;
    if (intRule) {
      numSchema = numSchema.int(
        typeof intRule === "string"
          ? intRule
          : `${field.label} must be a whole number`,
      );
    }

    const minRule = unwrapRule(v?.min ?? field.min);
    if (minRule !== undefined) {
      numSchema = numSchema.min(
        minRule.value,
        minRule.message ?? `${field.label} must be at least ${minRule.value}`,
      );
    }

    const maxRule = unwrapRule(v?.max ?? field.max);
    if (maxRule !== undefined) {
      numSchema = numSchema.max(
        maxRule.value,
        maxRule.message ?? `${field.label} must be at most ${maxRule.value}`,
      );
    }

    const wrapped = required ? numSchema : numSchema.optional();
    return z.preprocess((raw) => {
      if (
        raw === "" ||
        raw === null ||
        raw === undefined ||
        (typeof raw === "number" && Number.isNaN(raw))
      ) {
        return undefined;
      }
      if (typeof raw === "string") {
        const parsed = Number(raw);
        return Number.isNaN(parsed) ? raw : parsed;
      }
      return raw;
    }, wrapped);
  }

  if (type === "checkbox" && !field.options?.length) {
    const boolSchema = z.boolean();
    if (required) {
      return z
        .boolean()
        .refine((val) => val === true, { message: requiredMsg });
    }
    return boolSchema.optional().default(false);
  }

  if (type === "switch") {
    const boolSchema = z.boolean();
    if (required) {
      return z
        .boolean()
        .refine((val) => val === true, { message: requiredMsg });
    }
    return boolSchema.optional().default(false);
  }

  if (
    type === "checkbox-group" ||
    (type === "checkbox" && Boolean(field.options?.length)) ||
    type === "multi-select" ||
    type === "tags"
  ) {
    let arrSchema = z.array(z.string());
    const minItems = unwrapRule(v?.minItems);
    const maxItems = unwrapRule(v?.maxItems);

    if (required && minItems === undefined) {
      arrSchema = arrSchema.min(1, requiredMsg);
    }
    if (minItems !== undefined) {
      arrSchema = arrSchema.min(
        minItems.value,
        minItems.message ??
          `Select at least ${minItems.value} item${minItems.value === 1 ? "" : "s"}`,
      );
    }
    if (maxItems !== undefined) {
      arrSchema = arrSchema.max(
        maxItems.value,
        maxItems.message ??
          `Select at most ${maxItems.value} item${maxItems.value === 1 ? "" : "s"}`,
      );
    }

    return required ? arrSchema : arrSchema.optional().default([]);
  }

  if (type === "date-range" || type === "datetime-range") {
    const rangeSchema = z.object({
      from: z.string().min(1, requiredMsg),
      to: z.string().optional(),
    });
    if (required) {
      return rangeSchema;
    }
    return z
      .union([
        z.object({
          from: z.string().optional(),
          to: z.string().optional(),
        }),
        z.string(),
      ])
      .optional();
  }

  if (type === "file" || type === "files" || type === "multi-file") {
    const minItems = unwrapRule(v?.minItems);
    const maxItems = unwrapRule(v?.maxItems);
    let fileSchema: z.ZodTypeAny = z.any();

    if (required) {
      fileSchema = fileSchema.refine(
        (val) => {
          if (!val) return false;
          if (Array.isArray(val)) return val.length > 0;
          if (val instanceof FileList) return val.length > 0;
          return true;
        },
        { message: requiredMsg },
      );
    }

    if (minItems !== undefined) {
      fileSchema = fileSchema.refine(
        (val) => {
          const count = Array.isArray(val)
            ? val.length
            : val instanceof FileList
              ? val.length
              : val
                ? 1
                : 0;
          return !required && count === 0 ? true : count >= minItems.value;
        },
        {
          message:
            minItems.message ??
            `Select at least ${minItems.value} file${minItems.value === 1 ? "" : "s"}`,
        },
      );
    }

    if (maxItems !== undefined) {
      fileSchema = fileSchema.refine(
        (val) => {
          const count = Array.isArray(val)
            ? val.length
            : val instanceof FileList
              ? val.length
              : val
                ? 1
                : 0;
          return count <= maxItems.value;
        },
        {
          message:
            maxItems.message ??
            `Select at most ${maxItems.value} file${maxItems.value === 1 ? "" : "s"}`,
        },
      );
    }

    return required ? fileSchema : fileSchema.optional();
  }

  // String-based fields
  let strSchema = z.string({ required_error: requiredMsg });

  if (type === "email" || v?.email) {
    const emailMsg =
      typeof v?.email === "string" ? v.email : "Enter a valid email address";
    strSchema = strSchema.email(emailMsg);
  }

  if (type === "url" || v?.url) {
    const urlMsg = typeof v?.url === "string" ? v.url : "Enter a valid URL";
    strSchema = strSchema.url(urlMsg);
  }

  const minLen = unwrapRule(v?.minLength);
  if (minLen !== undefined) {
    strSchema = strSchema.min(
      minLen.value,
      minLen.message ??
        `${field.label} must be at least ${minLen.value} characters`,
    );
  }

  const maxLen = unwrapRule(v?.maxLength);
  if (maxLen !== undefined) {
    strSchema = strSchema.max(
      maxLen.value,
      maxLen.message ??
        `${field.label} must be at most ${maxLen.value} characters`,
    );
  }

  const patRule = unwrapRule(v?.pattern);
  if (patRule !== undefined) {
    const regex =
      patRule.value instanceof RegExp
        ? patRule.value
        : new RegExp(patRule.value);
    strSchema = strSchema.regex(
      regex,
      patRule.message ?? `${field.label} format is invalid`,
    );
  }

  if (required) {
    return strSchema.min(1, requiredMsg);
  }

  return z.union([z.literal(""), strSchema]).optional();
}

export function extractDefinitionDefaults<TFieldValues extends FieldValues>(
  fields: FormFieldConfig<TFieldValues>[],
): DefaultValues<TFieldValues> {
  const defaults: Record<string, unknown> = {};

  for (const field of fields) {
    if (isComputedField(field)) continue;
    const key = String(field.name);
    if (field.defaultValue !== undefined) {
      defaults[key] = field.defaultValue;
    } else if (
      ARRAY_TYPES.has(field.type ?? "text") ||
      (field.type === "checkbox" && field.options?.length)
    ) {
      defaults[key] = [];
    } else if (field.type === "checkbox" || field.type === "switch") {
      defaults[key] = false;
    } else if (!NUMERIC_TYPES.has(field.type ?? "text")) {
      defaults[key] = "";
    }
  }

  return defaults as DefaultValues<TFieldValues>;
}

export function compileFieldsToZodSchema<TFieldValues extends FieldValues>(
  fields: FormFieldConfig<TFieldValues>[],
): z.ZodTypeAny {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of fields) {
    const key = String(field.name);
    if (!key.includes(".")) {
      shape[key] = compileFieldZodSchema(field);
    }
  }

  const baseSchema = z.object(shape).passthrough();

  const refines = fields.filter(
    (f) => !isComputedField(f) && typeof f.validation?.refine === "function",
  );

  if (refines.length === 0) {
    return baseSchema;
  }

  return baseSchema.superRefine((values, ctx) => {
    for (const field of refines) {
      const key = String(field.name);
      const result = field.validation!.refine!(
        (values as Record<string, unknown>)[key],
        values as Record<string, unknown>,
      );
      if (result !== true) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message:
            typeof result === "string"
              ? result
              : `${field.label} failed validation`,
        });
      }
    }
  });
}

export interface CompiledFormDefinition<
  TFieldValues extends FieldValues = FieldValues,
> {
  schema: z.ZodTypeAny;
  defaultValues: DefaultValues<TFieldValues>;
  fieldsets: FormFieldset<TFieldValues>[];
  sidebarFieldsets: FormFieldset<TFieldValues>[];
  inlines: FormInlineConfig<TFieldValues>[];
  steps: FormStepConfig<TFieldValues>[];
  allFields: FormFieldConfig<TFieldValues>[];
  computedFieldNames: Set<string>;
}

export function compileFormDefinition<
  TDef extends JsonFormDefinitionInput | FormDefinition<any>,
>(
  definition: TDef,
  explicitSchema?: z.ZodTypeAny,
): CompiledFormDefinition<FieldValues> {
  const fieldsets = (definition.sections || []) as FormFieldset<FieldValues>[];
  const sidebarFieldsets = (definition.sidebarSections ||
    []) as FormFieldset<FieldValues>[];
  const inlines = (definition.inlines || []) as FormInlineConfig<FieldValues>[];
  const steps = (definition.steps || []) as FormStepConfig<FieldValues>[];

  const allFields: FormFieldConfig<FieldValues>[] = [
    ...fieldsets.flatMap((fs) => extractFieldsetFields(fs)),
    ...sidebarFieldsets.flatMap((fs) => extractFieldsetFields(fs)),
    ...steps.flatMap((s) =>
      s.fieldsets.flatMap((fs) => extractFieldsetFields(fs)),
    ),
  ];

  const computedFieldNames = new Set<string>(
    allFields.filter(isComputedField).map((f) => String(f.name)),
  );

  const schema = explicitSchema ?? compileFieldsToZodSchema(allFields);
  const defaultValues = extractDefinitionDefaults(allFields);

  return {
    schema,
    defaultValues,
    fieldsets,
    sidebarFieldsets,
    inlines,
    steps,
    allFields,
    computedFieldNames,
  };
}

/**
 * Returns only fields that are currently visible (section, group, and field conditions pass)
 * and NOT calculative-only.
 */
export function getVisibleSubmittableFields<TFieldValues extends FieldValues>(
  fieldsets: FormFieldset<TFieldValues>[],
  sidebarFieldsets: FormFieldset<TFieldValues>[],
  steps: FormStepConfig<TFieldValues>[],
  values: TFieldValues,
): FormFieldConfig<TFieldValues>[] {
  const visibleSteps = steps.filter((s) =>
    evaluateCondition(s.visibleWhen, values),
  );
  const stepFieldsets = visibleSteps.flatMap((s) => s.fieldsets);

  const combined =
    steps.length > 0
      ? [...stepFieldsets, ...sidebarFieldsets]
      : [...fieldsets, ...sidebarFieldsets];

  return combined
    .flatMap((fs) => extractFieldsetFields(fs, values, true))
    .filter((f) => !isComputedField(f));
}

/**
 * Strips hidden conditional fields and calculative-only fields from the submit payload.
 */
export function stripHiddenAndComputedValues<TFieldValues extends FieldValues>(
  values: TFieldValues,
  allFields: FormFieldConfig<TFieldValues>[],
  visibleSubmittableFields: FormFieldConfig<TFieldValues>[],
): TFieldValues {
  const knownManagedNames = new Set(allFields.map((f) => String(f.name)));
  const visibleAllowedNames = new Set(
    visibleSubmittableFields.map((f) => String(f.name)),
  );
  const computedNames = new Set(
    allFields.filter(isComputedField).map((f) => String(f.name)),
  );

  const output: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(values)) {
    if (computedNames.has(key)) {
      continue;
    }
    if (knownManagedNames.has(key) && !visibleAllowedNames.has(key)) {
      continue;
    }
    output[key] = val;
  }

  return output as TFieldValues;
}

export type { FormFieldGroup };
