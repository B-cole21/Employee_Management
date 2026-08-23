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

  const yearMonth = '2026-05';

  // Attendance Monthly Approval
  const [workflow] = await pool.execute(
    "SELECT * FROM attendance_monthly_approval WHERE `year_month` = ? ORDER BY employee_id", [yearMonth]
  );
  console.log('=== Attendance Monthly Approval for', yearMonth, '===');
  if (workflow.length === 0) console.log('  (empty)');
  for (const w of workflow) {
    console.log(`  emp=#${w.employee_id} status=${w.status} approved_by=${w.approved_by} at=${w.approved_at}`);
  }

  // Payroll runs
  const [runs] = await pool.execute(
    "SELECT * FROM payroll_run WHERE `year_month` = ?", [yearMonth]
  );
  console.log('\n=== Payroll Runs for', yearMonth, '===');
  if (runs.length === 0) console.log('  (empty)');
  for (const r of runs) {
    console.log(`  id=${r.id} status=${r.status} admin_status=${r.admin_status} finalized=${r.finalized_at}`);
  }

  // Payroll details
  if (runs.length > 0) {
    for (const run of runs) {
      const [details] = await pool.execute(
        "SELECT pd.*, e.username FROM payroll_detail pd JOIN employees e ON e.emp_id = pd.employee_id WHERE pd.payroll_run_id = ?", [run.id]
      );
      console.log('\n=== Payroll Details (run #' + run.id + ') ===');
      if (details.length === 0) console.log('  (empty)');
      for (const d of details) {
        console.log(`  emp=#${d.employee_id} ${d.username}: base=${d.base_salary} paid=${d.paid_days} present=${d.present_days} late=${d.late_days} half=${d.half_days} absent=${d.absent_days} gross=${d.gross} net=${d.net_salary}`);
      }
    }
  } else {
    // Maybe check payroll_detail directly without run
    const [details] = await pool.execute(
      "SELECT * FROM payroll_detail WHERE payroll_run_id IS NULL"
    );
    console.log('\n=== Payroll Details (no run) ===');
    if (details.length === 0) console.log('  (empty)');
  }

  await pool.end();
}
main().catch((err) => { console.error(err.message); process.exit(1); });
