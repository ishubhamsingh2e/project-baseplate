export type TokenGroup = "core" | "chart-sidebar" | "extended";

export interface EditableColorToken {
  cssVar: string;
  label: string;
  group: TokenGroup;
  derived?: boolean;
  lightDefault: string;
  darkDefault: string;
  usage: string;
}

export interface ShadcnThemePreset {
  id: string;
  name: string;
  kind: "base" | "accent";
  swatch: string;
  light: Record<string, string>;
  dark: Record<string, string>;
}

export interface ContrastPair {
  label: string;
  fgVar: string;
  bgVar: string;
  usage: string;
}

export const TOKEN_GROUPS: { id: "all" | TokenGroup; label: string }[] = [
  { id: "all", label: "All Tokens" },
  { id: "core", label: "Shadcn Core" },
  { id: "chart-sidebar", label: "Charts & Sidebar" },
  { id: "extended", label: "Icons & Status" },
];

export const ALL_COLOR_TOKENS: EditableColorToken[] = [
  // --- Shadcn Core (theme.css) ---
  {
    cssVar: "--background",
    label: "Background",
    group: "core",
    lightDefault: "oklch(1 0 0)",
    darkDefault: "oklch(0.145 0 0)",
    usage: "App & page canvas",
  },
  {
    cssVar: "--foreground",
    label: "Foreground",
    group: "core",
    lightDefault: "oklch(0.145 0 0)",
    darkDefault: "oklch(0.985 0 0)",
    usage: "Primary body & heading text",
  },
  {
    cssVar: "--card",
    label: "Card",
    group: "core",
    lightDefault: "oklch(1 0 0)",
    darkDefault: "oklch(0.205 0 0)",
    usage: "Card & panel surface",
  },
  {
    cssVar: "--card-foreground",
    label: "Card Foreground",
    group: "core",
    lightDefault: "oklch(0.145 0 0)",
    darkDefault: "oklch(0.985 0 0)",
    usage: "Text inside cards",
  },
  {
    cssVar: "--popover",
    label: "Popover",
    group: "core",
    lightDefault: "oklch(1 0 0)",
    darkDefault: "oklch(0.205 0 0)",
    usage: "Dropdown, tooltip & sheet surface",
  },
  {
    cssVar: "--popover-foreground",
    label: "Popover Foreground",
    group: "core",
    lightDefault: "oklch(0.145 0 0)",
    darkDefault: "oklch(0.985 0 0)",
    usage: "Text inside popovers & sheets",
  },
  {
    cssVar: "--primary",
    label: "Primary",
    group: "core",
    lightDefault: "oklch(0.852 0.199 91.936)",
    darkDefault: "oklch(0.795 0.184 86.047)",
    usage: "Primary CTAs, focus & brand fill",
  },
  {
    cssVar: "--primary-foreground",
    label: "Primary Foreground",
    group: "core",
    lightDefault: "oklch(0.421 0.095 57.708)",
    darkDefault: "oklch(0.421 0.095 57.708)",
    usage: "Text/icons on primary fill",
  },
  {
    cssVar: "--secondary",
    label: "Secondary",
    group: "core",
    lightDefault: "oklch(0.967 0.001 286.375)",
    darkDefault: "oklch(0.274 0.006 286.033)",
    usage: "Secondary buttons & pills",
  },
  {
    cssVar: "--secondary-foreground",
    label: "Secondary Foreground",
    group: "core",
    lightDefault: "oklch(0.21 0.006 285.885)",
    darkDefault: "oklch(0.985 0 0)",
    usage: "Text on secondary fill",
  },
  {
    cssVar: "--muted",
    label: "Muted",
    group: "core",
    lightDefault: "oklch(0.97 0 0)",
    darkDefault: "oklch(0.269 0 0)",
    usage: "Subtle fills & active rows",
  },
  {
    cssVar: "--muted-foreground",
    label: "Muted Foreground",
    group: "core",
    lightDefault: "oklch(0.556 0 0)",
    darkDefault: "oklch(0.708 0 0)",
    usage: "Helper text, labels & metadata",
  },
  {
    cssVar: "--accent",
    label: "Accent",
    group: "core",
    lightDefault: "oklch(0.97 0 0)",
    darkDefault: "oklch(0.269 0 0)",
    usage: "Hover & highlight fills",
  },
  {
    cssVar: "--accent-foreground",
    label: "Accent Foreground",
    group: "core",
    lightDefault: "oklch(0.205 0 0)",
    darkDefault: "oklch(0.985 0 0)",
    usage: "Text on accent fills",
  },
  {
    cssVar: "--destructive",
    label: "Destructive",
    group: "core",
    lightDefault: "oklch(0.577 0.245 27.325)",
    darkDefault: "oklch(0.704 0.191 22.216)",
    usage: "Errors & delete actions",
  },
  {
    cssVar: "--border",
    label: "Border",
    group: "core",
    lightDefault: "oklch(0.922 0 0)",
    darkDefault: "oklch(1 0 0 / 10%)",
    usage: "Hairlines & dividers",
  },
  {
    cssVar: "--input",
    label: "Input Border",
    group: "core",
    lightDefault: "oklch(0.922 0 0)",
    darkDefault: "oklch(1 0 0 / 15%)",
    usage: "Form input borders",
  },
  {
    cssVar: "--ring",
    label: "Focus Ring",
    group: "core",
    lightDefault: "oklch(0.708 0 0)",
    darkDefault: "oklch(0.556 0 0)",
    usage: "Keyboard focus outlines",
  },

  // --- Shadcn Charts & Sidebar (theme.css) ---
  {
    cssVar: "--chart-1",
    label: "Chart 1",
    group: "chart-sidebar",
    lightDefault: "oklch(0.905 0.182 98.111)",
    darkDefault: "oklch(0.905 0.182 98.111)",
    usage: "Primary chart series",
  },
  {
    cssVar: "--chart-2",
    label: "Chart 2",
    group: "chart-sidebar",
    lightDefault: "oklch(0.795 0.184 86.047)",
    darkDefault: "oklch(0.795 0.184 86.047)",
    usage: "Secondary chart series",
  },
  {
    cssVar: "--chart-3",
    label: "Chart 3",
    group: "chart-sidebar",
    lightDefault: "oklch(0.681 0.162 75.834)",
    darkDefault: "oklch(0.681 0.162 75.834)",
    usage: "Tertiary chart series",
  },
  {
    cssVar: "--chart-4",
    label: "Chart 4",
    group: "chart-sidebar",
    lightDefault: "oklch(0.554 0.135 66.442)",
    darkDefault: "oklch(0.554 0.135 66.442)",
    usage: "Quaternary chart series",
  },
  {
    cssVar: "--chart-5",
    label: "Chart 5",
    group: "chart-sidebar",
    lightDefault: "oklch(0.476 0.114 61.907)",
    darkDefault: "oklch(0.476 0.114 61.907)",
    usage: "Quinary chart series",
  },
  {
    cssVar: "--sidebar",
    label: "Sidebar",
    group: "chart-sidebar",
    lightDefault: "oklch(0.985 0 0)",
    darkDefault: "oklch(0.205 0 0)",
    usage: "Navigation rail & sidebar surface",
  },
  {
    cssVar: "--sidebar-foreground",
    label: "Sidebar Foreground",
    group: "chart-sidebar",
    lightDefault: "oklch(0.145 0 0)",
    darkDefault: "oklch(0.985 0 0)",
    usage: "Sidebar text",
  },
  {
    cssVar: "--sidebar-primary",
    label: "Sidebar Primary",
    group: "chart-sidebar",
    lightDefault: "oklch(0.681 0.162 75.834)",
    darkDefault: "oklch(0.795 0.184 86.047)",
    usage: "Active sidebar item",
  },
  {
    cssVar: "--sidebar-primary-foreground",
    label: "Sidebar Primary Fg",
    group: "chart-sidebar",
    lightDefault: "oklch(0.987 0.026 102.212)",
    darkDefault: "oklch(0.987 0.026 102.212)",
    usage: "Text on active sidebar item",
  },
  {
    cssVar: "--sidebar-accent",
    label: "Sidebar Accent",
    group: "chart-sidebar",
    lightDefault: "oklch(0.97 0 0)",
    darkDefault: "oklch(0.269 0 0)",
    usage: "Sidebar hover state",
  },
  {
    cssVar: "--sidebar-accent-foreground",
    label: "Sidebar Accent Fg",
    group: "chart-sidebar",
    lightDefault: "oklch(0.205 0 0)",
    darkDefault: "oklch(0.985 0 0)",
    usage: "Text on sidebar hover",
  },
  {
    cssVar: "--sidebar-border",
    label: "Sidebar Border",
    group: "chart-sidebar",
    lightDefault: "oklch(0.922 0 0)",
    darkDefault: "oklch(1 0 0 / 10%)",
    usage: "Sidebar dividers",
  },
  {
    cssVar: "--sidebar-ring",
    label: "Sidebar Ring",
    group: "chart-sidebar",
    lightDefault: "oklch(0.708 0 0)",
    darkDefault: "oklch(0.556 0 0)",
    usage: "Sidebar focus ring",
  },

  // --- Extended Icon & Semantic Status (colors.css) ---
  {
    cssVar: "--icon",
    label: "Icon Default",
    group: "extended",
    derived: true,
    lightDefault: "var(--foreground)",
    darkDefault: "var(--foreground)",
    usage: "Default UI & nav icons",
  },
  {
    cssVar: "--icon-muted",
    label: "Icon Muted",
    group: "extended",
    derived: true,
    lightDefault: "var(--muted-foreground)",
    darkDefault: "var(--muted-foreground)",
    usage: "Secondary / inactive icons",
  },
  {
    cssVar: "--icon-subtle",
    label: "Icon Subtle",
    group: "extended",
    derived: true,
    lightDefault: "color-mix(in oklab, var(--muted-foreground) 65%, transparent)",
    darkDefault: "color-mix(in oklab, var(--muted-foreground) 65%, transparent)",
    usage: "Decorative & hint icons",
  },
  {
    cssVar: "--icon-primary",
    label: "Icon Primary",
    group: "extended",
    derived: true,
    lightDefault: "var(--primary)",
    darkDefault: "var(--primary)",
    usage: "Brand-tinted icons",
  },
  {
    cssVar: "--icon-on-primary",
    label: "Icon On Primary",
    group: "extended",
    derived: true,
    lightDefault: "var(--primary-foreground)",
    darkDefault: "var(--primary-foreground)",
    usage: "Icons on primary fill",
  },
  {
    cssVar: "--icon-success",
    label: "Icon Success",
    group: "extended",
    lightDefault: "oklch(0.55 0.16 152)",
    darkDefault: "oklch(0.72 0.16 152)",
    usage: "Positive status icons",
  },
  {
    cssVar: "--icon-warning",
    label: "Icon Warning",
    group: "extended",
    lightDefault: "oklch(0.66 0.17 75)",
    darkDefault: "oklch(0.78 0.16 75)",
    usage: "Warning & caution icons",
  },
  {
    cssVar: "--icon-danger",
    label: "Icon Danger",
    group: "extended",
    derived: true,
    lightDefault: "var(--destructive)",
    darkDefault: "var(--destructive)",
    usage: "Error & destructive icons",
  },
  {
    cssVar: "--icon-info",
    label: "Icon Info",
    group: "extended",
    lightDefault: "oklch(0.56 0.17 245)",
    darkDefault: "oklch(0.72 0.15 245)",
    usage: "Informational icons",
  },
  {
    cssVar: "--success",
    label: "Success",
    group: "extended",
    lightDefault: "oklch(0.55 0.16 152)",
    darkDefault: "oklch(0.7 0.16 152)",
    usage: "Positive status & health",
  },
  {
    cssVar: "--success-foreground",
    label: "Success Foreground",
    group: "extended",
    lightDefault: "oklch(0.99 0.01 152)",
    darkDefault: "oklch(0.14 0.03 152)",
    usage: "Text on success fill",
  },
  {
    cssVar: "--success-container",
    label: "Success Container",
    group: "extended",
    derived: true,
    lightDefault: "color-mix(in oklab, var(--success) 14%, var(--background))",
    darkDefault: "color-mix(in oklab, var(--success) 20%, var(--background))",
    usage: "Soft success banner fill",
  },
  {
    cssVar: "--warning",
    label: "Warning",
    group: "extended",
    lightDefault: "oklch(0.72 0.17 75)",
    darkDefault: "oklch(0.78 0.16 75)",
    usage: "Caution & pending alerts",
  },
  {
    cssVar: "--warning-foreground",
    label: "Warning Foreground",
    group: "extended",
    lightDefault: "oklch(0.2 0.04 75)",
    darkDefault: "oklch(0.16 0.04 75)",
    usage: "Text on warning fill",
  },
  {
    cssVar: "--warning-container",
    label: "Warning Container",
    group: "extended",
    derived: true,
    lightDefault: "color-mix(in oklab, var(--warning) 18%, var(--background))",
    darkDefault: "color-mix(in oklab, var(--warning) 20%, var(--background))",
    usage: "Soft warning banner fill",
  },
  {
    cssVar: "--info",
    label: "Info",
    group: "extended",
    lightDefault: "oklch(0.56 0.17 245)",
    darkDefault: "oklch(0.7 0.15 245)",
    usage: "Informational badges",
  },
  {
    cssVar: "--info-foreground",
    label: "Info Foreground",
    group: "extended",
    lightDefault: "oklch(0.99 0.01 245)",
    darkDefault: "oklch(0.14 0.03 245)",
    usage: "Text on info fill",
  },
  {
    cssVar: "--info-container",
    label: "Info Container",
    group: "extended",
    derived: true,
    lightDefault: "color-mix(in oklab, var(--info) 14%, var(--background))",
    darkDefault: "color-mix(in oklab, var(--info) 20%, var(--background))",
    usage: "Soft info banner fill",
  },
  {
    cssVar: "--danger",
    label: "Danger",
    group: "extended",
    derived: true,
    lightDefault: "var(--destructive)",
    darkDefault: "var(--destructive)",
    usage: "Critical errors & alerts",
  },
  {
    cssVar: "--danger-foreground",
    label: "Danger Foreground",
    group: "extended",
    lightDefault: "oklch(0.985 0.01 27)",
    darkDefault: "oklch(0.985 0.01 27)",
    usage: "Text on danger fill",
  },
  {
    cssVar: "--danger-container",
    label: "Danger Container",
    group: "extended",
    derived: true,
    lightDefault: "color-mix(in oklab, var(--destructive) 14%, var(--background))",
    darkDefault: "color-mix(in oklab, var(--destructive) 22%, var(--background))",
    usage: "Soft danger banner fill",
  },
  {
    cssVar: "--surface-elevated",
    label: "Surface Elevated",
    group: "extended",
    derived: true,
    lightDefault: "color-mix(in oklab, var(--card) 96%, var(--foreground) 4%)",
    darkDefault: "color-mix(in oklab, var(--card) 92%, var(--foreground) 8%)",
    usage: "Raised panels & toolbars",
  },
  {
    cssVar: "--surface-sunken",
    label: "Surface Sunken",
    group: "extended",
    derived: true,
    lightDefault: "color-mix(in oklab, var(--muted) 80%, var(--background))",
    darkDefault: "color-mix(in oklab, var(--background) 85%, black)",
    usage: "Recessed wells & code blocks",
  },
];

