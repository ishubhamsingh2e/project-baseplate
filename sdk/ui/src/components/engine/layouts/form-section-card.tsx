import * as React from "react";
import { cn } from "@/lib/utils";

export interface FormSectionCardProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  noPadding?: boolean;
}

export function FormSectionCard({
  title,
  description,
  action,
  badge,
  children,
  className,
  contentClassName,
  noPadding = false,
}: FormSectionCardProps) {
  return (
    <section
      data-slot="form-section-card"
      className={cn(
        "rounded-lg bg-card text-card-foreground border border-border/40 shadow-xs overflow-hidden",
        className,
      )}
    >
      {(title || description || action || badge) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 pt-4 pb-2">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              {title && (
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {title}
                </h3>
              )}
              {badge}
            </div>
            {description && (
              <p className="text-[11px] text-muted-foreground">{description}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}

      <div className={cn(!noPadding && "p-4 pt-2 sm:p-5 sm:pt-2", contentClassName)}>
        {children}
      </div>
    </section>
  );
}
