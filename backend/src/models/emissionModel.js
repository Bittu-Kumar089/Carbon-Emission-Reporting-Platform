const pool = require("../config/db");

function deriveQuarter(isoDate) {
  const month = Number(String(isoDate).slice(5, 7));
  if (month <= 3) return "Q1";
  if (month <= 6) return "Q2";
  if (month <= 9) return "Q3";
  return "Q4";
}

function parseDataSourceFilter(rawParam, defaultList = ["demo_illustrative", "user_entry"]) {
  if (!rawParam) return defaultList;
  const trimmed = String(rawParam).trim().toLowerCase();
  if (trimmed === "all") return ["company_raw", "user_entry", "demo_illustrative"];
  if (trimmed === "clean") return ["demo_illustrative", "user_entry"];
  const allowed = new Set(["company_raw", "user_entry", "demo_illustrative"]);
  const parts = trimmed
    .split(",")
    .map((s) => s.trim())
    .filter((s) => allowed.has(s));
  return parts.length ? parts : defaultList;
}

function parseScopeList(rawParam, defaultScopes = ["Scope 1", "Scope 2"]) {
  if (!rawParam) return defaultScopes;
  const allowed = new Map([
    ["scope 1", "Scope 1"],
    ["scope 2", "Scope 2"],
    ["scope 3", "Scope 3"],
  ]);
  const parsed = String(rawParam)
    .split(",")
    .map((s) => allowed.get(s.trim().toLowerCase()))
    .filter(Boolean);
  return parsed.length ? parsed : defaultScopes;
}

async function findHistoricalFactor(conn, scope, activityName, activityUnit, activityDate) {
  const [rows] = await conn.query(
    `SELECT *
     FROM emission_factors
     WHERE LOWER(scope) = LOWER(?)
       AND LOWER(activity_name) = LOWER(?)
       AND LOWER(activity_unit) = LOWER(?)
       AND valid_from <= ?
       AND (valid_to IS NULL OR valid_to >= ?)
     ORDER BY valid_from DESC, factor_version DESC
     LIMIT 1`,
    [scope, activityName, activityUnit, activityDate, activityDate]
  );
  return rows[0] || null;
}

async function listFactors({ scope, activityName, includeExpired = true }) {
  const conditions = [];
  const params = [];
  if (scope) {
    conditions.push("LOWER(scope) = LOWER(?)");
    params.push(scope);
  }
  if (activityName) {
    conditions.push("LOWER(activity_name) LIKE LOWER(?)");
    params.push(`%${activityName}%`);
  }
  if (!includeExpired) {
    conditions.push("is_active = 1");
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `SELECT id, scope, category, activity_name, activity_unit, ef_unit,
            co2e_factor, factor_version, valid_from, valid_to,
            source_name, data_source, is_active, notes
     FROM emission_factors
     ${where}
     ORDER BY scope, activity_name, activity_unit, valid_from DESC`,
    params
  );
  return rows;
}

async function fetchAnalyticsRecords({ years, scopes, dataSources }) {
  const conditions = [];
  const params = [];

  if (years && years.length) {
    conditions.push(`reporting_year IN (${years.map(() => "?").join(",")})`);
    params.push(...years);
  }
  if (scopes && scopes.length) {
    conditions.push(`scope IN (${scopes.map(() => "?").join(",")})`);
    params.push(...scopes);
  }
  if (dataSources && dataSources.length) {
    conditions.push(`data_source IN (${dataSources.map(() => "?").join(",")})`);
    params.push(...dataSources);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `SELECT id, emission_factor_id, scope, section_or_category, activity_name,
            activity_date, reporting_year, reporting_quarter,
            activity_quantity, activity_unit, factor_value_used, factor_unit_used,
            calculated_emission_tco2e, override_emission_tco2e, effective_emission_tco2e,
            is_overridden, data_source, unit_match_status
     FROM emission_records
     ${where}
     ORDER BY activity_date ASC, id ASC`,
    params
  );
  return rows;
}

async function getDefaultFacilityId(conn) {
  const [rows] = await conn.query("SELECT id FROM facilities ORDER BY id ASC LIMIT 1");
  return rows[0] ? rows[0].id : null;
}

module.exports = {
  deriveQuarter,
  parseDataSourceFilter,
  parseScopeList,
  findHistoricalFactor,
  listFactors,
  fetchAnalyticsRecords,
  getDefaultFacilityId,
};