export const SHADCN_PRESETS: ShadcnThemePreset[] = [
  // Base Neutral Palettes
  {
    id: "amber-default",
    name: "Default (Amber)",
    kind: "base",
    swatch: "oklch(0.852 0.199 91.936)",
    light: {
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.145 0 0)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.145 0 0)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.145 0 0)",
      "--primary": "oklch(0.852 0.199 91.936)",
      "--primary-foreground": "oklch(0.421 0.095 57.708)",
      "--secondary": "oklch(0.967 0.001 286.375)",
      "--secondary-foreground": "oklch(0.21 0.006 285.885)",
      "--muted": "oklch(0.97 0 0)",
      "--muted-foreground": "oklch(0.556 0 0)",
      "--accent": "oklch(0.97 0 0)",
      "--accent-foreground": "oklch(0.205 0 0)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--border": "oklch(0.922 0 0)",
      "--input": "oklch(0.922 0 0)",
      "--ring": "oklch(0.708 0 0)",
      "--sidebar": "oklch(0.985 0 0)",
      "--sidebar-foreground": "oklch(0.145 0 0)",
      "--sidebar-primary": "oklch(0.681 0.162 75.834)",
      "--sidebar-primary-foreground": "oklch(0.987 0.026 102.212)",
      "--sidebar-accent": "oklch(0.97 0 0)",
      "--sidebar-accent-foreground": "oklch(0.205 0 0)",
      "--sidebar-border": "oklch(0.922 0 0)",
      "--sidebar-ring": "oklch(0.708 0 0)",
    },
    dark: {
      "--background": "oklch(0.145 0 0)",
      "--foreground": "oklch(0.985 0 0)",
      "--card": "oklch(0.205 0 0)",
      "--card-foreground": "oklch(0.985 0 0)",
      "--popover": "oklch(0.205 0 0)",
      "--popover-foreground": "oklch(0.985 0 0)",
      "--primary": "oklch(0.795 0.184 86.047)",
      "--primary-foreground": "oklch(0.421 0.095 57.708)",
      "--secondary": "oklch(0.274 0.006 286.033)",
      "--secondary-foreground": "oklch(0.985 0 0)",
      "--muted": "oklch(0.269 0 0)",
      "--muted-foreground": "oklch(0.708 0 0)",
      "--accent": "oklch(0.269 0 0)",
      "--accent-foreground": "oklch(0.985 0 0)",
      "--destructive": "oklch(0.704 0.191 22.216)",
      "--border": "oklch(1 0 0 / 10%)",
      "--input": "oklch(1 0 0 / 15%)",
      "--ring": "oklch(0.556 0 0)",
      "--sidebar": "oklch(0.205 0 0)",
      "--sidebar-foreground": "oklch(0.985 0 0)",
      "--sidebar-primary": "oklch(0.795 0.184 86.047)",
      "--sidebar-primary-foreground": "oklch(0.987 0.026 102.212)",
      "--sidebar-accent": "oklch(0.269 0 0)",
      "--sidebar-accent-foreground": "oklch(0.985 0 0)",
      "--sidebar-border": "oklch(1 0 0 / 10%)",
      "--sidebar-ring": "oklch(0.556 0 0)",
    },
  },
  {
    id: "neutral",
    name: "Neutral",
    kind: "base",
    swatch: "oklch(0.205 0 0)",
    light: {
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.145 0 0)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.145 0 0)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.145 0 0)",
      "--primary": "oklch(0.205 0 0)",
      "--primary-foreground": "oklch(0.985 0 0)",
      "--secondary": "oklch(0.97 0 0)",
      "--secondary-foreground": "oklch(0.205 0 0)",
      "--muted": "oklch(0.97 0 0)",
      "--muted-foreground": "oklch(0.556 0 0)",
      "--accent": "oklch(0.97 0 0)",
      "--accent-foreground": "oklch(0.205 0 0)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--border": "oklch(0.922 0 0)",
      "--input": "oklch(0.922 0 0)",
      "--ring": "oklch(0.708 0 0)",
    },
    dark: {
      "--background": "oklch(0.145 0 0)",
      "--foreground": "oklch(0.985 0 0)",
      "--card": "oklch(0.205 0 0)",
      "--card-foreground": "oklch(0.985 0 0)",
      "--popover": "oklch(0.205 0 0)",
      "--popover-foreground": "oklch(0.985 0 0)",
      "--primary": "oklch(0.922 0 0)",
      "--primary-foreground": "oklch(0.205 0 0)",
      "--secondary": "oklch(0.269 0 0)",
      "--secondary-foreground": "oklch(0.985 0 0)",
      "--muted": "oklch(0.269 0 0)",
      "--muted-foreground": "oklch(0.708 0 0)",
      "--accent": "oklch(0.269 0 0)",
      "--accent-foreground": "oklch(0.985 0 0)",
      "--destructive": "oklch(0.704 0.191 22.216)",
      "--border": "oklch(1 0 0 / 10%)",
      "--input": "oklch(1 0 0 / 15%)",
      "--ring": "oklch(0.556 0 0)",
    },
  },
  {
    id: "zinc",
    name: "Zinc",
    kind: "base",
    swatch: "oklch(0.21 0.006 285.885)",
    light: {
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.141 0.005 285.823)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.141 0.005 285.823)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.141 0.005 285.823)",
      "--primary": "oklch(0.21 0.006 285.885)",
      "--primary-foreground": "oklch(0.985 0 0)",
      "--secondary": "oklch(0.967 0.001 286.375)",
      "--secondary-foreground": "oklch(0.21 0.006 285.885)",
      "--muted": "oklch(0.967 0.001 286.375)",
      "--muted-foreground": "oklch(0.552 0.016 285.938)",
      "--accent": "oklch(0.967 0.001 286.375)",
      "--accent-foreground": "oklch(0.21 0.006 285.885)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--border": "oklch(0.92 0.004 286.32)",
      "--input": "oklch(0.92 0.004 286.32)",
      "--ring": "oklch(0.705 0.015 286.067)",
    },
    dark: {
      "--background": "oklch(0.141 0.005 285.823)",
      "--foreground": "oklch(0.985 0 0)",
      "--card": "oklch(0.21 0.006 285.885)",
      "--card-foreground": "oklch(0.985 0 0)",
      "--popover": "oklch(0.21 0.006 285.885)",
      "--popover-foreground": "oklch(0.985 0 0)",
      "--primary": "oklch(0.92 0.004 286.32)",
      "--primary-foreground": "oklch(0.21 0.006 285.885)",
      "--secondary": "oklch(0.274 0.006 286.033)",
      "--secondary-foreground": "oklch(0.985 0 0)",
      "--muted": "oklch(0.274 0.006 286.033)",
      "--muted-foreground": "oklch(0.705 0.015 286.067)",
      "--accent": "oklch(0.274 0.006 286.033)",
      "--accent-foreground": "oklch(0.985 0 0)",
      "--destructive": "oklch(0.704 0.191 22.216)",
      "--border": "oklch(1 0 0 / 10%)",
      "--input": "oklch(1 0 0 / 15%)",
      "--ring": "oklch(0.552 0.016 285.938)",
    },
  },
  {
    id: "slate",
    name: "Slate",
    kind: "base",
    swatch: "oklch(0.208 0.042 265.755)",
    light: {
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.129 0.042 264.695)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.129 0.042 264.695)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.129 0.042 264.695)",
      "--primary": "oklch(0.208 0.042 265.755)",
      "--primary-foreground": "oklch(0.984 0.003 247.858)",
      "--secondary": "oklch(0.968 0.007 247.896)",
      "--secondary-foreground": "oklch(0.208 0.042 265.755)",
      "--muted": "oklch(0.968 0.007 247.896)",
      "--muted-foreground": "oklch(0.554 0.046 257.417)",
      "--accent": "oklch(0.968 0.007 247.896)",
      "--accent-foreground": "oklch(0.208 0.042 265.755)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--border": "oklch(0.929 0.013 255.508)",
      "--input": "oklch(0.929 0.013 255.508)",
      "--ring": "oklch(0.704 0.04 256.788)",
    },
    dark: {
      "--background": "oklch(0.129 0.042 264.695)",
      "--foreground": "oklch(0.984 0.003 247.858)",
      "--card": "oklch(0.208 0.042 265.755)",
      "--card-foreground": "oklch(0.984 0.003 247.858)",
      "--popover": "oklch(0.208 0.042 265.755)",
      "--popover-foreground": "oklch(0.984 0.003 247.858)",
      "--primary": "oklch(0.929 0.013 255.508)",
      "--primary-foreground": "oklch(0.208 0.042 265.755)",
      "--secondary": "oklch(0.279 0.041 260.031)",
      "--secondary-foreground": "oklch(0.984 0.003 247.858)",
      "--muted": "oklch(0.279 0.041 260.031)",
      "--muted-foreground": "oklch(0.704 0.04 256.788)",
      "--accent": "oklch(0.279 0.041 260.031)",
      "--accent-foreground": "oklch(0.984 0.003 247.858)",
      "--destructive": "oklch(0.704 0.191 22.216)",
      "--border": "oklch(1 0 0 / 10%)",
      "--input": "oklch(1 0 0 / 15%)",
      "--ring": "oklch(0.551 0.027 264.364)",
    },
  },
  {
    id: "stone",
    name: "Stone",
    kind: "base",
    swatch: "oklch(0.216 0.006 56.043)",
    light: {
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.147 0.004 49.25)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.147 0.004 49.25)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.147 0.004 49.25)",
      "--primary": "oklch(0.216 0.006 56.043)",
      "--primary-foreground": "oklch(0.985 0.001 106.423)",
      "--secondary": "oklch(0.97 0.001 106.424)",
      "--secondary-foreground": "oklch(0.216 0.006 56.043)",
      "--muted": "oklch(0.97 0.001 106.424)",
      "--muted-foreground": "oklch(0.553 0.013 58.071)",
      "--accent": "oklch(0.97 0.001 106.424)",
      "--accent-foreground": "oklch(0.216 0.006 56.043)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--border": "oklch(0.923 0.003 48.717)",
      "--input": "oklch(0.923 0.003 48.717)",
      "--ring": "oklch(0.709 0.01 56.259)",
    },
    dark: {
      "--background": "oklch(0.147 0.004 49.25)",
      "--foreground": "oklch(0.985 0.001 106.423)",
      "--card": "oklch(0.216 0.006 56.043)",
      "--card-foreground": "oklch(0.985 0.001 106.423)",
      "--popover": "oklch(0.216 0.006 56.043)",
      "--popover-foreground": "oklch(0.985 0.001 106.423)",
      "--primary": "oklch(0.923 0.003 48.717)",
      "--primary-foreground": "oklch(0.216 0.006 56.043)",
      "--secondary": "oklch(0.268 0.007 34.298)",
      "--secondary-foreground": "oklch(0.985 0.001 106.423)",
      "--muted": "oklch(0.268 0.007 34.298)",
      "--muted-foreground": "oklch(0.709 0.01 56.259)",
      "--accent": "oklch(0.268 0.007 34.298)",
      "--accent-foreground": "oklch(0.985 0.001 106.423)",
      "--destructive": "oklch(0.704 0.191 22.216)",
      "--border": "oklch(1 0 0 / 10%)",
      "--input": "oklch(1 0 0 / 15%)",
      "--ring": "oklch(0.553 0.013 58.071)",
    },
  },
  {
    id: "gray",
    name: "Gray",
    kind: "base",
    swatch: "oklch(0.21 0.034 264.665)",
    light: {
      "--background": "oklch(1 0 0)",
      "--foreground": "oklch(0.13 0.028 261.692)",
      "--card": "oklch(1 0 0)",
      "--card-foreground": "oklch(0.13 0.028 261.692)",
      "--popover": "oklch(1 0 0)",
      "--popover-foreground": "oklch(0.13 0.028 261.692)",
      "--primary": "oklch(0.21 0.034 264.665)",
      "--primary-foreground": "oklch(0.985 0.002 247.839)",
      "--secondary": "oklch(0.967 0.003 264.542)",
      "--secondary-foreground": "oklch(0.21 0.034 264.665)",
      "--muted": "oklch(0.967 0.003 264.542)",
      "--muted-foreground": "oklch(0.551 0.027 264.364)",
      "--accent": "oklch(0.967 0.003 264.542)",
      "--accent-foreground": "oklch(0.21 0.034 264.665)",
      "--destructive": "oklch(0.577 0.245 27.325)",
      "--border": "oklch(0.928 0.006 264.531)",
      "--input": "oklch(0.928 0.006 264.531)",
      "--ring": "oklch(0.707 0.022 261.325)",
    },
    dark: {
      "--background": "oklch(0.13 0.028 261.692)",
      "--foreground": "oklch(0.985 0.002 247.839)",
      "--card": "oklch(0.21 0.034 264.665)",
      "--card-foreground": "oklch(0.985 0.002 247.839)",
      "--popover": "oklch(0.21 0.034 264.665)",
      "--popover-foreground": "oklch(0.985 0.002 247.839)",
      "--primary": "oklch(0.928 0.006 264.531)",
      "--primary-foreground": "oklch(0.21 0.034 264.665)",
      "--secondary": "oklch(0.278 0.033 256.848)",
      "--secondary-foreground": "oklch(0.985 0.002 247.839)",
      "--muted": "oklch(0.278 0.033 256.848)",
      "--muted-foreground": "oklch(0.707 0.022 261.325)",
      "--accent": "oklch(0.278 0.033 256.848)",
      "--accent-foreground": "oklch(0.985 0.002 247.839)",
      "--destructive": "oklch(0.704 0.191 22.216)",
      "--border": "oklch(1 0 0 / 10%)",
      "--input": "oklch(1 0 0 / 15%)",
      "--ring": "oklch(0.551 0.027 264.364)",
    },
  },

  // Shadcn Accent Themes
  {
    id: "blue",
    name: "Blue",
    kind: "accent",
    swatch: "oklch(0.488 0.243 264.376)",
    light: {
      "--primary": "oklch(0.488 0.243 264.376)",
      "--primary-foreground": "oklch(0.97 0.014 254.604)",
      "--ring": "oklch(0.488 0.243 264.376)",
      "--sidebar-primary": "oklch(0.488 0.243 264.376)",
      "--sidebar-primary-foreground": "oklch(0.97 0.014 254.604)",
      "--chart-1": "oklch(0.809 0.105 251.813)",
      "--chart-2": "oklch(0.623 0.214 259.815)",
      "--chart-3": "oklch(0.546 0.245 262.881)",
      "--chart-4": "oklch(0.488 0.243 264.376)",
      "--chart-5": "oklch(0.424 0.199 265.638)",
    },
    dark: {
      "--primary": "oklch(0.546 0.245 262.881)",
      "--primary-foreground": "oklch(0.97 0.014 254.604)",
      "--ring": "oklch(0.546 0.245 262.881)",
      "--sidebar-primary": "oklch(0.546 0.245 262.881)",
      "--sidebar-primary-foreground": "oklch(0.97 0.014 254.604)",
      "--chart-1": "oklch(0.809 0.105 251.813)",
      "--chart-2": "oklch(0.623 0.214 259.815)",
      "--chart-3": "oklch(0.546 0.245 262.881)",
      "--chart-4": "oklch(0.488 0.243 264.376)",
      "--chart-5": "oklch(0.424 0.199 265.638)",
    },
  },
  {
    id: "green",
    name: "Green",
    kind: "accent",
    swatch: "oklch(0.648 0.2 131.684)",
    light: {
      "--primary": "oklch(0.648 0.2 131.684)",
      "--primary-foreground": "oklch(0.986 0.031 120.757)",
      "--ring": "oklch(0.648 0.2 131.684)",
      "--sidebar-primary": "oklch(0.648 0.2 131.684)",
      "--sidebar-primary-foreground": "oklch(0.986 0.031 120.757)",
      "--chart-1": "oklch(0.871 0.15 154.449)",
      "--chart-2": "oklch(0.723 0.219 149.579)",
      "--chart-3": "oklch(0.627 0.194 149.214)",
      "--chart-4": "oklch(0.527 0.154 150.069)",
      "--chart-5": "oklch(0.448 0.119 151.328)",
    },
    dark: {
      "--primary": "oklch(0.648 0.2 131.684)",
      "--primary-foreground": "oklch(0.986 0.031 120.757)",
      "--ring": "oklch(0.648 0.2 131.684)",
      "--sidebar-primary": "oklch(0.648 0.2 131.684)",
      "--sidebar-primary-foreground": "oklch(0.986 0.031 120.757)",
      "--chart-1": "oklch(0.871 0.15 154.449)",
      "--chart-2": "oklch(0.723 0.219 149.579)",
      "--chart-3": "oklch(0.627 0.194 149.214)",
      "--chart-4": "oklch(0.527 0.154 150.069)",
      "--chart-5": "oklch(0.448 0.119 151.328)",
    },
  },
  {
    id: "orange",
    name: "Orange",
    kind: "accent",
    swatch: "oklch(0.646 0.222 41.116)",
    light: {
      "--primary": "oklch(0.646 0.222 41.116)",
      "--primary-foreground": "oklch(0.98 0.016 73.684)",
      "--ring": "oklch(0.646 0.222 41.116)",
      "--sidebar-primary": "oklch(0.646 0.222 41.116)",
      "--sidebar-primary-foreground": "oklch(0.98 0.016 73.684)",
      "--chart-1": "oklch(0.837 0.128 66.29)",
      "--chart-2": "oklch(0.705 0.213 47.604)",
      "--chart-3": "oklch(0.646 0.222 41.116)",
      "--chart-4": "oklch(0.553 0.195 38.402)",
      "--chart-5": "oklch(0.47 0.157 37.304)",
    },
    dark: {
      "--primary": "oklch(0.705 0.213 47.604)",
      "--primary-foreground": "oklch(0.98 0.016 73.684)",
      "--ring": "oklch(0.705 0.213 47.604)",
      "--sidebar-primary": "oklch(0.705 0.213 47.604)",
      "--sidebar-primary-foreground": "oklch(0.98 0.016 73.684)",
      "--chart-1": "oklch(0.837 0.128 66.29)",
      "--chart-2": "oklch(0.705 0.213 47.604)",
      "--chart-3": "oklch(0.646 0.222 41.116)",
      "--chart-4": "oklch(0.553 0.195 38.402)",
      "--chart-5": "oklch(0.47 0.157 37.304)",
    },
  },
  {
    id: "red",
    name: "Red",
    kind: "accent",
    swatch: "oklch(0.577 0.245 27.325)",
    light: {
      "--primary": "oklch(0.577 0.245 27.325)",
      "--primary-foreground": "oklch(0.971 0.013 17.38)",
      "--ring": "oklch(0.577 0.245 27.325)",
      "--sidebar-primary": "oklch(0.577 0.245 27.325)",
      "--sidebar-primary-foreground": "oklch(0.971 0.013 17.38)",
      "--chart-1": "oklch(0.808 0.114 19.571)",
      "--chart-2": "oklch(0.637 0.237 25.331)",
      "--chart-3": "oklch(0.577 0.245 27.325)",
      "--chart-4": "oklch(0.505 0.213 27.518)",
      "--chart-5": "oklch(0.444 0.177 26.899)",
    },
    dark: {
      "--primary": "oklch(0.637 0.237 25.331)",
      "--primary-foreground": "oklch(0.971 0.013 17.38)",
      "--ring": "oklch(0.637 0.237 25.331)",
      "--sidebar-primary": "oklch(0.637 0.237 25.331)",
      "--sidebar-primary-foreground": "oklch(0.971 0.013 17.38)",
      "--chart-1": "oklch(0.808 0.114 19.571)",
      "--chart-2": "oklch(0.637 0.237 25.331)",
      "--chart-3": "oklch(0.577 0.245 27.325)",
      "--chart-4": "oklch(0.505 0.213 27.518)",
      "--chart-5": "oklch(0.444 0.177 26.899)",
    },
  },
  {
    id: "rose",
    name: "Rose",
    kind: "accent",
    swatch: "oklch(0.586 0.222 17.585)",
    light: {
      "--primary": "oklch(0.586 0.222 17.585)",
      "--primary-foreground": "oklch(0.969 0.015 12.422)",
      "--ring": "oklch(0.586 0.222 17.585)",
      "--sidebar-primary": "oklch(0.586 0.222 17.585)",
      "--sidebar-primary-foreground": "oklch(0.969 0.015 12.422)",
      "--chart-1": "oklch(0.81 0.117 11.638)",
      "--chart-2": "oklch(0.645 0.246 16.439)",
      "--chart-3": "oklch(0.586 0.222 17.585)",
      "--chart-4": "oklch(0.514 0.222 16.935)",
      "--chart-5": "oklch(0.455 0.188 13.697)",
    },
    dark: {
      "--primary": "oklch(0.645 0.246 16.439)",
      "--primary-foreground": "oklch(0.969 0.015 12.422)",
      "--ring": "oklch(0.645 0.246 16.439)",
      "--sidebar-primary": "oklch(0.645 0.246 16.439)",
      "--sidebar-primary-foreground": "oklch(0.969 0.015 12.422)",
      "--chart-1": "oklch(0.81 0.117 11.638)",
      "--chart-2": "oklch(0.645 0.246 16.439)",
      "--chart-3": "oklch(0.586 0.222 17.585)",
      "--chart-4": "oklch(0.514 0.222 16.935)",
      "--chart-5": "oklch(0.455 0.188 13.697)",
    },
  },
  {
    id: "violet",
    name: "Violet",
    kind: "accent",
    swatch: "oklch(0.541 0.246 293.009)",
    light: {
      "--primary": "oklch(0.541 0.246 293.009)",
      "--primary-foreground": "oklch(0.969 0.016 293.756)",
      "--ring": "oklch(0.541 0.246 293.009)",
      "--sidebar-primary": "oklch(0.541 0.246 293.009)",
      "--sidebar-primary-foreground": "oklch(0.969 0.016 293.756)",
      "--chart-1": "oklch(0.811 0.111 293.571)",
      "--chart-2": "oklch(0.606 0.25 292.717)",
      "--chart-3": "oklch(0.541 0.246 293.009)",
      "--chart-4": "oklch(0.491 0.27 292.581)",
      "--chart-5": "oklch(0.432 0.232 292.759)",
    },
    dark: {
      "--primary": "oklch(0.606 0.25 292.717)",
      "--primary-foreground": "oklch(0.969 0.016 293.756)",
      "--ring": "oklch(0.606 0.25 292.717)",
      "--sidebar-primary": "oklch(0.606 0.25 292.717)",
      "--sidebar-primary-foreground": "oklch(0.969 0.016 293.756)",
      "--chart-1": "oklch(0.811 0.111 293.571)",
      "--chart-2": "oklch(0.606 0.25 292.717)",
      "--chart-3": "oklch(0.541 0.246 293.009)",
      "--chart-4": "oklch(0.491 0.27 292.581)",
      "--chart-5": "oklch(0.432 0.232 292.759)",
    },
  },
  {
    id: "yellow",
    name: "Yellow",
    kind: "accent",
    swatch: "oklch(0.795 0.184 86.047)",
    light: {
      "--primary": "oklch(0.795 0.184 86.047)",
      "--primary-foreground": "oklch(0.421 0.095 57.708)",
      "--ring": "oklch(0.795 0.184 86.047)",
      "--sidebar-primary": "oklch(0.681 0.162 75.834)",
      "--sidebar-primary-foreground": "oklch(0.987 0.026 102.212)",
      "--chart-1": "oklch(0.905 0.182 98.111)",
      "--chart-2": "oklch(0.795 0.184 86.047)",
      "--chart-3": "oklch(0.681 0.162 75.834)",
      "--chart-4": "oklch(0.554 0.135 66.442)",
      "--chart-5": "oklch(0.476 0.114 61.907)",
    },
    dark: {
      "--primary": "oklch(0.795 0.184 86.047)",
      "--primary-foreground": "oklch(0.421 0.095 57.708)",
      "--ring": "oklch(0.795 0.184 86.047)",
      "--sidebar-primary": "oklch(0.795 0.184 86.047)",
      "--sidebar-primary-foreground": "oklch(0.987 0.026 102.212)",
      "--chart-1": "oklch(0.905 0.182 98.111)",
      "--chart-2": "oklch(0.795 0.184 86.047)",
      "--chart-3": "oklch(0.681 0.162 75.834)",
      "--chart-4": "oklch(0.554 0.135 66.442)",
      "--chart-5": "oklch(0.476 0.114 61.907)",
    },
  },
];

