import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import type { SelectOption } from "../types";
import { cn } from "@/lib/utils";

export interface ShadcnSelectFieldProps {
  id?: string;
  value: string | undefined;
  onChange: (value: string) => void;
  options?: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "default";
  inputHeight?: string;
}

export function ShadcnSelectField({
  id,
  value,
  onChange,
  options = [],
  placeholder = "Select an option...",
  disabled = false,
  className,
  size = "default",
  inputHeight = "h-8",
}: ShadcnSelectFieldProps) {
  const isRelaxed = inputHeight?.includes("h-9");

  return (
    <Select
      value={value || ""}
      onValueChange={(val: string | null) => {
        if (typeof val === "string") {
          onChange(val);
        }
      }}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        size={size}
        className={cn(
          "w-full bg-background font-sans cursor-pointer",
          isRelaxed
            ? "h-9 text-sm data-[size=sm]:h-9 data-[size=default]:h-9"
            : "h-8 text-xs data-[size=sm]:h-8 data-[size=default]:h-8",
          className,
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="font-sans text-xs">
        {options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value} disabled={opt.disabled}>
            <div className="flex items-center gap-2">
              {opt.icon}
              <span>{opt.label}</span>
              {opt.badge && (
                <span className="ml-auto font-mono text-[9px] text-muted-foreground">
                  {opt.badge}
                </span>
              )}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
