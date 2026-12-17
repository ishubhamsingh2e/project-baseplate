import React from "react";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  Layout as LayoutDashboard,
  GitFork,
  Rows as Rows3,
  SidebarSimple as PanelRightClose,
  Columns as Columns2,
  Rows,
  ArrowsInSimple as Minimize2,
  ArrowsOutSimple as Maximize2,
} from "@phosphor-icons/react";
import type { FormViewMode, FormOrientation, FormDensity } from "../types";

export interface FormToolbarControlsProps {
  currentView?: FormViewMode;
  onViewChange?: (view: FormViewMode) => void;
  showViewSwitcher?: boolean;

  currentOrientation?: FormOrientation;
  onOrientationChange?: (orientation: FormOrientation) => void;
  showOrientationSwitcher?: boolean;

  currentDensity?: FormDensity;
  onDensityChange?: (density: FormDensity) => void;
  showDensitySwitcher?: boolean;
}

export function FormToolbarControls({
  currentView,
  onViewChange,
  showViewSwitcher = true,

  currentOrientation,
  onOrientationChange,
  showOrientationSwitcher = true,

  currentDensity,
  onDensityChange,
  showDensitySwitcher = true,
}: FormToolbarControlsProps) {
  const views: { id: FormViewMode; label: string; icon: React.ReactNode }[] = [
    {
      id: "master",
      label: "Master",
      icon: <LayoutDashboard className="size-3" />,
    },
    { id: "wizard", label: "Wizard", icon: <GitFork className="size-3" /> },
    { id: "tabs", label: "Tabs", icon: <Rows3 className="size-3" /> },
    {
      id: "drawer",
      label: "Drawer",
      icon: <PanelRightClose className="size-3" />,
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2 font-sans">
      {/* 1. Layout Mode Switcher: Relaxed (label left) vs Compact (label top) */}
      {showDensitySwitcher && currentDensity && onDensityChange && (
        <ButtonGroup className="h-7">
          <Button
            type="button"
            variant={currentDensity === "relaxed" ? "secondary" : "outline"}
            size="xs"
            onClick={() => onDensityChange("relaxed")}
            className="h-7 px-2 text-[11px] gap-1 cursor-pointer font-sans"
            title="Relaxed Mode (Default — field names on left)"
          >
            <Maximize2 className="size-3" />
            <span className="hidden md:inline">Relaxed</span>
          </Button>
          <Button
            type="button"
            variant={currentDensity === "compact" ? "secondary" : "outline"}
            size="xs"
            onClick={() => onDensityChange("compact")}
            className="h-7 px-2 text-[11px] gap-1 cursor-pointer font-sans"
            title="Compact Mode (field names on top)"
          >
            <Minimize2 className="size-3" />
            <span className="hidden md:inline">Compact</span>
          </Button>
        </ButtonGroup>
      )}

      {/* 2. Orientation Switcher: Horizontal (label left) vs Vertical (label top) */}
      {showOrientationSwitcher && currentOrientation && onOrientationChange && (
        <ButtonGroup className="h-7">
          <Button
            type="button"
            variant={
              currentOrientation === "horizontal" ? "secondary" : "outline"
            }
            size="xs"
            onClick={() => onOrientationChange("horizontal")}
            className="h-7 px-2 text-[11px] gap-1 cursor-pointer font-sans"
            title="Horizontal Row Layout (label on left)"
          >
            <Columns2 className="size-3" />
            <span className="hidden md:inline">Label Left</span>
          </Button>
          <Button
            type="button"
            variant={
              currentOrientation === "vertical" ? "secondary" : "outline"
            }
            size="xs"
            onClick={() => onOrientationChange("vertical")}
            className="h-7 px-2 text-[11px] gap-1 cursor-pointer font-sans"
            title="Vertical Stacked Layout (label on top)"
          >
            <Rows className="size-3" />
            <span className="hidden md:inline">Label Top</span>
          </Button>
        </ButtonGroup>
      )}

      {/* 3. View Switcher: Master | Wizard | Tabs | Drawer */}
      {showViewSwitcher && currentView && onViewChange && (
        <ButtonGroup className="h-7">
          {views.map((v) => {
            const isActive = currentView === v.id;
            return (
              <Button
                key={v.id}
                type="button"
                variant={isActive ? "secondary" : "outline"}
                size="xs"
                onClick={() => onViewChange(v.id)}
                className="h-7 px-2 text-[11px] gap-1 cursor-pointer font-sans"
                title={`Switch to ${v.label} view`}
              >
                {v.icon}
                <span className="hidden lg:inline">{v.label}</span>
              </Button>
            );
          })}
        </ButtonGroup>
      )}
    </div>
  );
}

// Backward compatible export
export { FormToolbarControls as ViewSwitcher };
