import * as React from "react";
import type {
  Icon as PhosphorIcon,
  IconProps as PhosphorIconProps,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export type AppIconColor =
  | "default"
  | "muted"
  | "subtle"
  | "primary"
  | "on-primary"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "inherit";

export type AppIconSize = "xs" | "sm" | "md" | "lg" | "xl" | number;

const ICON_COLOR_CLASSES: Record<AppIconColor, string> = {
  default: "text-icon",
  muted: "text-icon-muted",
  subtle: "text-icon-subtle",
  primary: "text-icon-primary",
  "on-primary": "text-icon-on-primary",
  success: "text-icon-success",
  warning: "text-icon-warning",
  danger: "text-icon-danger",
  info: "text-icon-info",
  inherit: "text-current",
};

const ICON_SIZE_MAP: Record<Exclude<AppIconSize, number>, number> = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
};

export interface AppIconProps
  extends Omit<PhosphorIconProps, "color" | "size"> {
  /** Phosphor icon component to render. */
  icon: PhosphorIcon;
  /** Semantic icon color token from colors.css. Defaults to `"inherit"` (`currentColor`). */
  color?: AppIconColor;
  /** Named size token or explicit pixel size. Defaults to `"md"` (`16px`). */
  size?: AppIconSize;
}

/**
 * Semantic Phosphor icon wrapper bound to platform `--icon*` color tokens.
 */
export function AppIcon({
  icon: IconComponent,
  color = "inherit",
  size = "md",
  weight = "regular",
  className,
  ...props
}: AppIconProps) {
  const resolvedSize = typeof size === "number" ? size : ICON_SIZE_MAP[size];

  return (
    <IconComponent
      size={resolvedSize}
      weight={weight}
      aria-hidden={props["aria-label"] ? undefined : true}
      className={cn("shrink-0", ICON_COLOR_CLASSES[color], className)}
      {...props}
    />
  );
}