export const RADIUS_PRESETS = [
  { label: "0", value: "0rem" },
  { label: "0.3", value: "0.3rem" },
  { label: "0.45", value: "0.45rem" },
  { label: "0.65", value: "0.65rem" },
  { label: "0.75", value: "0.75rem" },
  { label: "1.0", value: "1rem" },
];

export const CONTRAST_PAIRS: ContrastPair[] = [
  {
    label: "Body Text",
    fgVar: "--foreground",
    bgVar: "--background",
    usage: "Primary page copy & headings",
  },
  {
    label: "Muted Text",
    fgVar: "--muted-foreground",
    bgVar: "--background",
    usage: "Descriptions, labels, metadata",
  },
  {
    label: "Primary Action",
    fgVar: "--primary-foreground",
    bgVar: "--primary",
    usage: "Primary buttons & active badges",
  },
  {
    label: "Secondary Action",
    fgVar: "--secondary-foreground",
    bgVar: "--secondary",
    usage: "Secondary buttons & pills",
  },
  {
    label: "Card Content",
    fgVar: "--card-foreground",
    bgVar: "--card",
    usage: "Panels, drawers, form cards",
  },
  {
    label: "Icon on Surface",
    fgVar: "--icon",
    bgVar: "--background",
    usage: "Default navigation & action icons",
  },
  {
    label: "Success Badge",
    fgVar: "--success-foreground",
    bgVar: "--success",
    usage: "Positive status & live indicators",
  },
  {
    label: "Warning Badge",
    fgVar: "--warning-foreground",
    bgVar: "--warning",
    usage: "Caution badges & warnings",
  },
  {
    label: "Info Badge",
    fgVar: "--info-foreground",
    bgVar: "--info",
    usage: "Informational badges",
  },
  {
    label: "Danger Badge",
    fgVar: "--danger-foreground",
    bgVar: "--danger",
    usage: "Critical errors & destructive CTAs",
  },
];

