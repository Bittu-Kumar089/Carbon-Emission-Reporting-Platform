const pool = require("../config/db");
const { deriveQuarter, getDefaultFacilityId } = require("../models/emissionModel");

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function listMetrics(req, res) {
  const { year, metric_name, data_source } = req.query;
  const conditions = [];
  const params = [];

  if (year) {
    conditions.push("bm.reporting_year = ?");
    params.push(Number(year));
  }
  if (metric_name) {
    conditions.push("LOWER(bm.metric_name) = LOWER(?)");
    params.push(metric_name);
  }
  if (data_source && data_source.toLowerCase() !== "all") {
    conditions.push("bm.data_source = ?");
    params.push(data_source);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `SELECT bm.*, f.name AS facility_name
     FROM business_metrics bm
     LEFT JOIN facilities f ON f.id = bm.facility_id
     ${where}
     ORDER BY bm.metric_date DESC, bm.id DESC`,
    params
  );

  res.json({ count: rows.length, metrics: rows });
}

async function createMetric(req, res) {
  const {
    metric_date,
    metric_name,
    metric_value,
    unit = "tonnes",
    facility_id,
    notes = null,
    changed_by = "api_user",
  } = req.body || {};

  if (!ISO_DATE_RE.test(String(metric_date || ""))) {
    return res.status(400).json({ error: "metric_date must be a valid YYYY-MM-DD date." });
  }
  if (!metric_name || !String(metric_name).trim()) {
    return res.status(400).json({ error: "metric_name is required." });
  }
  const value = Number(metric_value);
  if (!Number.isFinite(value) || value <= 0) {
    return res.status(400).json({ error: "metric_value must be a positive number." });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const targetFacilityId = facility_id ? Number(facility_id) : await getDefaultFacilityId(conn);
    const reportingYear = Number(metric_date.slice(0, 4));
    const reportingQuarter = deriveQuarter(metric_date);

    const [insertResult] = await conn.query(
      `INSERT INTO business_metrics (
         facility_id, metric_date, reporting_year, reporting_quarter,
         metric_name, metric_value, unit, data_source, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'user_entry', ?)`,
      [
        targetFacilityId,
        metric_date,
        reportingYear,
        reportingQuarter,
        String(metric_name).trim(),
        value,
        String(unit).trim() || "tonnes",
        notes,
      ]
    );

    const metricId = insertResult.insertId;

    await conn.query(
      `INSERT INTO audit_logs (
         emission_record_id, entity_type, entity_id, action_type,
         field_changed, old_value, new_value, changed_by, reason
       ) VALUES (NULL, 'business_metric', ?, 'CREATE', 'metric_value', NULL, ?, ?, ?)`,
      [
        metricId,
        `${value} ${unit}`,
        String(changed_by).trim() || "api_user",
        `Added business metric '${metric_name}' for ${metric_date}.`,
      ]
    );

    await conn.commit();
    const [rows] = await pool.query("SELECT * FROM business_metrics WHERE id = ?", [metricId]);
    res.status(201).json({ message: "Business metric created.", metric: rows[0] });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { listMetrics, createMetric };
