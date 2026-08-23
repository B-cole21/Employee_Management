'use strict';

const fs = require('fs');
const path = require('path');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

/** Legacy inline patches (kept for existing DBs created before numbered migrations). */
const LEGACY_PATCHES = [
  { name: 'employees.first_name', sql: 'ALTER TABLE employees ADD COLUMN first_name VARCHAR(50) NULL AFTER emp_id' },
  { name: 'employees.drop_employee_code', sql: 'ALTER TABLE employees DROP COLUMN employee_code' },
  { name: 'employees.last_name', sql: 'ALTER TABLE employees ADD COLUMN last_name VARCHAR(50) NULL AFTER first_name' },
  { name: 'employees.grandfather_name', sql: 'ALTER TABLE employees ADD COLUMN grandfather_name VARCHAR(50) NULL AFTER last_name' },
  { name: 'employees.gender', sql: "ALTER TABLE employees ADD COLUMN gender ENUM('male','female') NULL AFTER last_name" },
  { name: 'employees.drop_name', sql: 'ALTER TABLE employees DROP COLUMN name' },
  { name: 'employees.date_of_birth', sql: 'ALTER TABLE employees ADD COLUMN date_of_birth DATE NULL AFTER gender' },
  { name: 'employees.address', sql: 'ALTER TABLE employees ADD COLUMN address TEXT NULL AFTER phone' },
  {
    name: 'employees.position',
    sql: "ALTER TABLE employees ADD COLUMN position VARCHAR(100) NULL COMMENT 'Job title' AFTER phone",
  },
  { name: 'employees.drop_work_type', sql: 'ALTER TABLE employees DROP COLUMN work_type' },
  {
    name: 'employees.bank_name',
    sql: "ALTER TABLE employees ADD COLUMN bank_name VARCHAR(100) NULL COMMENT 'Salary payment bank' AFTER position",
  },
  {
    name: 'employees.account_number',
    sql: "ALTER TABLE employees ADD COLUMN account_number VARCHAR(50) NULL COMMENT 'Bank account' AFTER bank_name",
  },
  { name: 'employees.account_holder_name', sql: 'ALTER TABLE employees ADD COLUMN account_holder_name VARCHAR(100) NULL AFTER account_number' },
  { name: 'employees.attendance_required', sql: 'ALTER TABLE employees ADD COLUMN attendance_required BOOLEAN NOT NULL DEFAULT TRUE AFTER avatar_mime' },
  { name: 'employees.last_clock_in', sql: 'ALTER TABLE employees ADD COLUMN last_clock_in DATETIME NULL AFTER attendance_required' },
  { name: 'employees.last_clock_out', sql: 'ALTER TABLE employees ADD COLUMN last_clock_out DATETIME NULL AFTER last_clock_in' },
  {
    name: 'employees.status_suspended',
    sql: "ALTER TABLE employees MODIFY COLUMN status ENUM('active','inactive','on_leave','suspended','terminated') DEFAULT 'active'",
  },
  {
    name: 'employees.account_number_width',
    sql: 'ALTER TABLE employees MODIFY COLUMN account_number VARCHAR(50) NULL',
  },
  { name: 'employees.email_unique', sql: 'ALTER TABLE employees ADD UNIQUE KEY uniq_employees_email (email)' },
  {
    name: 'payroll_run.admin_status_rejected',
    sql: "ALTER TABLE payroll_run MODIFY COLUMN admin_status ENUM('pending','approved','rejected') NULL DEFAULT NULL",
  },
  {
    name: 'payroll_run.admin_rejected_by',
    sql: 'ALTER TABLE payroll_run ADD COLUMN admin_rejected_by INT NULL AFTER admin_approved_at',
  },
  {
    name: 'payroll_run.admin_rejected_at',
    sql: 'ALTER TABLE payroll_run ADD COLUMN admin_rejected_at DATETIME NULL AFTER admin_rejected_by',
  },
  {
    name: 'payroll_run.admin_rejection_reason',
    sql: 'ALTER TABLE payroll_run ADD COLUMN admin_rejection_reason TEXT NULL AFTER admin_rejected_at',
  },
  {
    name: 'payroll_detail.status_rejected',
    sql: "ALTER TABLE payroll_detail MODIFY COLUMN status ENUM('draft','finalized','rejected') NOT NULL DEFAULT 'draft'",
  },
  {
    name: 'payroll_detail.rejected_by',
    sql: 'ALTER TABLE payroll_detail ADD COLUMN rejected_by INT NULL AFTER finalized_at',
  },
  {
    name: 'payroll_detail.rejected_at',
    sql: 'ALTER TABLE payroll_detail ADD COLUMN rejected_at DATETIME NULL AFTER rejected_by',
  },
  {
    name: 'payroll_detail.rejection_reason',
    sql: 'ALTER TABLE payroll_detail ADD COLUMN rejection_reason TEXT NULL AFTER rejected_at',
  },
  {
    name: 'chat_participants.hidden_at',
    sql: `ALTER TABLE chat_participants ADD COLUMN hidden_at TIMESTAMP NULL DEFAULT NULL
          COMMENT 'Hidden from this user inbox only'`,
  },
  {
    name: 'chat_conversations.direct_peer_id',
    sql: `ALTER TABLE chat_conversations ADD COLUMN direct_peer_id INT NULL
          COMMENT 'Other party in a 1:1 thread'`,
  },
];

