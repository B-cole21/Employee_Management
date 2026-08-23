'use strict';
require('dotenv').config();
const mysql = require('mysql2/promise');
mysql.createConnection({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
}).then(async (c) => {
  const [r] = await c.execute("SELECT emp_id, first_name, last_name, role FROM employees WHERE role IN ('HR_MANAGER','ADMIN','PAYROLL_OFFICER')");
  console.log('Staff accounts:', r);
  await c.end();
}).catch(e => { console.error(e.message); process.exit(1); });
