import { useState } from "react";
import {
  Controller,
  useWatch,
  type UseFormReturn,
  type FieldValues,
} from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { FieldGroup } from "@/components/ui/field";
import {
  Eye,
  EyeSlash as EyeOff,
  Link as Link2,
  Minus,
  Plus,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { filterCountryCodes, getCountryFlag } from "./country-codes";
import type { FormFieldConfig, FormOrientation, FormDensity } from "../types";

export interface InputControlProps<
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

const NO_SPINNER_CLASS =
  "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

function computePasswordStrength(password: string): {
  score: number;
  label: string;
  barClass: string;
} {
  if (!password) return { score: 0, label: "", barClass: "bg-muted" };
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1)
    return { score: 1, label: "Weak", barClass: "bg-destructive" };
  if (score === 2) return { score: 2, label: "Fair", barClass: "bg-amber-500" };
  if (score === 3) return { score: 3, label: "Good", barClass: "bg-blue-500" };
  return { score: 4, label: "Strong", barClass: "bg-emerald-500" };
}

export function PasswordFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  error,
}: InputControlProps<TFieldValues>) {
  const [showPassword, setShowPassword] = useState(false);
  const currentValue = useWatch({
    control: form.control,
    name: field.name,
  }) as string | undefined;
  const strength = field.showStrengthMeter
    ? computePasswordStrength(currentValue || "")
    : null;

  return (
    <div className="space-y-1.5">
      <InputGroup className={cn(inputHeight, "bg-background")}>
        <InputGroupInput
          id={fieldName}
          type={showPassword ? "text" : "password"}
          placeholder={field.placeholder || "••••••••"}
          readOnly={field.readOnly}
          disabled={field.disabled}
          aria-invalid={Boolean(error)}
          className="font-mono text-xs"
          {...form.register(field.name)}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            onClick={() => setShowPassword((prev) => !prev)}
            className="cursor-pointer"
            title={showPassword ? "Hide password" : "Show password"}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <EyeOff className="size-3 text-muted-foreground" />
            ) : (
              <Eye className="size-3 text-muted-foreground" />
            )}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>

      {strength && strength.score > 0 && (
        <div className="flex items-center gap-2">
          <div className="grid flex-1 grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((segment) => (
              <div
                key={`strength-${segment}`}
                className={cn(
                  "h-1 rounded-full transition-colors",
                  segment <= strength.score ? strength.barClass : "bg-muted",
                )}
              />
            ))}
          </div>
          <span className="font-mono text-[10px] text-muted-foreground">
            {strength.label}
          </span>
        </div>
      )}
    </div>
  );
}

export function StepperFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  isCompact,
  error,
}: InputControlProps<TFieldValues>) {
  const buttonSizeClass = isCompact ? "size-8" : "size-9";
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => {
        const num = Number(value ?? field.min ?? 0);
        const step = field.step || 1;
        return (
          <FieldGroup className="w-fit gap-0">
            <ButtonGroup className="w-fit">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Decrease value"
                disabled={
                  field.disabled ||
                  (field.min !== undefined && num <= field.min)
                }
                onClick={() =>
                  onChange(Math.max(field.min ?? -Infinity, num - step))
                }
                className={cn(buttonSizeClass, "shrink-0 cursor-pointer")}
              >
                <Minus className="size-3.5" />
              </Button>
              <Input
                id={fieldName}
                type="number"
                value={num}
                aria-invalid={Boolean(error)}
                onChange={(e) => onChange(Number(e.target.value))}
                className={cn(
                  inputHeight,
                  NO_SPINNER_CLASS,
                  "w-20 flex-none text-center font-mono tabular-nums",
                )}
                readOnly={field.readOnly}
                disabled={field.disabled}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Increase value"
                disabled={
                  field.disabled ||
                  (field.max !== undefined && num >= field.max)
                }
                onClick={() =>
                  onChange(Math.min(field.max ?? Infinity, num + step))
                }
                className={cn(buttonSizeClass, "shrink-0 cursor-pointer")}
              >
                <Plus className="size-3.5" />
              </Button>
            </ButtonGroup>
          </FieldGroup>
        );
      }}
    />
  );
}

export function NumberFieldControl<TFieldValues extends FieldValues>(
  props: InputControlProps<TFieldValues>,
) {
  if (props.field.showStepper) {
    return <StepperFieldControl {...props} />;
  }

  const { field, form, fieldName, inputHeight, error } = props;
  return (
    <Input
      id={fieldName}
      type="number"
      step={field.step}
      min={field.min}
      max={field.max}
      placeholder={field.placeholder}
      readOnly={field.readOnly}
      disabled={field.disabled}
      aria-invalid={Boolean(error)}
      className={cn(inputHeight, NO_SPINNER_CLASS, "font-mono tabular-nums")}
      {...form.register(field.name, { valueAsNumber: true })}
    />
  );
}

