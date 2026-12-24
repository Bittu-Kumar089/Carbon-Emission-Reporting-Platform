import React, { useEffect, useState, useCallback } from "react";
import { api } from "../services/api.js";
import OverrideModal from "../components/OverrideModal.jsx";

export default function RecordsPage({ refreshKey, onDataChanged }) {
  const [filters, setFilters] = useState({
    scope: "All",
    data_source: "demo_illustrative",
    search: "",
  });
  const [records, setRecords] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [activeOverride, setActiveOverride] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.listRecords({
        scope: filters.scope === "All" ? "" : filters.scope,
        data_source: filters.data_source === "all" ? "" : filters.data_source,
        search: filters.search,
        limit: 100,
      });
      setRecords(res.records || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords, refreshKey]);

  async function handleOverrideSubmit(payload) {
    if (!activeOverride) return;
    setSubmitting(true);
    setStatusMsg("");
    try {
      await api.overrideRecord(activeOverride.id, payload);
      setStatusMsg(`Manual override saved for Record #${activeOverride.id} and logged to Audit Trail.`);
      setActiveOverride(null);
      loadRecords();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevert(record) {
    try {
      await api.revertOverride(record.id, {
        reason: "Reverted via UI to original calculated value.",
        changed_by: "sustainability_analyst",
      });
      setStatusMsg(`Reverted Record #${record.id} back to ${record.calculated_emission_tco2e} tCO2e.`);
      loadRecords();
      onDataChanged?.();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page">
      <div className="toolbar">
        <div>
          <h2>Emission Records &amp; Manual Overrides</h2>
          <p className="muted">
            Original calculated emissions are preserved untouched. Manual overrides are logged with full justification.
          </p>
        </div>
        <div className="filter-group">
          <select value={filters.scope} onChange={(e) => setFilters({ ...filters, scope: e.target.value })}>
            <option value="All">All Scopes</option>
            <option value="Scope 1">Scope 1</option>
            <option value="Scope 2">Scope 2</option>
            <option value="Scope 3">Scope 3</option>
          </select>
          <select
            value={filters.data_source}
            onChange={(e) => setFilters({ ...filters, data_source: e.target.value })}
          >
            <option value="all">All Data Sources</option>
            <option value="user_entry">User Entries</option>
            <option value="demo_illustrative">Demo Baseline</option>
            <option value="company_raw">Raw Company Workbook</option>
          </select>
          <input
            type="search"
            placeholder="Search source or section..."
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />
        </div>
      </div>

      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <section className="panel">
        <div className="panel-head">
          <h3>Records ({total})</h3>
          <span className="badge">Showing latest {records.length}</span>
        </div>

        {loading ? (
          <div className="loading-card">Loading records...</div>
        ) : records.length === 0 ? (
          <div className="empty-state">No records match the current filters.</div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Date</th>
                  <th>Scope</th>
                  <th>Activity / Source</th>
                  <th>Quantity</th>
                  <th>Factor Used</th>
                  <th>Calculated (tCO2e)</th>
                  <th>Effective (tCO2e)</th>
                  <th>Source Type</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => (
                  <tr key={rec.id} className={rec.is_overridden ? "row-overridden" : ""}>
                    <td>#{rec.id}</td>
                    <td>{rec.activity_date}</td>
                    <td>
                      <span className={`pill pill-${rec.scope.replace(" ", "").toLowerCase()}`}>
                        {rec.scope}
                      </span>
                    </td>
                    <td>
                      <div className="cell-main">{rec.activity_name}</div>
                      <div className="cell-sub">{rec.section_or_category}</div>
                    </td>
                    <td>
                      {Number(rec.activity_quantity).toLocaleString()} {rec.activity_unit}
                    </td>
                    <td>
                      {rec.factor_value_used} {rec.factor_unit_used}
                    </td>
                    <td>{Number(rec.calculated_emission_tco2e).toLocaleString(undefined, { maximumFractionDigits: 3 })}</td>
                    <td>
                      <strong>
                        {Number(rec.effective_emission_tco2e).toLocaleString(undefined, { maximumFractionDigits: 3 })}
                      </strong>
                      {rec.is_overridden ? <span className="pill pill-warn ml-4">Overridden</span> : null}
                    </td>
                    <td>
                      <span className={`pill pill-src-${rec.data_source}`}>{rec.data_source}</span>
                      {rec.unit_match_status !== "exact_match" && rec.unit_match_status !== "converted_match" && (
                        <div className="cell-warn">{rec.unit_match_status}</div>
                      )}
                    </td>
                    <td>
                      <div className="action-row">
                        <button type="button" className="btn-small" onClick={() => setActiveOverride(rec)}>
                          Override
                        </button>
                        {rec.is_overridden ? (
                          <button type="button" className="btn-small btn-ghost-outline" onClick={() => handleRevert(rec)}>
                            Revert
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {activeOverride && (
        <OverrideModal
          record={activeOverride}
          onClose={() => setActiveOverride(null)}
          onSubmit={handleOverrideSubmit}
          submitting={submitting}
        />
      )}
    </div>
  );
}
