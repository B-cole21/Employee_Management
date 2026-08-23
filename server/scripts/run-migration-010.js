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
    multipleStatements: false,
  });

  const steps = [
    {
      label: 'reset migration record',
      sql: "DELETE FROM schema_migrations WHERE name = '010_payslip_appeal_hr_approval'",
    },
    {
      label: 'extend payslip_appeals status enum',
      sql: "ALTER TABLE payslip_appeals MODIFY COLUMN status ENUM('OPEN','IN_PROGRESS','PENDING_HR_APPROVAL','RESOLVED','DISMISSED') NOT NULL DEFAULT 'OPEN'",
    },
    {
      label: 'create payslip_appeal_corrections table',
      sql: [
        'CREATE TABLE IF NOT EXISTS payslip_appeal_corrections (',
        '  id INT PRIMARY KEY AUTO_INCREMENT,',
        '  appeal_id INT NOT NULL,',
        '  payroll_detail_id INT NOT NULL,',
        '  proposed_by INT NOT NULL,',
        '  proposed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,',
        '  approved_by INT NULL,',
        '  approved_at DATETIME NULL,',
        '  rejected_by INT NULL,',
        '  rejected_at DATETIME NULL,',
        '  rejection_reason TEXT NULL,',
        '  base_salary DECIMAL(12,2) NULL,',
        '  paid_days DECIMAL(5,2) NULL,',
        '  present_days DECIMAL(5,2) NULL,',
        '  late_days DECIMAL(5,2) NULL,',
        '  half_days DECIMAL(5,2) NULL,',
        '  leave_approved_days DECIMAL(5,2) NULL,',
        '  absent_days DECIMAL(5,2) NULL,',
        '  gross DECIMAL(12,2) NULL,',
        '  pension_employee DECIMAL(12,2) NULL,',
        '  pension_employer DECIMAL(12,2) NULL,',
        '  taxable_income DECIMAL(12,2) NULL,',
        '  income_tax DECIMAL(12,2) NULL,',
        '  absence_deduction DECIMAL(12,2) NULL,',
        '  late_penalty DECIMAL(12,2) NULL,',
        '  early_penalty DECIMAL(12,2) NULL,',
        '  bonus DECIMAL(12,2) NULL,',
        '  deductions DECIMAL(12,2) NULL,',
        '  unpaid_leave_days DECIMAL(5,2) NULL,',
        '  unpaid_leave_deduction DECIMAL(12,2) NULL,',
        '  net_salary DECIMAL(12,2) NULL,',
        '  CONSTRAINT fk_pac_appeal FOREIGN KEY (appeal_id) REFERENCES payslip_appeals(id) ON DELETE CASCADE,',
        '  CONSTRAINT fk_pac_detail FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE CASCADE,',
        '  CONSTRAINT fk_pac_proposer FOREIGN KEY (proposed_by) REFERENCES employees(emp_id) ON DELETE CASCADE,',
        '  CONSTRAINT fk_pac_approver FOREIGN KEY (approved_by) REFERENCES employees(emp_id) ON DELETE SET NULL,',
        '  CONSTRAINT fk_pac_rejecter FOREIGN KEY (rejected_by) REFERENCES employees(emp_id) ON DELETE SET NULL,',
        '  INDEX idx_pac_appeal (appeal_id),',
        '  INDEX idx_pac_detail (payroll_detail_id)',
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
      ].join('\n'),
    },
    {
      label: 'extend notifications type enum',
      sql: [
        'ALTER TABLE notifications MODIFY COLUMN type ENUM(',
        "  'LEAVE_APPROVED','LEAVE_REJECTED','PAYROLL_FINALIZED','BONUS_ADDED',",
        "  'ACCOUNT_CREATED','PROFILE_SUBMITTED','LEAVE_SUBMITTED','ATTENDANCE_APPROVED',",
        "  'PAYSLIP_APPEAL','PAYSLIP_APPEAL_RESOLVED',",
        "  'PAYSLIP_CORRECTION_PENDING','PAYSLIP_CORRECTION_APPROVED','PAYSLIP_CORRECTION_REJECTED',",
        "  'BONUS_PENDING','BONUS_APPROVED','BONUS_REJECTED'",
        ') NOT NULL',
      ].join('\n'),
    },
    {
      label: 'mark migration applied',
      sql: "INSERT IGNORE INTO schema_migrations (name) VALUES ('010_payslip_appeal_hr_approval')",
    },
  ];

  for (const { label, sql } of steps) {
    try {
      await conn.execute(sql);
      console.log('OK :', label);
    } catch (err) {
      const skip = [
        'ER_DUP_FIELDNAME', 'ER_CANT_DROP_FIELD_OR_KEY',
        'ER_DUP_KEYNAME', 'ER_TABLE_EXISTS_ERROR',
      ];
      if (skip.includes(err.code)) {
        console.log('SKIP (already applied):', label);
      } else {
        console.error('FAIL:', label);
        console.error('     ', err.code, '-', err.message);
      }
    }
  }

  await conn.end();
  console.log('\nMigration 010 complete.');
}

run().catch((e) => {
  console.error('Fatal:', e.message);
  process.exit(1);
});
