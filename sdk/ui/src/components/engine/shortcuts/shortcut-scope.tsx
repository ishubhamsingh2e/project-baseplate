import type * as React from "react";
import {
  useScopedShortcutContainer,
  useShortcutScope,
} from "@/hooks/use-shortcut";
import { cn } from "@/lib/utils";

export interface ShortcutScopeProps {
  name: string;
  priority?: number;
  exclusive?: boolean;
  description?: string;
  active?: boolean;
  /** "mount": active whenever mounted and active !== false. "focus": active only while DOM focus is inside children. */
  activateOn?: "mount" | "focus";
  className?: string;
  children: React.ReactNode;
}

/**
 * Declarative shortcut boundary for workspace panels, forms, tables, and drawers.
 */
export function ShortcutScope({
  name,
  priority = 20,
  exclusive = false,
  description,
  active = true,
  activateOn = "mount",
  className,
  children,
}: ShortcutScopeProps) {
  if (activateOn === "focus") {
    return (
      <FocusActivatedShortcutScope
        name={name}
        priority={priority}
        exclusive={exclusive}
        description={description}
        enabled={active}
        className={className}
      >
        {children}
      </FocusActivatedShortcutScope>
    );
  }

  return (
    <MountActivatedShortcutScope
      name={name}
      priority={priority}
      exclusive={exclusive}
      description={description}
      active={active}
      className={className}
    >
      {children}
    </MountActivatedShortcutScope>
  );
}

function MountActivatedShortcutScope({
  name,
  priority,
  exclusive,
  description,
  active,
  className,
  children,
}: Required<
  Pick<
    ShortcutScopeProps,
    "name" | "priority" | "exclusive" | "active" | "children"
  >
> & {
  description?: string;
  className?: string;
}) {
  useShortcutScope(name, { active, priority, exclusive, description });
  if (className) {
    return (
      <div
        className={className}
        data-shortcut-scope={name}
        data-shortcut-scope-active={String(active)}
      >
        {children}
      </div>
    );
  }
  return <>{children}</>;
}

function FocusActivatedShortcutScope({
  name,
  priority,
  exclusive,
  description,
  enabled,
  className,
  children,
}: {
  name: string;
  priority: number;
  exclusive: boolean;
  description?: string;
  enabled: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const { containerProps } = useScopedShortcutContainer(name, {
    priority,
    exclusive,
    description,
    enabled,
  });

  return (
    <div {...containerProps} className={cn("outline-none", className)}>
      {children}
    </div>
  );
}
