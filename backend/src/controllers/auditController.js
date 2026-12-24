const pool = require("../config/db");

async function listAuditLogs(req, res) {
  const { action_type, record_id } = req.query;
  const limit = Math.min(Math.max(Number(req.query.limit || 100), 1), 500);
  const conditions = [];
  const params = [];

  if (action_type) {
    conditions.push("al.action_type = ?");
    params.push(action_type);
  }
  if (record_id) {
    conditions.push("al.emission_record_id = ?");
    params.push(Number(record_id));
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `SELECT al.*, er.scope, er.activity_name, er.activity_date
     FROM audit_logs al
     LEFT JOIN emission_records er ON er.id = al.emission_record_id
     ${where}
     ORDER BY al.changed_at DESC, al.id DESC
     LIMIT ?`,
    [...params, limit]
  );

  res.json({ count: rows.length, logs: rows });
}

async function listQualityIssues(req, res) {
  const { sheet, severity, status } = req.query;
  const conditions = [];
  const params = [];

  if (sheet) {
    conditions.push("sheet_name = ?");
    params.push(sheet);
  }
  if (severity) {
    conditions.push("severity = ?");
    params.push(severity);
  }
  if (status) {
    conditions.push("status = ?");
    params.push(status);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [rows] = await pool.query(
    `SELECT * FROM data_quality_issues ${where} ORDER BY FIELD(severity, 'critical', 'high', 'medium', 'low'), id ASC`,
    params
  );

  const [summaryRows] = await pool.query(
    `SELECT sheet_name, severity, COUNT(*) AS count
     FROM data_quality_issues
     GROUP BY sheet_name, severity`
  );

  res.json({ count: rows.length, summary: summaryRows, issues: rows });
}

module.exports = { listAuditLogs, listQualityIssues };
