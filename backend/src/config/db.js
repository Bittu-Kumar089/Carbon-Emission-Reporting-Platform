const mysql = require("mysql2/promise");
const config = require("./env");

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.database,
  user: config.db.user,
  password: config.db.password,
  ssl: config.db.ssl,
  // Required for local MySQL 8.0 caching_sha2_password over non-TLS Docker TCP
  allowPublicKeyRetrieval: config.db.ssl ? false : true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  dateStrings: true,
});

module.exports = pool;
