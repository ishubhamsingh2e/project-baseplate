import type { ECharts } from "echarts/core";

type EChartsRuntime = {
  init: (
    dom: HTMLElement,
    theme?: string | object | null,
    opts?: { renderer?: "canvas" | "svg" },
  ) => ECharts;
  graphic: typeof import("echarts/core").graphic;
};

let runtimePromise: Promise<EChartsRuntime> | null = null;

/**
 * Loads and registers only the required tree-shaken ECharts modules once per app session.
 */
export function getEChartsRuntime(): Promise<EChartsRuntime> {
  if (!runtimePromise) {
    runtimePromise = Promise.all([
      import("echarts/core"),
      import("echarts/charts"),
      import("echarts/components"),
      import("echarts/features"),
      import("echarts/renderers"),
    ]).then(([core, charts, components, features, renderers]) => {
      core.use([
        charts.LineChart,
        charts.BarChart,
        charts.PieChart,
        charts.ScatterChart,
        charts.RadarChart,
        charts.GaugeChart,
        components.GridComponent,
        components.TooltipComponent,
        components.LegendComponent,
        components.TitleComponent,
        components.DataZoomComponent,
        components.MarkLineComponent,
        components.MarkPointComponent,
        components.DatasetComponent,
        features.UniversalTransition,
        features.LabelLayout,
        renderers.CanvasRenderer,
      ]);
      return {
        init: core.init,
        graphic: core.graphic,
      };
    });
  }
  return runtimePromise;
}
