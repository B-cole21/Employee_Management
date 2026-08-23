-- =============================================================================
-- Fix CRITICAL weakness: change ON DELETE CASCADE to RESTRICT on all foreign
-- keys referencing employees(emp_id), payroll_run(id), and payroll_detail(id).
--
-- This prevents permanent data loss if an employee, payroll run, or payroll
-- detail record is accidentally deleted — the DB will reject the DELETE if
-- child records exist.
-- =============================================================================

-- ── attendance → employees ───────────────────────────────────────────────────
ALTER TABLE attendance DROP FOREIGN KEY fk_attendance_employee;
ALTER TABLE attendance ADD CONSTRAINT fk_attendance_employee
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── leave_requests → employees ──────────────────────────────────────────────
ALTER TABLE leave_requests DROP FOREIGN KEY fk_leave_employee;
ALTER TABLE leave_requests ADD CONSTRAINT fk_leave_employee
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── leave_document_audit → leave_requests ───────────────────────────────────
ALTER TABLE leave_document_audit DROP FOREIGN KEY fk_audit_leave;
ALTER TABLE leave_document_audit ADD CONSTRAINT fk_audit_leave
  FOREIGN KEY (leave_id) REFERENCES leave_requests(id) ON DELETE RESTRICT;

-- ── attendance_monthly_approval → employees ─────────────────────────────────
ALTER TABLE attendance_monthly_approval DROP FOREIGN KEY fk_approval_employee;
ALTER TABLE attendance_monthly_approval ADD CONSTRAINT fk_approval_employee
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── bonuses → employees ─────────────────────────────────────────────────────
ALTER TABLE bonuses DROP FOREIGN KEY fk_bonus_employee;
ALTER TABLE bonuses ADD CONSTRAINT fk_bonus_employee
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── bank_account_change_requests → employees ────────────────────────────────
ALTER TABLE bank_account_change_requests DROP FOREIGN KEY fk_bacr_employee;
ALTER TABLE bank_account_change_requests ADD CONSTRAINT fk_bacr_employee
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── payroll_detail → payroll_run, employees ─────────────────────────────────
ALTER TABLE payroll_detail DROP FOREIGN KEY fk_pd_run;
ALTER TABLE payroll_detail ADD CONSTRAINT fk_pd_run
  FOREIGN KEY (payroll_run_id) REFERENCES payroll_run(id) ON DELETE RESTRICT;

ALTER TABLE payroll_detail DROP FOREIGN KEY fk_pd_employee;
ALTER TABLE payroll_detail ADD CONSTRAINT fk_pd_employee
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── payslip_appeals → payroll_detail, employees ─────────────────────────────
ALTER TABLE payslip_appeals DROP FOREIGN KEY fk_pa_detail;
ALTER TABLE payslip_appeals ADD CONSTRAINT fk_pa_detail
  FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE RESTRICT;

ALTER TABLE payslip_appeals DROP FOREIGN KEY fk_pa_employee;
ALTER TABLE payslip_appeals ADD CONSTRAINT fk_pa_employee
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── payslip_appeal_corrections → payslip_appeals, payroll_detail, employees ─
ALTER TABLE payslip_appeal_corrections DROP FOREIGN KEY fk_pac_appeal;
ALTER TABLE payslip_appeal_corrections ADD CONSTRAINT fk_pac_appeal
  FOREIGN KEY (appeal_id) REFERENCES payslip_appeals(id) ON DELETE RESTRICT;

ALTER TABLE payslip_appeal_corrections DROP FOREIGN KEY fk_pac_detail;
ALTER TABLE payslip_appeal_corrections ADD CONSTRAINT fk_pac_detail
  FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE RESTRICT;

ALTER TABLE payslip_appeal_corrections DROP FOREIGN KEY fk_pac_proposer;
ALTER TABLE payslip_appeal_corrections ADD CONSTRAINT fk_pac_proposer
  FOREIGN KEY (proposed_by) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── payroll_salary_exports → employees ──────────────────────────────────────
ALTER TABLE payroll_salary_exports DROP FOREIGN KEY fk_pse_exporter;
ALTER TABLE payroll_salary_exports ADD CONSTRAINT fk_pse_exporter
  FOREIGN KEY (exported_by) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── payroll_salary_export_lines → employees, payroll_detail ─────────────────
ALTER TABLE payroll_salary_export_lines DROP FOREIGN KEY fk_psel_employee;
ALTER TABLE payroll_salary_export_lines ADD CONSTRAINT fk_psel_employee
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

ALTER TABLE payroll_salary_export_lines DROP FOREIGN KEY fk_psel_detail;
ALTER TABLE payroll_salary_export_lines ADD CONSTRAINT fk_psel_detail
  FOREIGN KEY (payroll_detail_id) REFERENCES payroll_detail(id) ON DELETE RESTRICT;

-- ── notifications → employees ───────────────────────────────────────────────
ALTER TABLE notifications DROP FOREIGN KEY fk_notif_recipient;
ALTER TABLE notifications ADD CONSTRAINT fk_notif_recipient
  FOREIGN KEY (recipient_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── chat_conversations → employees ──────────────────────────────────────────
ALTER TABLE chat_conversations DROP FOREIGN KEY fk_chat_conv_creator;
ALTER TABLE chat_conversations ADD CONSTRAINT fk_chat_conv_creator
  FOREIGN KEY (created_by) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── chat_participants → chat_conversations, employees ───────────────────────
ALTER TABLE chat_participants DROP FOREIGN KEY fk_chat_part_conv;
ALTER TABLE chat_participants ADD CONSTRAINT fk_chat_part_conv
  FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE RESTRICT;

ALTER TABLE chat_participants DROP FOREIGN KEY fk_chat_part_emp;
ALTER TABLE chat_participants ADD CONSTRAINT fk_chat_part_emp
  FOREIGN KEY (employee_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;

-- ── chat_messages → chat_conversations, employees ───────────────────────────
ALTER TABLE chat_messages DROP FOREIGN KEY fk_chat_msg_conv;
ALTER TABLE chat_messages ADD CONSTRAINT fk_chat_msg_conv
  FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE RESTRICT;

ALTER TABLE chat_messages DROP FOREIGN KEY fk_chat_msg_sender;
ALTER TABLE chat_messages ADD CONSTRAINT fk_chat_msg_sender
  FOREIGN KEY (sender_id) REFERENCES employees(emp_id) ON DELETE RESTRICT;
