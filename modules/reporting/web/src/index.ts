import { defineModule } from "@platform/web-sdk";

export default defineModule({
  id: "reporting",
  name: "Reporting",
  nav: [],
  routes: [
    {
      index: true,
      lazy: async () => ({
        Component: (await import("./pages/ReportsListPage")).ReportsListPage,
      }),
    },
    {
      path: "new",
      lazy: async () => ({
        Component: (await import("./pages/ReportEditorPage")).ReportEditorPage,
      }),
    },
    {
      path: "edit/:id",
      lazy: async () => ({
        Component: (await import("./pages/ReportEditorPage")).ReportEditorPage,
      }),
    },
    {
      path: "view/:id",
      lazy: async () => ({
        Component: (await import("./pages/ReportViewerPage")).ReportViewerPage,
      }),
    },
    {
      path: "templates",
      lazy: async () => ({
        Component: (await import("./pages/TemplatesPage")).TemplatesPage,
      }),
    },
    {
      path: "runs",
      lazy: async () => ({
        Component: (await import("./pages/RunsPage")).RunsPage,
      }),
    },
  ],
});
