import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";

export default function GovernancePage({ refreshKey }) {
  const [auditLogs, setAuditLogs] = useState([]);
  const [issues, setIssues] = useState([]);
  const [accuracy, setAccuracy] = useState(null);
  const [severityFilter, setSeverityFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [logsRes, issuesRes, accRes] = await Promise.all([
          api.listAuditLogs(100),
          api.listQualityIssues({ severity: severityFilter }),
          api.getHistoricalAccuracy("clean"),
        ]);
        if (active) {
          setAuditLogs(logsRes.logs || []);
          setIssues(issuesRes.issues || []);
          setAccuracy(accRes);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [severityFilter, refreshKey]);

  return (
    <div className="page">
      <div className="toolbar">
        <div>
          <h2>Audit Trail, Historical Accuracy &amp; Data Quality</h2>
          <p className="muted">
            Full governance transparency across manual overrides, expired emission factors, and Phase 1 workbook issues.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {loading ? (
        <div className="loading-card">Loading governance data...</div>
      ) : (
        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h3>Audit Log ({auditLogs.length})</h3>
              <span className="badge">Append-Only</span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>Old → New (tCO2e)</th>
                    <th>Changed By</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td>{String(log.changed_at).slice(0, 19).replace("T", " ")}</td>
                      <td>
                        <span className={`pill pill-${log.action_type === "MANUAL_OVERRIDE" ? "warn" : "neutral"}`}>
                          {log.action_type}
                        </span>
                      </td>
                      <td>
                        {log.entity_type} #{log.entity_id}
                        {log.activity_name ? ` (${log.activity_name})` : ""}
                      </td>
                      <td>
                        {log.old_emission_tco2e !== null && log.new_emission_tco2e !== null
                          ? `${Number(log.old_emission_tco2e).toLocaleString()} → ${Number(log.new_emission_tco2e).toLocaleString()}`
                          : log.new_value || "—"}
                      </td>
                      <td>{log.changed_by}</td>
                      <td>{log.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Historical Accuracy Check (Valid Factor on Date vs Naive Latest Factor)</h3>
              <span className="badge">
                Avoided Error: {Number(accuracy?.total_avoided_abs_error_tco2e || 0).toLocaleString()} tCO2e
              </span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Activity</th>
                    <th>Historical EF (Applied)</th>
                    <th>Latest EF (Wrong)</th>
                    <th>Accurate (tCO2e)</th>
                    <th>Naive Latest (tCO2e)</th>
                    <th>Avoided Variance</th>
                  </tr>
                </thead>
                <tbody>
                  {(accuracy?.comparisons || [])
                    .filter((c) => Math.abs(c.avoided_variance_tco2e) > 0)
                    .slice(0, 15)
                    .map((row) => (
                      <tr key={`${row.record_id}-${row.activity_date}`}>
                        <td>{row.activity_date}</td>
                        <td>
                          {row.activity_name} <span className="muted">({row.scope})</span>
                        </td>
                        <td>
                          v{row.historical_factor_version}: {row.historical_factor_value} {row.ef_unit}
                        </td>
                        <td>
                          v{row.latest_factor_version}: {row.latest_factor_value} {row.ef_unit}
                        </td>
                        <td>{Number(row.accurate_tco2e).toLocaleString()}</td>
                        <td>{Number(row.naive_latest_tco2e).toLocaleString()}</td>
                        <td className="text-warn">
                          {row.avoided_variance_tco2e > 0 ? "+" : ""}
                          {Number(row.avoided_variance_tco2e).toLocaleString()} tCO2e
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h3>Company Workbook Data Quality Issues ({issues.length})</h3>
              <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Sheet</th>
                    <th>Row</th>
                    <th>Severity</th>
                    <th>Type</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {issues.slice(0, 40).map((item) => (
                    <tr key={item.id}>
                      <td>{item.sheet_name}</td>
                      <td>{item.source_row || "Sheet"}</td>
                      <td>
                        <span className={`pill pill-sev-${item.severity}`}>{item.severity}</span>
                      </td>
                      <td>{item.issue_type}</td>
                      <td>{item.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
