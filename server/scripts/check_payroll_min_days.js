const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function main() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'employee_management',
    waitForConnections: true,
    connectionLimit: 1,
  });
  const [rows] = await pool.execute(
    "SELECT setting_key, setting_value FROM admin_settings WHERE setting_key IN ('payroll_minimum_paid_days', 'payroll_working_days', 'payroll_rules_pending_status') ORDER BY setting_key"
  );
  for (const r of rows) {
    console.log(String(r.setting_key).padEnd(40), '=', r.setting_value);
  }
  await pool.end();
}
main().catch((err) => { console.error(err.message); process.exit(1); });
