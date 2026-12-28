import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { components } from "../../api/schema";
import { day } from "../../format";
import { currency } from "./model";

export default function HistoryChart({
  points,
  code,
}: {
  points: components["schemas"]["EquityPoint"][];
  code: string;
}) {
  return (
    <div className="consumer-chart" role="img" aria-label="Recorded account value history">
      <ResponsiveContainer width="100%" height={234}>
        <AreaChart data={points} margin={{ left: 8, right: 12, top: 16, bottom: 8 }}>
          <XAxis
            dataKey="time"
            tickFormatter={(value) => day(value)}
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
            labelFormatter={(value) => day(String(value))}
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
