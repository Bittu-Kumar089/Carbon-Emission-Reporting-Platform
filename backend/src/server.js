const config = require("./config/env");
const { initDbIfEmpty } = require("./config/initDb");
const { createApp } = require("./app");

const app = createApp();

async function start() {
  try {
    await initDbIfEmpty();
  } catch (err) {
    console.error("Database init warning:", err.message);
  }
  app.listen(config.port, "0.0.0.0", () => {
    console.log(`CarbonTrack AI API listening on port ${config.port}`);
    console.log(`Using Python engine: ${config.pythonBin}`);
  });
}

start();
