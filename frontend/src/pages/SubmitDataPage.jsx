import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";

const ACTIVITY_OPTIONS = {
  "Scope 1": [
    { name: "Diesel", units: ["KL", "liters"], defaultSection: "Pellet Plant" },
    { name: "Natural Gas", units: ["kNm3", "Nm3"], defaultSection: "Pellet Plant" },
    { name: "Anthracite Coal", units: ["tonnes"], defaultSection: "DRI" },
    { name: "Bituminous Coal", units: ["tonnes"], defaultSection: "SMS" },
    { name: "LPG", units: ["tonnes"], defaultSection: "DRI" },
    { name: "Fuel Oil", units: ["KL"], defaultSection: "Rolling Mill" },
    { name: "Limestone", units: ["tonnes"], defaultSection: "Pellet Plant" },
    { name: "Petrol", units: ["liters"], defaultSection: "Admin Fleet" },
    { name: "Kerosene", units: ["KL"], defaultSection: "DRI" },
  ],
  "Scope 2": [
    { name: "Grid Electricity", units: ["kWh"], defaultSection: "EAF" },
    { name: "Purchased Electricity", units: ["kWh"], defaultSection: "Rolling Mill" },
    { name: "Solar Electricity", units: ["kWh"], defaultSection: "Power Plant" },
    { name: "Imported Steam", units: ["GJ"], defaultSection: "Utilities" },
  ],
};

