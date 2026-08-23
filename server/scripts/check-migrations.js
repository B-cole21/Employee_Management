#!/usr/bin/env node
'use strict';
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { createPool } = require('../modules/db/pool');

(async () => {
  const pool = createPool();
  try {
    const [m] = await pool.execute('SELECT name, applied_at FROM schema_migrations ORDER BY name');
    console.log('Applied migrations:', m.length ? m : '(none)');
    m.forEach((r) => console.log(' -', r.name, r.applied_at));

    const [idx] = await pool.execute(
      "SHOW INDEX FROM payroll_run WHERE Key_name = 'idx_payroll_run_year_month'"
    );
    console.log('idx_payroll_run_year_month exists:', idx.length > 0);
  } finally {
    await pool.end();
  }
})();
