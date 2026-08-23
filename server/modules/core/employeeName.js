'use strict';

/** SQL expression for full display name (no `name` column). */
const SQL_NAME = `TRIM(CONCAT(COALESCE(first_name,''), ' ', COALESCE(last_name,''), ' ', COALESCE(grandfather_name,'')))`;

const SQL_NAME_E = `TRIM(CONCAT(COALESCE(e.first_name,''), ' ', COALESCE(e.last_name,''), ' ', COALESCE(e.grandfather_name,'')))`;

const SQL_NAME_OE = `TRIM(CONCAT(COALESCE(oe.first_name,''), ' ', COALESCE(oe.last_name,''), ' ', COALESCE(oe.grandfather_name,'')))`;

function employeeDisplayName(row) {
  if (!row) return '';
  const full = [row.first_name, row.last_name, row.grandfather_name]
    .filter((s) => s && String(s).trim())
    .join(' ')
    .trim();
  return full || row.username || '';
}

module.exports = { employeeDisplayName, SQL_NAME, SQL_NAME_E, SQL_NAME_OE };
