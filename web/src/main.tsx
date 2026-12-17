import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, executeGraphQL } from "@platform/web-sdk";
import { Toaster, initFaviconSync } from "@platform/ui";
import "@platform/ui/styles.css";
import { applyProductThemeConfig } from "@theme-config";
import { loadModules, type ModuleInfo } from "./modules/load";
import { buildRouter } from "./router";

applyProductThemeConfig();
initFaviconSync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
});

async function bootstrap() {
  let list: ModuleInfo[] = [];
  if (!import.meta.env.DEV) {
    try {
      const data = await executeGraphQL<{ readyModules: ModuleInfo[] }>(
        "system",
        `query ReadyModules { readyModules { id version } }`,
      );
      list = data.readyModules ?? [];
    } catch {
      // shell still boots to login screen
    }
  }

  const mods = await loadModules(list);
  const router = buildRouter(mods);

  const rootEl = document.getElementById("root");
  if (rootEl) {
    ReactDOM.createRoot(rootEl).render(
      <React.StrictMode>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <RouterProvider router={router} />
            <Toaster />
          </AuthProvider>
        </QueryClientProvider>
      </React.StrictMode>,
    );
  }
}

void bootstrap();
