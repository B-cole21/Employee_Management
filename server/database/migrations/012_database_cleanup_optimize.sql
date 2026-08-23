-- Remove unused objects and add indexes for common payroll/export queries.
-- Safe on existing DBs: duplicate index/column errors are ignored by migrate.js.

DROP TABLE IF EXISTS company_closed_days;

ALTER TABLE employees DROP COLUMN face_descriptor;

ALTER TABLE payslip_appeals
  MODIFY COLUMN status ENUM('OPEN','IN_PROGRESS','PENDING_HR_APPROVAL','RESOLVED','DISMISSED') NOT NULL DEFAULT 'OPEN';

ALTER TABLE payroll_salary_exports
  MODIFY COLUMN export_type ENUM('custom','monthly','archive') NOT NULL;

ALTER TABLE notifications
  MODIFY COLUMN type ENUM(
    'LEAVE_APPROVED','LEAVE_REJECTED','PAYROLL_FINALIZED','BONUS_ADDED',
    'ACCOUNT_CREATED','PROFILE_SUBMITTED','LEAVE_SUBMITTED','ATTENDANCE_APPROVED',
    'PAYSLIP_APPEAL','PAYSLIP_APPEAL_RESOLVED',
    'PAYSLIP_CORRECTION_PENDING','PAYSLIP_CORRECTION_APPROVED','PAYSLIP_CORRECTION_REJECTED',
    'BONUS_PENDING','BONUS_APPROVED','BONUS_REJECTED'
  ) NOT NULL;

CREATE INDEX idx_pd_run_status ON payroll_detail(payroll_run_id, status);
CREATE INDEX idx_pd_employee_id ON payroll_detail(employee_id);
CREATE INDEX idx_pr_admin_status ON payroll_run(admin_status, status);
CREATE INDEX idx_psel_month ON payroll_salary_export_lines(`year_month`);
