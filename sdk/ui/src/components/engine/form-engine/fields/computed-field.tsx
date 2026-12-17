import { useState } from "react";
import {
  useWatch,
  type UseFormReturn,
  type FieldValues,
} from "react-hook-form";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Check, Copy } from "@phosphor-icons/react";
import { evaluateComputeFormula, formatComputedDisplay } from "../formula";
import { cn } from "@/lib/utils";
import type { FormFieldConfig } from "../types";

export function ComputedFieldControl<TFieldValues extends FieldValues>({
  field,
  form,
  fieldName,
  inputHeight,
}: {
  field: FormFieldConfig<TFieldValues>;
  form: UseFormReturn<TFieldValues>;
  fieldName: string;
  inputHeight: string;
}) {
  const [copied, setCopied] = useState(false);
  const values = useWatch({ control: form.control }) as TFieldValues;

  const rawValue = field.compute
    ? evaluateComputeFormula(field.compute, values)
    : (values?.[field.name as string] ?? "");

  const displayText = formatComputedDisplay(rawValue, {
    format: field.format,
    currencySymbol: field.currencySymbol,
    precision: field.precision,
  });

  const handleCopy = () => {
    navigator.clipboard.writeText(displayText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <InputGroup className={cn(inputHeight, "bg-muted/35")}>
      <InputGroupInput
        id={fieldName}
        type="text"
        readOnly
        aria-readonly="true"
        value={displayText}
        className="font-mono text-xs font-medium text-foreground cursor-default"
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          onClick={handleCopy}
          title="Copy calculated value"
          aria-label="Copy calculated value"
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
