const express = require("express");
const pool = require("../config/db");
const { asyncHandler } = require("../middleware/errorHandler");
const { runPythonEngine } = require("../services/pythonEngine");
const { getFactors, lookupFactor } = require("../controllers/factorsController");
const {
  listRecords,
  getRecordById,
  createRecord,
  overrideRecord,
  revertOverride,
} = require("../controllers/recordsController");
const { listMetrics, createMetric } = require("../controllers/metricsController");
const {
  getYoY,
  getIntensity,
  getHotspots,
  getMonthly,
  getHistoricalAccuracy,
} = require("../controllers/analyticsController");
const { listAuditLogs, listQualityIssues } = require("../controllers/auditController");

const router = express.Router();

router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const [[dbCheck]] = await pool.query("SELECT 1 AS ok");
    const pyCheck = await runPythonEngine({
      action: "calculate",
      quantity: 1,
      activity_unit: "KL",
      factor_value: 2.695,
      ef_unit: "tCO2e/KL",
    });
    res.json({
      status: "ok",
      database: dbCheck.ok === 1 ? "connected" : "error",
      python_engine: pyCheck.calculated_emission_tco2e === 2.695 ? "ready" : "error",
      timestamp: new Date().toISOString(),
    });
  })
);

// Versioned Emission Factors
router.get("/factors", asyncHandler(getFactors));
router.get("/factors/lookup", asyncHandler(lookupFactor));

// Emission Records + Manual Overrides
router.get("/records", asyncHandler(listRecords));
router.get("/records/:id", asyncHandler(getRecordById));
router.post("/records", asyncHandler(createRecord));
router.patch("/records/:id/override", asyncHandler(overrideRecord));
router.delete("/records/:id/override", asyncHandler(revertOverride));

// Business Metrics
router.get("/metrics", asyncHandler(listMetrics));
router.post("/metrics", asyncHandler(createMetric));

// Advanced Analytics (powered by Python Pandas/NumPy engine)
router.get("/analytics/yoy", asyncHandler(getYoY));
router.get("/analytics/intensity", asyncHandler(getIntensity));
router.get("/analytics/hotspots", asyncHandler(getHotspots));
router.get("/analytics/monthly", asyncHandler(getMonthly));
router.get("/analytics/historical-accuracy", asyncHandler(getHistoricalAccuracy));

// Governance & Data Quality
router.get("/audit-logs", asyncHandler(listAuditLogs));
router.get("/quality-issues", asyncHandler(listQualityIssues));

module.exports = router;
