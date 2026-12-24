const pool = require("../config/db");
const { runPythonEngine } = require("../services/pythonEngine");
const {
  deriveQuarter,
  findHistoricalFactor,
  getDefaultFacilityId,
} = require("../models/emissionModel");

const ALLOWED_SCOPES = new Set(["Scope 1", "Scope 2", "Scope 3"]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(str) {
  if (!ISO_DATE_RE.test(String(str || ""))) return false;
  const parsed = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === str;
}

async function listRecords(req, res) {
  const { scope, year, data_source, unit_match_status, search } = req.query;
  const limit = Math.min(Math.max(Number(req.query.limit || 100), 1), 500);
  const offset = Math.max(Number(req.query.offset || 0), 0);

  const conditions = [];
  const params = [];

  if (scope && scope.toLowerCase() !== "all") {
    conditions.push("er.scope = ?");
    params.push(scope);
  }
  if (year) {
    conditions.push("er.reporting_year = ?");
    params.push(Number(year));
  }
  if (data_source && data_source.toLowerCase() !== "all") {
    conditions.push("er.data_source = ?");
    params.push(data_source);
  }
  if (unit_match_status) {
    conditions.push("er.unit_match_status = ?");
    params.push(unit_match_status);
  }
  if (search) {
    conditions.push("(er.activity_name LIKE ? OR er.section_or_category LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [[countRow]] = await pool.query(
    `SELECT COUNT(*) AS total FROM emission_records er ${where}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT er.*, f.name AS facility_name,
            ef.factor_version, ef.source_name AS factor_source_name,
            ef.valid_from AS factor_valid_from, ef.valid_to AS factor_valid_to
     FROM emission_records er
     LEFT JOIN facilities f ON f.id = er.facility_id
     LEFT JOIN emission_factors ef ON ef.id = er.emission_factor_id
     ${where}
     ORDER BY er.activity_date DESC, er.id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  res.json({
    total: Number(countRow.total),
    limit,
    offset,
    records: rows,
  });
}

async function getRecordById(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid record id." });
  }

  const [rows] = await pool.query(
    `SELECT er.*, f.name AS facility_name,
            ef.factor_version, ef.source_name AS factor_source_name,
            ef.valid_from AS factor_valid_from, ef.valid_to AS factor_valid_to
     FROM emission_records er
     LEFT JOIN facilities f ON f.id = er.facility_id
     LEFT JOIN emission_factors ef ON ef.id = er.emission_factor_id
     WHERE er.id = ?`,
    [id]
  );

  if (!rows.length) {
    return res.status(404).json({ error: `Emission record ${id} not found.` });
  }

  const [logs] = await pool.query(
    `SELECT id, action_type, field_changed, old_value, new_value,
            old_emission_tco2e, new_emission_tco2e, changed_by, reason, changed_at
     FROM audit_logs
     WHERE emission_record_id = ?
     ORDER BY changed_at DESC, id DESC`,
    [id]
  );

  res.json({ record: rows[0], audit_logs: logs });
}

async function createRecord(req, res) {
  const {
    scope = "Scope 1",
    section_or_category,
    activity_name,
    activity_date,
    activity_quantity,
    activity_unit,
    facility_id,
    supplier_or_vendor = null,
    notes = null,
    created_by = "api_user",
  } = req.body || {};

  if (!ALLOWED_SCOPES.has(scope)) {
    return res.status(400).json({ error: "scope must be 'Scope 1', 'Scope 2', or 'Scope 3'." });
  }
  if (!section_or_category || !String(section_or_category).trim()) {
    return res.status(400).json({ error: "section_or_category is required." });
  }
  if (!activity_name || !String(activity_name).trim()) {
    return res.status(400).json({ error: "activity_name is required." });
  }
  if (!isValidIsoDate(activity_date)) {
    return res.status(400).json({ error: "activity_date must be a valid YYYY-MM-DD date." });
  }
  const qty = Number(activity_quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return res.status(400).json({ error: "activity_quantity must be a positive number." });
  }
  if (!activity_unit || !String(activity_unit).trim()) {
    return res.status(400).json({ error: "activity_unit is required." });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Historical accuracy: always select factor valid on activity_date
    const factor = await findHistoricalFactor(
      conn,
      scope,
      String(activity_name).trim(),
      String(activity_unit).trim(),
      activity_date
    );

    if (!factor) {
      await conn.rollback();
      return res.status(400).json({
        error: `No emission factor found for ${scope} / ${activity_name} (${activity_unit}) valid on ${activity_date}. Check /api/factors for supported activities and date windows.`,
      });
    }

    // Run unit-validated GHG calculation through Python engine
    const calc = await runPythonEngine({
      action: "calculate",
      quantity: qty,
      activity_unit: String(activity_unit).trim(),
      factor_value: Number(factor.co2e_factor),
      ef_unit: factor.ef_unit,
    });

    const targetFacilityId = facility_id ? Number(facility_id) : await getDefaultFacilityId(conn);
    const reportingYear = Number(activity_date.slice(0, 4));
    const reportingQuarter = deriveQuarter(activity_date);
    const scopeDirection =
      scope === "Scope 1" ? "Direct" : scope === "Scope 2" ? "Indirect" : "Upstream";

    const [insertResult] = await conn.query(
      `INSERT INTO emission_records (
         facility_id, emission_factor_id, scope, section_or_category, activity_name,
         activity_date, reporting_year, reporting_quarter, activity_quantity, activity_unit,
         factor_value_used, factor_unit_used, calculated_emission_kgco2e, calculated_emission_tco2e,
         scope_direction, supplier_or_vendor, data_source, unit_match_status, year_assumed,
         quality_flags, notes, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'user_entry', ?, 0, 'api_validated', ?, ?)`,
      [
        targetFacilityId,
        factor.id,
        scope,
        String(section_or_category).trim(),
        String(activity_name).trim(),
        activity_date,
        reportingYear,
        reportingQuarter,
        qty,
        String(activity_unit).trim(),
        Number(factor.co2e_factor),
        factor.ef_unit,
        calc.calculated_emission_kgco2e,
        calc.calculated_emission_tco2e,
        scopeDirection,
        supplier_or_vendor,
        calc.unit_match_status,
        notes,
        String(created_by).trim() || "api_user",
      ]
    );

    const recordId = insertResult.insertId;

    await conn.query(
      `INSERT INTO audit_logs (
         emission_record_id, entity_type, entity_id, action_type,
         field_changed, old_value, new_value, old_emission_tco2e, new_emission_tco2e,
         changed_by, reason
       ) VALUES (?, 'emission_record', ?, 'CREATE', 'calculated_emission_tco2e', NULL, ?, NULL, ?, ?, ?)`,
      [
        recordId,
        recordId,
        String(calc.calculated_emission_tco2e),
        calc.calculated_emission_tco2e,
        String(created_by).trim() || "api_user",
        `Created ${scope} record using historical factor v${factor.factor_version} (${factor.co2e_factor} ${factor.ef_unit}, valid from ${factor.valid_from}).`,
      ]
    );

    await conn.commit();

    const [createdRows] = await pool.query(
      `SELECT er.*, ef.factor_version, ef.source_name AS factor_source_name,
              ef.valid_from AS factor_valid_from, ef.valid_to AS factor_valid_to
       FROM emission_records er
       LEFT JOIN emission_factors ef ON ef.id = er.emission_factor_id
       WHERE er.id = ?`,
      [recordId]
    );

    res.status(201).json({
      message: "Emission record created using historically valid emission factor.",
      record: createdRows[0],
      calculation: calc,
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function overrideRecord(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid record id." });
  }

  const { override_emission_tco2e, reason, changed_by } = req.body || {};
  const newVal = Number(override_emission_tco2e);

  if (!Number.isFinite(newVal) || newVal < 0) {
    return res.status(400).json({ error: "override_emission_tco2e must be a non-negative number." });
  }
  if (!reason || String(reason).trim().length < 5) {
    return res.status(400).json({ error: "A clear override reason (at least 5 characters) is required." });
  }
  if (!changed_by || !String(changed_by).trim()) {
    return res.status(400).json({ error: "changed_by is required for audit logging." });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      "SELECT * FROM emission_records WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!existingRows.length) {
      await conn.rollback();
      return res.status(404).json({ error: `Emission record ${id} not found.` });
    }

    const existing = existingRows[0];
    const previousEffective = Number(existing.effective_emission_tco2e);

    await conn.query(
      `UPDATE emission_records
       SET override_emission_tco2e = ?,
           is_overridden = 1,
           override_reason = ?
       WHERE id = ?`,
      [newVal, String(reason).trim(), id]
    );

    await conn.query(
      `INSERT INTO audit_logs (
         emission_record_id, entity_type, entity_id, action_type,
         field_changed, old_value, new_value, old_emission_tco2e, new_emission_tco2e,
         changed_by, reason
       ) VALUES (?, 'emission_record', ?, 'MANUAL_OVERRIDE', 'effective_emission_tco2e', ?, ?, ?, ?, ?, ?)`,
      [
        id,
        id,
        String(previousEffective),
        String(newVal),
        previousEffective,
        newVal,
        String(changed_by).trim(),
        String(reason).trim(),
      ]
    );

    await conn.commit();

    const [updatedRows] = await pool.query("SELECT * FROM emission_records WHERE id = ?", [id]);
    res.json({
      message: "Manual override applied and recorded in audit trail.",
      original_calculated_tco2e: Number(existing.calculated_emission_tco2e),
      previous_effective_tco2e: previousEffective,
      record: updatedRows[0],
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function revertOverride(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid record id." });
  }
  const { reason = "Reverted to calculated value", changed_by = "api_user" } = req.body || {};

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      "SELECT * FROM emission_records WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!existingRows.length) {
      await conn.rollback();
      return res.status(404).json({ error: `Emission record ${id} not found.` });
    }
    const existing = existingRows[0];
    if (!existing.is_overridden) {
      await conn.rollback();
      return res.status(400).json({ error: `Emission record ${id} has no active manual override.` });
    }

    const oldVal = Number(existing.effective_emission_tco2e);
    const calcVal = Number(existing.calculated_emission_tco2e);

    await conn.query(
      `UPDATE emission_records
       SET override_emission_tco2e = NULL,
           is_overridden = 0,
           override_reason = NULL
       WHERE id = ?`,
      [id]
    );

    await conn.query(
      `INSERT INTO audit_logs (
         emission_record_id, entity_type, entity_id, action_type,
         field_changed, old_value, new_value, old_emission_tco2e, new_emission_tco2e,
         changed_by, reason
       ) VALUES (?, 'emission_record', ?, 'REVERT_OVERRIDE', 'effective_emission_tco2e', ?, ?, ?, ?, ?, ?)`,
      [id, id, String(oldVal), String(calcVal), oldVal, calcVal, String(changed_by).trim(), String(reason).trim()]
    );

    await conn.commit();
    const [updatedRows] = await pool.query("SELECT * FROM emission_records WHERE id = ?", [id]);
    res.json({
      message: "Manual override reverted; original calculated value restored.",
      record: updatedRows[0],
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  listRecords,
  getRecordById,
  createRecord,
  overrideRecord,
  revertOverride,
};
