'use strict';
/**
 * One-time script: delete the schema_migrations record for migration 010
 * so it re-runs on next server start with the fixed single-line SQL.
 * Run once: node scripts/reset-migration-010.js
 */
require('dotenv').config();
const { createPool } = require('../modules/db/pool');

(async () => {
  const pool = createPool();
  try {
    const [result] = await pool.execute(
      `DELETE FROM schema_migrations WHERE name = '010_payslip_appeal_hr_approval'`
    );
    console.log(`Deleted ${result.affectedRows} migration record(s). Restart the server to re-apply.`);
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await pool.end();
  }
})();
