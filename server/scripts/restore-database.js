#!/usr/bin/env node
'use strict';

/**
 * Restore MySQL from a .sql dump: node scripts/restore-database.js backups/file.sql
 */
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const dumpPath = process.argv[2];
if (!dumpPath) {
  console.error('Usage: node scripts/restore-database.js <path-to.sql>');
  process.exit(1);
}

const resolved = path.resolve(dumpPath);
if (!fs.existsSync(resolved)) {
  console.error('File not found:', resolved);
  process.exit(1);
}

const host = process.env.DB_HOST || 'localhost';
const port = process.env.DB_PORT || '3306';
const user = process.env.DB_USER || 'root';
const password = process.env.DB_PASSWORD || '';
const database = process.env.DB_NAME || 'employee_management';

const env = { ...process.env };
if (password) env.MYSQL_PWD = password;

const args = [`-h${host}`, `-P${port}`, `-u${user}`, database];

console.log(`Restoring ${resolved} → ${database}`);

const child = execFile('mysql', args, { env, maxBuffer: 50 * 1024 * 1024 }, (err, _stdout, stderr) => {
  if (err) {
    console.error('Restore failed. Ensure mysql client is on PATH.');
    console.error(err.message);
    if (stderr) console.error(stderr);
    process.exit(1);
  }
  console.log('Restore complete.');
});

fs.createReadStream(resolved).pipe(child.stdin);
