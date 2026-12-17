import { useState, useEffect } from "react";
import { format, parseISO, isValid } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Calendar as CalendarIcon, Clock, Check } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface DateTimePickerFieldProps {
  id?: string;
  value: string | undefined;
  onChange: (value: string) => void;
  enableTime?: boolean;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
  inputHeight?: string;
}

function parseDateSafely(val: string | undefined): Date | undefined {
  if (!val) return undefined;
  try {
    if (val.includes("T")) {
      const parsed = parseISO(val);
      if (isValid(parsed)) return parsed;
    }
    // Handle standard YYYY-MM-DD cleanly without timezone shift
    const parts = val.split("-");
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, month, day);
      if (isValid(d)) return d;
    }
    const d = new Date(val);
    if (isValid(d)) return d;
  } catch {
    // fallback
  }
  return undefined;
}

export function DateTimePickerField({
  id,
  value,
  onChange,
  enableTime = false,
  placeholder,
  disabled = false,
  readOnly = false,
  className,
  inputHeight = "h-8",
}: DateTimePickerFieldProps) {
  const [open, setOpen] = useState(false);

  // Internal parsed date state synchronized with incoming value
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(() =>
    parseDateSafely(value),
  );
  const [selectedHours, setSelectedHours] = useState<string>("09");
  const [selectedMinutes, setSelectedMinutes] = useState<string>("00");

  useEffect(() => {
    const parsed = parseDateSafely(value);
    setSelectedDate(parsed);
    if (parsed) {
      setSelectedHours(String(parsed.getHours()).padStart(2, "0"));
      setSelectedMinutes(String(parsed.getMinutes()).padStart(2, "0"));
    }
  }, [value]);

  const handleApply = () => {
    if (!selectedDate) {
      onChange("");
      setOpen(false);
      return;
    }

    const d = new Date(selectedDate);
    if (enableTime) {
      d.setHours(Number(selectedHours), Number(selectedMinutes), 0, 0);
      onChange(format(d, "yyyy-MM-dd'T'HH:mm"));
    } else {
      onChange(format(d, "yyyy-MM-dd"));
    }
    setOpen(false);
  };

  // Format value for native date / datetime-local inputs
  const inputValue = (() => {
    if (!value) return "";
    if (enableTime) {
      // Return YYYY-MM-DDTHH:mm
      return value.includes("T") ? value.slice(0, 16) : `${value}T09:00`;
    }
    // Return YYYY-MM-DD
    return value.includes("T") ? value.split("T")[0] : value;
  })();

  return (
    <div className={cn("relative min-w-0 font-sans", className)}>
      <InputGroup className={cn(inputHeight, "bg-background")}>
        <InputGroupInput
          id={id}
          type={enableTime ? "datetime-local" : "date"}
          value={inputValue}
          placeholder={
            placeholder || (enableTime ? "YYYY-MM-DDTHH:mm" : "YYYY-MM-DD")
          }
          readOnly={readOnly}
          disabled={disabled}
          onChange={(e) => {
            onChange(e.target.value);
          }}
          className={cn(
            "font-mono text-xs",
            // Hide native calendar indicator so our shadcn Popover is the sole calendar trigger
            "[&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none [&::-webkit-calendar-picker-indicator]:w-0 [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:pointer-events-none",
            "[&::-moz-calendar-picker-indicator]:hidden",
          )}
        />
        <InputGroupAddon align="inline-end">
          <Popover
            open={open}
            onOpenChange={(nextOpen, eventDetails: any) => {
              if (!nextOpen && eventDetails) {
                if (eventDetails.reason === "focus-out") {
                  return;
                }
                const target = eventDetails.event?.target as HTMLElement | null;
                if (
                  target?.tagName === "SELECT" ||
                  target?.tagName === "OPTION" ||
                  target?.closest?.("select") ||
                  target?.closest?.(".rdp") ||
                  document.activeElement?.tagName === "SELECT" ||
                  document.activeElement?.closest?.(".rdp")
                ) {
                  return;
                }
              }
              setOpen(nextOpen);
            }}
          >
            <PopoverTrigger
              render={
                <InputGroupButton
                  size="icon-xs"
                  disabled={disabled || readOnly}
                  className="cursor-pointer"
                  title="Open calendar dropdown (Month & Year select)"
                />
              }
            >
              <CalendarIcon className="size-3.5 text-muted-foreground hover:text-foreground transition-colors" />
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={4}
              className="w-auto p-3 font-sans bg-popover shadow-lg border border-border"
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
              }}
            >
              {/* Calendar Date Picker with Month & Year Select */}
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(d) => {
                  setSelectedDate(d);
                  if (!enableTime && d) {
                    onChange(format(d, "yyyy-MM-dd"));
                    setOpen(false);
                  }
                }}
                captionLayout="dropdown"
                startMonth={new Date(1950, 0)}
                endMonth={new Date(2050, 11)}
                autoFocus
                className="p-0"
              />

              {/* Optional Time Picker Selector for datetime-local */}
              {enableTime && (
                <div className="pt-3 mt-3 border-t border-border flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                    <Clock className="size-3.5 text-muted-foreground" />
                    <NativeSelect
                      value={selectedHours}
                      onChange={(e) => setSelectedHours(e.target.value)}
                      className="h-7 text-xs font-mono"
                    >
                      {Array.from({ length: 24 }).map((_, h) => {
                        const val = String(h).padStart(2, "0");
                        return (
                          <NativeSelectOption key={val} value={val}>
                            {val}
                          </NativeSelectOption>
                        );
                      })}
                    </NativeSelect>
                    <span>:</span>
                    <NativeSelect
                      value={selectedMinutes}
                      onChange={(e) => setSelectedMinutes(e.target.value)}
                      className="h-7 text-xs font-mono"
                    >
                      {[
                        "00",
                        "05",
                        "10",
                        "15",
                        "20",
                        "25",
                        "30",
                        "35",
                        "40",
                        "45",
                        "50",
                        "55",
                      ].map((m) => (
                        <NativeSelectOption key={m} value={m}>
                          {m}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </div>

                  <Button
                    type="button"
                    variant="default"
                    size="xs"
                    onClick={handleApply}
                    className="gap-1 font-sans cursor-pointer h-7 px-2.5 text-xs"
                  >
                    <Check className="size-3" />
                    <span>Apply</span>
                  </Button>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