async function ensureMigrationsTable(pool) {
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function isMigrationApplied(pool, name) {
  const [rows] = await pool.execute('SELECT 1 FROM schema_migrations WHERE name = ? LIMIT 1', [name]);
  return rows.length > 0;
}

async function markMigrationApplied(pool, name) {
  await pool.execute('INSERT INTO schema_migrations (name) VALUES (?)', [name]);
}

async function runSqlPatch(pool, name, sql) {
  const key = `legacy:${name}`;
  if (await isMigrationApplied(pool, key)) return;

  try {
    await pool.execute(sql);
    await markMigrationApplied(pool, key);
    console.log(`Schema patch applied: ${name}`);
    return true;
  } catch (err) {
    if (err.code === 'ER_DUP_FIELDNAME' || err.code === 'ER_CANT_DROP_FIELD_OR_KEY') {
      await markMigrationApplied(pool, key);
      return false;
    }
    if (err.code === 'ER_DUP_KEYNAME') {
      await markMigrationApplied(pool, key);
      return false;
    }
    console.warn(`Schema patch skipped (${name}):`, err.code || err.message);
    return false;
  }
}

async function runLegacyPatches(pool) {
  for (const patch of LEGACY_PATCHES) {
    await runSqlPatch(pool, patch.name, patch.sql);
  }
}

async function runFileMigrations(pool) {
  if (!fs.existsSync(MIGRATIONS_DIR)) return;

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const name = file.replace(/\.sql$/, '');
    if (await isMigrationApplied(pool, name)) continue;

    const raw = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const sql = raw
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const statement of statements) {
      try {
        await pool.execute(statement);
      } catch (err) {
        const duplicateFk =
          err.code === 'ER_CANT_CREATE_TABLE'
          && (err.errno === 1005 || /duplicate key/i.test(String(err.sqlMessage || err.message || '')));
        if (
          err.code === 'ER_DUP_KEYNAME'
          || err.code === 'ER_DUP_FIELDNAME'
          || err.code === 'ER_CANT_DROP_FIELD_OR_KEY'
          || duplicateFk
        ) {
          continue;
        }
        console.warn(`Migration statement skipped (${name}):`, err.code || err.message);
        console.warn('  SQL:', statement.slice(0, 120));
        throw err;
      }
    }
    await markMigrationApplied(pool, name);
    console.log(`Migration applied: ${name}`);
  }
}

/** Rename leave_requaste → leave_requests on existing databases. */
async function migrateLeaveTableName(pool) {
  try {
    const [legacy] = await pool.execute(`SHOW TABLES LIKE 'leave_requaste'`);
    const [current] = await pool.execute(`SHOW TABLES LIKE 'leave_requests'`);
    if (legacy.length && !current.length) {
      await pool.execute('RENAME TABLE leave_requaste TO leave_requests');
      console.log('Migration applied: leave_requaste → leave_requests');
      await markMigrationApplied(pool, '002_rename_leave_requests');
    } else if (current.length && !(await isMigrationApplied(pool, '002_rename_leave_requests'))) {
      await markMigrationApplied(pool, '002_rename_leave_requests');
    }
  } catch (err) {
    if (err.code !== 'ER_DUP_ENTRY') {
      console.warn('Leave table rename skipped:', err.code || err.message);
    }
  }
}

/** Run legacy patches then numbered SQL migrations (additive only). */
async function runMigrations(pool) {
  await ensureMigrationsTable(pool);
  await runLegacyPatches(pool);
  await migrateLeaveTableName(pool);
  await runFileMigrations(pool);
}

module.exports = { runMigrations };
