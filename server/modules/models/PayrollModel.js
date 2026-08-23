'use strict';

const { SQL_NAME_E } = require('../core/employeeName');

const { InvalidOperationError, NotFoundError } = require('../core/AppError');

class PayrollModel {
  constructor(db) {
    this.db = db;
  }

  async createRunIfMissing(yearMonth) {
    await this.db.execute(
      `INSERT INTO payroll_run (\`year_month\`, status) VALUES (?, 'draft')
       ON DUPLICATE KEY UPDATE \`year_month\` = VALUES(\`year_month\`)`,
      [yearMonth]
    );
    const [rows] = await this.db.execute(
      `SELECT id, \`year_month\`, status FROM payroll_run WHERE \`year_month\` = ? LIMIT 1`,
      [yearMonth]
    );
    return rows[0];
  }

  async getRun(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT id, \`year_month\`, status, admin_status, admin_approved_by, admin_approved_at,
              admin_rejected_by, admin_rejected_at, admin_rejection_reason,
              finalized_by, finalized_at
       FROM payroll_run WHERE \`year_month\` = ? LIMIT 1`,
      [yearMonth]
    );
    return rows[0] || null;
  }

  async rejectEmployeeDetails(yearMonth, employeeIds, adminId, rejectionReason) {
    if (!employeeIds?.length) return 0;
    const placeholders = employeeIds.map(() => '?').join(',');
    const [result] = await this.db.execute(
      `UPDATE payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       SET pd.status = 'rejected', pd.rejected_by = ?, pd.rejected_at = NOW(), pd.rejection_reason = ?
       WHERE pr.\`year_month\` = ? AND pd.employee_id IN (${placeholders}) AND pd.status = 'draft'`,
      [adminId, rejectionReason, yearMonth, ...employeeIds]
    );
    return Number(result.affectedRows || 0);
  }

  async markRunPendingAdminApproval(yearMonth) {
    await this.db.execute(
      `UPDATE payroll_run
       SET admin_status = 'pending',
           admin_approved_by = NULL, admin_approved_at = NULL,
           admin_rejected_by = NULL, admin_rejected_at = NULL, admin_rejection_reason = NULL
       WHERE \`year_month\` = ? AND status != 'finalized'`,
      [yearMonth]
    );
  }

  async markRunAdminApproved(yearMonth, adminId) {
    const [result] = await this.db.execute(
      `UPDATE payroll_run
       SET admin_status = 'approved', admin_approved_by = ?, admin_approved_at = NOW()
       WHERE \`year_month\` = ? AND status != 'finalized'`,
      [adminId, yearMonth]
    );
    if (!result.affectedRows) {
      throw new InvalidOperationError('Payroll run not found for this month.');
    }
  }

  async markRunAdminRejected(yearMonth, adminId, rejectionReason) {
    const [result] = await this.db.execute(
      `UPDATE payroll_run
       SET admin_status = 'rejected', admin_rejected_by = ?, admin_rejected_at = NOW(), admin_rejection_reason = ?
       WHERE \`year_month\` = ? AND status != 'finalized'`,
      [adminId, rejectionReason, yearMonth]
    );
    if (!result.affectedRows) {
      throw new InvalidOperationError('Payroll run not found for this month.');
    }
  }

  async rejectAllDraftDetails(yearMonth, adminId, rejectionReason) {
    const [result] = await this.db.execute(
      `UPDATE payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       SET pd.status = 'rejected', pd.rejected_by = ?, pd.rejected_at = NOW(), pd.rejection_reason = ?
       WHERE pr.\`year_month\` = ? AND pd.status = 'draft'`,
      [adminId, rejectionReason, yearMonth]
    );
    return Number(result.affectedRows || 0);
  }

  async countDraftDetails(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT COUNT(*) AS cnt
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       WHERE pr.\`year_month\` = ? AND pd.status = 'draft'`,
      [yearMonth]
    );
    return Number(rows[0]?.cnt || 0);
  }

  async countRejectedDetails(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT COUNT(*) AS cnt
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       WHERE pr.\`year_month\` = ? AND pd.status = 'rejected'`,
      [yearMonth]
    );
    return Number(rows[0]?.cnt || 0);
  }

  async listRejectedDetails(yearMonth = null) {
    const params = [];
    let monthClause = '';
    if (yearMonth) {
      monthClause = ' AND pr.`year_month` = ?';
      params.push(yearMonth);
    }
    const [rows] = await this.db.execute(
      `SELECT
         pd.id AS payroll_detail_id,
         pd.employee_id,
         pr.\`year_month\`,
         pd.net_salary,
         pd.rejected_at,
         pd.rejection_reason,
         pr.admin_rejection_reason AS run_rejection_reason,
         ${SQL_NAME_E} AS name
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       JOIN employees e ON e.emp_id = pd.employee_id
       WHERE pd.status = 'rejected' AND pr.status != 'finalized'${monthClause}
       ORDER BY pd.rejected_at DESC, e.first_name ASC, e.last_name ASC`,
      params
    );
    return rows;
  }

  async getRejectedEmployeeInfo(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT pd.employee_id, pd.rejected_at, pd.rejection_reason, pd.status AS detail_status,
              ${SQL_NAME_E} AS name
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       JOIN employees e ON e.emp_id = pd.employee_id
       WHERE pr.\`year_month\` = ? AND pd.status = 'rejected'
       ORDER BY e.first_name ASC, e.last_name ASC`,
      [yearMonth]
    );
    return rows.map((r) => ({
      employeeId: Number(r.employee_id),
      employeeName: r.name || `Employee #${r.employee_id}`,
      rejectedAt: r.rejected_at,
      rejectionReason: r.rejection_reason,
    }));
  }

  async finalizeAllDraftDetails(yearMonth, finalizedBy) {
    const [result] = await this.db.execute(
      `UPDATE payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       SET pd.status = 'finalized', pd.finalized_by = ?, pd.finalized_at = NOW()
       WHERE pr.\`year_month\` = ? AND pd.status = 'draft'`,
      [finalizedBy, yearMonth]
    );
    return Number(result.affectedRows || 0);
  }

  async getDraftPayrollLines(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT
         pd.employee_id,
         ${SQL_NAME_E} AS name,
         pd.salary_policy,
         pd.base_salary,
         pd.paid_days,
         pd.gross,
         pd.bonus,
         pd.deductions,
         pd.net_salary,
         pd.status AS detail_status
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       JOIN employees e ON e.emp_id = pd.employee_id
       WHERE pr.\`year_month\` = ? AND pd.status = 'draft'
       ORDER BY e.first_name ASC, e.last_name ASC`,
      [yearMonth]
    );
    return rows;
  }

  async getRunsPendingAdminApproval() {
    const [rows] = await this.db.execute(
      `SELECT pr.id, pr.\`year_month\`, pr.admin_status, pr.status AS run_status,
              COUNT(pd.id) AS draft_count,
              COALESCE(SUM(pd.net_salary), 0) AS draft_net_total
       FROM payroll_run pr
       JOIN payroll_detail pd ON pd.payroll_run_id = pr.id AND pd.status = 'draft'
       WHERE pr.status != 'finalized'
       GROUP BY pr.id, pr.\`year_month\`, pr.admin_status, pr.status
       ORDER BY pr.\`year_month\` DESC`
    );
    return rows;
  }

  /** Whole month closed — no new employees or bulk changes. */
  async assertRunUnlocked(yearMonth) {
    const run = await this.getRun(yearMonth);
    if (run && run.status === 'finalized') {
      throw new InvalidOperationError('Payroll is locked for this month');
    }
  }

  /** Block regenerate for employees whose payslip is already finalized. */
  async assertEmployeesEditable(yearMonth, employeeIds) {
    if (!employeeIds?.length) return;
    const placeholders = employeeIds.map(() => '?').join(',');
    const [rows] = await this.db.execute(
      `SELECT pd.employee_id
       FROM payroll_run pr
       JOIN payroll_detail pd ON pd.payroll_run_id = pr.id
       WHERE pr.\`year_month\` = ? AND pd.employee_id IN (${placeholders}) AND pd.status = 'finalized'`,
      [yearMonth, ...employeeIds]
    );
    if (rows.length) {
      const ids = rows.map((r) => r.employee_id).join(', ');
      throw new InvalidOperationError(
        `Payroll is locked for employee(s): ${ids}. Cannot recalculate their salary for this month.`
      );
    }
  }

  async upsertPayrollDetail(runId, detail, options = {}) {
    const { finalize = false, finalizedBy = null } = options;
    const [existing] = await this.db.execute(
      `SELECT id, status FROM payroll_detail WHERE payroll_run_id = ? AND employee_id = ? LIMIT 1`,
      [runId, detail.employeeId]
    );

    if (existing[0]?.status === 'finalized') {
      throw new InvalidOperationError(
        `Payroll is locked for employee ${detail.employeeId}. Unlock is not available — use a new month if needed.`
      );
    }

    const fields = [
      detail.salaryPolicy,
      detail.baseSalary,
      detail.paidDays,
      detail.presentDays ?? 0,
      detail.lateDays ?? 0,
      detail.halfDays ?? 0,
      detail.leaveApprovedDays ?? 0,
      detail.absentDays,
      detail.gross,
      detail.pensionEmployee,
      detail.pensionEmployer,
      detail.taxableIncome,
      detail.incomeTax,
      detail.absenceDeduction,
      detail.latePenalty,
      detail.earlyPenalty ?? 0,
      detail.bonus,
      detail.deductions,
      detail.unpaidLeaveDays ?? 0,
      detail.unpaidLeaveDeduction ?? 0,
      detail.netSalary,
    ];

    if (existing[0]) {
      if (finalize) {
        await this.db.execute(
          `UPDATE payroll_detail SET
             salary_policy=?, base_salary=?, paid_days=?, present_days=?, late_days=?, half_days=?,
             leave_approved_days=?, absent_days=?, gross=?,
             pension_employee=?, pension_employer=?, taxable_income=?, income_tax=?,
             absence_deduction=?, late_penalty=?, early_penalty=?, bonus=?, deductions=?,
             unpaid_leave_days=?, unpaid_leave_deduction=?, net_salary=?,
             status='finalized', finalized_by=?, finalized_at=NOW()
           WHERE id=?`,
          [...fields, finalizedBy, existing[0].id]
        );
      } else {
        await this.db.execute(
          `UPDATE payroll_detail SET
             salary_policy=?, base_salary=?, paid_days=?, present_days=?, late_days=?, half_days=?,
             leave_approved_days=?, absent_days=?, gross=?,
             pension_employee=?, pension_employer=?, taxable_income=?, income_tax=?,
             absence_deduction=?, late_penalty=?, early_penalty=?, bonus=?, deductions=?,
             unpaid_leave_days=?, unpaid_leave_deduction=?, net_salary=?,
             status='draft',
             rejected_by=NULL, rejected_at=NULL, rejection_reason=NULL
           WHERE id=?`,
          [...fields, existing[0].id]
        );
      }
      return existing[0].id;
    }

    const insertStatus = finalize ? 'finalized' : 'draft';
    const [result] = await this.db.execute(
      `INSERT INTO payroll_detail
       (payroll_run_id, employee_id, salary_policy, base_salary, paid_days, present_days, late_days,
        half_days, leave_approved_days, absent_days, gross,
        pension_employee, pension_employer, taxable_income, income_tax,
         absence_deduction, late_penalty, early_penalty, bonus, deductions,
         unpaid_leave_days, unpaid_leave_deduction, net_salary, status, finalized_by, finalized_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${finalize ? 'NOW()' : 'NULL'})`,
      [
        runId,
        detail.employeeId,
        ...fields,
        insertStatus,
        finalize ? finalizedBy : null,
      ]
    );
    return result.insertId;
  }

  async getDetailById(detailId) {
    const [rows] = await this.db.execute(
      `SELECT
         pd.id AS payroll_detail_id,
         pr.\`year_month\`, pr.status AS payroll_status,
         pd.status AS detail_status,
         pd.employee_id, pd.salary_policy, pd.base_salary, pd.paid_days,
         pd.present_days, pd.late_days, pd.half_days, pd.leave_approved_days, pd.absent_days,
         pd.gross, pd.pension_employee, pd.pension_employer, pd.taxable_income, pd.income_tax,
         pd.absence_deduction, pd.late_penalty, pd.early_penalty, pd.bonus, pd.deductions, pd.net_salary,
         pd.unpaid_leave_days, pd.unpaid_leave_deduction,
         pd.rejected_by, pd.rejected_at, pd.rejection_reason,
         ${SQL_NAME_E} AS name
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       JOIN employees e ON e.emp_id = pd.employee_id
       WHERE pd.id = ? LIMIT 1`,
      [Number(detailId)]
    );
    return rows[0] || null;
  }

  async getPayslip(empId, yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT
         pd.id AS payroll_detail_id,
         pr.\`year_month\`, pr.status AS payroll_status,
         pd.status AS detail_status,
         pd.employee_id, pd.salary_policy, pd.base_salary, pd.paid_days,
         pd.present_days, pd.late_days, pd.half_days, pd.leave_approved_days, pd.absent_days,
         pd.gross, pd.pension_employee, pd.pension_employer, pd.taxable_income, pd.income_tax,
         pd.absence_deduction, pd.late_penalty, pd.early_penalty, pd.bonus, pd.deductions, pd.net_salary,
         pd.unpaid_leave_days, pd.unpaid_leave_deduction,
         ${SQL_NAME_E} AS name
       FROM payroll_run pr
       JOIN payroll_detail pd ON pd.payroll_run_id = pr.id
       JOIN employees e ON e.emp_id = pd.employee_id
       WHERE pr.\`year_month\` = ? AND pd.employee_id = ?
       LIMIT 1`,
      [yearMonth, empId]
    );
    return rows[0] || null;
  }

  async finalizeEmployees(yearMonth, employeeIds, finalizedBy) {
    const run = await this.getRun(yearMonth);
    if (!run) throw new NotFoundError('Payroll run does not exist for this month. Generate payroll first.');

    const placeholders = employeeIds.map(() => '?').join(',');
    const [result] = await this.db.execute(
      `UPDATE payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       SET pd.status = 'finalized', pd.finalized_by = ?, pd.finalized_at = NOW()
       WHERE pr.\`year_month\` = ? AND pd.employee_id IN (${placeholders}) AND pd.status = 'draft'`,
      [finalizedBy, yearMonth, ...employeeIds]
    );
    if (!result.affectedRows) {
      throw new InvalidOperationError(
        'No draft payroll found for the selected employee(s). Generate payroll first, or they are already locked.'
      );
    }
    return result.affectedRows;
  }

  async finalizeRun(yearMonth, finalizedBy) {
    const run = await this.getRun(yearMonth);
    if (!run) throw new InvalidOperationError('Payroll run does not exist for this month');

    await this.db.execute(
      `UPDATE payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       SET pd.status = 'finalized', pd.finalized_by = ?, pd.finalized_at = NOW()
       WHERE pr.\`year_month\` = ? AND pd.status = 'draft'`,
      [finalizedBy, yearMonth]
    );

    const [result] = await this.db.execute(
      `UPDATE payroll_run SET status='finalized', finalized_by=?, finalized_at=NOW()
       WHERE \`year_month\`=?`,
      [finalizedBy, yearMonth]
    );
    if (!result.affectedRows) throw new InvalidOperationError('Payroll run does not exist for this month');
    return true;
  }

  async getEmployeeIdsInRun(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT DISTINCT pd.employee_id
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       JOIN employees e ON e.emp_id = pd.employee_id
       WHERE pr.\`year_month\` = ? AND e.is_active = TRUE`,
      [yearMonth]
    );
    return rows.map((r) => Number(r.employee_id));
  }

  async getGeneratedEmployeeIds(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT DISTINCT pd.employee_id
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       WHERE pr.\`year_month\` = ? AND pd.status != 'rejected'`,
      [yearMonth]
    );
    return rows.map((r) => Number(r.employee_id));
  }

  async deleteRejectedDetail(detailId) {
    const [result] = await this.db.execute(
      `DELETE FROM payroll_detail WHERE id = ? AND status = 'rejected'`,
      [Number(detailId)]
    );
    return Number(result.affectedRows || 0) > 0;
  }

  async resubmitRejectedDetail(detailId) {
    const [result] = await this.db.execute(
      `UPDATE payroll_detail
       SET status = 'draft',
           rejected_by = NULL,
           rejected_at = NULL,
           rejection_reason = NULL
       WHERE id = ? AND status = 'rejected'`,
      [Number(detailId)]
    );
    return Number(result.affectedRows || 0) > 0;
  }

  /** Manual correction by payroll officer (e.g. after a payslip appeal). */
  async updateDetailManual(detailId, fields) {
    const allowed = [
      'base_salary', 'paid_days', 'present_days', 'late_days', 'half_days',
      'leave_approved_days', 'absent_days', 'gross', 'pension_employee', 'pension_employer',
      'taxable_income', 'income_tax', 'absence_deduction', 'late_penalty', 'early_penalty',
      'bonus', 'deductions', 'unpaid_leave_days', 'unpaid_leave_deduction', 'net_salary',
    ];
    const sets = [];
    const vals = [];
    for (const key of allowed) {
      if (fields[key] !== undefined && fields[key] !== null) {
        sets.push(`${key} = ?`);
        vals.push(fields[key]);
      }
    }
    if (!sets.length) return false;
    vals.push(Number(detailId));
    const [result] = await this.db.execute(
      `UPDATE payroll_detail SET ${sets.join(', ')} WHERE id = ?`,
      vals
    );
    return result.affectedRows > 0;
  }
}

module.exports = PayrollModel;