function formatCssBlock(
  tokens: EditableColorToken[],
  mode: "light" | "dark",
  overrides: Record<string, string>,
  isDarkActive: boolean,
  extraLines: string[] = [],
): string {
  const lines = tokens.map((tok) => {
    const baseVal = mode === "light" ? tok.lightDefault : tok.darkDefault;
    const activeVal =
      (mode === "dark" && isDarkActive) || (mode === "light" && !isDarkActive)
        ? (overrides[tok.cssVar] ?? baseVal)
        : baseVal;
    return `  ${tok.cssVar}: ${activeVal};`;
  });
  return [...lines, ...extraLines].join("\n");
}

export function buildThemeCss(
  overrides: Record<string, string>,
  radiusOverride: string,
  isDark: boolean,
): string {
  const themeTokens = ALL_COLOR_TOKENS.filter(
    (t) => t.group === "core" || t.group === "chart-sidebar",
  );
  const radius = radiusOverride || "0.45rem";
  const lightBlock = formatCssBlock(
    themeTokens,
    "light",
    overrides,
    isDark,
    [`  --radius: ${radius};`],
  );
  const darkBlock = formatCssBlock(themeTokens, "dark", overrides, isDark);
  return `/*
 * 100% Shadcn-Compatible Theme Tokens (theme.css)
 * Reflects active in-memory edits for ${isDark ? ".dark" : ":root"}.
 */

:root {
${lightBlock}
}

.dark {
${darkBlock}
}`;
}

