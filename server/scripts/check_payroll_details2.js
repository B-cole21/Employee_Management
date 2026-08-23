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

  // Show table structures
  const tables = ['attendance_monthly_approval', 'payroll_run', 'payroll_detail'];
  for (const tbl of tables) {
    const [cols] = await pool.execute("SHOW COLUMNS FROM " + tbl);
    console.log(`\n=== ${tbl} columns ===`);
    for (const c of cols) console.log(`  ${c.Field} (${c.Type})`);
  }

  const yearMonth = '2026-05';

  // Attendance workflow (approved)
  const [workflow] = await pool.execute("SELECT * FROM attendance_monthly_approval WHERE `year_month` = ? ORDER BY employee_id, `year_month`", [yearMonth]);
  console.log('\n=== Attendance Monthly Approval ===');
  if (workflow.length === 0) console.log('  (empty)');
  for (const w of workflow) {
    console.log(`  #${w.employee_id} ${w.year_month}: status=${w.status} approved_by=${w.approved_at}`);
  }

  await pool.end();
}
main().catch((err) => { console.error(err.message); process.exit(1); });
