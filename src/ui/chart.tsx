// A time-series chart in Rex's Diagnostics look, on nsh/base/plot: one
// line per series in a theme colour over faint horizontal gridlines, the
// y axis's values at the right and time labels below, a unit caption at
// the top right, and a legend under it.

import { Text, View } from "nsh";
import { Area, Grid, Line, Plot, PlotAxis } from "nsh/base/plot";
import { LegendItem } from "./data";
import { color, type ColorToken } from "./tokens";

export interface ChartSeries {
  /** The field of each row it draws. */
  key: string;
  label: string;
  tone: ColorToken;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

export function SeriesChart<T extends Record<string, number>>(props: {
  rows: T[];
  series: ChartSeries[];
  /** The x value of each row (a time); evenly spaced rows when left out. */
  x?: keyof T & string;
  height?: number;
  /** The caption at the top right ("bytes/s"). */
  unit?: string;
  formatY?: (v: number) => string;
  formatX?: (v: number) => string;
  label: string;
  /** Labels on the x axis. */
  xTicks?: number[];
}) {
  const top = () => {
    let m = 0;
    for (const r of props.rows) for (const s of props.series) m = Math.max(m, Number(r[s.key]) || 0);
    return niceMax(m);
  };
  const lines = () => [0, top() / 2, top()];
  const domainX = (): [number, number] | undefined => {
    if (!props.x || props.rows.length === 0) return undefined;
    const xs = props.rows.map((r) => Number(r[props.x!]));
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    return [lo, hi === lo ? lo + 1 : hi];
  };
  return (
    <View class="gap-1.5">
      <View class="rounded-(--radius-card) bg-card px-2.5 pt-2 pb-1.5">
        {props.unit ? <Text class="self-end text-[11px] text-fg-secondary">{props.unit}</Text> : null}
        <Plot
          data={props.rows}
          x={props.x as any}
          xScale={props.x ? { type: "linear", domain: domainX() } : { type: "point" }}
          yScale={{ type: "linear", domain: [0, top()] }}
          interactive={false}
          accessibilityLabel={props.label}
          style={{ height: props.height ?? 140, marginRight: 44, marginBottom: props.xTicks ? 16 : 0 }}
        >
          <Grid y={lines()} style={{ stroke: color("separator"), strokeWidth: 1 }} />
          {props.series.map((s) => (
            <>
              <Area y1={s.key as any} curve="linear" style={{ fill: color(s.tone), opacity: 0.12 }} hoverDotClass="hidden" />
              <Line y={s.key as any} curve="linear" style={{ stroke: color(s.tone), strokeWidth: 1.5 }} hoverDotClass="hidden" />
            </>
          ))}
          <PlotAxis
            placement="right"
            tickValues={lines()}
            format={(v) => (props.formatY ? props.formatY(v) : String(v))}
            labelClass="pl-2 text-[10px] text-fg-secondary"
          />
          {props.xTicks ? (
            <PlotAxis tickValues={props.xTicks} format={(v) => (props.formatX ? props.formatX(v) : String(v))} labelClass="pt-1 text-[10px] text-fg-secondary" />
          ) : null}
        </Plot>
      </View>
      <View class="flex-row gap-3 px-2.5">
        {props.series.map((s) => (
          <LegendItem label={s.label} tone={s.tone} />
        ))}
      </View>
    </View>
  );
}
