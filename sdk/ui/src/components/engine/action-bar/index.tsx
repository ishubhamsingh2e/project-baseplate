import * as React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  WorkflowStepper,
  type Step,
} from "@/components/engine/workflow-stepper";
import {
  ArrowLeft,
  DotsThreeVertical as MoreVertical,
  SpinnerGap as Loader2,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export interface StickyActionBarAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  variant?:
    "default" | "outline" | "secondary" | "destructive" | "ghost" | "link";
  size?: "default" | "sm" | "lg" | "icon" | "xs" | "icon-xs" | "icon-sm";
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
  href?: string;
  className?: string;
}

export interface StickyActionBarProps {
  compact?: boolean;
  title: React.ReactNode;
  entityId?: string;
  statusBadge?: {
    label: string;
    variant?: "default" | "secondary" | "outline" | "destructive";
    className?: string;
  };
  isDirty?: boolean;
  dirtyText?: string;
  onBack?: () => void;
  backTooltip?: string;
  subtitle?: React.ReactNode;
  workflowSteps?: Step[];
  currentStepId?: string;
  isWorkflowFailed?: boolean;
  centerContent?: React.ReactNode;
  primaryAction?: StickyActionBarAction;
  secondaryActions?: StickyActionBarAction[];
  overflowActions?: StickyActionBarAction[];
  rightContent?: React.ReactNode;
  className?: string;
  bordered?: boolean;
}

const DEFAULT_ACTIONS: StickyActionBarAction[] = [];

function ActionButtonIcon({ action }: { action: StickyActionBarAction }) {
  if (action.loading) return <Loader2 className="size-3 animate-spin" />;
  return <>{action.icon}</>;
}

function ActionBarLeft({
  compact,
  title,
  entityId,
  statusBadge,
  isDirty,
  dirtyText,
  onBack,
  backTooltip,
  subtitle,
}: Pick<
  StickyActionBarProps,
  | "compact"
  | "title"
  | "entityId"
  | "statusBadge"
  | "isDirty"
  | "dirtyText"
  | "onBack"
  | "backTooltip"
  | "subtitle"
>) {
  return (
    <div className="flex items-center gap-2 min-w-0 flex-1">
      {onBack && (
        <Button
          variant="outline"
          size="icon-xs"
          onClick={onBack}
          title={backTooltip}
          aria-label={backTooltip}
          className="size-6 shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-3" />
        </Button>
      )}

      <div className="flex flex-col justify-center min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          {entityId && (
            <span className="font-mono text-[11px] text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20 shrink-0">
              {entityId}
            </span>
          )}

          <div
            className={cn(
              "font-medium tracking-tight text-foreground font-heading overflow-x-auto no-scrollbar whitespace-nowrap min-w-0",
              compact ? "text-lg" : "text-xl",
            )}
          >
            {title}
          </div>

          {statusBadge && (
            <Badge
              variant={statusBadge.variant || "secondary"}
              className={cn(
                "text-[9px] uppercase font-mono px-1 py-0 shrink-0",
                statusBadge.className,
              )}
            >
              {statusBadge.label}
            </Badge>
          )}

          {isDirty && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.2 rounded-full shrink-0">
              <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span>{dirtyText}</span>
            </span>
          )}
        </div>

        {subtitle && (
          <div className="text-xs text-muted-foreground mt-0.5 break-words sm:truncate">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}

function ActionBarCenter({
  centerContent,
  workflowSteps,
  currentStepId,
  isWorkflowFailed,
}: Pick<
  StickyActionBarProps,
  "centerContent" | "workflowSteps" | "currentStepId" | "isWorkflowFailed"
>) {
  return (
    <div className="hidden lg:flex flex-1 items-center justify-center max-w-xl px-4 min-w-0">
      {centerContent ? (
        centerContent
      ) : workflowSteps && currentStepId ? (
        <WorkflowStepper
          steps={workflowSteps}
          currentStepId={currentStepId}
          isFailed={isWorkflowFailed}
          compact
          className="w-full justify-center"
        />
      ) : null}
    </div>
  );
}

function ActionBarRight({
  rightContent,
  secondaryActions,
  overflowActions,
  primaryAction,
}: {
  rightContent?: React.ReactNode;
  secondaryActions: StickyActionBarAction[];
  overflowActions: StickyActionBarAction[];
  primaryAction?: StickyActionBarAction;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 shrink-0 sm:ml-auto">
      {rightContent}

      {secondaryActions.map((action) => (
        <Button
          key={action.id}
          variant={action.variant || "outline"}
          size={action.size}
          disabled={action.disabled || action.loading}
          onClick={action.onClick}
          className={cn("gap-1.5", action.className)}
        >
          <ActionButtonIcon action={action} />
          <span>{action.label}</span>
        </Button>
      ))}

      {overflowActions.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="icon-xs"
                className="size-7 text-muted-foreground hover:text-foreground"
                aria-label="More actions"
              />
            }
          >
            <MoreVertical className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {overflowActions.map((item, idx) => (
              <React.Fragment key={item.id}>
                {idx > 0 && idx % 3 === 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem
                  disabled={item.disabled || item.loading}
                  onClick={item.onClick}
                  className={cn(
                    "cursor-pointer text-xs flex items-center gap-2",
                    item.variant === "destructive" &&
                      "text-destructive focus:text-destructive",
                  )}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </DropdownMenuItem>
              </React.Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {primaryAction && (
        <Button
          variant={primaryAction.variant || "default"}
          size={primaryAction.size}
          disabled={primaryAction.disabled || primaryAction.loading}
          onClick={primaryAction.onClick}
          className={cn("gap-1.5", primaryAction.className)}
        >
          <ActionButtonIcon action={primaryAction} />
          <span>{primaryAction.label}</span>
        </Button>
      )}
    </div>
  );
}

export function StickyActionBar({
  compact = true,
  title,
  entityId,
  statusBadge,
  isDirty = false,
  dirtyText = "Unsaved draft",
  onBack,
  backTooltip = "Go back",
  subtitle,
  workflowSteps,
  currentStepId,
  isWorkflowFailed = false,
  centerContent,
  primaryAction,
  secondaryActions = DEFAULT_ACTIONS,
  overflowActions = DEFAULT_ACTIONS,
  rightContent,
  className,
  bordered = false,
}: StickyActionBarProps) {
  return (
    <header
      data-slot="sticky-action-bar"
      className={cn(
        "sticky top-0 z-20 flex w-full flex-col items-stretch gap-3 bg-background px-4 pt-4 pb-6 select-none font-sans sm:flex-row sm:items-center sm:justify-between sm:gap-4",
        bordered && "border-b border-border",
        className,
      )}
    >
      <ActionBarLeft
        compact={compact}
        title={title}
        entityId={entityId}
        statusBadge={statusBadge}
        isDirty={isDirty}
        dirtyText={dirtyText}
        onBack={onBack}
        backTooltip={backTooltip}
        subtitle={subtitle}
      />
      <ActionBarCenter
        centerContent={centerContent}
        workflowSteps={workflowSteps}
        currentStepId={currentStepId}
        isWorkflowFailed={isWorkflowFailed}
      />
      <ActionBarRight
        rightContent={rightContent}
        secondaryActions={secondaryActions}
        overflowActions={overflowActions}
        primaryAction={primaryAction}
      />
    </header>
  );
}
