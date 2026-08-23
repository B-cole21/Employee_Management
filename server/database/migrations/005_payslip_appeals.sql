-- Payslip appeals: employees report issues; payroll officers review and correct payroll_detail.
-- Note: `year_month` is a reserved word in MariaDB — always backtick it.

CREATE TABLE IF NOT EXISTS payslip_appeals (
  id                  INT PRIMARY KEY AUTO_INCREMENT,
  payroll_detail_id   INT NOT NULL,
  employee_id         INT NOT NULL,
  `year_month`        CHAR(7) NOT NULL,
  reason              TEXT NOT NULL,
  status              ENUM('OPEN','IN_PROGRESS','RESOLVED','DISMISSED') NOT NULL DEFAULT 'OPEN',
  payroll_response    TEXT NULL,
  resolved_by         INT NULL,
  resolved_at         DATETIME NULL,
  created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pa_detail FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_resolved FOREIGN KEY (resolved_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
  INDEX idx_pa_status (status),
  INDEX idx_pa_employee (employee_id),
  INDEX idx_pa_year_month (`year_month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE notifications
  MODIFY COLUMN type ENUM(
    'LEAVE_APPROVED','LEAVE_REJECTED','PAYROLL_FINALIZED','BONUS_ADDED',
    'ACCOUNT_CREATED','PROFILE_SUBMITTED','LEAVE_SUBMITTED','ATTENDANCE_APPROVED',
    'PAYSLIP_APPEAL','PAYSLIP_APPEAL_RESOLVED'
  ) NOT NULL;
