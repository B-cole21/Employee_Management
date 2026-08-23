'use strict';
require('dotenv').config();
const mysql = require('mysql2/promise');

mysql.createConnection({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
}).then(async (c) => {
  await c.execute(
    "UPDATE payslip_appeals SET status='PENDING_HR_APPROVAL', payroll_response=NULL, resolved_by=NULL, resolved_at=NULL WHERE id=4"
  );
  await c.execute(
    'UPDATE payslip_appeal_corrections SET approved_by=NULL, approved_at=NULL WHERE id=1'
  );
  await c.execute('UPDATE payroll_detail SET bonus=0 WHERE id=15');
  console.log('Appeal 4 reset to PENDING_HR_APPROVAL');
  await c.end();
}).catch((e) => { console.error(e.message); process.exit(1); });
