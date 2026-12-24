const { spawn } = require("child_process");
const config = require("../config/env");

/**
 * Execute an action on python-analytics/calculations/engine.py via stdin/stdout JSON.
 * Keeps emission math and Pandas/NumPy aggregations centralized in Python.
 */
function runPythonEngine(payload) {
  return new Promise((resolve, reject) => {
    const proc = spawn(config.pythonBin, [config.pythonEnginePath], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    const timeout = setTimeout(() => {
      proc.kill("SIGKILL");
      reject(new Error("Python analytics engine timed out."));
    }, 20000);

    proc.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    proc.on("error", (err) => {
      clearTimeout(timeout);
      reject(new Error(`Failed to start Python engine (${config.pythonBin}): ${err.message}`));
    });

    proc.on("close", (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        let message = stderr.trim() || `Python engine exited with code ${code}`;
        try {
          const parsedErr = JSON.parse(stderr);
          if (parsedErr.error) message = parsedErr.error;
        } catch (_) {
          // keep raw stderr text
        }
        const err = new Error(message);
        err.statusCode = 400;
        return reject(err);
      }

      try {
        resolve(JSON.parse(stdout));
      } catch (parseErr) {
        reject(new Error(`Invalid JSON from Python engine: ${parseErr.message}`));
      }
    });

    proc.stdin.write(JSON.stringify(payload));
    proc.stdin.end();
  });
}

module.exports = { runPythonEngine };
