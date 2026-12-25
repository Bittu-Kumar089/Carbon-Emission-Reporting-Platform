import React from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

const COLORS = ["#4A7C59", "#C26D4A", "#C99A4E", "#5B7B7A", "#8B6F5C", "#7C9A7E", "#B5ACA0"];

export default function HotspotDonut({ hotspots }) {
  if (!hotspots || !hotspots.length) {
    return <div className="empty-state">No emission hotspots found for this period.</div>;
  }

  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={290}>
        <PieChart>
          <Pie
            data={hotspots}
            dataKey="total_tco2e"
            nameKey="source"
            cx="50%"
            cy="48%"
            innerRadius={62}
            outerRadius={96}
            paddingAngle={2}
          >
            {hotspots.map((entry, idx) => (
              <Cell key={entry.source} fill={COLORS[idx % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            formatter={(val, name, props) => [
              `${Number(val).toLocaleString(undefined, { maximumFractionDigits: 2 })} tCO2e (${props.payload.share_pct}%)`,
              name,
            ]}
            contentStyle={{ borderRadius: 6, border: "1px solid #D2CABD", fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 11.5 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
