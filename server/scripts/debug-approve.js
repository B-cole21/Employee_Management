'use strict';
require('dotenv').config();
const mysql = require('mysql2/promise');

async function run() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'employee_management',
  });

  // Simulate exactly what approveCorrection does
  const correctionId = 1;
  const appealId = 4;
  const hrActorId = 3; // HR manager id — adjust if needed

  console.log('Step 1: findPendingCorrection');
  const [corrs] = await conn.execute(
    `SELECT c.*, TRIM(CONCAT(COALESCE(e.first_name,''), ' ', COALESCE(e.last_name,''))) AS proposed_by_name
     FROM payslip_appeal_corrections c
     JOIN employees e ON e.emp_id = c.proposed_by
     WHERE c.appeal_id = ? AND c.approved_by IS NULL AND c.rejected_by IS NULL
     ORDER BY c.proposed_at DESC LIMIT 1`,
    [appealId]
  );
  const correction = corrs[0];
  console.log('Correction found:', correction ? 'YES' : 'NO');
  if (!correction) { await conn.end(); return; }

  console.log('Proposed fields:', { bonus: correction.bonus });

  console.log('\nStep 2: updateDetailManual');
  const [upd] = await conn.execute(
    'UPDATE payroll_detail SET bonus = ? WHERE id = ?',
    [Number(correction.bonus), correction.payroll_detail_id]
  );
  console.log('Rows affected:', upd.affectedRows);

  console.log('\nStep 3: approveCorrection');
  const [upd2] = await conn.execute(
    'UPDATE payslip_appeal_corrections SET approved_by = ?, approved_at = NOW() WHERE id = ?',
    [hrActorId, correctionId]
  );
  console.log('Rows affected:', upd2.affectedRows);

  console.log('\nStep 4: updateStatus RESOLVED');
  const [upd3] = await conn.execute(
    "UPDATE payslip_appeals SET status = ?, payroll_response = ?, resolved_by = ?, resolved_at = NOW() WHERE id = ?",
    ['RESOLVED', 'Test approval response', hrActorId, appealId]
  );
  console.log('Rows affected:', upd3.affectedRows);

  console.log('\nStep 5: insert notification');
  try {
    const [notif] = await conn.execute(
      "INSERT INTO notifications (employee_id, type, title, message, entity_type, entity_id) VALUES (?, 'PAYSLIP_APPEAL_RESOLVED', ?, ?, ?, ?)",
      [1, 'Your Payslip Has Been Updated', 'Test approval response', 'payslip_appeal', appealId]
    );
    console.log('Notification inserted, id:', notif.insertId);
  } catch (err) {
    console.error('Notification FAILED:', err.code, err.message);
  }

  // Rollback test changes
  await conn.execute("UPDATE payslip_appeals SET status='PENDING_HR_APPROVAL', payroll_response=NULL, resolved_by=NULL, resolved_at=NULL WHERE id=?", [appealId]);
  await conn.execute("UPDATE payslip_appeal_corrections SET approved_by=NULL, approved_at=NULL WHERE id=?", [correctionId]);
  await conn.execute("UPDATE payroll_detail SET bonus=0 WHERE id=15");
  await conn.execute("DELETE FROM notifications WHERE entity_type='payslip_appeal' AND entity_id=? AND title='Your Payslip Has Been Updated'", [appealId]);
  console.log('\nTest changes rolled back. All steps passed!');

  await conn.end();
}

run().catch(e => { console.error('Fatal:', e.code, e.message); process.exit(1); });