export function buildColorsCss(
  overrides: Record<string, string>,
  isDark: boolean,
): string {
  const extTokens = ALL_COLOR_TOKENS.filter((t) => t.group === "extended");
  const lightBlock = formatCssBlock(extTokens, "light", overrides, isDark);
  const darkBlock = formatCssBlock(extTokens, "dark", overrides, isDark);
  return `/*
 * Extended Semantic Colors & Icon Variables (colors.css)
 */

:root {
${lightBlock}
}

.dark {
${darkBlock}
}`;
}

export const MOTION_CSS = `/*
 * Motion & Animation System (motion.css)
 * Easing curves, duration scales, state-layer transitions, and spatial keyframes.
 */

:root {
  /* Motion Easing Tokens */
  --motion-easing-emphasized: cubic-bezier(0.2, 0, 0, 1);
  --motion-easing-emphasized-decelerate: cubic-bezier(0.05, 0.7, 0.1, 1);
  --motion-easing-emphasized-accelerate: cubic-bezier(0.3, 0, 0.8, 0.15);
  --motion-easing-standard: cubic-bezier(0.2, 0, 0, 1);
  --motion-easing-standard-decelerate: cubic-bezier(0, 0, 0, 1);
  --motion-easing-standard-accelerate: cubic-bezier(0.3, 0, 1, 1);
  --motion-easing-legacy: cubic-bezier(0.4, 0, 0.2, 1);

  /* Motion Duration Tokens */
  --motion-duration-short1: 50ms;
  --motion-duration-short2: 100ms;
  --motion-duration-short3: 150ms;
  --motion-duration-short4: 200ms;
  --motion-duration-medium1: 250ms;
  --motion-duration-medium2: 300ms;
  --motion-duration-medium3: 350ms;
  --motion-duration-medium4: 400ms;
  --motion-duration-long1: 450ms;
  --motion-duration-long2: 500ms;
  --motion-duration-long3: 550ms;
  --motion-duration-long4: 600ms;
  --motion-duration-extra-long1: 700ms;
  --motion-duration-extra-long2: 800ms;
  --motion-duration-extra-long3: 900ms;
  --motion-duration-extra-long4: 1000ms;

  /* State Layer Opacities */
  --state-hover-opacity: 0.08;
  --state-focus-opacity: 0.1;
  --state-pressed-opacity: 0.1;
  --state-dragged-opacity: 0.16;
}

.motion-standard {
  transition-timing-function: var(--motion-easing-standard);
  transition-duration: var(--motion-duration-medium1);
}

.motion-emphasized {
  transition-timing-function: var(--motion-easing-emphasized);
  transition-duration: var(--motion-duration-long1);
}

.state-layer {
  position: relative;
  overflow: hidden;
  transition:
    background-color var(--motion-duration-short3) var(--motion-easing-standard),
    transform var(--motion-duration-short3) var(--motion-easing-standard);
}

.state-layer::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-color: currentColor;
  opacity: 0;
  transition: opacity var(--motion-duration-short3) var(--motion-easing-standard);
}

.state-layer:hover::after { opacity: var(--state-hover-opacity, 0.08); }
.state-layer:focus-visible::after { opacity: var(--state-focus-opacity, 0.1); }
.state-layer:active::after { opacity: var(--state-pressed-opacity, 0.1); }`;

export function buildOverridesCss(
  overrides: Record<string, string>,
  radiusOverride: string,
  isDark: boolean,
): string {
  const entries = Object.entries(overrides);
  if (radiusOverride) entries.push(["--radius", radiusOverride]);
  if (entries.length === 0) {
    return "/* No in-memory overrides applied yet. */";
  }
  const lines = entries.map(([k, v]) => `  ${k}: ${v};`).join("\n");
  return `${isDark ? ".dark" : ":root"} {\n${lines}\n}`;
}
