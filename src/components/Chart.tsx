import type { EChartsOption } from "echarts/types/dist/shared";
import { lazy, Suspense } from "react";
import { ErrorBoundary } from "./ErrorBoundary";

export interface ChartProps {
  option: EChartsOption;
  kind?: "cartesian" | "heatmap" | "treemap";
  height?: number;
  label: string;
  onClick?: (params: unknown) => void;
}

const ChartRenderer = lazy(() => import("./ChartRenderer"));
const HeatmapRenderer = lazy(() =>
  Promise.all([import("./ChartRenderer"), import("./chart/registerHeatmap")]).then(
    ([renderer]) => renderer,
  ),
);
const TreemapRenderer = lazy(() =>
  Promise.all([import("./ChartRenderer"), import("./chart/registerTreemap")]).then(
    ([renderer]) => renderer,
  ),
);

/** Load the chart engine only when a chart is actually displayed. */
export function Chart(props: ChartProps) {
  const Renderer =
    props.kind === "heatmap"
      ? HeatmapRenderer
      : props.kind === "treemap"
        ? TreemapRenderer
        : ChartRenderer;
  return (
    <ErrorBoundary title="Chart unavailable" resetKey={props.label}>
      <Suspense
        fallback={
          <div role="status" className="chart-loading" style={{ height: props.height ?? 240 }}>
            Loading chart…
          </div>
        }
      >
        <Renderer {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}

/** Only a real series item with an explicit symbol can open an instrument. */
export function chartSymbol(params: unknown): string | undefined {
  const event = params as { componentType?: string; data?: { symbol?: unknown } } | null;
  if (event?.componentType !== "series") return;
  const symbol = event.data?.symbol;
  return typeof symbol === "string" && symbol.length > 0 ? symbol : undefined;
}
