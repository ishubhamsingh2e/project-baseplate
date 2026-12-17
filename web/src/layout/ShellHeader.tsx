import * as React from "react";
import { MagnifyingGlass as Search } from "@phosphor-icons/react";
import { AppIcon, cn, Kbd } from "@platform/ui";

export interface GlobalSearchBarProps {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onSubmit?: (value: string) => void;
  onTriggerCommand?: () => void;
  placeholder?: string;
  shortcutHint?: string;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  className?: string;
  inputClassName?: string;
}

export function GlobalSearchBar({
  value,
  defaultValue,
  onChange,
  onSubmit,
  onTriggerCommand,
  placeholder = "Search modules, records, actions…",
  shortcutHint = "⌘K",
  leftSlot,
  rightSlot,
  inputRef,
  className,
  inputClassName,
}: GlobalSearchBarProps) {
  const [internalValue, setInternalValue] = React.useState(defaultValue ?? "");
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    if (!isControlled) setInternalValue(next);
    onChange?.(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      onSubmit?.(currentValue);
    } else if (e.key === "Escape") {
      if (currentValue) {
        if (!isControlled) setInternalValue("");
        onChange?.("");
      } else {
        e.currentTarget.blur();
      }
    }
  };

  return (
    <div
      className={cn(
        "flex items-center justify-center gap-1.5 min-w-0",
        className,
      )}
    >
      {leftSlot && (
        <div className="flex items-center gap-1 shrink-0">{leftSlot}</div>
      )}

      <div
        className={cn(
          "flex h-8 w-52 sm:w-72 md:w-80 lg:w-100 xl:w-110 items-center gap-2 rounded-lg border bg-background/90 px-2.5 text-xs text-foreground shadow-2xs transition-[border-color,background-color,box-shadow] focus-within:border-ring focus-within:bg-background",
          inputClassName,
        )}
      >
        <AppIcon icon={Search} size={14} color="muted" />
        <input
          ref={inputRef}
          type="search"
          value={currentValue}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Global search"
          className="flex-1 min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground/75 outline-none"
        />
        {shortcutHint && (
          <button
            type="button"
            onClick={onTriggerCommand}
            title="Focus global search"
            className="shrink-0 cursor-pointer"
          >
            <Kbd>{shortcutHint}</Kbd>
          </button>
        )}
      </div>

      {rightSlot && (
        <div className="flex items-center gap-1 shrink-0">{rightSlot}</div>
      )}
    </div>
  );
}

export interface ShellHeaderProps {
  left?: React.ReactNode;
  center?: React.ReactNode;
  right?: React.ReactNode;
  searchLeft?: React.ReactNode;
  searchRight?: React.ReactNode;
  searchProps?: Omit<GlobalSearchBarProps, "leftSlot" | "rightSlot">;
  className?: string;
}

export function ShellHeader({
  left,
  center,
  right,
  searchLeft,
  searchRight,
  searchProps,
  className,
}: ShellHeaderProps) {
  return (
    <header
      aria-label="Workspace Header"
      className={cn(
        "hidden md:grid h-11 w-full shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 bg-transparent px-1 select-none font-sans",
        className,
      )}
    >
      <div className="flex items-center justify-start gap-2 min-w-0">
        {left}
      </div>

      <div className="flex items-center justify-center min-w-0">
        {center ?? (
          <GlobalSearchBar
            leftSlot={searchLeft}
            rightSlot={searchRight}
            {...searchProps}
          />
        )}
      </div>

      <div className="flex items-center justify-end gap-2 min-w-0">{right}</div>
    </header>
  );
}
