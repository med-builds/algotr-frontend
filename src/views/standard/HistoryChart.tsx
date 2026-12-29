import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { components } from "../../api/schema";
import { day, time } from "../../format";
import { currency } from "./model";

export default function HistoryChart({
  points,
  code,
  intraday,
}: {
  points: components["schemas"]["EquityPoint"][];
  code: string;
  intraday: boolean;
}) {
  return (
    <div className="consumer-chart" role="img" aria-label="Recorded account value history">
      <ResponsiveContainer width="100%" height={234}>
        <AreaChart
          data={points.map((point) => ({ ...point, timestamp: Date.parse(point.time) }))}
          margin={{ left: 8, right: 12, top: 16, bottom: 8 }}
        >
          <XAxis
            dataKey="timestamp"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(value) => (intraday ? time(new Date(value)) : day(new Date(value)))}
            minTickGap={55}
            tick={{ fontSize: 11, fill: "var(--muted)" }}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={(value) => currency(Number(value), code)}
            tick={{ fontSize: 11, fill: "var(--muted)" }}
            width={103}
          />
          <Tooltip
            labelFormatter={(value) => time(new Date(Number(value)))}
            formatter={(value) => currency(Number(value), code)}
          />
          <Area
            dataKey="equity"
            name="Account value"
            type="linear"
            stroke="var(--accent)"
            fill="var(--accent)"
            fillOpacity={0.1}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
