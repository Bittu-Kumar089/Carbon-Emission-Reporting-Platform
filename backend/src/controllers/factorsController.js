const pool = require("../config/db");
const { listFactors, findHistoricalFactor } = require("../models/emissionModel");

async function getFactors(req, res) {
  const { scope, activity_name, include_expired } = req.query;
  const rows = await listFactors({
    scope,
    activityName: activity_name,
    includeExpired: include_expired !== "false",
  });
  res.json({ count: rows.length, factors: rows });
}

async function lookupFactor(req, res) {
  const { scope, activity_name, activity_unit, activity_date } = req.query;
  if (!scope || !activity_name || !activity_unit || !activity_date) {
    return res.status(400).json({
      error: "Query params 'scope', 'activity_name', 'activity_unit', and 'activity_date' are required.",
    });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(activity_date)) {
    return res.status(400).json({
      error: "Invalid 'activity_date'. Use YYYY-MM-DD format.",
    });
  }
  const factor = await findHistoricalFactor(pool, scope, activity_name, activity_unit, activity_date);
  if (!factor) {
    return res.status(404).json({
      error: `No emission factor found for ${scope} / ${activity_name} (${activity_unit}) valid on ${activity_date}.`,
    });
  }
  res.json({ activity_date, factor });
}

module.exports = { getFactors, lookupFactor };
