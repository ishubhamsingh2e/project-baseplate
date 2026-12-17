import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import {
  Check,
  CaretUpDown as ChevronsUpDown,
  SpinnerGap as Loader2,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface ComboboxOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
}

export interface ComboboxAsyncProps {
  value?: string;
  onChange: (val: string, option?: ComboboxOption) => void;
  onSearch?: (query: string) => Promise<ComboboxOption[]>;
  options?: ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
}

const DEFAULT_OPTIONS: ComboboxOption[] = [];

export function ComboboxAsync({
  value,
  onChange,
  onSearch,
  options = DEFAULT_OPTIONS,
  placeholder = "Select option...",
  searchPlaceholder = "Type to search...",
  emptyText = "No results found.",
  disabled = false,
  className,
}: ComboboxAsyncProps) {
  const [open, setOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [results, setResults] = React.useState<ComboboxOption[]>(options);
  const [isLoading, setIsLoading] = React.useState(false);

  // Sync internal results when static options prop changes
  React.useEffect(() => {
    if (!onSearch) {
      setResults(options);
    }
  }, [options, onSearch]);

  // Debounced search handling
  React.useEffect(() => {
    if (!onSearch) return;

    const timer = setTimeout(async () => {
      setIsLoading(true);
      try {
        const fetched = await onSearch(searchQuery);
        setResults(fetched);
      } catch (err) {
        console.error("Failed to load options", err);
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery, onSearch]);

  // Find active option label
  const selectedOption =
    results.find((o) => o.value === value) ||
    options.find((o) => o.value === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "w-full justify-between h-8 px-2.5 text-xs font-normal bg-background hover:bg-muted/40",
              !selectedOption && "text-muted-foreground",
              className,
            )}
          />
        }
      >
        <span className="truncate">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground/60 ml-2" />
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-(--anchor-width) min-w-(--anchor-width) p-0 shadow-lg border-border font-sans overflow-hidden"
        style={{
          width: "var(--anchor-width)",
          minWidth: "var(--anchor-width)",
        }}
      >
        <Command
          className="w-full"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        >
          <CommandInput
            autoFocus
            placeholder={searchPlaceholder}
            value={searchQuery}
            onValueChange={setSearchQuery}
            className="h-8 text-xs"
          />

          <CommandList className="max-h-60 overflow-y-auto p-1">
            {isLoading ? (
              <div className="flex items-center justify-center p-4 text-xs text-muted-foreground gap-2">
                <Loader2 className="size-3.5 animate-spin" />
                <span>Searching...</span>
              </div>
            ) : results.length === 0 ? (
              <CommandEmpty className="p-3 text-center text-xs text-muted-foreground">
                {emptyText}
              </CommandEmpty>
            ) : (
              <CommandGroup>
                {results.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <CommandItem
                      key={opt.value}
                      value={opt.value + " " + opt.label}
                      onSelect={() => {
                        onChange(opt.value, opt);
                        setOpen(false);
                      }}
                      className="cursor-pointer text-xs flex items-center justify-between py-1.5 px-2"
                    >
                      <div className="flex flex-col min-w-0 pr-2">
                        <span className="font-medium text-foreground truncate">
                          {opt.label}
                        </span>
                        {opt.description && (
                          <span className="text-[10px] text-muted-foreground truncate">
                            {opt.description}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {opt.badge && (
                          <span className="font-mono text-[9px] px-1 py-0.2 rounded bg-muted text-muted-foreground">
                            {opt.badge}
                          </span>
                        )}
                        <Check
                          className={cn(
                            "size-3.5 text-primary",
                            isSelected ? "opacity-100" : "opacity-0",
                          )}
                        />
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
