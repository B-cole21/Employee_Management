-- =============================================================================
-- Employee Management System — full database schema
-- Database: employee_management
--
-- Re-running this file DROPS and recreates all tables (all data is erased).
-- No department/org tables. Job title is stored on employees.position (text).
--
-- Single source of truth for the database (tables, indexes, seed settings).
--
-- Usage:
--   mysql -u root -p < server/database/schema.sql
--
-- No default employee accounts (add users via the app or your own INSERT).
-- =============================================================================

CREATE DATABASE IF NOT EXISTS employee_management;
USE employee_management;

-- ============================================================
-- DROP TABLES (child → parent; legacy org tables last)
-- ============================================================
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS payroll_salary_export_lines;
DROP TABLE IF EXISTS payroll_salary_exports;
DROP TABLE IF EXISTS payslip_appeal_corrections;
DROP TABLE IF EXISTS maintenance_audit_log;
DROP TABLE IF EXISTS chat_messages;
DROP TABLE IF EXISTS chat_participants;
DROP TABLE IF EXISTS chat_conversations;
DROP TABLE IF EXISTS payslip_appeals;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS payroll_detail;
DROP TABLE IF EXISTS payroll_run;
DROP TABLE IF EXISTS bank_account_change_requests;
DROP TABLE IF EXISTS bonuses;
DROP TABLE IF EXISTS attendance_monthly_approval;
DROP TABLE IF EXISTS leave_document_audit;
DROP TABLE IF EXISTS leave_requests;
DROP TABLE IF EXISTS attendance;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS company_closed_days;
DROP TABLE IF EXISTS positions;
DROP TABLE IF EXISTS departments;
DROP TABLE IF EXISTS admin_settings;
DROP TABLE IF EXISTS schema_migrations;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- 1. admin_settings (no foreign keys)
-- ============================================================
CREATE TABLE admin_settings (
    id            INT PRIMARY KEY AUTO_INCREMENT,
    setting_key   VARCHAR(100) UNIQUE NOT NULL,
    setting_value TEXT,
    description   TEXT,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 2. employees
-- Maps your design to this app:
--   id              → emp_id
--   job_title       → position
--   employee_type   → salary_policy (FIXED_STAFF | ATTENDANCE_BASED)
--   salary          → base_salary
--   employment_status → status (+ workflow_status for onboarding)
--   roles           → ADMIN, HR_MANAGER, PAYROLL_OFFICER, EMPLOYEE (unchanged)
-- ============================================================
CREATE TABLE employees (
    emp_id              INT PRIMARY KEY AUTO_INCREMENT,

    -- Identity
    first_name          VARCHAR(50) NULL,
    last_name           VARCHAR(50) NULL,
    grandfather_name    VARCHAR(50) NULL,
    gender              ENUM('male','female') NULL,
    date_of_birth       DATE NULL,

    -- Contact
    email               VARCHAR(100) NULL UNIQUE,
    phone               VARCHAR(20) NULL,
    address             TEXT NULL,

    -- System access
    username            VARCHAR(50) UNIQUE NOT NULL,
    password            VARCHAR(255) NOT NULL,
    role                ENUM('ADMIN','HR_MANAGER','PAYROLL_OFFICER','EMPLOYEE') NOT NULL DEFAULT 'EMPLOYEE',

    -- Job info
    position            VARCHAR(100) NULL COMMENT 'Job title',
    salary_policy       ENUM('FIXED_STAFF','ATTENDANCE_BASED') NOT NULL DEFAULT 'ATTENDANCE_BASED',
    hire_date           DATE NULL,
    status              ENUM('active','inactive','on_leave','suspended','terminated') DEFAULT 'active',

    -- Salary
    base_salary         DECIMAL(10,2) NOT NULL DEFAULT 0.00,

    -- Banking
    bank_name           VARCHAR(100) NULL,
    account_number      VARCHAR(50) NULL,
    account_holder_name VARCHAR(100) NULL,

    -- Face recognition (avatar = enrolled photo; descriptor = optional cache)
    avatar              LONGBLOB NULL,
    avatar_mime         VARCHAR(64) NULL,

    -- Attendance control
    attendance_required BOOLEAN NOT NULL DEFAULT TRUE,
    last_clock_in       DATETIME NULL,
    last_clock_out      DATETIME NULL,

    -- Onboarding / account state (used by this app)
    is_active           BOOLEAN DEFAULT TRUE,
    workflow_status     ENUM('PENDING','ACTIVE','REJECTED') NOT NULL DEFAULT 'ACTIVE',
    profile_completed   BOOLEAN NOT NULL DEFAULT FALSE,
    rejection_reason    TEXT NULL,

    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 5. attendance → employees
-- ============================================================
CREATE TABLE attendance (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    employee_id INT NOT NULL,
    date        DATE NOT NULL,
    check_in    DATETIME,
    check_out   DATETIME,
    status      ENUM('present','absent','late','half_day','leave','leave_approved') DEFAULT 'present',
    notes       TEXT,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_attendance_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    UNIQUE KEY uniq_attendance_employee_date (employee_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 5b. company_closed_days (holidays / office-closed days)
-- ============================================================
CREATE TABLE company_closed_days (
  closed_date   DATE NOT NULL PRIMARY KEY,
  title         VARCHAR(200) NOT NULL DEFAULT '',
  notes         VARCHAR(500) NULL,
  created_by    INT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_closed_days_date (closed_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 6. leave_requests → employees
-- ============================================================
CREATE TABLE leave_requests (
    id                  INT PRIMARY KEY AUTO_INCREMENT,
    employee_id         INT NOT NULL,
    leave_type          ENUM('ANNUAL','SICK','PERSONAL','MATERNITY','PATERNITY','BEREAVEMENT','UNPAID','STUDY','OTHER','PERMANENT') NOT NULL,
    start_date          DATE NOT NULL,
    end_date            DATE NULL COMMENT 'NULL = permanent leave (no return date)',
    total_days          INT GENERATED ALWAYS AS (
        CASE WHEN end_date IS NULL THEN NULL ELSE (DATEDIFF(end_date, start_date) + 1) END
    ) STORED,
    reason              TEXT,
    attachment_path     VARCHAR(255) NULL,
    status              ENUM('pending','approved','rejected') DEFAULT 'pending',
    approved_by         INT NULL,
    approved_at         DATETIME NULL,
    rejection_reason    TEXT NULL,
    approval_signature  JSON NULL COMMENT 'HR approval metadata: hr_id, hr_name, timestamp, status',
    document_locked     BOOLEAN NOT NULL DEFAULT FALSE,
    approved_leave_type ENUM('PAID','UNPAID','SICK') NULL,
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_leave_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    CONSTRAINT fk_leave_approver FOREIGN KEY (approved_by) REFERENCES employees(emp_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 7. leave_document_audit → leave_requests
-- ============================================================
CREATE TABLE leave_document_audit (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    leave_id    INT NOT NULL,
    action      ENUM('uploaded','viewed','approved','rejected','downloaded') NOT NULL,
    actor_id    INT NOT NULL,
    actor_name  VARCHAR(100),
    actor_role  VARCHAR(50),
    ip_address  VARCHAR(45),
    notes       TEXT,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_leave FOREIGN KEY (leave_id) REFERENCES leave_requests(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 8. attendance_monthly_approval → employees
-- ============================================================
CREATE TABLE attendance_monthly_approval (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    employee_id INT NOT NULL,
    `year_month` CHAR(7) NOT NULL,
    approved_by INT NULL,
    approved_at DATETIME NULL,
    status      ENUM('pending','approved') DEFAULT 'pending',
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_emp_month (employee_id, `year_month`),
    CONSTRAINT fk_approval_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    CONSTRAINT fk_approval_approver FOREIGN KEY (approved_by) REFERENCES employees(emp_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 9. bonuses → employees
-- ============================================================
CREATE TABLE bonuses (
    id                INT PRIMARY KEY AUTO_INCREMENT,
    employee_id       INT NOT NULL,
    amount            DECIMAL(10,2) NOT NULL,
    bonus_type        ENUM('performance','annual','project','holiday','other') DEFAULT 'other',
    description       TEXT COMMENT 'Bonus reason / notes',
    bonus_date        DATE NOT NULL,
    bonus_status      ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
    rejection_reason  TEXT NULL,
    approved_by       INT NULL,
    approved_at       DATETIME NULL,
    rejected_by       INT NULL,
    rejected_at       DATETIME NULL,
    added_by          INT NULL COMMENT 'Payroll officer who created the request',
    created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_bonus_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    CONSTRAINT fk_bonus_added_by FOREIGN KEY (added_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    CONSTRAINT fk_bonus_approved_by FOREIGN KEY (approved_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    CONSTRAINT fk_bonus_rejected_by FOREIGN KEY (rejected_by) REFERENCES employees(emp_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 9b. bank_account_change_requests → employees (HR approval)
-- ============================================================
CREATE TABLE bank_account_change_requests (
    id INT PRIMARY KEY AUTO_INCREMENT,
    employee_id INT NOT NULL,
    current_bank_name VARCHAR(100) NULL,
    current_account_number VARCHAR(50) NULL,
    current_account_holder_name VARCHAR(100) NULL,
    requested_bank_name VARCHAR(100) NOT NULL,
    requested_account_number VARCHAR(50) NOT NULL,
    requested_account_holder_name VARCHAR(100) NOT NULL,
    note TEXT NULL,
    status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
    reviewed_by INT NULL,
    reviewed_at DATETIME NULL,
    rejection_reason TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_bacr_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    CONSTRAINT fk_bacr_reviewer FOREIGN KEY (reviewed_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    INDEX idx_bacr_status_created (status, created_at),
    INDEX idx_bacr_employee_status (employee_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 10. payroll_run → employees
-- ============================================================
CREATE TABLE payroll_run (
    id           INT PRIMARY KEY AUTO_INCREMENT,
    `year_month` CHAR(7) NOT NULL UNIQUE,
    status       ENUM('draft','finalized') DEFAULT 'draft',
    admin_status ENUM('pending','approved','rejected') NULL DEFAULT NULL COMMENT 'Admin approval of calculated payroll',
    admin_approved_by INT NULL,
    admin_approved_at DATETIME NULL,
    admin_rejected_by INT NULL,
    admin_rejected_at DATETIME NULL,
    admin_rejection_reason TEXT NULL,
    finalized_by INT NULL,
    finalized_at DATETIME NULL,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pr_finalized_by FOREIGN KEY (finalized_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    CONSTRAINT fk_pr_admin_approved_by FOREIGN KEY (admin_approved_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    CONSTRAINT fk_pr_admin_rejected_by FOREIGN KEY (admin_rejected_by) REFERENCES employees(emp_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 11. payroll_detail → payroll_run, employees
-- ============================================================
CREATE TABLE payroll_detail (
    id                      INT PRIMARY KEY AUTO_INCREMENT,
    payroll_run_id          INT NOT NULL,
    employee_id             INT NOT NULL,
    salary_policy           ENUM('FIXED_STAFF','ATTENDANCE_BASED') NOT NULL,
    base_salary             DECIMAL(10,2) DEFAULT 0,
    paid_days               DECIMAL(5,2)  DEFAULT 0,
    present_days            DECIMAL(5,2)  DEFAULT 0,
    late_days               DECIMAL(5,2)  DEFAULT 0,
    half_days               DECIMAL(5,2)  DEFAULT 0,
    leave_approved_days     DECIMAL(5,2)  DEFAULT 0,
    absent_days             DECIMAL(5,2)  DEFAULT 0,
    gross                   DECIMAL(10,2) DEFAULT 0,
    pension_employee        DECIMAL(10,2) DEFAULT 0,
    pension_employer        DECIMAL(10,2) DEFAULT 0,
    taxable_income          DECIMAL(10,2) DEFAULT 0,
    income_tax              DECIMAL(10,2) DEFAULT 0,
    absence_deduction       DECIMAL(10,2) DEFAULT 0,
    late_penalty            DECIMAL(10,2) DEFAULT 0,
    early_penalty           DECIMAL(10,2) DEFAULT 0,
    overtime                DECIMAL(10,2) DEFAULT 0,
    bonus                   DECIMAL(10,2) DEFAULT 0,
    deductions              DECIMAL(10,2) DEFAULT 0,
    unpaid_leave_days       DECIMAL(5,2)  DEFAULT 0,
    unpaid_leave_deduction  DECIMAL(10,2) DEFAULT 0,
    net_salary              DECIMAL(10,2) DEFAULT 0,
    status                  ENUM('draft','finalized','rejected') NOT NULL DEFAULT 'draft',
    finalized_by            INT NULL,
    finalized_at            DATETIME NULL,
    rejected_by             INT NULL,
    rejected_at             DATETIME NULL,
    rejection_reason        TEXT NULL,
    created_at              TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pd_run      FOREIGN KEY (payroll_run_id) REFERENCES payroll_run(id) ON DELETE RESTRICT,
    CONSTRAINT fk_pd_employee FOREIGN KEY (employee_id)    REFERENCES employees(emp_id) ON DELETE RESTRICT,
    CONSTRAINT fk_pd_finalized_by FOREIGN KEY (finalized_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    CONSTRAINT fk_pd_rejected_by FOREIGN KEY (rejected_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    UNIQUE KEY uniq_run_employee (payroll_run_id, employee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 11b. payslip_appeals → payroll_detail, employees
-- ============================================================
CREATE TABLE payslip_appeals (
    id                  INT PRIMARY KEY AUTO_INCREMENT,
    payroll_detail_id   INT NOT NULL,
    employee_id         INT NOT NULL,
    `year_month`        CHAR(7) NOT NULL,
    reason              TEXT NOT NULL,
    status              ENUM('OPEN','IN_PROGRESS','PENDING_HR_APPROVAL','RESOLVED','DISMISSED') NOT NULL DEFAULT 'OPEN',
    payroll_response    TEXT NULL,
    resolved_by         INT NULL,
    resolved_at         DATETIME NULL,
    created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_pa_detail FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE RESTRICT,
    CONSTRAINT fk_pa_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    CONSTRAINT fk_pa_resolved FOREIGN KEY (resolved_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    INDEX idx_pa_status (status),
    INDEX idx_pa_employee (employee_id),
    INDEX idx_pa_year_month (`year_month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 11c. payslip_appeal_corrections (HR approval of payroll fixes)
-- ============================================================
CREATE TABLE payslip_appeal_corrections (
    id                   INT PRIMARY KEY AUTO_INCREMENT,
    appeal_id            INT NOT NULL,
    payroll_detail_id    INT NOT NULL,
    proposed_by          INT NOT NULL,
    proposed_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    approved_by          INT NULL,
    approved_at          DATETIME NULL,
    rejected_by          INT NULL,
    rejected_at          DATETIME NULL,
    rejection_reason     TEXT NULL,
    base_salary          DECIMAL(12,2) NULL,
    paid_days            DECIMAL(5,2) NULL,
    present_days         DECIMAL(5,2) NULL,
    late_days            DECIMAL(5,2) NULL,
    half_days            DECIMAL(5,2) NULL,
    leave_approved_days  DECIMAL(5,2) NULL,
    absent_days          DECIMAL(5,2) NULL,
    gross                DECIMAL(12,2) NULL,
    pension_employee     DECIMAL(12,2) NULL,
    pension_employer     DECIMAL(12,2) NULL,
    taxable_income       DECIMAL(12,2) NULL,
    income_tax           DECIMAL(12,2) NULL,
    absence_deduction    DECIMAL(12,2) NULL,
    late_penalty         DECIMAL(12,2) NULL,
    early_penalty        DECIMAL(12,2) NULL,
    overtime             DECIMAL(12,2) NULL,
    bonus                DECIMAL(12,2) NULL,
    deductions           DECIMAL(12,2) NULL,
    unpaid_leave_days    DECIMAL(5,2) NULL,
    unpaid_leave_deduction DECIMAL(12,2) NULL,
    net_salary           DECIMAL(12,2) NULL,
    CONSTRAINT fk_pac_appeal FOREIGN KEY (appeal_id) REFERENCES payslip_appeals(id) ON DELETE RESTRICT,
    CONSTRAINT fk_pac_detail FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE RESTRICT,
    CONSTRAINT fk_pac_proposer FOREIGN KEY (proposed_by) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    CONSTRAINT fk_pac_approver FOREIGN KEY (approved_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    CONSTRAINT fk_pac_rejecter FOREIGN KEY (rejected_by) REFERENCES employees(emp_id) ON DELETE SET NULL,
    INDEX idx_pac_appeal (appeal_id),
    INDEX idx_pac_detail (payroll_detail_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 11d. payroll salary export tracking
-- ============================================================
CREATE TABLE payroll_salary_exports (
    id              INT PRIMARY KEY AUTO_INCREMENT,
    `year_month`    CHAR(7) NOT NULL,
    export_type     ENUM('custom','monthly','archive') NOT NULL,
    exported_by     INT NOT NULL,
    employee_count  INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pse_exporter FOREIGN KEY (exported_by) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    INDEX idx_pse_month (`year_month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE payroll_salary_export_lines (
    id                INT PRIMARY KEY AUTO_INCREMENT,
    export_id         INT NOT NULL,
    `year_month`      CHAR(7) NOT NULL,
    employee_id       INT NOT NULL,
    payroll_detail_id INT NOT NULL,
    created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_psel_export FOREIGN KEY (export_id) REFERENCES payroll_salary_exports(id) ON DELETE CASCADE,
    CONSTRAINT fk_psel_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT,
    CONSTRAINT fk_psel_detail FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE RESTRICT,
    UNIQUE KEY uq_psel_employee_month (employee_id, `year_month`),
    INDEX idx_psel_month (`year_month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 12. notifications → employees
-- ============================================================
CREATE TABLE notifications (
    id           INT PRIMARY KEY AUTO_INCREMENT,
    recipient_id INT NOT NULL,
    type         ENUM('LEAVE_APPROVED','LEAVE_REJECTED','PAYROLL_FINALIZED','BONUS_ADDED',
                      'ACCOUNT_CREATED','PROFILE_SUBMITTED','LEAVE_SUBMITTED','ATTENDANCE_APPROVED',
                      'PAYSLIP_APPEAL','PAYSLIP_APPEAL_RESOLVED',
                      'PAYSLIP_CORRECTION_PENDING','PAYSLIP_CORRECTION_APPROVED','PAYSLIP_CORRECTION_REJECTED',
                      'BONUS_PENDING','BONUS_APPROVED','BONUS_REJECTED') NOT NULL,
    title        VARCHAR(255) NOT NULL,
    message      TEXT NOT NULL,
    is_read      BOOLEAN NOT NULL DEFAULT FALSE,
    ref_type     VARCHAR(50)  NULL,
    ref_id       INT          NULL,
    created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notif_recipient
        FOREIGN KEY (recipient_id) REFERENCES employees(emp_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 13. chat_conversations (direct messaging)
-- ============================================================
CREATE TABLE chat_conversations (
    id              INT PRIMARY KEY AUTO_INCREMENT,
    type            ENUM('direct') NOT NULL DEFAULT 'direct',
    direct_peer_id  INT NULL COMMENT 'Other party in a 1:1 thread',
    title           VARCHAR(200) NULL,
    created_by      INT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_chat_conv_creator FOREIGN KEY (created_by) REFERENCES employees(emp_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 14. chat_participants → conversations, employees
-- ============================================================
CREATE TABLE chat_participants (
    conversation_id       INT NOT NULL,
    employee_id           INT NOT NULL,
    joined_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_read_message_id  INT NULL,
    last_read_at          TIMESTAMP NULL,
    hidden_at             TIMESTAMP NULL DEFAULT NULL COMMENT 'Hidden from this user inbox only',
    PRIMARY KEY (conversation_id, employee_id),
    CONSTRAINT fk_chat_part_conv FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE RESTRICT,
    CONSTRAINT fk_chat_part_emp FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 15. chat_messages → conversations, employees
-- ============================================================
-- Leave carryover: unused days from previous year
CREATE TABLE leave_carryover (
    id            INT PRIMARY KEY AUTO_INCREMENT,
    employee_id   INT NOT NULL,
    from_year     INT NOT NULL COMMENT 'The year from which days are carried over (e.g. 2025 for 2025→2026)',
    paid_days     DECIMAL(5,1) NOT NULL DEFAULT 0 COMMENT 'Unused PAID days carried forward',
    sick_days     DECIMAL(5,1) NOT NULL DEFAULT 0 COMMENT 'Unused SICK days carried forward',
    notes         TEXT,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_employee_year (employee_id, from_year),
    CONSTRAINT fk_carryover_employee FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE chat_messages (
    id                INT PRIMARY KEY AUTO_INCREMENT,
    conversation_id   INT NOT NULL,
    sender_id         INT NOT NULL,
    body              TEXT NULL,
    attachment_path   VARCHAR(500) NULL,
    attachment_name   VARCHAR(255) NULL,
    attachment_mime   VARCHAR(128) NULL,
    created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_chat_msg_conv FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE RESTRICT,
    CONSTRAINT fk_chat_msg_sender FOREIGN KEY (sender_id) REFERENCES employees(emp_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- 16. maintenance_audit_log (standalone audit trail)
-- ============================================================
CREATE TABLE maintenance_audit_log (
    id                    INT AUTO_INCREMENT PRIMARY KEY,
    action                VARCHAR(64) NOT NULL,
    previous_enabled      TINYINT(1) NULL,
    new_enabled           TINYINT(1) NULL,
    previous_mode         VARCHAR(32) NULL,
    new_mode              VARCHAR(32) NULL,
    message_snapshot      TEXT NULL,
    performed_by          INT NULL,
    performed_by_username VARCHAR(128) NULL,
    performed_by_role     VARCHAR(64) NULL,
    ip_address            VARCHAR(64) NULL,
    user_agent            VARCHAR(512) NULL,
    created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_maintenance_audit_created (created_at DESC),
    INDEX idx_maintenance_audit_user (performed_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- INDEXES (by table order)
-- ============================================================
CREATE INDEX idx_employees_username      ON employees(username);
CREATE INDEX idx_employees_role          ON employees(role);
CREATE INDEX idx_employees_workflow      ON employees(workflow_status, profile_completed);
CREATE INDEX idx_audit_leave             ON leave_document_audit(leave_id);
CREATE INDEX idx_audit_actor             ON leave_document_audit(actor_id);
CREATE INDEX idx_bonus_employee          ON bonuses(employee_id);
CREATE INDEX idx_bonus_date              ON bonuses(bonus_date);
CREATE INDEX idx_bonus_status            ON bonuses(bonus_status);
CREATE INDEX idx_notif_recipient_read    ON notifications(recipient_id, is_read);
CREATE INDEX idx_notif_recipient_created ON notifications(recipient_id, created_at);
CREATE INDEX idx_chat_conv_updated       ON chat_conversations(updated_at DESC);
CREATE INDEX idx_chat_conv_direct_peer   ON chat_conversations(direct_peer_id);
CREATE INDEX idx_chat_part_employee      ON chat_participants(employee_id);
CREATE INDEX idx_chat_msg_conv_created   ON chat_messages(conversation_id, created_at DESC);
CREATE INDEX idx_chat_msg_sender         ON chat_messages(sender_id);
CREATE INDEX idx_attendance_date         ON attendance(date);
CREATE INDEX idx_attendance_employee_date ON attendance(employee_id, date);
CREATE INDEX idx_leave_status_created    ON leave_requests(status, created_at);
CREATE INDEX idx_leave_employee_created  ON leave_requests(employee_id, created_at);
CREATE INDEX idx_employees_status_active ON employees(status, is_active);
CREATE INDEX idx_payroll_run_year_month  ON payroll_run(`year_month`);
CREATE INDEX idx_pd_run_status           ON payroll_detail(payroll_run_id, status);
CREATE INDEX idx_pd_employee_id          ON payroll_detail(employee_id);
CREATE INDEX idx_pr_admin_status         ON payroll_run(admin_status, status);

-- ============================================================
-- schema_migrations (applied SQL migrations log)
-- ============================================================
CREATE TABLE schema_migrations (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    name        VARCHAR(255) NOT NULL UNIQUE,
    applied_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- SEED DATA (dependency order)
-- ============================================================

-- 1. admin_settings
INSERT INTO admin_settings (setting_key, setting_value, description) VALUES
('clock_in_start',              '08:00', 'Start time for clock in (24-hour format)'),
('clock_in_end',                '10:00', 'End time for clock in (24-hour format)'),
('clock_out_start',             '17:00', 'Start time for clock out (24-hour format)'),
('clock_out_end',               '19:00', 'End time for clock out (24-hour format)'),
('enable_time_restrictions',    'true',  'Enable/disable time restrictions for clock in/out'),
('late_threshold',              '09:00', 'Time after which clock in is considered late'),
('early_leave_threshold',       '17:00', 'Time before which clock out is considered early leave'),
('face_verification_threshold', '0.55',  'Euclidean distance threshold for face verification (lower = stricter, default 0.55)'),
('leave_entitlement_paid',      '14',         'Annual PAID leave entitlement in days'),
('leave_entitlement_sick',      '10',         'Annual SICK leave entitlement in days'),
('leave_entitlement_unpaid',    'unlimited',  'Annual UNPAID leave entitlement (unlimited = no cap)'),
('leave_carryover_max_paid',    '14',         'Max PAID leave days that carry over from previous year'),
('leave_carryover_max_sick',    '10',         'Max SICK leave days that carry over from previous year'),
('maintenance_enabled',           'false', 'When true, non–super-admin access is restricted'),
('maintenance_mode',              'off',   'off | full_shutdown | read_only'),
('maintenance_message',           'The system is temporarily unavailable for scheduled maintenance. We will be back shortly.', 'Message shown to users'),
('maintenance_estimated_return',  '',      'Estimated return date/time for maintenance page'),
('maintenance_support_contact',   'IT Support', 'Support team or phone on maintenance page'),
('maintenance_support_email',     'support@company.com', 'Support email on maintenance page'),
('payroll_working_days', '30', 'Standard working days per month for salary proration'),
('payroll_hours_per_day', '8', 'Standard working hours per day for overtime'),
('payroll_pension_employee_rate', '0.07', 'Employee pension contribution rate (decimal)'),
('payroll_pension_employer_rate', '0.11', 'Employer pension contribution rate (decimal)'),
('payroll_late_penalty_rate', '0.25', 'Late penalty as fraction of daily rate per late day'),
('payroll_half_day_penalty_rate', '0.50', 'Half-day / early-leave penalty as fraction of daily rate'),
('payroll_overtime_regular_multiplier', '1.5', 'Overtime pay multiplier (regular days)'),
('payroll_overtime_holiday_multiplier', '2.0', 'Overtime pay multiplier (holidays)'),
('payroll_tax_brackets', '[{"from":0,"rate":0,"base":0},{"from":600,"rate":0.10,"base":0},{"from":1650,"rate":0.15,"base":105},{"from":3200,"rate":0.20,"base":337.5},{"from":5250,"rate":0.25,"base":747.5},{"from":7800,"rate":0.30,"base":1385},{"from":10900,"rate":0.35,"base":2315}]', 'Ethiopian PAYE tax brackets JSON: from, rate, base'),
('payroll_rules_pending_json', '', 'Pending payroll rules JSON awaiting admin approval'),
('payroll_rules_pending_status', '', 'pending when officer submitted rule changes'),
('payroll_rules_submitted_by', '', 'Employee id of payroll officer who submitted rules'),
('payroll_rules_submitted_at', '', 'When payroll rules were submitted for approval');
