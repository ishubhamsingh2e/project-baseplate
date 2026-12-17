import { useState } from "react";
import { format, isValid } from "date-fns";
import type { DateRange } from "react-day-picker";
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

export interface DateRangePickerFieldProps {
  id?: string;
  value: { from?: string | Date; to?: string | Date } | string | undefined;
  onChange: (value: { from: string; to?: string } | string) => void;
  enableTime?: boolean;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
  inputHeight?: string;
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) =>
  String(h).padStart(2, "0"),
);
const MINUTE_OPTIONS = [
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
];

function TimeSelectControl({
  label,
  hourLabel,
  minuteLabel,
  hours,
  minutes,
  onHoursChange,
  onMinutesChange,
}: {
  label: string;
  hourLabel: string;
  minuteLabel: string;
  hours: string;
  minutes: string;
  onHoursChange: (value: string) => void;
  onMinutesChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-muted-foreground text-[11px] font-sans font-medium">
        {label}
      </span>
      <Clock className="size-3 text-muted-foreground" />
      <NativeSelect
        size="sm"
        aria-label={hourLabel}
        value={hours}
        onChange={(e) => onHoursChange(e.target.value)}
        className="font-mono"
      >
        {HOUR_OPTIONS.map((val) => (
          <NativeSelectOption key={val} value={val}>
            {val}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <span>:</span>
      <NativeSelect
        size="sm"
        aria-label={minuteLabel}
        value={minutes}
        onChange={(e) => onMinutesChange(e.target.value)}
        className="font-mono"
      >
        {MINUTE_OPTIONS.map((m) => (
          <NativeSelectOption key={m} value={m}>
            {m}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

export function DateRangePickerField({
  id,
  value,
  onChange,
  enableTime = false,
  placeholder = "Select date range...",
  disabled = false,
  readOnly = false,
  className,
  inputHeight = "h-8",
}: DateRangePickerFieldProps) {
  const [open, setOpen] = useState(false);

  // Extract initial times if available
  const extractTime = (
    raw: string | Date | undefined,
    defaultH: string,
    defaultM: string,
  ) => {
    if (typeof raw === "string" && raw.includes("T")) {
      const parts = raw.split("T")[1]?.split(":");
      if (parts && parts.length >= 2) {
        return { h: parts[0], m: parts[1].slice(0, 2) };
      }
    }
    return { h: defaultH, m: defaultM };
  };

  const initialFromRaw =
    value && typeof value === "object" && "from" in value
      ? value.from
      : undefined;
  const initialToRaw =
    value && typeof value === "object" && "to" in value ? value.to : undefined;

  const fromTimeInit = extractTime(initialFromRaw, "09", "00");
  const toTimeInit = extractTime(initialToRaw, "18", "00");

  const [fromHours, setFromHours] = useState(fromTimeInit.h);
  const [fromMinutes, setFromMinutes] = useState(fromTimeInit.m);
  const [toHours, setToHours] = useState(toTimeInit.h);
  const [toMinutes, setToMinutes] = useState(toTimeInit.m);

  // Parse value
  const initialRange: DateRange | undefined = (() => {
    if (!value) return undefined;
    if (typeof value === "object" && "from" in value) {
      const f = value.from
        ? typeof value.from === "string"
          ? new Date(value.from)
          : value.from
        : undefined;
      const t = value.to
        ? typeof value.to === "string"
          ? new Date(value.to)
          : value.to
        : undefined;
      return {
        from: f && isValid(f) ? f : undefined,
        to: t && isValid(t) ? t : undefined,
      };
    }
    return undefined;
  })();

  const [range, setRange] = useState<DateRange | undefined>(initialRange);

  const handleSelect = (r: DateRange | undefined) => {
    setRange(r);
    if (!enableTime) {
      if (r?.from) {
        const fromStr = format(r.from, "yyyy-MM-dd");
        const toStr = r.to ? format(r.to, "yyyy-MM-dd") : undefined;
        onChange({ from: fromStr, to: toStr });
        if (r.to) {
          setOpen(false);
        }
      }
    }
  };

  const handleApplyWithTime = () => {
    if (!range?.from) return;
    const fromDateStr = format(range.from, "yyyy-MM-dd");
    const fromStr = `${fromDateStr}T${fromHours}:${fromMinutes}`;
    const toStr = range.to
      ? `${format(range.to, "yyyy-MM-dd")}T${toHours}:${toMinutes}`
      : undefined;
    onChange({ from: fromStr, to: toStr });
    setOpen(false);
  };

  const displayText = (() => {
    if (range?.from) {
      const fromTimeStr = enableTime ? ` ${fromHours}:${fromMinutes}` : "";
      const toTimeStr = enableTime ? ` ${toHours}:${toMinutes}` : "";
      if (range.to) {
        return `${format(range.from, "yyyy-MM-dd")}${fromTimeStr} → ${format(range.to, "yyyy-MM-dd")}${toTimeStr}`;
      }
      return `${format(range.from, "yyyy-MM-dd")}${fromTimeStr} → ...`;
    }
    return "";
  })();

  return (
    <div className={cn("relative min-w-0 font-sans", className)}>
      <InputGroup className={cn(inputHeight, "bg-background")}>
        <InputGroupInput
          id={id}
          type="text"
          value={displayText}
          placeholder={
            placeholder ||
            (enableTime
              ? "YYYY-MM-DD HH:mm → YYYY-MM-DD HH:mm"
              : "YYYY-MM-DD → YYYY-MM-DD")
          }
          readOnly={readOnly}
          disabled={disabled}
          className="font-mono text-xs cursor-pointer"
          onClick={() => !disabled && !readOnly && setOpen(true)}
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
                  title="Open date range calendar (Month & Year select)"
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
              <Calendar
                mode="range"
                selected={range}
                onSelect={handleSelect}
                captionLayout="dropdown"
                startMonth={new Date(1950, 0)}
                endMonth={new Date(2050, 11)}
                numberOfMonths={2}
                autoFocus
                className="p-0"
              />

              {/* Time Pickers for Date & Time Range */}
              {enableTime && (
                <div className="pt-3 mt-3 border-t border-border space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                    <TimeSelectControl
                      label="Start:"
                      hourLabel="Start hour"
                      minuteLabel="Start minute"
                      hours={fromHours}
                      minutes={fromMinutes}
                      onHoursChange={setFromHours}
                      onMinutesChange={setFromMinutes}
                    />
                    <TimeSelectControl
                      label="End:"
                      hourLabel="End hour"
                      minuteLabel="End minute"
                      hours={toHours}
                      minutes={toMinutes}
                      onHoursChange={setToHours}
                      onMinutesChange={setToMinutes}
                    />
                  </div>

                  {/* Footer Action */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {range?.from && range?.to
                        ? "Range selected"
                        : "Pick start & end dates"}
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      disabled={!range?.from}
                      onClick={handleApplyWithTime}
                      className="h-7 text-xs font-sans gap-1 cursor-pointer"
                    >
                      <Check className="size-3" />
                      <span>Apply Range</span>
                    </Button>
                  </div>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
