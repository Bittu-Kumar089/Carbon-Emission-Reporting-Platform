import React from "react";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

export default function IntensityGauge({ intensity }) {
  const value = intensity?.kgco2e_per_unit;
  const metricUnit = intensity?.metric_unit || "unit";
  const hasValue = value !== null && value !== undefined && Number.isFinite(Number(value));
  const numericVal = hasValue ? Number(value) : 0;

  // Dynamic ceiling so gauge stays legible for both clean baseline (~134) and raw workbook values
  const benchmark = numericVal <= 300 ? 250 : Math.ceil((numericVal * 1.35) / 100) * 100;
  const clamped = Math.min(numericVal, benchmark);
  const gaugeData = [
    { name: "Current", value: clamped },
    { name: "Remaining", value: Math.max(benchmark - clamped, 0) },
  ];

  const gaugeColor =
    !hasValue
      ? "#94A3B8"
      : numericVal <= benchmark * 0.6
        ? "#1F6E58"
        : numericVal <= benchmark * 0.85
          ? "#C87D20"
          : "#B43E32";

  return (
    <div className="gauge-wrap">
      <div style={{ width: "100%", height: 195 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={gaugeData}
              dataKey="value"
              startAngle={180}
              endAngle={0}
              cx="50%"
              cy="78%"
              innerRadius={66}
              outerRadius={94}
              stroke="none"
            >
              <Cell fill={gaugeColor} />
              <Cell fill="#E2E8F0" />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="gauge-readout">
        <div className="gauge-value">
          {hasValue ? numericVal.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "N/A"}
        </div>
        <div className="gauge-unit">kgCO2e / {metricUnit}</div>
        <div className="gauge-sub">
          {intensity?.total_metric_value
            ? `${Number(intensity.total_metric_value).toLocaleString()} ${metricUnit} (${intensity.metric_name})`
            : "Add business metrics to compute intensity"}
        </div>
      </div>
      {intensity?.quarterly?.length > 0 && (
        <div className="mini-quarters">
          {intensity.quarterly.map((q) => (
            <div key={q.quarter} className="mini-q">
              <span className="mini-q-label">{q.quarter}</span>
              <span className="mini-q-val">
                {q.kgco2e_per_unit !== null ? Number(q.kgco2e_per_unit).toFixed(1) : "—"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
