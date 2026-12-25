import React from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatCompact(value) {
  const n = Number(value || 0);
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return n.toFixed(0);
}

export default function MonthlyLineChart({ monthly }) {
  if (!monthly || !monthly.length) {
    return <div className="empty-state">No monthly emissions data available for this year.</div>;
  }

  const formatted = monthly.map((row) => {
    const idx = Number(String(row.month).slice(5, 7)) - 1;
    return { ...row, label: MONTH_LABELS[idx] || row.month };
  });

  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height={290}>
        <LineChart data={formatted} margin={{ top: 12, right: 20, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E8E2D7" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "#344038", fontSize: 12 }} axisLine={{ stroke: "#D2CABD" }} />
          <YAxis
            tickFormatter={formatCompact}
            tick={{ fill: "#5E6861", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(val, name) => [`${Number(val).toLocaleString(undefined, { maximumFractionDigits: 2 })} tCO2e`, name]}
            contentStyle={{ borderRadius: 6, border: "1px solid #D2CABD", fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Line type="monotone" dataKey="total_tco2e" name="Total (tCO2e)" stroke="#1C2B24" strokeWidth={2.4} dot={{ r: 3 }} />
          <Line type="monotone" dataKey="Scope 1" stroke="#4A7C59" strokeWidth={1.8} strokeDasharray="4 3" dot={false} />
          <Line type="monotone" dataKey="Scope 2" stroke="#C26D4A" strokeWidth={1.8} strokeDasharray="4 3" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
