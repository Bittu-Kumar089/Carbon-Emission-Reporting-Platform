import React, { useState } from "react";

export default function OverrideModal({ record, onClose, onSubmit, submitting }) {
  const [overrideValue, setOverrideValue] = useState(
    record.override_emission_tco2e !== null && record.override_emission_tco2e !== undefined
      ? String(record.override_emission_tco2e)
      : String(record.effective_emission_tco2e)
  );
  const [reason, setReason] = useState("");
  const [changedBy, setChangedBy] = useState("sustainability_analyst");
  const [localError, setLocalError] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    const numeric = Number(overrideValue);
    if (!Number.isFinite(numeric) || numeric < 0) {
      setLocalError("Override value must be a non-negative number.");
      return;
    }
    if (reason.trim().length < 5) {
      setLocalError("Please enter a clear justification (at least 5 characters).");
      return;
    }
    if (!changedBy.trim()) {
      setLocalError("Analyst name/ID is required for audit logging.");
      return;
    }
    setLocalError("");
    onSubmit({
      override_emission_tco2e: numeric,
      reason: reason.trim(),
      changed_by: changedBy.trim(),
    });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="override-title">
      <div className="modal-card">
        <div className="modal-header">
          <h3 id="override-title">Manual Emission Override — Record #{record.id}</h3>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="modal-meta">
          <div>
            <strong>{record.scope}</strong> · {record.activity_name} ({record.activity_date})
          </div>
          <div>
            Original Calculated: <strong>{Number(record.calculated_emission_tco2e).toLocaleString()} tCO2e</strong>{" "}
            <span className="muted">(preserved untouched)</span>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="form-grid">
          <label className="field">
            <span>Revised Emission (tCO2e)</span>
            <input
              type="number"
              step="any"
              min="0"
              value={overrideValue}
              onChange={(e) => setOverrideValue(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Changed By (Audit Trail)</span>
            <input
              type="text"
              value={changedBy}
              onChange={(e) => setChangedBy(e.target.value)}
              required
            />
          </label>
          <label className="field field-full">
            <span>Reason for Override</span>
            <textarea
              rows="3"
              placeholder="e.g., Reconciled against calibrated meter invoice #INV-2024-0412"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </label>
          {localError && <div className="alert alert-error field-full">{localError}</div>}
          <div className="modal-actions field-full">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : "Apply Override & Log"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
