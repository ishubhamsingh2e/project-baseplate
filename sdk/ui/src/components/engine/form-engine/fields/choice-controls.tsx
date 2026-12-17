import {
  Controller,
  type UseFormReturn,
  type FieldValues,
} from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Star } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import type { FormFieldConfig, FormOrientation, FormDensity } from "../types";

export interface ChoiceControlProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  field: FormFieldConfig<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  fieldName: string;
  inputHeight: string;
  isCompact: boolean;
  error?: string;
  orientation?: FormOrientation;
  density?: FormDensity;
}

export function CheckboxGroupFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
}: ChoiceControlProps<TFieldValues>) {
  const isHorizontal = field.optionsLayout === "horizontal";

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => {
        const selected: string[] = Array.isArray(value) ? value : [];
        const selectedSet = new Set(selected);

        const toggleOption = (optVal: string, checked: boolean) => {
          if (checked) {
            if (!selectedSet.has(optVal)) onChange([...selected, optVal]);
          } else {
            onChange(selected.filter((v) => v !== optVal));
          }
        };

        return (
          <FieldGroup
            data-slot="checkbox-group"
            className={cn(
              isHorizontal
                ? "flex flex-row flex-wrap items-center gap-x-5 gap-y-2 pt-1"
                : "flex flex-col gap-2.5 pt-1",
            )}
          >
            {field.options?.map((opt) => {
              const optId = `${fieldName}-${opt.value}`;
              const isChecked = selectedSet.has(opt.value);
              return (
                <Field
                  key={opt.value}
                  orientation="horizontal"
                  className={cn(
                    "gap-2 items-start",
                    isHorizontal ? "w-auto" : "w-full",
                  )}
                >
                  <Checkbox
                    id={optId}
                    checked={isChecked}
                    onCheckedChange={(checked) =>
                      toggleOption(opt.value, Boolean(checked))
                    }
                    disabled={field.disabled || field.readOnly || opt.disabled}
                    className="mt-0.5"
                  />
                  <FieldContent className="gap-0">
                    <FieldLabel
                      htmlFor={optId}
                      className="text-xs font-medium cursor-pointer"
                    >
                      {opt.label}
                    </FieldLabel>
                    {opt.description && (
                      <FieldDescription className="text-[11px] leading-tight">
                        {opt.description}
                      </FieldDescription>
                    )}
                  </FieldContent>
                </Field>
              );
            })}
          </FieldGroup>
        );
      }}
    />
  );
}

export function CheckboxFieldControl<TFieldValues extends FieldValues>(
  props: ChoiceControlProps<TFieldValues>,
) {
  if (props.field.options && props.field.options.length > 0) {
    return <CheckboxGroupFieldControl {...props} />;
  }

  const { field, form, fieldName } = props;
  const isRequired = Boolean(field.required || field.validation?.required);

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <Field orientation="horizontal" className="gap-2 items-start pt-1">
          <Checkbox
            id={fieldName}
            checked={Boolean(value)}
            onCheckedChange={(checked) => onChange(Boolean(checked))}
            disabled={field.disabled || field.readOnly}
            className="mt-0.5"
          />
          <FieldContent className="gap-0.5">
            <FieldLabel
              htmlFor={fieldName}
              className="text-xs font-medium text-foreground cursor-pointer"
            >
              <span>{field.label}</span>
              {isRequired && (
                <span className="text-destructive ml-0.5" aria-hidden="true">
                  *
                </span>
              )}
            </FieldLabel>
            {field.description && (
              <FieldDescription className="text-[11px] leading-tight">
                {field.description}
              </FieldDescription>
            )}
          </FieldContent>
        </Field>
      )}
    />
  );
}

export function SwitchFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  orientation,
  density = "relaxed",
}: ChoiceControlProps<TFieldValues>) {
  const isRequired = Boolean(field.required || field.validation?.required);
  const isLabelOnLeft = orientation
    ? orientation === "horizontal"
    : density !== "compact";

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) =>
        isLabelOnLeft ? (
          <div className="flex items-center justify-end min-h-9">
            <Switch
              id={fieldName}
              checked={Boolean(value)}
              onCheckedChange={(checked) => onChange(Boolean(checked))}
              disabled={field.disabled || field.readOnly}
            />
          </div>
        ) : (
          <Field
            orientation="horizontal"
            className="justify-between rounded-md border border-border p-3 bg-card"
          >
            <FieldContent className="gap-0.5">
              <FieldLabel
                htmlFor={fieldName}
                className="text-xs font-medium text-foreground cursor-pointer"
              >
                <span>{field.label}</span>
                {isRequired && (
                  <span className="text-destructive ml-0.5" aria-hidden="true">
                    *
                  </span>
                )}
              </FieldLabel>
              {field.description && (
                <FieldDescription className="text-[11px]">
                  {field.description}
                </FieldDescription>
              )}
            </FieldContent>
            <Switch
              id={fieldName}
              checked={Boolean(value)}
              onCheckedChange={(checked) => onChange(Boolean(checked))}
              disabled={field.disabled || field.readOnly}
            />
          </Field>
        )
      }
    />
  );
}

