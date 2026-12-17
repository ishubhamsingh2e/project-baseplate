import { useEffect, useRef, useState } from "react";
import {
  useWatch,
  type UseFormReturn,
  type FieldValues,
  type DefaultValues,
} from "react-hook-form";
import type {
  FormFieldConfig,
  FormFieldset,
  FormStepConfig,
  FormRowItem,
} from "./types";
import { extractFieldsetFields, isComputedField } from "./schema-compiler";

/**
 * Recursively extracts all individual field configurations into a flat array.
 */
export function extractFieldsList<TFieldValues extends FieldValues>(
  fieldsets?: FormFieldset<TFieldValues>[],
  steps?: FormStepConfig<TFieldValues>[],
  directFields?: FormFieldConfig<TFieldValues>[],
): FormFieldConfig<TFieldValues>[] {
  const result: FormFieldConfig<TFieldValues>[] = [];

  const processRowItem = (item: FormRowItem<TFieldValues>) => {
    if (Array.isArray(item)) {
      item.forEach((subItem) => processRowItem(subItem));
    } else if (item && typeof item === "object" && "name" in item) {
      result.push(item);
    }
  };

  if (directFields) {
    directFields.forEach(processRowItem);
  }

  if (fieldsets) {
    fieldsets.forEach((fs) => {
      result.push(...extractFieldsetFields(fs));
    });
  }

  if (steps) {
    steps.forEach((step) => {
      step.fieldsets.forEach((fs) => {
        result.push(...extractFieldsetFields(fs));
      });
    });
  }

  return result;
}

/**
 * Checks whether a given field configuration is sensitive or excluded from URL sync.
 */
export function isFieldExcludedFromUrl(field?: FormFieldConfig<any>): boolean {
  if (!field) return false;
  if (field.isSensitive || field.excludeFromUrl || isComputedField(field))
    return true;
  if (
    field.type === "password" ||
    field.type === "otp" ||
    field.type === "file"
  )
    return true;
  return false;
}

/**
 * Hook to rehydrate initial form default values from URL query parameters.
 */
export function useRehydratedDefaults<TFieldValues extends FieldValues>(
  defaultValues: DefaultValues<TFieldValues> | undefined,
  fields: FormFieldConfig<TFieldValues>[],
  syncWithUrl = true,
  urlPrefix = "f_",
): DefaultValues<TFieldValues> {
  const [initialDefaults] = useState<DefaultValues<TFieldValues>>(() => {
    if (!syncWithUrl || typeof window === "undefined") {
      return defaultValues || ({} as DefaultValues<TFieldValues>);
    }

    const searchParams = new URLSearchParams(window.location.search);
    const rehydrated = { ...(defaultValues || {}) } as Record<string, any>;

    fields.forEach((field) => {
      if (isFieldExcludedFromUrl(field)) return;

      const paramKey = `${urlPrefix}${String(field.name)}`;
      if (searchParams.has(paramKey)) {
        const raw = searchParams.get(paramKey);
        if (raw !== null) {
          if (
            field.type === "number" ||
            field.type === "currency" ||
            field.type === "percentage" ||
            field.type === "stepper"
          ) {
            const num = Number(raw);
            if (!isNaN(num)) rehydrated[field.name as string] = num;
          } else if (field.type === "checkbox" || field.type === "switch") {
            rehydrated[field.name as string] = raw === "true";
          } else {
            rehydrated[field.name as string] = raw;
          }
        }
      }
    });

    return rehydrated as DefaultValues<TFieldValues>;
  });

  return initialDefaults;
}

/**
 * Hook that keeps non-sensitive form state synchronized with the URL.
 */
export function useFormUrlSync<TFieldValues extends FieldValues>(
  form: UseFormReturn<TFieldValues>,
  fields: FormFieldConfig<TFieldValues>[],
  enabled = true,
  debounceMs = 300,
  urlPrefix = "f_",
) {
  const fieldsMap = useRef<Map<string, FormFieldConfig<TFieldValues>>>(
    new Map(),
  );
  const hasMountedRef = useRef(false);
  const watchedValues = useWatch({ control: form.control });

  useEffect(() => {
    fieldsMap.current.clear();
    fields.forEach((f) => fieldsMap.current.set(String(f.name), f));
  }, [fields]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    const timer = setTimeout(() => {
      const currentUrl = new URL(window.location.href);
      const params = currentUrl.searchParams;

      // Remove any existing prefixed keys to ensure clean state
      Array.from(params.keys()).forEach((key) => {
        if (key.startsWith(urlPrefix)) {
          params.delete(key);
        }
      });

      // Serialize non-sensitive values
      Object.entries(watchedValues).forEach(([fieldName, val]) => {
        const fieldConfig = fieldsMap.current.get(fieldName);

        if (isFieldExcludedFromUrl(fieldConfig)) {
          return;
        }

        if (
          val === undefined ||
          val === null ||
          val === "" ||
          typeof val === "function"
        ) {
          return;
        }

        if (
          val instanceof File ||
          val instanceof FileList ||
          (Array.isArray(val) && val.some((item) => item instanceof File))
        ) {
          return;
        }

        const paramKey = `${urlPrefix}${fieldName}`;
        if (typeof val === "object" && !(val instanceof Date)) {
          try {
            params.set(paramKey, JSON.stringify(val));
          } catch {
            // ignore non-serializable objects
          }
        } else {
          params.set(paramKey, String(val));
        }
      });

      const newSearch = params.toString();
      const newUrl = `${currentUrl.pathname}${newSearch ? `?${newSearch}` : ""}${currentUrl.hash}`;

      window.history.replaceState(window.history.state, "", newUrl);
    }, debounceMs);

    return () => clearTimeout(timer);
  }, [watchedValues, enabled, debounceMs, urlPrefix]);
}
