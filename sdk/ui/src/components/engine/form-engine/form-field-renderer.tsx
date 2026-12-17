import {
  useWatch,
  type UseFormReturn,
  type FieldValues,
} from "react-hook-form";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Lock } from "@phosphor-icons/react";
import { FormFieldControl } from "./field-controls";
import { evaluateCondition } from "./conditions";
import { isComputedField } from "./schema-compiler";
import { cn } from "@/lib/utils";
import type { FormFieldConfig, FormOrientation, FormDensity } from "./types";

export interface FormFieldRendererProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  field: FormFieldConfig<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  orientation?: FormOrientation;
  density?: FormDensity;
  showRequiredIndicator?: boolean;
  className?: string;
}

const COMPOSITE_OR_DISPLAY_TYPES = new Set([
  "readonly",
  "computed",
  "radio-cards",
  "radio",
  "checkbox-group",
  "rating",
  "slider",
  "custom",
]);

function getFieldRequired(field: FormFieldConfig<any>): boolean {
  return Boolean(field.required || field.validation?.required);
}

function getFieldError(
  errors: Record<string, unknown>,
  fieldName: string,
): string | undefined {
  const direct = errors[fieldName];
  if (direct && typeof direct === "object" && "message" in direct && typeof direct.message === "string") {
    return direct.message;
  }
  const parts = fieldName.split(".");
  let current: unknown = errors;
  for (const part of parts) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  if (current && typeof current === "object" && "message" in current && typeof current.message === "string") {
    return current.message;
  }
  return undefined;
}

function FieldLabelBlock({
  field,
  fieldName,
  labelSize,
  descSize,
  showEncryptedBadge,
  isRequired,
}: {
  field: FormFieldConfig<any>;
  fieldName: string;
  labelSize: string;
  descSize: string;
  showEncryptedBadge: boolean;
  isRequired: boolean;
}) {
  const isCompositeOrDisplay = COMPOSITE_OR_DISPLAY_TYPES.has(field.type ?? "");
  const subtitle = field.description || field.helpText;

  return (
    <FieldContent className="w-full gap-0.5">
      <div className="flex w-full items-center gap-1.5 flex-wrap">
        <FieldLabel
          htmlFor={isCompositeOrDisplay ? undefined : fieldName}
          className={cn(labelSize, "gap-0.5 text-foreground font-sans")}
        >
          <span>{field.label}</span>
          {isRequired && (
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          )}
        </FieldLabel>
        {field.badge && (
          <Badge variant="secondary" className="font-mono text-[9px] px-1 py-0">
            {field.badge}
          </Badge>
        )}
        {showEncryptedBadge && (
          <Badge
            variant="outline"
            className="gap-1 font-mono text-[9px] text-muted-foreground border-border/80 px-1 py-0"
            title="Encrypted & excluded from URL parameters"
          >
            <Lock className="size-2.5 text-muted-foreground" />
            <span>Encrypted</span>
          </Badge>
        )}
        {field.labelAction && (
          <div className="ml-auto flex items-center">{field.labelAction}</div>
        )}
      </div>
      {subtitle && (
        <FieldDescription className={cn(descSize, "font-sans leading-tight")}>
          {subtitle}
        </FieldDescription>
      )}
    </FieldContent>
  );
}

function ConditionalFieldGuard<TFieldValues extends FieldValues>({
  field,
  form,
  orientation,
  density,
  showRequiredIndicator,
  className,
}: FormFieldRendererProps<TFieldValues>) {
  const values = useWatch({ control: form.control }) as TFieldValues;
  if (!evaluateCondition(field.visibleWhen, values)) {
    return null;
  }
  return (
    <FormFieldRendererInner
      field={field}
      form={form}
      orientation={orientation}
      density={density}
      showRequiredIndicator={showRequiredIndicator}
      className={className}
    />
  );
}

