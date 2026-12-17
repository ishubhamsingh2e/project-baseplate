import { useEntityPage } from "./entity-page-context";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface EntityPageHeaderProps {
  className?: string;
  isLoading?: boolean;
}

export function EntityPageHeaderSkeleton({
  className,
}: {
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-b border-border/60 pb-2.5 shrink-0 font-sans select-none space-y-1.5",
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-6 w-48 rounded" />
        <Skeleton className="h-4.5 w-16 rounded-sm" />
      </div>
      <Skeleton className="h-3.5 w-96 max-w-full rounded" />
    </div>
  );
}

export function EntityPageHeader({
  className,
  isLoading: propIsLoading,
}: EntityPageHeaderProps) {
  const { title, description, totalCount, isHeaderLoading } = useEntityPage();

  const loading = propIsLoading ?? isHeaderLoading ?? false;

  if (loading) {
    return <EntityPageHeaderSkeleton className={className} />;
  }

  if (!title && !description) return null;

  return (
    <div
      className={cn(
        "border-b border-border/60 pb-2 shrink-0 font-sans select-none",
        className,
      )}
    >
      {title && (
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            {title}
          </h1>
          {totalCount > 0 && (
            <span className="rounded-sm border border-border/60 bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              {totalCount.toLocaleString()} total
            </span>
          )}
        </div>
      )}
      {description && (
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