export function CurrencyFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  error,
}: InputControlProps<TFieldValues>) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange, onBlur } }) => {
        const numVal =
          typeof value === "number" && Number.isFinite(value)
            ? value
            : typeof value === "string" &&
                value !== "" &&
                !Number.isNaN(Number(value))
              ? Number(value)
              : undefined;

        const formatted =
          numVal !== undefined
            ? numVal.toLocaleString("en-US", {
                minimumFractionDigits: field.precision ?? 2,
                maximumFractionDigits: field.precision ?? 2,
              })
            : "";

        const displayValue = isFocused
          ? numVal !== undefined
            ? String(numVal)
            : ""
          : formatted;

        return (
          <InputGroup className={cn(inputHeight, "bg-background")}>
            <InputGroupAddon align="inline-start">
              <span className="font-mono text-xs text-muted-foreground">
                {field.currencySymbol || "$"}
              </span>
            </InputGroupAddon>
            <InputGroupInput
              id={fieldName}
              type={isFocused ? "number" : "text"}
              inputMode="decimal"
              step={field.step || 0.01}
              min={field.min}
              max={field.max}
              value={displayValue}
              placeholder={field.placeholder || "0.00"}
              readOnly={field.readOnly}
              disabled={field.disabled}
              aria-invalid={Boolean(error)}
              onFocus={() => setIsFocused(true)}
              onBlur={() => {
                setIsFocused(false);
                onBlur();
              }}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  onChange(undefined);
                } else {
                  const parsed = Number(raw);
                  onChange(Number.isNaN(parsed) ? raw : parsed);
                }
              }}
              className={cn(NO_SPINNER_CLASS, "font-mono text-xs tabular-nums")}
            />
          </InputGroup>
        );
      }}
    />
  );
}

export function UrlFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  error,
}: InputControlProps<TFieldValues>) {
  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange, onBlur } }) => (
        <InputGroup className={cn(inputHeight, "bg-background")}>
          <InputGroupAddon align="inline-start">
            <Link2 className="size-3 text-muted-foreground" />
          </InputGroupAddon>
          <InputGroupInput
            id={fieldName}
            type="url"
            value={value ?? ""}
            placeholder={field.placeholder || "https://example.com"}
            readOnly={field.readOnly}
            disabled={field.disabled}
            aria-invalid={Boolean(error)}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              const trimmed = String(value ?? "").trim();
              if (trimmed && !/^https?:\/\//i.test(trimmed)) {
                onChange(`https://${trimmed}`);
              } else if (trimmed !== value) {
                onChange(trimmed);
              }
              onBlur();
            }}
            className="font-mono text-xs"
          />
        </InputGroup>
      )}
    />
  );
}