export default function SubmitDataPage({ onDataChanged }) {
  // Scope 1 / 2 emission record form state
  const [recForm, setRecForm] = useState({
    scope: "Scope 1",
    section_or_category: "Pellet Plant",
    activity_name: "Diesel",
    activity_date: "2024-06-15",
    activity_quantity: "",
    activity_unit: "KL",
    notes: "",
    created_by: "sustainability_analyst",
  });
  const [factorPreview, setFactorPreview] = useState(null);
  const [factorLookupError, setFactorLookupError] = useState("");
  const [recMessage, setRecMessage] = useState(null);
  const [recSubmitting, setRecSubmitting] = useState(false);

  // Business metric form state
  const [metricForm, setMetricForm] = useState({
    metric_date: "2024-12-31",
    metric_name: "Tons of Steel Produced",
    metric_value: "",
    unit: "tonnes",
    notes: "",
    changed_by: "sustainability_analyst",
  });
  const [metricMessage, setMetricMessage] = useState(null);
  const [metricSubmitting, setMetricSubmitting] = useState(false);

  // Live historical factor preview when date/scope/activity/unit changes
  useEffect(() => {
    let active = true;
    async function preview() {
      if (!recForm.activity_date) return;
      try {
        const res = await api.lookupFactor({
          scope: recForm.scope,
          activity_name: recForm.activity_name,
          activity_unit: recForm.activity_unit,
          activity_date: recForm.activity_date,
        });
        if (active) {
          setFactorPreview(res.factor);
          setFactorLookupError("");
        }
      } catch (err) {
        if (active) {
          setFactorPreview(null);
          setFactorLookupError(err.message);
        }
      }
    }
    preview();
    return () => {
      active = false;
    };
  }, [recForm.scope, recForm.activity_name, recForm.activity_unit, recForm.activity_date]);

  function handleScopeChange(newScope) {
    const first = ACTIVITY_OPTIONS[newScope][0];
    setRecForm((prev) => ({
      ...prev,
      scope: newScope,
      activity_name: first.name,
      activity_unit: first.units[0],
      section_or_category: first.defaultSection,
    }));
  }

  function handleActivityChange(name) {
    const opt = ACTIVITY_OPTIONS[recForm.scope].find((a) => a.name === name);
    setRecForm((prev) => ({
      ...prev,
      activity_name: name,
      activity_unit: opt ? opt.units[0] : prev.activity_unit,
      section_or_category: opt ? opt.defaultSection : prev.section_or_category,
    }));
  }

  async function submitEmission(e) {
    e.preventDefault();
    setRecSubmitting(true);
    setRecMessage(null);
    try {
      const res = await api.createRecord({
        ...recForm,
        activity_quantity: Number(recForm.activity_quantity),
      });
      setRecMessage({
        type: "success",
        text: `Saved Record #${res.record.id}: ${Number(res.record.calculated_emission_tco2e).toLocaleString()} tCO2e (factor v${res.record.factor_version}: ${res.record.factor_value_used} ${res.record.factor_unit_used}).`,
      });
      setRecForm((prev) => ({ ...prev, activity_quantity: "", notes: "" }));
      onDataChanged?.();
    } catch (err) {
      setRecMessage({ type: "error", text: err.message });
    } finally {
      setRecSubmitting(false);
    }
  }

  async function submitMetric(e) {
    e.preventDefault();
    setMetricSubmitting(true);
    setMetricMessage(null);
    try {
      const res = await api.createMetric({
        ...metricForm,
        metric_value: Number(metricForm.metric_value),
      });
      setMetricMessage({
        type: "success",
        text: `Saved business metric #${res.metric.id}: ${Number(res.metric.metric_value).toLocaleString()} ${res.metric.unit}.`,
      });
      setMetricForm((prev) => ({ ...prev, metric_value: "", notes: "" }));
      onDataChanged?.();
    } catch (err) {
      setMetricMessage({ type: "error", text: err.message });
    } finally {
      setMetricSubmitting(false);
    }
  }

  const currentOpt =
    ACTIVITY_OPTIONS[recForm.scope].find((a) => a.name === recForm.activity_name) ||
    ACTIVITY_OPTIONS[recForm.scope][0];

  return (
    <div className="page">
      <div className="toolbar">
        <div>
          <h2>Submit Emission &amp; Business Metric Data</h2>
          <p className="muted">
            Historical emission factors are resolved automatically based on the exact activity date entered.
          </p>
        </div>
      </div>

      <div className="forms-layout">
        <section className="panel">
          <div className="panel-head">
            <h3>New Scope 1 / Scope 2 Emission Record</h3>
            <span className="badge">Auto Historical Factor Lookup</span>
          </div>

          <form onSubmit={submitEmission} className="form-grid">
            <label className="field">
              <span>Scope</span>
              <select value={recForm.scope} onChange={(e) => handleScopeChange(e.target.value)}>
                <option value="Scope 1">Scope 1 (Direct)</option>
                <option value="Scope 2">Scope 2 (Indirect Energy)</option>
              </select>
            </label>

            <label className="field">
              <span>Section / Process</span>
              <input
                type="text"
                value={recForm.section_or_category}
                onChange={(e) => setRecForm({ ...recForm, section_or_category: e.target.value })}
                required
              />
            </label>

            <label className="field">
              <span>Activity / Fuel Source</span>
              <select value={recForm.activity_name} onChange={(e) => handleActivityChange(e.target.value)}>
                {ACTIVITY_OPTIONS[recForm.scope].map((opt) => (
                  <option key={opt.name} value={opt.name}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Activity Date</span>
              <input
                type="date"
                value={recForm.activity_date}
                onChange={(e) => setRecForm({ ...recForm, activity_date: e.target.value })}
                required
              />
            </label>

            <label className="field">
              <span>Quantity</span>
              <input
                type="number"
                step="any"
                min="0.0001"
                placeholder="e.g., 100"
                value={recForm.activity_quantity}
                onChange={(e) => setRecForm({ ...recForm, activity_quantity: e.target.value })}
                required
              />
            </label>

            <label className="field">
              <span>Unit</span>
              <select
                value={recForm.activity_unit}
                onChange={(e) => setRecForm({ ...recForm, activity_unit: e.target.value })}
              >
                {currentOpt.units.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>

            <label className="field field-full">
              <span>Submitted By</span>
              <input
                type="text"
                value={recForm.created_by}
                onChange={(e) => setRecForm({ ...recForm, created_by: e.target.value })}
                required
              />
            </label>

            <label className="field field-full">
              <span>Notes (optional)</span>
              <input
                type="text"
                placeholder="e.g., Monthly utility bill or fuel log reference"
                value={recForm.notes}
                onChange={(e) => setRecForm({ ...recForm, notes: e.target.value })}
              />
            </label>

            <div className="factor-preview field-full">
              <div className="factor-preview-title">Emission Factor Selected for {recForm.activity_date}</div>
              {factorPreview ? (
                <div className="factor-preview-body">
                  <span>
                    <strong>v{factorPreview.factor_version}</strong>: {factorPreview.co2e_factor}{" "}
                    {factorPreview.ef_unit}
                  </span>
                  <span className="muted">
                    Valid: {factorPreview.valid_from} → {factorPreview.valid_to || "Present"} ·{" "}
                    {factorPreview.is_active ? "Active" : "Historical (Expired)"}
                  </span>
                </div>
              ) : (
                <div className="muted">{factorLookupError || "Select date and activity to preview factor."}</div>
              )}
            </div>

            {recMessage && (
              <div className={`alert alert-${recMessage.type === "success" ? "success" : "error"} field-full`}>
                {recMessage.text}
              </div>
            )}

            <div className="field-full">
              <button type="submit" className="btn-primary" disabled={recSubmitting || !factorPreview}>
                {recSubmitting ? "Calculating & Saving..." : "Calculate & Save Record"}
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h3>Submit Business Metric</h3>
            <span className="badge">Emission Intensity Denominator</span>
          </div>

          <form onSubmit={submitMetric} className="form-grid">
            <label className="field">
              <span>Metric Date</span>
              <input
                type="date"
                value={metricForm.metric_date}
                onChange={(e) => setMetricForm({ ...metricForm, metric_date: e.target.value })}
                required
              />
            </label>

            <label className="field">
              <span>Metric Name</span>
              <select
                value={metricForm.metric_name}
                onChange={(e) => {
                  const name = e.target.value;
                  setMetricForm({
                    ...metricForm,
                    metric_name: name,
                    unit: name === "Employees" ? "employees" : "tonnes",
                  });
                }}
              >
                <option value="Tons of Steel Produced">Tons of Steel Produced</option>
                <option value="Employees">Employees</option>
              </select>
            </label>

            <label className="field">
              <span>Value</span>
              <input
                type="number"
                step="any"
                min="0.01"
                placeholder="e.g., 50000"
                value={metricForm.metric_value}
                onChange={(e) => setMetricForm({ ...metricForm, metric_value: e.target.value })}
                required
              />
            </label>

            <label className="field">
              <span>Unit</span>
              <input
                type="text"
                value={metricForm.unit}
                onChange={(e) => setMetricForm({ ...metricForm, unit: e.target.value })}
                required
              />
            </label>

            <label className="field field-full">
              <span>Notes (optional)</span>
              <input
                type="text"
                placeholder="e.g., Q4 audited production output"
                value={metricForm.notes}
                onChange={(e) => setMetricForm({ ...metricForm, notes: e.target.value })}
              />
            </label>

            {metricMessage && (
              <div className={`alert alert-${metricMessage.type === "success" ? "success" : "error"} field-full`}>
                {metricMessage.text}
              </div>
            )}

            <div className="field-full">
              <button type="submit" className="btn-primary" disabled={metricSubmitting}>
                {metricSubmitting ? "Saving..." : "Save Business Metric"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
