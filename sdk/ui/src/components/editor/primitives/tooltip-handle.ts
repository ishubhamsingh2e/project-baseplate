import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";

export type TooltipHandle = TooltipPrimitive.Handle<string>;

export const createTooltipHandle = (): TooltipHandle =>
  TooltipPrimitive.createHandle<string>();
