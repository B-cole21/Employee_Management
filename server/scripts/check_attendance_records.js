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

  // Check if payroll_minimum_paid_days exists
  const [settings] = await pool.execute(
    "SELECT setting_key, setting_value FROM admin_settings WHERE setting_key = 'payroll_minimum_paid_days'"
  );
  console.log('=== payroll_minimum_paid_days setting ===');
  if (settings.length === 0) console.log('NOT FOUND in admin_settings');
  else console.log(settings[0].setting_key, '=', settings[0].setting_value);

  // Get employees
  const [employees] = await pool.execute("SELECT emp_id, username, salary_policy FROM employees ORDER BY emp_id");
  console.log('\n=== Employees ===');
  for (const e of employees) {
    console.log(`  #${e.emp_id} ${e.username} [${e.salary_policy}]`);
  }

  // Check attendance records count for each employee for the current month
  const yearMonth = new Date().toISOString().slice(0, 7);
  console.log(`\n=== Attendance records for ${yearMonth} ===`);
  for (const e of employees) {
    const [rows] = await pool.execute(
      "SELECT COUNT(*) AS cnt FROM attendance WHERE employee_id = ? AND DATE_FORMAT(date, '%Y-%m') = ?",
      [e.emp_id, yearMonth]
    );
    const cnt = Number(rows[0].cnt);
    console.log(`  #${e.emp_id} ${e.username}: ${cnt} records`);
    if (cnt > 0) {
      const [detail] = await pool.execute(
        "SELECT date, status FROM attendance WHERE employee_id = ? AND DATE_FORMAT(date, '%Y-%m') = ? ORDER BY date",
        [e.emp_id, yearMonth]
      );
      for (const d of detail) {
        const dateStr = d.date instanceof Date ? d.date.toISOString().slice(0, 10) : String(d.date);
        console.log(`    ${dateStr}: ${d.status}`);
      }
    }
  }

  // Check all admin_settings starting with payroll
  const [allSettings] = await pool.execute(
    "SELECT setting_key, setting_value FROM admin_settings WHERE setting_key LIKE 'payroll%' ORDER BY setting_key"
  );
  console.log('\n=== All payroll settings ===');
  for (const r of allSettings) {
    console.log(`  ${String(r.setting_key).padEnd(45)} = ${r.setting_value}`);
  }

  await pool.end();
}
main().catch((err) => { console.error(err.message); process.exit(1); });
