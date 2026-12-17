import type { Icon, IconWeight } from "@phosphor-icons/react";
import { TriangleDashedIcon } from "@phosphor-icons/react";

/**
 * Product-level Theme, Branding & Font Configuration
 * Edit once per product; runtime applies app name, icon, favicon, and CSS font variables on boot.
 */
export interface ProductThemeConfig {
  appName: string;
  icon: Icon;
  iconWeight: IconWeight;
  defaultColorScheme: "system" | "light" | "dark";
  fonts: {
    sans: string;
    heading: string;
    mono: string;
  };
}

export const themeConfig: ProductThemeConfig = {
  appName: "Project Baseplate",
  icon: TriangleDashedIcon,
  iconWeight: "bold",
  defaultColorScheme: "system",
  fonts: {
    sans: '"Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    heading:
      '"Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    mono: '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
};

export function applyProductThemeConfig(
  config: ProductThemeConfig = themeConfig,
) {
  if (typeof document === "undefined") return;
  document.title = config.appName;
  const root = document.documentElement;
  root.style.setProperty("--app-font-sans", config.fonts.sans);
  root.style.setProperty("--app-font-heading", config.fonts.heading);
  root.style.setProperty("--app-font-mono", config.fonts.mono);
  if (config.defaultColorScheme === "dark") {
    root.classList.add("dark");
    root.style.colorScheme = "dark";
  } else if (config.defaultColorScheme === "light") {
    root.classList.remove("dark");
    root.style.colorScheme = "light";
  }
}
