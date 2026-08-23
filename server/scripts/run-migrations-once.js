'use strict';

require('dotenv').config();
const { createApp } = require('../app/createApp');
const { runMigrations } = require('../database/migrate');

(async () => {
  const { pool } = createApp();
  await runMigrations(pool);
  const [tables] = await pool.execute(
    "SHOW TABLES LIKE 'company_closed_days'"
  );
  console.log('company_closed_days exists:', tables.length > 0);
  await pool.end();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
