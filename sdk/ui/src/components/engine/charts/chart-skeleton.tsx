import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function ChartSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "w-full h-full min-h-[220px] flex flex-col justify-between rounded-md border border-border/40 bg-muted/15 p-4",
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-3 w-14" />
      </div>
      <div className="flex items-end gap-2 h-32 pt-4">
        <Skeleton className="flex-1 h-16 rounded-sm" />
        <Skeleton className="flex-1 h-24 rounded-sm" />
        <Skeleton className="flex-1 h-20 rounded-sm" />
        <Skeleton className="flex-1 h-28 rounded-sm" />
        <Skeleton className="flex-1 h-18 rounded-sm" />
        <Skeleton className="flex-1 h-26 rounded-sm" />
      </div>
    </div>
  );
}
