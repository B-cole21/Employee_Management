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

  // All employees
  const [employees] = await pool.execute("SELECT emp_id, username, salary_policy FROM employees ORDER BY emp_id");
  console.log('=== All Employees ===');
  for (const e of employees) {
    console.log(`  #${e.emp_id} ${e.username || '(no name)'} [${e.salary_policy}]`);
  }

  // Attendance workflow (approved)
  const [workflow] = await pool.execute("SELECT * FROM attendance_monthly_approval ORDER BY employee_id, `year_month`");
  console.log('\n=== Attendance Monthly Approval ===');
  if (workflow.length === 0) console.log('  (empty)');
  for (const w of workflow) {
    console.log(`  #${w.employee_id} ${w.year_month}: status=${w.status} approved_by=${w.approved_by} approved_at=${w.approved_at}`);
  }

  // Payroll run + details for current month
  const yearMonth = '2026-05';
  console.log(`\n=== Payroll Run for ${yearMonth} ===`);
  const [runs] = await pool.execute("SELECT * FROM payroll_run WHERE `year_month` = ?", [yearMonth]);
  for (const run of runs) {
    console.log(`  run_id=${run.id} status=${run.status} finalized=${run.finalized_at}`);
  }

  console.log(`\n=== Payroll Details for ${yearMonth} ===`);
  const [details] = await pool.execute("SELECT employee_id, base_salary, paid_days, present_days, late_days, half_days, absent_days, gross, net_salary, status FROM payroll_detail WHERE `year_month` = ?", [yearMonth]);
  if (details.length === 0) console.log('  (empty)');
  for (const d of details) {
    console.log(`  emp=${d.employee_id} base=${d.base_salary} paid_days=${d.paid_days} present=${d.present_days} late=${d.late_days} half=${d.half_days} absent=${d.absent_days} gross=${d.gross} net=${d.net_salary} status=${d.status}`);
  }

  // Attendance records for current month
  console.log(`\n=== All Attendance Records for ${yearMonth} ===`);
  const [attRows] = await pool.execute(
    "SELECT a.id, a.employee_id, a.date, a.check_in, a.check_out, a.status, e.username FROM attendance a JOIN employees e ON e.emp_id = a.employee_id WHERE DATE_FORMAT(a.date, '%Y-%m') = ? ORDER BY a.employee_id, a.date",
    [yearMonth]
  );
  if (attRows.length === 0) console.log('  (empty)');
  for (const r of attRows) {
    const dateStr = r.date instanceof Date ? r.date.toISOString().slice(0, 10) : String(r.date);
    console.log(`  #${r.employee_id} ${r.username} ${dateStr}: in=${r.check_in} out=${r.check_out} status=${r.status}`);
  }

  await pool.end();
}
main().catch((err) => { console.error(err.message); process.exit(1); });
