import { useState, type ComponentType } from "react";
import {
  Controller,
  type UseFormReturn,
  type FieldValues,
} from "react-hook-form";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupButton,
} from "@/components/ui/input-group";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { X, Copy, Check } from "@phosphor-icons/react";
import { DateTimePickerField } from "./fields/datetime-picker-field";
import { DateRangePickerField } from "./fields/date-range-picker-field";
import { ShadcnSelectField } from "./fields/shadcn-select-field";
import { MultiSelectField } from "./fields/multi-select-field";
import { SingleFileInput } from "./fields/single-file-field";
import { MultiFileSortableField } from "./fields/multi-file-field";
import { ComputedFieldControl } from "./fields/computed-field";
import { LazyCodeEditorField } from "./fields/lazy-code-editor";
import { LazyWysiwygEditorField } from "./fields/lazy-wysiwyg-editor";
import {
  CurrencyFieldControl,
  DefaultInputControl,
  NumberFieldControl,
  PasswordFieldControl,
  SliderFieldControl,
  StepperFieldControl,
  TelFieldControl,
  TextareaFieldControl,
  UrlFieldControl,
} from "./fields/input-controls";
import {
  CheckboxFieldControl,
  CheckboxGroupFieldControl,
  ComboboxFieldControl,
  NativeSelectFieldControl,
  RadioCardsFieldControl,
  RadioGroupFieldControl,
  RatingFieldControl,
  SwitchFieldControl,
} from "./fields/choice-controls";
import { cn } from "@/lib/utils";
import type { FormFieldConfig, FormOrientation, FormDensity } from "./types";

export interface FieldControlContext<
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

function TagsFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
}: FieldControlContext<TFieldValues>) {
  const [tagInput, setTagInput] = useState("");

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value = [], onChange } }) => {
        const tags: string[] = Array.isArray(value) ? value : [];
        return (
          <div className="space-y-1.5">
            {tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {tags.map((t, idx) => (
                  <Badge
                    key={t}
                    variant="secondary"
                    className="gap-1 font-mono text-[10px] py-0 px-1.5"
                  >
                    <span>{t}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Remove tag ${t}`}
                      onClick={() => onChange(tags.filter((_, i) => i !== idx))}
                      className="size-4 p-0 text-muted-foreground hover:text-destructive cursor-pointer"
                    >
                      <X className="size-2.5" />
                    </Button>
                  </Badge>
                ))}
              </div>
            )}
            <InputGroup className={cn(inputHeight, "bg-background")}>
              <InputGroupInput
                id={fieldName}
                type="text"
                value={tagInput}
                disabled={field.disabled || field.readOnly}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    const trimmed = tagInput.trim();
                    if (trimmed && !tags.includes(trimmed)) {
                      onChange([...tags, trimmed]);
                      setTagInput("");
                    }
                  } else if (
                    e.key === "Backspace" &&
                    !tagInput &&
                    tags.length > 0
                  ) {
                    e.preventDefault();
                    onChange(tags.slice(0, -1));
                  }
                }}
                placeholder={
                  tags.length === 0
                    ? "Type and press Enter to add..."
                    : "Add tag..."
                }
                className="text-xs"
              />
            </InputGroup>
          </div>
        );
      }}
    />
  );
}

function ReadonlyFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
}: FieldControlContext<TFieldValues>) {
  const [copied, setCopied] = useState(false);
  const currentVal = form.watch(field.name);

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <InputGroup className="h-8 bg-muted/20">
      <InputGroupInput
        readOnly
        aria-readonly="true"
        value={String(currentVal || "—")}
        className="font-mono text-xs text-foreground cursor-default"
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          onClick={() => handleCopy(String(currentVal || ""))}
          title="Copy value"
          aria-label="Copy value"
          className="cursor-pointer"
        >
          {copied ? (
            <Check className="size-3 text-emerald-500" />
          ) : (
            <Copy className="size-3 text-muted-foreground" />
          )}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

function OtpFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
}: FieldControlContext<TFieldValues>) {
  const length = field.otpLength || 6;
  const slotKeys = Array.from(
    { length },
    (_, idx) => `${fieldName}-otp-${idx}`,
  );

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <div className="pt-1">
          <InputOTP
            id={fieldName}
            maxLength={length}
            value={value || ""}
            onChange={onChange}
            disabled={field.disabled || field.readOnly}
          >
            <InputOTPGroup>
              {slotKeys.map((slotKey, i) => (
                <InputOTPSlot
                  key={slotKey}
                  index={i}
                  className="font-mono text-xs size-8"
                />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
      )}
    />
  );
}

function PercentageFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  error,
}: FieldControlContext<TFieldValues>) {
  return (
    <InputGroup className={cn(inputHeight, "bg-background")}>
      <InputGroupInput
        id={fieldName}
        type="number"
        step={field.step || 1}
        min={field.min ?? 0}
        max={field.max ?? 100}
        placeholder={field.placeholder || "0"}
        readOnly={field.readOnly}
        disabled={field.disabled}
        aria-invalid={Boolean(error)}
        className="font-mono text-xs tabular-nums"
        {...form.register(field.name, { valueAsNumber: true })}
      />
      <InputGroupAddon align="inline-end">
        <span className="font-mono text-xs text-muted-foreground">%</span>
      </InputGroupAddon>
    </InputGroup>
  );
}

function SelectFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  isCompact,
}: FieldControlContext<TFieldValues>) {
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <ShadcnSelectField
          id={fieldName}
          value={value}
          onChange={onChange}
          options={field.options}
          placeholder={field.placeholder}
          disabled={field.disabled || field.readOnly}
          size={isCompact ? "sm" : "default"}
          inputHeight={inputHeight}
        />
      )}
    />
  );
}

function MultiSelectFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
}: FieldControlContext<TFieldValues>) {
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <MultiSelectField
          id={fieldName}
          value={value}
          onChange={onChange}
          options={field.options}
          placeholder={field.placeholder}
          disabled={field.disabled || field.readOnly}
          className={field.className}
        />
      )}
    />
  );
}

function DateFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
}: FieldControlContext<TFieldValues>) {
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <DateTimePickerField
          id={fieldName}
          value={value}
          onChange={onChange}
          enableTime={field.type === "datetime-local"}
          placeholder={field.placeholder}
          disabled={field.disabled}
          readOnly={field.readOnly}
          inputHeight={inputHeight}
        />
      )}
    />
  );
}

function DateRangeFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
}: FieldControlContext<TFieldValues>) {
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <DateRangePickerField
          id={fieldName}
          value={value}
          onChange={onChange}
          enableTime={field.enableTime || field.type === "datetime-range"}
          placeholder={field.placeholder}
          disabled={field.disabled}
          readOnly={field.readOnly}
          inputHeight={inputHeight}
        />
      )}
    />
  );
}

function MultiFileFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  error,
}: FieldControlContext<TFieldValues>) {
  const handleFileError = (message: string | null) => {
    if (message) {
      form.setError(field.name, { type: "validate", message });
    } else {
      form.clearErrors(field.name);
    }
  };

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <MultiFileSortableField
          id={fieldName}
          value={value}
          onChange={onChange}
          onError={handleFileError}
          error={error}
          accept={field.accept}
          maxFiles={field.maxFiles}
          maxSizeBytes={field.maxSizeBytes}
          uploadMode={field.uploadMode}
          onUpload={field.onUpload}
          disabled={field.disabled}
          readOnly={field.readOnly}
          className={field.className}
        />
      )}
    />
  );
}

function FileFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  error,
}: FieldControlContext<TFieldValues>) {
  const handleFileError = (message: string | null) => {
    if (message) {
      form.setError(field.name, { type: "validate", message });
    } else {
      form.clearErrors(field.name);
    }
  };

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) =>
        field.multiple ? (
          <MultiFileSortableField
            id={fieldName}
            value={value}
            onChange={onChange}
            onError={handleFileError}
            error={error}
            accept={field.accept}
            maxFiles={field.maxFiles}
            maxSizeBytes={field.maxSizeBytes}
            uploadMode={field.uploadMode}
            onUpload={field.onUpload}
            disabled={field.disabled}
            readOnly={field.readOnly}
            className={field.className}
          />
        ) : (
          <SingleFileInput
            id={fieldName}
            value={value}
            onChange={onChange}
            onError={handleFileError}
            error={error}
            accept={field.accept}
            maxSizeBytes={field.maxSizeBytes}
            uploadMode={field.uploadMode}
            onUpload={field.onUpload}
            placeholder={field.placeholder}
            disabled={field.disabled}
            readOnly={field.readOnly}
            inputHeight={inputHeight}
            className={field.className}
          />
        )
      }
    />
  );
}

function CodeFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
}: FieldControlContext<TFieldValues>) {
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <LazyCodeEditorField
          id={fieldName}
          value={value}
          onChange={onChange}
          language={
            field.codeLanguage ?? (field.type === "json" ? "json" : "json")
          }
          readOnly={field.readOnly}
          disabled={field.disabled}
          className={field.className}
        />
      )}
    />
  );
}

function WysiwygFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
}: FieldControlContext<TFieldValues>) {
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <LazyWysiwygEditorField
          id={fieldName}
          value={value}
          onChange={onChange}
          preset={field.editorPreset}
          placeholder={field.placeholder}
          readOnly={field.readOnly}
          disabled={field.disabled}
          className={field.className}
        />
      )}
    />
  );
}

function CustomFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  error,
  orientation,
  density,
}: FieldControlContext<TFieldValues>) {
  if (!field.render) return null;
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => (
        <>
          {field.render!({
            field,
            form,
            value,
            onChange,
            error,
            orientation,
            density,
          })}
        </>
      )}
    />
  );
}

const FIELD_CONTROL_MAP: Record<
  string,
  ComponentType<FieldControlContext<FieldValues>>
> = {
  number: NumberFieldControl,
  password: PasswordFieldControl,
  currency: CurrencyFieldControl,
  percentage: PercentageFieldControl,
  stepper: StepperFieldControl,
  select: SelectFieldControl,
  "native-select": NativeSelectFieldControl,
  combobox: ComboboxFieldControl,
  "multi-select": MultiSelectFieldControl,
  date: DateFieldControl,
  "datetime-local": DateFieldControl,
  "date-range": DateRangeFieldControl,
  "datetime-range": DateRangeFieldControl,
  url: UrlFieldControl,
  tel: TelFieldControl,
  textarea: TextareaFieldControl,
  markdown: TextareaFieldControl,
  wysiwyg: WysiwygFieldControl,
  richtext: WysiwygFieldControl,
  code: CodeFieldControl,
  json: CodeFieldControl,
  "radio-cards": RadioCardsFieldControl,
  tags: TagsFieldControl,
  rating: RatingFieldControl,
  readonly: ReadonlyFieldControl,
  computed: ComputedFieldControl,
  checkbox: CheckboxFieldControl,
  "checkbox-group": CheckboxGroupFieldControl,
  switch: SwitchFieldControl,
  radio: RadioGroupFieldControl,
  slider: SliderFieldControl,
  otp: OtpFieldControl,
  files: MultiFileFieldControl,
  "multi-file": MultiFileFieldControl,
  file: FileFieldControl,
  custom: CustomFieldControl,
};

export function FormFieldControl<TFieldValues extends FieldValues>(
  ctx: FieldControlContext<TFieldValues>,
) {
  if (ctx.field.compute !== undefined && ctx.field.type !== "custom") {
    return <ComputedFieldControl {...ctx} />;
  }
  const ControlComponent =
    (ctx.field.type && FIELD_CONTROL_MAP[ctx.field.type]) ||
    DefaultInputControl;
  return (
    <ControlComponent
      {...(ctx as unknown as FieldControlContext<FieldValues>)}
    />
  );
}
