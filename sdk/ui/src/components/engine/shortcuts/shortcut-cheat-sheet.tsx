import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useShortcutInspector, useShortcutScope } from "@/hooks/use-shortcut";
import { KbdShortcut } from "./kbd-shortcut";

export interface ShortcutCheatSheetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Searchable keyboard shortcut command reference & live scope/overlap inspector.
 * Opens with `?` or `Cmd/Ctrl + /`.
 */
export function ShortcutCheatSheetDialog({
  open,
  onOpenChange,
}: ShortcutCheatSheetDialogProps) {
  const [query, setQuery] = React.useState("");
  const inspector = useShortcutInspector();

  useShortcutScope("shortcut-cheat-sheet", {
    active: open,
    priority: 150,
    exclusive: true,
    description: "Keyboard shortcuts",
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setQuery("");
    onOpenChange(nextOpen);
  };

  const filteredShortcuts = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return inspector.shortcuts.filter((item) => {
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.scope.toLowerCase().includes(q) ||
        item.combos.some((c) => c.toLowerCase().includes(q)) ||
        (item.description || "").toLowerCase().includes(q)
      );
    });
  }, [inspector.shortcuts, query]);

  const groupedByCategory = React.useMemo(() => {
    const groups = new Map<string, typeof filteredShortcuts>();
    for (const item of filteredShortcuts) {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [filteredShortcuts]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 gap-0 overflow-hidden font-sans">
        <DialogHeader className="p-4 border-b border-border bg-muted/20 space-y-3">
          <div className="space-y-1 pr-6">
            <DialogTitle className="flex items-center gap-2 text-sm">
              <span>Keyboard Shortcuts</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Registered platform &amp; module shortcuts grouped by context
              scope and priority.
            </DialogDescription>
          </div>
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter shortcuts by key, label, or scope..."
            aria-label="Filter keyboard shortcuts"
            className="h-8 bg-background text-xs"
          />
        </DialogHeader>

        {/* Grouped Shortcut Entries */}
        <div className="max-h-[60vh] overflow-y-auto">
          <div className="p-4 space-y-5">
            {groupedByCategory.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-8">
                No shortcuts matched &ldquo;{query}&rdquo;.
              </p>
            ) : (
              groupedByCategory.map(([category, items]) => (
                <div key={category} className="space-y-2">
                  <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {category}
                  </h4>
                  <div className="divide-y divide-border/60 rounded-lg border border-border/80 bg-card">
                    {items.map((item) => {
                      const isShadowed = Boolean(item.shadowedBy);
                      return (
                        <div
                          key={item.registrationId}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span
                                className={
                                  isShadowed
                                    ? "font-medium text-muted-foreground line-through"
                                    : "font-medium text-foreground"
                                }
                              >
                                {item.label}
                              </span>
                              <Badge
                                variant="outline"
                                className="font-mono text-[9px] h-4 px-1"
                              >
                                {item.scope}
                              </Badge>
                              {item.shadowedBy && (
                                <Badge
                                  variant="secondary"
                                  className="font-mono text-[9px] h-4 px-1 text-amber-600 dark:text-amber-400"
                                >
                                  Shadowed by {item.shadowedBy.scope}
                                </Badge>
                              )}
                            </div>
                            {item.description && (
                              <p className="text-[11px] text-muted-foreground truncate">
                                {item.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.combos.map((combo) => (
                              <KbdShortcut
                                key={combo}
                                combo={combo}
                                platform={inspector.platform}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Floating chord indicator HUD displayed whenever the user starts a multi-step sequence (e.g. `G -> ...`).
 */
export function PendingChordIndicator() {
  const { pendingChord, platform } = useShortcutInspector();
  if (!pendingChord) return null;

  return (
    <div className="fixed bottom-4 left-18 z-50 flex items-center gap-2 rounded-lg border border-primary/30 bg-popover/95 px-3 py-1.5 text-xs shadow-lg backdrop-blur-xs font-sans">
      <span className="text-[11px] text-muted-foreground font-medium">
        Chord
      </span>
      <KbdShortcut combo={pendingChord.prefix} platform={platform} size="xs" />
      <span className="text-[11px] font-mono text-primary animate-pulse">
        awaiting next key…
      </span>
    </div>
  );
}