export function RadioGroupFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
}: ChoiceControlProps<TFieldValues>) {
  const isHorizontal = field.optionsLayout === "horizontal";

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <RadioGroup
          value={value || ""}
          onValueChange={onChange}
          disabled={field.disabled || field.readOnly}
          className={cn(
            isHorizontal
              ? "flex flex-row flex-wrap items-center gap-x-5 gap-y-2 pt-1"
              : "grid gap-2 pt-1",
          )}
        >
          {field.options?.map((opt) => {
            const optId = `${fieldName}-${opt.value}`;
            return (
              <Field
                key={opt.value}
                orientation="horizontal"
                className={cn(
                  "gap-2 items-center",
                  isHorizontal ? "w-auto" : "w-full",
                )}
              >
                <RadioGroupItem
                  value={opt.value}
                  id={optId}
                  disabled={opt.disabled}
                />
                <FieldLabel
                  htmlFor={optId}
                  className="text-xs font-medium cursor-pointer"
                >
                  {opt.label}
                </FieldLabel>
              </Field>
            );
          })}
        </RadioGroup>
      )}
    />
  );
}

export function RadioCardsFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
}: ChoiceControlProps<TFieldValues>) {
  const isVertical = field.optionsLayout === "vertical";

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <RadioGroup
          value={value || ""}
          onValueChange={onChange}
          disabled={field.disabled || field.readOnly}
          className={cn(
            "pt-1 gap-2.5",
            isVertical ? "grid grid-cols-1" : "grid grid-cols-1 sm:grid-cols-2",
          )}
        >
          {field.options?.map((opt) => {
            const optId = `${fieldName}-card-${opt.value}`;
            return (
              <FieldLabel
                key={opt.value}
                htmlFor={optId}
                className="cursor-pointer font-normal"
              >
                <Field orientation="horizontal" className="items-start gap-3">
                  <RadioGroupItem
                    value={opt.value}
                    id={optId}
                    disabled={opt.disabled}
                    className="mt-0.5"
                  />
                  <FieldContent className="gap-0.5 min-w-0">
                    <FieldTitle className="text-xs font-semibold text-foreground">
                      {opt.icon}
                      <span>{opt.label}</span>
                      {opt.badge && (
                        <Badge
                          variant="secondary"
                          className="font-mono text-[9px] px-1 py-0 ml-auto"
                        >
                          {opt.badge}
                        </Badge>
                      )}
                    </FieldTitle>
                    {opt.description && (
                      <FieldDescription className="text-[11px] leading-tight">
                        {opt.description}
                      </FieldDescription>
                    )}
                  </FieldContent>
                </Field>
              </FieldLabel>
            );
          })}
        </RadioGroup>
      )}
    />
  );
}

export function RatingFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
}: ChoiceControlProps<TFieldValues>) {
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value = 0, onChange } }) => {
        const currentRating = Number(value) || 0;
        return (
          <div
            className="flex items-center gap-1 pt-1 outline-none"
            role="radiogroup"
            aria-label={field.label}
            onKeyDown={(e) => {
              if (field.disabled || field.readOnly) return;
              if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                e.preventDefault();
                onChange(Math.min(5, currentRating + 1));
              } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                e.preventDefault();
                onChange(Math.max(1, currentRating - 1));
              }
            }}
          >
            {[1, 2, 3, 4, 5].map((star) => (
              <Button
                key={star}
                type="button"
                variant="ghost"
                size="icon-xs"
                role="radio"
                aria-checked={star === currentRating}
                aria-label={`${star} of 5 stars`}
                title={`${star} star${star > 1 ? "s" : ""}`}
                disabled={field.disabled || field.readOnly}
                onClick={() => onChange(star)}
                className="cursor-pointer transition-transform hover:scale-110"
              >
                <Star
                  weight={star <= currentRating ? "fill" : "regular"}
                  className={cn(
                    "size-4",
                    star <= currentRating
                      ? "text-amber-500"
                      : "text-muted-foreground/40",
                  )}
                />
              </Button>
            ))}
            <span className="font-mono text-xs text-muted-foreground ml-2">
              ({currentRating}/5)
            </span>
          </div>
        );
      }}
    />
  );
}

export function NativeSelectFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  isCompact,
}: ChoiceControlProps<TFieldValues>) {
  return (
    <NativeSelect
      id={fieldName}
      size={isCompact ? "sm" : "default"}
      disabled={field.disabled || field.readOnly}
      className={cn("w-full", inputHeight)}
      {...form.register(field.name)}
    >
      {field.placeholder && (
        <NativeSelectOption value="">{field.placeholder}</NativeSelectOption>
      )}
      {field.options?.map((opt) => (
        <NativeSelectOption
          key={opt.value}
          value={opt.value}
          disabled={opt.disabled}
        >
          {opt.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

export function ComboboxFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
}: ChoiceControlProps<TFieldValues>) {
  const options = field.options ?? [];

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => {
        const selectedOpt = options.find((o) => o.value === value) ?? null;
        return (
          <Combobox
            items={options}
            value={selectedOpt}
            itemToStringLabel={(item) => item?.label ?? ""}
            onValueChange={(nextOpt) => onChange(nextOpt?.value ?? "")}
            disabled={field.disabled || field.readOnly}
          >
            <ComboboxInput
              id={fieldName}
              placeholder={field.placeholder || "Search options..."}
              showClear={Boolean(selectedOpt)}
              disabled={field.disabled || field.readOnly}
              className={cn("w-full bg-background", inputHeight)}
            />
            <ComboboxContent>
              <ComboboxEmpty>No matching option.</ComboboxEmpty>
              <ComboboxList>
                {(opt: (typeof options)[number]) => (
                  <ComboboxItem
                    key={opt.value}
                    value={opt}
                    disabled={opt.disabled}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {opt.icon}
                      <span className="truncate">{opt.label}</span>
                      {opt.badge && (
                        <Badge
                          variant="secondary"
                          className="ml-auto font-mono text-[9px] px-1 py-0"
                        >
                          {opt.badge}
                        </Badge>
                      )}
                    </div>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        );
      }}
    />
  );
}
