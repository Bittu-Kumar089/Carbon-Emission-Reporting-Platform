const pool = require("../config/db");
const { runPythonEngine } = require("../services/pythonEngine");
const {
  parseDataSourceFilter,
  parseScopeList,
  fetchAnalyticsRecords,
  listFactors,
} = require("../models/emissionModel");

async function getYoY(req, res) {
  const currentYear = Number(req.query.current_year || 2024);
  const previousYear = Number(req.query.previous_year || currentYear - 1);
  const scopes = parseScopeList(req.query.scopes, ["Scope 1", "Scope 2"]);
  const dataSources = parseDataSourceFilter(req.query.data_source);

  const records = await fetchAnalyticsRecords({
    years: [previousYear, currentYear],
    scopes,
    dataSources,
  });

  const analytics = await runPythonEngine({
    action: "yoy",
    records,
    current_year: currentYear,
    previous_year: previousYear,
    scopes,
  });

  res.json({
    ...analytics,
    data_source_filter: dataSources,
    record_count: records.length,
    note:
      dataSources.includes("company_raw")
        ? "Includes raw company workbook rows; review unit_match_status flags before executive reporting."
        : "Computed over unit-validated baseline (demo_illustrative) and user entries (user_entry). Pass ?data_source=company_raw or ?data_source=all to inspect raw workbook rows.",
  });
}

async function getIntensity(req, res) {
  const year = Number(req.query.year || 2024);
  const metricName = String(req.query.metric_name || "Tons of Steel Produced").trim();
  const scopes = parseScopeList(req.query.scopes, ["Scope 1", "Scope 2"]);
  const dataSources = parseDataSourceFilter(req.query.data_source);

  const records = await fetchAnalyticsRecords({
    years: [year],
    scopes,
    dataSources,
  });

  const [metrics] = await pool.query(
    `SELECT metric_date, reporting_year, reporting_quarter, metric_name, metric_value, unit, data_source
     FROM business_metrics
     WHERE reporting_year = ? AND LOWER(metric_name) = LOWER(?)
     ORDER BY metric_date ASC`,
    [year, metricName]
  );

  const analytics = await runPythonEngine({
    action: "intensity",
    records,
    metrics,
    year,
    metric_name: metricName,
    scopes,
  });

  res.json({
    ...analytics,
    data_source_filter: dataSources,
    metric_sources: [...new Set(metrics.map((m) => m.data_source))],
  });
}

async function getHotspots(req, res) {
  const year = Number(req.query.year || 2024);
  const scope = req.query.scope && req.query.scope.toLowerCase() !== "all" ? req.query.scope : null;
  const topN = Math.min(Math.max(Number(req.query.top_n || 8), 1), 20);
  const dataSources = parseDataSourceFilter(req.query.data_source);

  const scopes = scope ? parseScopeList(scope, [scope]) : ["Scope 1", "Scope 2"];
  const records = await fetchAnalyticsRecords({
    years: [year],
    scopes,
    dataSources,
  });

  const analytics = await runPythonEngine({
    action: "hotspots",
    records,
    year,
    scope: scope || "All",
    top_n: topN,
  });

  res.json({
    ...analytics,
    data_source_filter: dataSources,
    record_count: records.length,
  });
}

async function getMonthly(req, res) {
  const year = Number(req.query.year || 2024);
  const scopes = parseScopeList(req.query.scopes, ["Scope 1", "Scope 2"]);
  const dataSources = parseDataSourceFilter(req.query.data_source);

  const records = await fetchAnalyticsRecords({
    years: [year],
    scopes,
    dataSources,
  });

  const analytics = await runPythonEngine({
    action: "monthly",
    records,
    year,
    scopes,
  });

  res.json({
    ...analytics,
    data_source_filter: dataSources,
    record_count: records.length,
  });
}

async function getHistoricalAccuracy(req, res) {
  const dataSources = parseDataSourceFilter(req.query.data_source, ["demo_illustrative", "user_entry"]);
  const records = await fetchAnalyticsRecords({
    scopes: ["Scope 1", "Scope 2"],
    dataSources,
  });
  const factors = await listFactors({ includeExpired: true });

  const analytics = await runPythonEngine({
    action: "historical_accuracy",
    records,
    factors,
  });

  res.json({
    ...analytics,
    data_source_filter: dataSources,
    explanation:
      "Compares each record's historically valid emission factor (matched by activity_date) against the error that would occur if the system blindly applied the latest active factor.",
  });
}

module.exports = {
  getYoY,
  getIntensity,
  getHotspots,
  getMonthly,
  getHistoricalAccuracy,
};
