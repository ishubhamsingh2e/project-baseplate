import { Button } from "@/components/ui/button";
import { X, CheckSquare } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface BatchActionBarAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  variant?: "default" | "outline" | "secondary" | "destructive";
  onClick?: () => void;
  disabled?: boolean;
}

export interface BatchActionBarProps {
  selectedCount: number;
  onClearSelection: () => void;
  actions?: BatchActionBarAction[];
  className?: string;
}

export function BatchActionBar({
  selectedCount,
  onClearSelection,
  actions = [],
  className,
}: BatchActionBarProps) {
  if (selectedCount <= 0) return null;

  return (
    <div
      data-slot="batch-action-bar"
      className={cn(
        "fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-xl border border-border bg-card/95 px-4 py-2.5 shadow-2xl backdrop-blur-md select-none animate-in fade-in slide-in-from-bottom-4 duration-200",
        className,
      )}
    >
      <div className="flex items-center gap-2 pr-2 border-r border-border">
        <CheckSquare className="size-4 text-primary" />
        <span className="text-xs font-semibold text-foreground">
          {selectedCount} {selectedCount === 1 ? "record" : "records"} selected
        </span>
      </div>

      <div className="flex items-center gap-2">
        {actions.map((act) => (
          <Button
            key={act.id}
            variant={act.variant || "outline"}
            size="sm"
            onClick={act.onClick}
            disabled={act.disabled}
            className="h-7 px-2.5 text-xs font-medium gap-1.5"
          >
            {act.icon}
            <span>{act.label}</span>
          </Button>
        ))}

        <Button
          variant="ghost"
          size="sm"
          onClick={onClearSelection}
          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
        >
          <X className="size-3" />
          <span>Deselect</span>
        </Button>
      </div>
    </div>
  );
}