function HorizontalFieldRow({
  labelNode,
  renderedControl,
  error,
  disabled,
  isInlineToggle,
  className,
}: {
  labelNode: React.ReactNode;
  renderedControl: React.ReactNode;
  error?: string;
  disabled?: boolean;
  isInlineToggle?: boolean;
  className?: string;
}) {
  return (
    <Field
      orientation="horizontal"
      data-invalid={Boolean(error) || undefined}
      data-disabled={Boolean(disabled) || undefined}
      className={cn(
        "grid gap-x-4 gap-y-1.5 font-sans min-w-0",
        isInlineToggle
          ? "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-12 items-center sm:items-start"
          : "grid-cols-1 sm:grid-cols-12",
        !isInlineToggle && (labelNode ? "items-start" : "items-center"),
        className,
      )}
    >
      {labelNode ? (
        <div className="sm:col-span-6 sm:pt-1 min-w-0">{labelNode}</div>
      ) : (
        <div className="hidden sm:block sm:col-span-6 min-w-0" />
      )}
      <div
        className={cn(
          "sm:col-span-6 flex flex-col gap-1 min-w-0",
          isInlineToggle && "justify-self-end sm:justify-self-auto",
        )}
      >
        {renderedControl}
        <FieldError className="text-[11px] font-mono">{error}</FieldError>
      </div>
    </Field>
  );
}

function getFieldLayoutMeta(
  field: FormFieldConfig<any>,
  density: FormDensity,
  orientation?: FormOrientation,
) {
  const isCompact = density === "compact";
  const isLabelOnLeft = orientation ? orientation === "horizontal" : !isCompact;
  const isSingleBooleanToggle =
    (field.type === "checkbox" && !field.options?.length) ||
    field.type === "switch";
  const isSensitive = Boolean(
    field.isSensitive || field.type === "password" || field.type === "otp",
  );
  const showEncryptedBadge = isSensitive && field.type !== "password";
  const isComputed = isComputedField(field);
  return {
    isCompact,
    isLabelOnLeft,
    showExternalLabel:
      !isSingleBooleanToggle || (field.type === "switch" && isLabelOnLeft),
    inputHeight: isCompact ? "h-8 text-xs" : "h-9 text-sm",
    descSize: isCompact ? "text-[11px]" : "text-xs",
    showEncryptedBadge,
    isComputed,
    isRequired: !isComputed && getFieldRequired(field),
  };
}

function FormFieldRendererInner<
  TFieldValues extends FieldValues = FieldValues,
>({
  field,
  form,
  orientation,
  density = "relaxed",
  showRequiredIndicator = true,
  className,
}: FormFieldRendererProps<TFieldValues>) {
  const fieldName = String(field.name);
  const error = getFieldError(
    form.formState.errors as Record<string, any>,
    fieldName,
  );
  const meta = getFieldLayoutMeta(field, density, orientation);

  const renderedControl = (
    <FormFieldControl
      field={field}
      form={form}
      fieldName={fieldName}
      inputHeight={meta.inputHeight}
      isCompact={meta.isCompact}
      error={error}
      orientation={orientation}
      density={density}
    />
  );

  if (field.hideLabel) {
    return (
      <Field
        orientation="vertical"
        data-invalid={Boolean(error) || undefined}
        data-disabled={Boolean(field.disabled) || undefined}
        className={cn("gap-1 font-sans min-w-0", className)}
      >
        {renderedControl}
        <FieldError className="text-[11px] font-mono">{error}</FieldError>
      </Field>
    );
  }

  const showRequired =
    (field.showRequiredIndicator ?? showRequiredIndicator) && meta.isRequired;

  const labelNode = meta.showExternalLabel ? (
    <FieldLabelBlock
      field={field}
      fieldName={fieldName}
      labelSize="text-xs font-medium"
      descSize={meta.descSize}
      showEncryptedBadge={meta.showEncryptedBadge}
      isRequired={showRequired}
    />
  ) : null;

  if (meta.isLabelOnLeft) {
    return (
      <HorizontalFieldRow
        labelNode={labelNode}
        renderedControl={renderedControl}
        error={error}
        disabled={field.disabled}
        isInlineToggle={field.type === "switch"}
        className={className}
      />
    );
  }

  return (
    <Field
      orientation="vertical"
      data-invalid={Boolean(error) || undefined}
      data-disabled={Boolean(field.disabled) || undefined}
      className={cn("gap-1.5 font-sans min-w-0", className)}
    >
      {labelNode}
      {renderedControl}
      <FieldError className="text-[11px] font-mono">{error}</FieldError>
    </Field>
  );
}

export function FormFieldRenderer<
  TFieldValues extends FieldValues = FieldValues,
>(props: FormFieldRendererProps<TFieldValues>) {
  if (props.field.visibleWhen) {
    return <ConditionalFieldGuard {...props} />;
  }
  return <FormFieldRendererInner {...props} />;
}
