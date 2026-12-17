import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { themeConfig } from "../theme.config";

export const THEME_STORAGE_KEY = "baseplate_theme";

function getThemeColor(varName: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(varName)
    .trim();
  return value || fallback;
}

/**
 * Builds a dynamic SVG data-URI favicon from the centralized `themeConfig.icon`
 * and the active `--primary` / `--primary-foreground` theme tokens.
 */
export function buildFaviconDataUrl(isDark: boolean): string {
  const bg = getThemeColor("--primary", isDark ? "#2563eb" : "#1d4ed8");
  const fg = getThemeColor("--primary-foreground", "#ffffff");

  const iconSvg = renderToStaticMarkup(
    createElement(themeConfig.icon, {
      weight: themeConfig.iconWeight,
      size: 20,
      color: fg,
    }),
  );

  const innerMatch = iconSvg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  const viewBoxMatch = iconSvg.match(/viewBox="([^"]+)"/i);
  const innerContent = innerMatch ? innerMatch[1] : "";
  const viewBox = viewBoxMatch ? viewBoxMatch[1] : "0 0 256 256";

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">',
    `<rect width="32" height="32" rx="8" fill="${bg}"/>`,
    `<svg x="6" y="6" width="20" height="20" viewBox="${viewBox}" fill="${fg}">`,
    innerContent,
    "</svg>",
    "</svg>",
  ].join("");

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Directly updates the browser favicon link tag using the centralized platform icon.
 */
export function setFavicon(isDark: boolean) {
  if (typeof document === "undefined") return;

  const targetHref = buildFaviconDataUrl(isDark);

  let favicon = document.getElementById(
    "app-favicon",
  ) as HTMLLinkElement | null;
  if (!favicon) {
    favicon = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
  }

  if (favicon) {
    favicon.removeAttribute("media");
    favicon.type = "image/svg+xml";
    if (favicon.getAttribute("href") !== targetHref) {
      favicon.href = targetHref;
    }
  } else {
    const link = document.createElement("link");
    link.id = "app-favicon";
    link.rel = "icon";
    link.type = "image/svg+xml";
    link.href = targetHref;
    document.head.appendChild(link);
  }

  // Remove any duplicate or stray icon links
  const allIcons =
    document.querySelectorAll<HTMLLinkElement>("link[rel~='icon']");
  allIcons.forEach((el) => {
    if (el !== favicon && el.id !== "app-favicon") {
      el.remove();
    }
  });
}

/**
 * Initializes automatic favicon synchronization:
 * 1. Synchronizes favicon with current <html> class (.dark).
 * 2. Observes <html> class mutations for live theme toggling.
 * 3. Listens for OS prefers-color-scheme changes when no manual override is active.
 */
export function initFaviconSync(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  const update = () => {
    const isDark = document.documentElement.classList.contains("dark");
    setFavicon(isDark);
  };

  // Initial sync
  update();

  // 1. Observe changes to class on <html class="...">
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (
        mutation.type === "attributes" &&
        mutation.attributeName === "class"
      ) {
        update();
        break;
      }
    }
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  // 2. Listen to system preference changes when user has not saved an explicit override
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const handleSystemThemeChange = (e: MediaQueryListEvent) => {
    try {
      const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (!storedTheme || storedTheme === "system") {
        if (e.matches) {
          document.documentElement.classList.add("dark");
        } else {
          document.documentElement.classList.remove("dark");
        }
        document.documentElement.style.colorScheme = e.matches ? "dark" : "light";
        const meta = document.getElementById("app-theme-color");
        if (meta) {
          meta.setAttribute("content", e.matches ? "#09090b" : "#ffffff");
        }
        setFavicon(e.matches);
      }
    } catch {
      // ignore
    }
  };

  mediaQuery.addEventListener("change", handleSystemThemeChange);

  return () => {
    observer.disconnect();
    mediaQuery.removeEventListener("change", handleSystemThemeChange);
  };
}
