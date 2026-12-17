import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface CurrencyInputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "value"
> {
  value: number | undefined;
  onChange?: (val: number | undefined) => void;
  currencySymbol?: string;
  currencyCode?: string;
  className?: string;
}

export const CurrencyInput = React.forwardRef<
  HTMLInputElement,
  CurrencyInputProps
>(
  (
    {
      value,
      onChange,
      currencySymbol = "$",
      currencyCode,
      className,
      disabled,
      placeholder = "0.00",
      ...props
    },
    ref,
  ) => {
    const [isFocused, setIsFocused] = React.useState(false);
    const [draftVal, setDraftVal] = React.useState<string>(
      value !== undefined && !isNaN(value) ? String(value) : "",
    );
    const displayVal = isFocused
      ? draftVal
      : value !== undefined && !isNaN(value)
        ? String(value)
        : "";

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      setDraftVal(value !== undefined && !isNaN(value) ? String(value) : "");
      setIsFocused(true);
      props.onFocus?.(e);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      // Allow empty or partial numbers (like "10." or "-")
      if (raw === "" || /^-?\d*\.?\d*$/.test(raw)) {
        setDraftVal(raw);
        if (raw === "" || raw === "-") {
          onChange?.(undefined);
        } else {
          const parsed = parseFloat(raw);
          if (!isNaN(parsed)) {
            onChange?.(parsed);
          }
        }
      }
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setIsFocused(false);
      if (draftVal !== "" && !isNaN(parseFloat(draftVal))) {
        const formatted = parseFloat(draftVal).toFixed(2);
        setDraftVal(formatted);
        onChange?.(parseFloat(formatted));
      }
      props.onBlur?.(e);
    };

    return (
      <div
        data-slot="currency-input-wrapper"
        className={cn(
          "relative flex items-center rounded-md border border-input bg-background shadow-2xs transition-colors focus-within:ring-1 focus-within:ring-ring focus-within:border-ring",
          disabled && "opacity-50 cursor-not-allowed bg-muted",
          className,
        )}
      >
        <span className="flex items-center pl-2.5 pr-1 text-xs font-mono font-medium text-muted-foreground select-none">
          {currencySymbol}
        </span>
        <Input
          ref={ref}
          type="text"
          inputMode="decimal"
          value={displayVal}
          onFocus={handleFocus}
          onChange={handleChange}
          onBlur={handleBlur}
          disabled={disabled}
          placeholder={placeholder}
          className="border-0 shadow-none focus-visible:ring-0 focus-visible:outline-none pl-1 pr-2 text-xs font-mono text-foreground h-8"
          {...props}
        />
        {currencyCode && (
          <span className="pr-2.5 text-[10px] font-mono text-muted-foreground select-none uppercase">
            {currencyCode}
          </span>
        )}
      </div>
    );
  },
);

CurrencyInput.displayName = "CurrencyInput";
