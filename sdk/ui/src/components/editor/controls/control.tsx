import React, { cloneElement, forwardRef, useContext } from "react";

import { RichTextEditorContext } from "../core/context";
import type { RichTextEditorControlProps } from "../core/types";
import { Toggle } from "../primitives/toggle";
import { TooltipTrigger } from "../primitives/tooltip";
import { cn } from "../ui/utils";

export const RichTextEditorTooltip = ({
  children,
  id,
  label,
}: {
  children: React.ReactElement<{ id?: string }>;
  id?: string;
  label: string;
}) => {
  const tooltip = useContext(RichTextEditorContext)?.tooltip;
  if (!tooltip) {
    return id ? cloneElement(children, { id }) : children;
  }
  return (
    <TooltipTrigger
      handle={tooltip}
      payload={label}
      render={children}
      {...(id && { id })}
    />
  );
};

const triggerKeys = [
  "aria-controls",
  "aria-expanded",
  "aria-haspopup",
] as const;

const triggerProps = (props: RichTextEditorControlProps) =>
  Object.fromEntries(
    triggerKeys.flatMap((key) =>
      props[key] === undefined ? [] : [[key, props[key]]],
    ),
  );

export const RichTextEditorControl = forwardRef<
  HTMLButtonElement,
  RichTextEditorControlProps
>(
  (
    {
      active = false,
      interactive: _interactive = true,
      className,
      children,
      onMouseDown,
      onClick,
      disabled,
      ...props
    },
    ref,
  ) => {
    const toggle = (
      <Toggle
        ref={ref}
        {...triggerProps(props)}
        {...(!props.title && props.id && { id: props.id })}
        size="sm"
        pressed={active}
        disabled={disabled}
        aria-label={props["aria-label"]}
        className={cn(
          "rte-control-button inline-flex h-8 min-w-8 rounded-md p-0 transition-[background-color,color,scale] duration-[150ms,150ms,100ms] ease-[ease-out] active:scale-96 items-center justify-center",
          className,
        )}
        onMouseDown={(e) => {
          e.preventDefault();
          onMouseDown?.(e);
        }}
        onClick={onClick}
      >
        {children}
      </Toggle>
    );

    return props.title ? (
      <RichTextEditorTooltip id={props.id} label={props.title}>
        {toggle}
      </RichTextEditorTooltip>
    ) : (
      toggle
    );
  },
);
RichTextEditorControl.displayName = "RichTextEditorControl";