export function TelFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  error,
}: InputControlProps<TFieldValues>) {
  const availableCountries = filterCountryCodes(field.countryCodes);
  const initialCountry = (() => {
    const pref = field.defaultCountryCode?.trim().toUpperCase();
    if (pref) {
      const matched = availableCountries.find(
        (c) => c.iso === pref || c.code.toUpperCase() === pref,
      );
      if (matched) return matched.iso;
    }
    return (
      availableCountries.find((c) => c.iso === "US")?.iso ??
      availableCountries[0]?.iso ??
      "US"
    );
  })();
  const [selectedIso, setSelectedIso] = useState(initialCountry);
  const selectedCountry = availableCountries.find(
    (c) => c.iso === selectedIso,
  ) ??
    availableCountries[0] ?? { iso: "US", name: "United States", code: "+1" };
  const isRelaxed = inputHeight.includes("h-9");
  const triggerHeightClass = isRelaxed
    ? "h-9 text-sm data-[size=sm]:h-9 data-[size=default]:h-9"
    : "h-8 text-xs data-[size=sm]:h-8 data-[size=default]:h-8";

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange, onBlur } }) => (
        <FieldGroup className="gap-0">
          <ButtonGroup className="w-full">
            {field.showCountryCode && (
              <Select
                value={selectedCountry.iso}
                onValueChange={(val) => val && setSelectedIso(val)}
                disabled={field.disabled || field.readOnly}
              >
                <SelectTrigger
                  aria-label="Country code"
                  className={cn(
                    "w-28 shrink-0 bg-background font-mono",
                    triggerHeightClass,
                  )}
                >
                  <SelectValue>
                    <span>{getCountryFlag(selectedCountry.iso)}</span>
                    <span>{selectedCountry.code}</span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  align="start"
                  alignItemWithTrigger={false}
                  className="w-72 max-h-64 font-sans text-xs"
                >
                  {availableCountries.map((c) => (
                    <SelectItem key={c.iso} value={c.iso}>
                      <span className="mr-1.5 shrink-0">
                        {getCountryFlag(c.iso)}
                      </span>
                      <span className="truncate">{c.name}</span>
                      <span className="ml-auto pl-2 font-mono text-muted-foreground shrink-0">
                        {c.code}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Input
              id={fieldName}
              type="tel"
              value={value ?? ""}
              placeholder={field.placeholder || "+1 (555) 000-0000"}
              readOnly={field.readOnly}
              disabled={field.disabled}
              aria-invalid={Boolean(error)}
              onChange={(e) => onChange(e.target.value)}
              onBlur={() => {
                const trimmed = String(value ?? "").trim();
                if (
                  field.showCountryCode &&
                  trimmed &&
                  !trimmed.startsWith("+")
                ) {
                  onChange(`${selectedCountry.code} ${trimmed}`);
                } else if (trimmed !== value) {
                  onChange(trimmed);
                }
                onBlur();
              }}
              className={cn(inputHeight, "flex-1 font-mono text-xs")}
            />
          </ButtonGroup>
        </FieldGroup>
      )}
    />
  );
}

export function TextareaFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  isCompact,
  error,
}: InputControlProps<TFieldValues>) {
  const currentValue = useWatch({
    control: form.control,
    name: field.name,
  }) as string | undefined;

  const maxLen =
    field.maxLength ??
    (typeof field.validation?.maxLength === "number"
      ? field.validation.maxLength
      : field.validation?.maxLength?.value);
  const charCount = (currentValue || "").length;

  return (
    <div className="space-y-1">
      <Textarea
        id={fieldName}
        {...form.register(field.name)}
        maxLength={maxLen}
        placeholder={field.placeholder}
        readOnly={field.readOnly}
        disabled={field.disabled}
        aria-invalid={Boolean(error)}
        rows={field.rows || (isCompact ? 2 : 4)}
        className="text-xs font-sans placeholder:text-muted-foreground resize-y"
      />
      <div className="flex justify-end">
        <span
          className={cn(
            "font-mono text-[10px] tabular-nums text-muted-foreground",
            maxLen && charCount >= maxLen && "text-destructive",
          )}
        >
          {maxLen ? `${charCount} / ${maxLen}` : `${charCount} chars`}
        </span>
      </div>
    </div>
  );
}

export function SliderFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
}: InputControlProps<TFieldValues>) {
  const min = field.min ?? 0;
  const max = field.max ?? 100;
  const isRange = Boolean(field.range);

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange } }) => {
        const sliderValue: number[] = isRange
          ? Array.isArray(value) && value.length === 2
            ? [Number(value[0]), Number(value[1])]
            : [min, max]
          : [Number(value ?? min)];

        const readout = isRange
          ? `${sliderValue[0]} – ${sliderValue[1]}`
          : String(sliderValue[0]);

        return (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
              <span>{min}</span>
              <Badge
                variant="secondary"
                className="font-mono text-[10px] tabular-nums"
              >
                {readout}
              </Badge>
              <span>{max}</span>
            </div>
            <Slider
              value={sliderValue}
              onValueChange={(val) => {
                if (isRange) {
                  onChange(Array.isArray(val) ? val : [min, Number(val)]);
                } else {
                  onChange(Array.isArray(val) ? val[0] : val);
                }
              }}
              min={min}
              max={max}
              step={field.step ?? 1}
              disabled={field.disabled || field.readOnly}
            />
          </div>
        );
      }}
    />
  );
}

export function DefaultInputControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
  error,
}: InputControlProps<TFieldValues>) {
  const type = field.type || "text";
  const shouldTrim = type === "text" || type === "email" || type === "slug";

  if (!shouldTrim) {
    return (
      <Input
        id={fieldName}
        type={type}
        placeholder={field.placeholder}
        readOnly={field.readOnly}
        disabled={field.disabled}
        aria-invalid={Boolean(error)}
        className={cn(inputHeight, type === "time" && "font-mono")}
        {...form.register(field.name)}
      />
    );
  }

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: { value, onChange, onBlur } }) => (
        <Input
          id={fieldName}
          type={type}
          value={value ?? ""}
          placeholder={field.placeholder}
          readOnly={field.readOnly}
          disabled={field.disabled}
          aria-invalid={Boolean(error)}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            const raw = String(value ?? "");
            const next =
              type === "email" ? raw.trim().toLowerCase() : raw.trim();
            if (next !== raw) {
              onChange(next);
            }
            onBlur();
          }}
          className={cn(inputHeight, type === "slug" && "font-mono")}
        />
      )}
    />
  );
}
