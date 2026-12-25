const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const config = require("./env");

const SQL_DIR = path.resolve(__dirname, "../../../database");
const SEED_FILES = [
  "schema.sql",
  "seed/01_emission_factors.sql",
  "seed/02_facilities_and_metrics.sql",
  "seed/03_company_records.sql",
  "seed/04_demo_records.sql",
];

async function waitForDb(retries = 15, delayMs = 2000) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const conn = await mysql.createConnection({
        host: config.db.host,
        port: config.db.port,
        user: config.db.user,
        password: config.db.password,
        database: config.db.database,
        ssl: config.db.ssl,
        allowPublicKeyRetrieval: config.db.ssl ? false : true,
      });
      await conn.ping();
      await conn.end();
      return;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

async function initDbIfEmpty() {
  if (!fs.existsSync(path.join(SQL_DIR, "schema.sql"))) return;

  await waitForDb();

  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    ssl: config.db.ssl,
    allowPublicKeyRetrieval: config.db.ssl ? false : true,
    multipleStatements: true,
  });

  try {
    let needsSeed = false;
    try {
      const [[row]] = await conn.query("SELECT COUNT(*) AS cnt FROM emission_factors");
      needsSeed = Number(row.cnt) === 0;
    } catch (err) {
      if (err.code === "ER_NO_SUCH_TABLE") needsSeed = true;
      else throw err;
    }

    if (!needsSeed) return;

    console.log("Database is empty — loading schema and seed data...");
    for (const rel of SEED_FILES) {
      const filePath = path.join(SQL_DIR, rel);
      if (!fs.existsSync(filePath)) continue;
      // Rewrite hardcoded DB name if deployed against a differently named database
      const sql = fs
        .readFileSync(filePath, "utf8")
        .replace(/CREATE DATABASE IF NOT EXISTS\s+carbontrack[\s\S]*?;/gi, "")
        .replace(/USE\s+carbontrack\s*;/gi, "");
      await conn.query(sql);
      console.log(`Loaded ${rel}`);
    }
    console.log("Database initialization complete.");
  } finally {
    await conn.end();
  }
}

module.exports = { initDbIfEmpty };
