import React, { useEffect, useState, useCallback } from "react";
import { api } from "../services/api.js";
import KpiCard from "../components/KpiCard.jsx";
import YoYStackedBar from "../charts/YoYStackedBar.jsx";
import HotspotDonut from "../charts/HotspotDonut.jsx";
import IntensityGauge from "../charts/IntensityGauge.jsx";
import MonthlyLineChart from "../charts/MonthlyLineChart.jsx";

export default function DashboardPage({ refreshKey }) {
  const [year, setYear] = useState(2024);
  const [dataSource, setDataSource] = useState("clean");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState({
    yoy: null,
    intensity: null,
    hotspots: null,
    monthly: null,
    accuracy: null,
  });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [yoy, intensity, hotspots, monthly, accuracy] = await Promise.all([
        api.getYoY(year, year - 1, dataSource),
        api.getIntensity(year, "Tons of Steel Produced", dataSource),
        api.getHotspots(year, "All", dataSource),
        api.getMonthly(year, dataSource),
        api.getHistoricalAccuracy(dataSource === "company_raw" ? "clean" : dataSource),
      ]);
      setData({ yoy, intensity, hotspots, monthly, accuracy });
    } catch (err) {
      setError(err.message || "Failed to load analytics data.");
    } finally {
      setLoading(false);
    }
  }, [year, dataSource]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshKey]);

  const yoyPct = data.yoy?.change_pct;
  const yoyTone = yoyPct === null || yoyPct === undefined ? "neutral" : yoyPct <= 0 ? "good" : "warn";

  return (
    <div className="page">
      <div className="toolbar">
        <div>
          <h2>GHG Emissions Dashboard</h2>
          <p className="muted">
            Scope 1 &amp; Scope 2 operational reporting powered by MySQL and Python Pandas/NumPy analytics.
          </p>
        </div>
        <div className="filter-group">
          <label className="inline-filter">
            <span>Year</span>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
              <option value={2024}>2024</option>
              <option value={2023}>2023</option>
            </select>
          </label>
          <label className="inline-filter">
            <span>Dataset</span>
            <select value={dataSource} onChange={(e) => setDataSource(e.target.value)}>
              <option value="clean">Validated Baseline + User Entries</option>
              <option value="company_raw">Raw Company Workbook (Unadjusted)</option>
              <option value="all">All Sources Combined</option>
            </select>
          </label>
        </div>
      </div>

      {dataSource !== "clean" && (
        <div className="alert alert-warn">
          <strong>Data Quality Notice:</strong> Raw company workbook Scope 1/2 rows contain flagged unit
          mismatches (Phase 1 audit: 81 incompatible Scope 1 rows and 15 Scope 2 kWh 1,000× scale errors).
          Values shown here reflect unadjusted spreadsheet formulas for audit transparency.
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading-card">Loading live analytics from API...</div>
      ) : (
        <>
          <div className="kpi-grid">
            <KpiCard
              label={`Total Emissions (${year})`}
              value={Number(data.yoy?.current_total_tco2e || 0).toLocaleString(undefined, {
                maximumFractionDigits: 1,
              })}
              unit="tCO2e"
              subtitle={`Scope 1 + Scope 2 (${data.yoy?.record_count || 0} records)`}
            />
            <KpiCard
              label={`YoY Change vs ${year - 1}`}
              value={yoyPct !== null && yoyPct !== undefined ? `${yoyPct > 0 ? "+" : ""}${yoyPct}%` : "N/A"}
              subtitle={
                data.yoy?.previous_total_tco2e
                  ? `${year - 1}: ${Number(data.yoy.previous_total_tco2e).toLocaleString(undefined, {
                      maximumFractionDigits: 1,
                    })} tCO2e`
                  : "No prior-year baseline"
              }
              tone={yoyTone}
            />
            <KpiCard
              label="Emission Intensity"
              value={
                data.intensity?.kgco2e_per_unit !== null && data.intensity?.kgco2e_per_unit !== undefined
                  ? Number(data.intensity.kgco2e_per_unit).toLocaleString(undefined, {
                      maximumFractionDigits: 2,
                    })
                  : "N/A"
              }
              unit={`kgCO2e / ${data.intensity?.metric_unit || "tonne"}`}
              subtitle={data.intensity?.metric_name || "Tons of Steel Produced"}
            />
            <KpiCard
              label="Historical Accuracy Saved"
              value={Number(data.accuracy?.total_avoided_abs_error_tco2e || 0).toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}
              unit="tCO2e"
              subtitle={`${data.accuracy?.records_where_latest_differs || 0} past rows protected from latest-factor bias`}
              tone="good"
            />
          </div>

          <div className="chart-grid">
            <section className="panel">
              <div className="panel-head">
                <h3>Year-over-Year Emissions by Scope</h3>
                <span className="badge">Stacked Bar · {year - 1} vs {year}</span>
              </div>
              <YoYStackedBar data={data.yoy?.stacked_chart_data} />
            </section>

            <section className="panel">
              <div className="panel-head">
                <h3>Emission Hotspots by Source</h3>
                <span className="badge">Donut · {year} Share (%)</span>
              </div>
              <HotspotDonut hotspots={data.hotspots?.hotspots} />
            </section>

            <section className="panel">
              <div className="panel-head">
                <h3>Emission Intensity</h3>
                <span className="badge">KPI Gauge · {year}</span>
              </div>
              <IntensityGauge intensity={data.intensity} />
            </section>

            <section className="panel">
              <div className="panel-head">
                <h3>Monthly Emissions Trend</h3>
                <span className="badge">Line Chart · {year}</span>
              </div>
              <MonthlyLineChart monthly={data.monthly?.monthly} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
