import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

function formatCompact(value) {
  const n = Number(value || 0);
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return n.toFixed(0);
}

export default function YoYStackedBar({ data }) {
  if (!data || !data.length) {
    return <div className="empty-state">No Year-over-Year data available for this selection.</div>;
  }

  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={290}>
        <BarChart data={data} margin={{ top: 12, right: 16, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="year" tick={{ fill: "#334155", fontSize: 12 }} axisLine={{ stroke: "#CBD5E1" }} />
          <YAxis
            tickFormatter={formatCompact}
            tick={{ fill: "#475569", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(val, name) => [`${Number(val).toLocaleString(undefined, { maximumFractionDigits: 2 })} tCO2e`, name]}
            contentStyle={{ borderRadius: 6, border: "1px solid #CBD5E1", fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Scope 1" stackId="a" fill="#1F6E58" radius={[0, 0, 0, 0]} maxBarSize={76} />
          <Bar dataKey="Scope 2" stackId="a" fill="#2B5B84" radius={[4, 4, 0, 0]} maxBarSize={76} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
