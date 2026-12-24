const config = require("./config/env");
const { createApp } = require("./app");

const app = createApp();

app.listen(config.port, () => {
  console.log(`CarbonTrack AI API listening on http://localhost:${config.port}`);
  console.log(`Using Python engine: ${config.pythonBin}`);
});
