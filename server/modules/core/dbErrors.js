'use strict';

const DB_CONNECTION_CODES = new Set([
  'ECONNREFUSED',
  'ER_BAD_DB_ERROR',
  'ER_ACCESS_DENIED_ERROR',
  'PROTOCOL_CONNECTION_LOST',
  'ETIMEDOUT',
  'ENOTFOUND',
]);

function dbErrorMessage(err) {
  if (!err) return 'Unknown database error';
  if (err.code === 'ECONNREFUSED') {
    return `Cannot connect to MySQL. Start MySQL (XAMPP/WAMP/MySQL service) and ensure it runs on port ${process.env.DB_PORT || 3306}`;
  }
  if (err.code === 'ER_BAD_DB_ERROR') {
    return `Database "${process.env.DB_NAME || 'employee_management'}" does not exist. Run server/database/schema.sql first.`;
  }
  if (err.code === 'ER_ACCESS_DENIED_ERROR') {
    return 'MySQL access denied. Check DB_USER and DB_PASSWORD in server/.env';
  }
  if (err.code === 'ER_NET_PACKET_TOO_LARGE') {
    return 'Upload is too large for the database. Use a smaller profile photo (under 2 MB).';
  }
  return err.sqlMessage || err.message || String(err);
}

function isDbConnectionError(err) {
  return DB_CONNECTION_CODES.has(err?.code);
}

function dbErrorStatus(err) {
  return isDbConnectionError(err) ? 503 : 500;
}

module.exports = { dbErrorMessage, isDbConnectionError, dbErrorStatus };
