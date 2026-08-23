'use strict';

const mysql = require('mysql2/promise');
const { db: dbConfig } = require('../../config');

function createPool() {
  const connectionLimit = Number(process.env.DB_POOL_LIMIT) || 10;
  const queueLimit = Number(process.env.DB_POOL_QUEUE) || 0;

  return mysql.createPool({
    host: dbConfig.host,
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.database,
    port: dbConfig.port,
    waitForConnections: true,
    connectionLimit,
    queueLimit,
    connectTimeout: 10000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
  });
}

module.exports = { createPool };
