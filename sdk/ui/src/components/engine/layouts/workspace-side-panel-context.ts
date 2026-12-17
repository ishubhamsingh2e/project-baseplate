import * as React from "react";

export interface WorkspaceSidePanelSlotContextValue {
  hostEl: HTMLElement | null;
  setOpen: (open: boolean, options?: { animate?: boolean }) => void;
  setWidthClass: (widthClass: string) => void;
}

export const WorkspaceSidePanelSlotContext =
  React.createContext<WorkspaceSidePanelSlotContextValue | null>(null);
