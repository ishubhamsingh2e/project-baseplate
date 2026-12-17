import { createBrowserRouter, useNavigate } from "react-router";
import type { ModuleDef } from "@platform/web-sdk";
import { Layout } from "./layout/Layout";
import { NotFoundPage, RouteErrorPage } from "./layout/ErrorPage";
import { LoginPage } from "./pages/LoginPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { settingsRoutes } from "./settings/routes";
import { Button, PlatformIcon } from "@platform/ui";
import { themeConfig } from "@theme-config";

function EmptyWorkspace({ modules }: { modules: ModuleDef[] }) {
  const navigate = useNavigate();
  const firstModule = modules[0];

  return (
    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
      <PlatformIcon />
      <h1 className="mt-4 text-lg font-semibold text-foreground">
        {themeConfig.appName}
      </h1>
      <p className="mt-1 max-w-xs text-xs text-muted-foreground">
        Select a module from the navigation rail to begin.
      </p>
      {firstModule && (
        <Button
          type="button"
          size="sm"
          className="mt-4"
          onClick={() => navigate(`/${firstModule.id}`)}
        >
          Open {firstModule.name ?? firstModule.id}
        </Button>
      )}
    </div>
  );
}

export const buildRouter = (mods: ModuleDef[]) =>
  createBrowserRouter([
    {
      path: "/login",
      element: <LoginPage mode="login" />,
      errorElement: <RouteErrorPage />,
    },
    {
      path: "/signup",
      element: <LoginPage mode="signup" />,
      errorElement: <RouteErrorPage />,
    },
    {
      path: "/",
      element: <Layout modules={mods} />,
      errorElement: <RouteErrorPage />,
      children: [
        { index: true, element: <EmptyWorkspace modules={mods} /> },
        {
          path: "notifications",
          element: <NotificationsPage />,
          errorElement: <RouteErrorPage />,
        },
        {
          path: "settings",
          errorElement: <RouteErrorPage />,
          children: settingsRoutes,
        },
        ...mods.map((m) => ({
          path: m.id,
          errorElement: <RouteErrorPage />,
          children: m.routes,
        })),
        { path: "*", element: <NotFoundPage /> },
      ],
    },
  ]);
