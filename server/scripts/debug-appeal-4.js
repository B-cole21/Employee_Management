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

  const appealId = 4;

  console.log('\n=== Appeal ===');
  const [appeals] = await conn.execute('SELECT * FROM payslip_appeals WHERE id = ?', [appealId]);
  console.log(appeals[0] || 'NOT FOUND');

  console.log('\n=== Pending Correction ===');
  const [corrections] = await conn.execute(
    'SELECT * FROM payslip_appeal_corrections WHERE appeal_id = ? AND approved_by IS NULL AND rejected_by IS NULL ORDER BY proposed_at DESC LIMIT 1',
    [appealId]
  );
  console.log(corrections[0] || 'NOT FOUND');

  if (corrections[0]) {
    console.log('\n=== Payroll Detail ===');
    const [details] = await conn.execute(
      'SELECT id, status, employee_id, net_salary FROM payroll_detail WHERE id = ?',
      [corrections[0].payroll_detail_id]
    );
    console.log(details[0] || 'NOT FOUND');
  }

  console.log('\n=== Notifications table type column ===');
  const [cols] = await conn.execute(
    "SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'type'",
    [process.env.DB_NAME || 'employee_management']
  );
  console.log(cols[0]?.COLUMN_TYPE || 'NOT FOUND');

  await conn.end();
}

run().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
