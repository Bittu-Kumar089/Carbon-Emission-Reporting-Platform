/**
 * Live API integration test suite (uses Node 18+ built-in node:test and assert).
 * Requires MySQL + Express server running (default: http://localhost:5000/api).
 * Cleans up its own test records at the end when DB creds are available via .env.
 */
const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const pool = require("../src/config/db");

const BASE_URL = (process.env.TEST_API_URL || "http://localhost:5000/api").replace(/\/$/, "");
const createdRecordIds = [];
const createdMetricIds = [];

async function apiFetch(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe("CarbonTrack AI REST API Integration Suite", () => {
  after(async () => {
    if (createdRecordIds.length) {
      await pool.query(`DELETE FROM audit_logs WHERE emission_record_id IN (${createdRecordIds.map(() => "?").join(",")})`, createdRecordIds);
      await pool.query(`DELETE FROM emission_records WHERE id IN (${createdRecordIds.map(() => "?").join(",")})`, createdRecordIds);
    }
    if (createdMetricIds.length) {
      await pool.query(`DELETE FROM audit_logs WHERE entity_type = 'business_metric' AND entity_id IN (${createdMetricIds.map(() => "?").join(",")})`, createdMetricIds);
      await pool.query(`DELETE FROM business_metrics WHERE id IN (${createdMetricIds.map(() => "?").join(",")})`, createdMetricIds);
    }
    await pool.end();
  });

  it("health endpoint confirms DB and Python engine ready", async () => {
    const { status, data } = await apiFetch("/health");
    assert.equal(status, 200);
    assert.equal(data.database, "connected");
    assert.equal(data.python_engine, "ready");
  });

  it("historical lookup selects expired 2023 factor (0.79) vs active 2024 factor (0.716)", async () => {
    const r23 = await apiFetch("/factors/lookup?scope=Scope%202&activity_name=Grid%20Electricity&activity_unit=kWh&activity_date=2023-06-15");
    const r24 = await apiFetch("/factors/lookup?scope=Scope%202&activity_name=Grid%20Electricity&activity_unit=kWh&activity_date=2024-06-15");
    assert.equal(r23.status, 200);
    assert.equal(r23.data.factor.factor_version, 2);
    assert.equal(r23.data.factor.co2e_factor, 0.79);
    assert.equal(r24.status, 200);
    assert.equal(r24.data.factor.factor_version, 3);
    assert.equal(r24.data.factor.co2e_factor, 0.716);
  });

  it("creates Scope 1 record using historical 2023 factor (2.68)", async () => {
    const { status, data } = await apiFetch("/records", {
      method: "POST",
      body: JSON.stringify({
        scope: "Scope 1",
        section_or_category: "Pellet Plant",
        activity_name: "Diesel",
        activity_date: "2023-06-15",
        activity_quantity: 10,
        activity_unit: "KL",
        created_by: "node_test",
      }),
    });
    assert.equal(status, 201);
    createdRecordIds.push(data.record.id);
    assert.equal(data.record.factor_value_used, 2.68);
    assert.equal(data.record.calculated_emission_tco2e, 26.8);
  });

  it("creates Scope 2 electricity record without 1000x unit error", async () => {
    const { status, data } = await apiFetch("/records", {
      method: "POST",
      body: JSON.stringify({
        scope: "Scope 2",
        section_or_category: "EAF",
        activity_name: "Grid Electricity",
        activity_date: "2024-06-15",
        activity_quantity: 100000,
        activity_unit: "kWh",
        created_by: "node_test",
      }),
    });
    assert.equal(status, 201);
    createdRecordIds.push(data.record.id);
    assert.equal(data.record.calculated_emission_tco2e, 71.6);
  });

  it("rejects negative quantity with 400", async () => {
    const { status } = await apiFetch("/records", {
      method: "POST",
      body: JSON.stringify({
        scope: "Scope 1",
        section_or_category: "Pellet Plant",
        activity_name: "Diesel",
        activity_date: "2024-06-15",
        activity_quantity: -10,
        activity_unit: "KL",
      }),
    });
    assert.equal(status, 400);
  });

  it("rejects invalid date with 400", async () => {
    const { status } = await apiFetch("/records", {
      method: "POST",
      body: JSON.stringify({
        scope: "Scope 1",
        section_or_category: "Pellet Plant",
        activity_name: "Diesel",
        activity_date: "2024-13-45",
        activity_quantity: 10,
        activity_unit: "KL",
      }),
    });
    assert.equal(status, 400);
  });

  it("returns 404 for non-existent record", async () => {
    const { status } = await apiFetch("/records/999999");
    assert.equal(status, 404);
  });

  it("applies manual override, preserves original, logs audit trail, and reverts cleanly", async () => {
    const id = createdRecordIds[0];
    const badOv = await apiFetch(`/records/${id}/override`, {
      method: "PATCH",
      body: JSON.stringify({ override_emission_tco2e: 30, reason: "no", changed_by: "node_test" }),
    });
    assert.equal(badOv.status, 400);

    const ov = await apiFetch(`/records/${id}/override`, {
      method: "PATCH",
      body: JSON.stringify({
        override_emission_tco2e: 30.25,
        reason: "Automated integration override check",
        changed_by: "node_test",
      }),
    });
    assert.equal(ov.status, 200);
    assert.equal(ov.data.original_calculated_tco2e, 26.8);
    assert.equal(ov.data.record.effective_emission_tco2e, 30.25);
    assert.equal(ov.data.record.is_overridden, 1);

    const detail = await apiFetch(`/records/${id}`);
    assert.equal(detail.status, 200);
    const actions = detail.data.audit_logs.map((l) => l.action_type);
    assert.ok(actions.includes("CREATE"));
    assert.ok(actions.includes("MANUAL_OVERRIDE"));

    const rev = await apiFetch(`/records/${id}/override`, {
      method: "DELETE",
      body: JSON.stringify({ reason: "Revert automated check", changed_by: "node_test" }),
    });
    assert.equal(rev.status, 200);
    assert.equal(rev.data.record.effective_emission_tco2e, 26.8);
    assert.equal(rev.data.record.is_overridden, 0);
  });

  it("creates and lists business metric", async () => {
    const { status, data } = await apiFetch("/metrics", {
      method: "POST",
      body: JSON.stringify({
        metric_date: "2024-12-31",
        metric_name: "Tons of Steel Produced",
        metric_value: 1000,
        unit: "tonnes",
        changed_by: "node_test",
      }),
    });
    assert.equal(status, 201);
    createdMetricIds.push(data.metric.id);
    const list = await apiFetch("/metrics?year=2024");
    assert.equal(list.status, 200);
    assert.ok(list.data.count >= 1);
  });

  it("returns valid YoY analytics with 2-year stacked chart data", async () => {
    const { status, data } = await apiFetch("/analytics/yoy?current_year=2024&previous_year=2023");
    assert.equal(status, 200);
    assert.equal(data.stacked_chart_data.length, 2);
    assert.ok(data.previous_total_tco2e > 0);
    assert.ok(data.current_total_tco2e > 0);
  });

  it("returns valid emission intensity", async () => {
    const { status, data } = await apiFetch("/analytics/intensity?year=2024");
    assert.equal(status, 200);
    assert.ok(data.kgco2e_per_unit > 0);
    assert.equal(data.quarterly.length, 4);
  });

  it("returns hotspots summing to ~100%", async () => {
    const { status, data } = await apiFetch("/analytics/hotspots?year=2024&top_n=8");
    assert.equal(status, 200);
    assert.ok(data.hotspots.length > 0);
    const totalPct = data.hotspots.reduce((acc, h) => acc + h.share_pct, 0);
    assert.ok(Math.abs(totalPct - 100) < 0.2, `Expected ~100%, got ${totalPct}`);
  });

  it("returns 12 continuous months in monthly trend", async () => {
    const { status, data } = await apiFetch("/analytics/monthly?year=2024");
    assert.equal(status, 200);
    assert.equal(data.monthly.length, 12);
  });

  it("persists all 136 Phase 1 data quality issues", async () => {
    const { status, data } = await apiFetch("/quality-issues");
    assert.equal(status, 200);
    assert.equal(data.count, 136);
  });
});
