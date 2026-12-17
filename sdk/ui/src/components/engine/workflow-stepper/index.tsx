import React from "react";
import {
  Check,
  Clock,
  WarningCircle as AlertCircle,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface Step {
  id: string;
  label: string;
  description?: string;
}

export interface WorkflowStepperProps {
  steps: Step[];
  currentStepId: string;
  isFailed?: boolean;
  compact?: boolean;
  className?: string;
}

export function WorkflowStepper({
  steps,
  currentStepId,
  isFailed = false,
  compact = false,
  className,
}: WorkflowStepperProps) {
  const currentIndex = steps.findIndex((s) => s.id === currentStepId);

  return (
    <div
      className={cn(
        "flex items-center w-full select-none",
        compact ? "py-0" : "py-2",
        className,
      )}
    >
      {steps.map((step, idx) => {
        const isCompleted = idx < currentIndex;
        const isCurrent = idx === currentIndex;

        return (
          <React.Fragment key={step.id}>
            {/* Step node */}
            <div
              className={cn("flex items-center", compact ? "gap-1.5" : "gap-2")}
            >
              <div
                className={cn(
                  "flex shrink-0 items-center justify-center rounded-full font-semibold transition-colors",
                  compact ? "size-5 text-[10px]" : "size-6 text-xs",
                  isCompleted
                    ? "bg-primary text-primary-foreground"
                    : isCurrent
                      ? isFailed
                        ? "bg-destructive text-destructive-foreground ring-2 ring-destructive/30"
                        : "bg-primary text-primary-foreground ring-2 ring-primary/30"
                      : "bg-muted text-muted-foreground border border-border",
                )}
              >
                {isCompleted ? (
                  <Check
                    className={cn(
                      compact ? "size-3 stroke-[2.5]" : "size-3.5 stroke-[2.5]",
                    )}
                  />
                ) : isCurrent && isFailed ? (
                  <AlertCircle
                    className={cn(compact ? "size-3" : "size-3.5")}
                  />
                ) : isCurrent ? (
                  <Clock
                    className={cn(
                      "animate-pulse",
                      compact ? "size-3" : "size-3.5",
                    )}
                  />
                ) : (
                  <span>{idx + 1}</span>
                )}
              </div>

              <div className="flex flex-col">
                <span
                  className={cn(
                    "leading-none",
                    compact ? "text-[11px]" : "text-xs",
                    isCurrent
                      ? "text-foreground font-semibold"
                      : isCompleted
                        ? "text-foreground/90 font-medium"
                        : "text-muted-foreground",
                  )}
                >
                  {step.label}
                </span>
                {!compact && step.description && (
                  <span className="text-[10px] text-muted-foreground mt-0.5">
                    {step.description}
                  </span>
                )}
              </div>
            </div>

            {/* Connecting line */}
            {idx < steps.length - 1 && (
              <div
                className={cn(
                  "h-0.5 flex-1 transition-colors",
                  compact ? "mx-2 min-w-[12px]" : "mx-3 min-w-[24px]",
                  idx < currentIndex ? "bg-primary" : "bg-border",
                )}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
