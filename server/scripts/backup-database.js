#!/usr/bin/env node
'use strict';

/**
 * Backup MySQL database to server/backups/ (gitignored).
 * Requires mysqldump on PATH. See docs/DATA_OPERATIONS.md.
 */
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const host = process.env.DB_HOST || 'localhost';
const port = process.env.DB_PORT || '3306';
const user = process.env.DB_USER || 'root';
const password = process.env.DB_PASSWORD || '';
const database = process.env.DB_NAME || 'employee_management';

const outDir = path.join(__dirname, '../backups');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outFile = path.join(outDir, `${database}_${stamp}.sql`);

fs.mkdirSync(outDir, { recursive: true });

const args = [
  `-h${host}`,
  `-P${port}`,
  `-u${user}`,
  `--single-transaction`,
  '--routines',
  '--triggers',
  database,
];

const env = { ...process.env };
if (password) env.MYSQL_PWD = password;

console.log(`Backing up ${database} → ${outFile}`);

execFile('mysqldump', args, { env, maxBuffer: 50 * 1024 * 1024 }, (err, stdout, stderr) => {
  if (err) {
    console.error('Backup failed. Ensure mysqldump is installed and .env DB_* values are correct.');
    console.error(err.message);
    if (stderr) console.error(stderr);
    process.exit(1);
  }
  fs.writeFileSync(outFile, stdout, 'utf8');
  console.log('Backup complete:', outFile);
});
