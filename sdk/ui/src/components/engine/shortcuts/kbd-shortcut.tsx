import { formatComboTokens, type ShortcutPlatform } from "@/core/shortcuts";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

export interface KbdShortcutProps {
  combo: string;
  platform?: ShortcutPlatform;
  size?: "xs" | "sm" | "md";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<KbdShortcutProps["size"]>, string> = {
  xs: "h-4 min-w-4 px-1 text-[9px]",
  sm: "h-5 min-w-5 px-1.5 text-[10px]",
  md: "h-6 min-w-6 px-2 text-[11px]",
};

/**
 * Renders OS-aware formatted keyboard keycaps (e.g. ⌘ K on macOS, Ctrl K on Windows/Linux,
 * and step separators for chord sequences like G → I).
 */
export function KbdShortcut({
  combo,
  platform,
  size = "sm",
  className,
}: KbdShortcutProps) {
  const tokens = formatComboTokens(combo, platform);

  return (
    <KbdGroup className={cn("gap-0.5 select-none", className)}>
      {tokens.map((token, idx) => {
        if (token === "→") {
          return (
            <span
              key={`sep-${idx}`}
              className="px-0.5 text-[10px] font-medium text-muted-foreground"
              aria-hidden="true"
            >
              then
            </span>
          );
        }
        return (
          <Kbd
            key={tokens.slice(0, idx + 1).join("\u0000")}
            className={cn(
              "border border-border/80 bg-muted/50 font-mono shadow-2xs leading-none",
              SIZE_CLASSES[size],
            )}
          >
            {token}
          </Kbd>
        );
      })}
    </KbdGroup>
  );
}
