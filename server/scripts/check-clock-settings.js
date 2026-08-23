'use strict';

require('dotenv').config();
const { createApp } = require('../app/createApp');
const { getSettings, publicClockSettings } = require('../modules/services/attendanceHelpers');

(async () => {
  const { pool } = createApp();
  const [rows] = await pool.execute(
    `SELECT setting_key, setting_value, updated_at FROM admin_settings
     WHERE setting_key LIKE 'clock%' OR setting_key = 'enable_time_restrictions'
     ORDER BY setting_key`
  );
  console.log('DB rows:', rows);
  const s = await getSettings(pool);
  console.log('publicClockSettings:', publicClockSettings(s));
  await pool.end();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
