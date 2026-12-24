const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");

// Load root .env if present, then backend/.env for local overrides
const rootEnv = path.resolve(__dirname, "../../../.env");
const backendEnv = path.resolve(__dirname, "../../.env");
if (fs.existsSync(rootEnv)) dotenv.config({ path: rootEnv });
if (fs.existsSync(backendEnv)) dotenv.config({ path: backendEnv, override: true });

// Default to project .venv python on Windows when available so local runs work seamlessly
function resolvePythonBin() {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const winVenv = path.resolve(__dirname, "../../../.venv/Scripts/python.exe");
  if (fs.existsSync(winVenv)) return winVenv;
  const unixVenv = path.resolve(__dirname, "../../../.venv/bin/python");
  if (fs.existsSync(unixVenv)) return unixVenv;
  return "python3";
}

module.exports = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || "development",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  pythonBin: resolvePythonBin(),
  pythonEnginePath: path.resolve(
    __dirname,
    "../../../python-analytics/calculations/engine.py"
  ),
  db: {
    host: process.env.MYSQL_HOST || "localhost",
    port: Number(process.env.MYSQL_PORT || 3306),
    database: process.env.MYSQL_DATABASE || "carbontrack",
    user: process.env.MYSQL_USER || "carbontrack_user",
    password: process.env.MYSQL_PASSWORD || "",
    ssl:
      process.env.MYSQL_SSL === "true"
        ? { rejectUnauthorized: false }
        : undefined,
  },
};
