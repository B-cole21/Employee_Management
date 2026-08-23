'use strict';

const { SQL_NAME_E } = require('../core/employeeName');

const CORRECTION_FIELDS = [
  'base_salary','paid_days','present_days','late_days','half_days',
  'leave_approved_days','absent_days','gross','pension_employee','pension_employer',
  'taxable_income','income_tax','absence_deduction','late_penalty','early_penalty',
  'bonus','deductions','unpaid_leave_days','unpaid_leave_deduction','net_salary',
];

class PayslipAppealModel {
  constructor(db) {
    this.db = db;
  }

  async findOpenByDetailId(payrollDetailId) {
    const [rows] = await this.db.execute(
      `SELECT id FROM payslip_appeals
       WHERE payroll_detail_id = ? AND status IN ('OPEN','IN_PROGRESS','PENDING_HR_APPROVAL')
       LIMIT 1`,
      [Number(payrollDetailId)]
    );
    return rows[0] || null;
  }

  async insert({ payrollDetailId, employeeId, yearMonth, reason }) {
    const [result] = await this.db.execute(
      `INSERT INTO payslip_appeals (payroll_detail_id, employee_id, \`year_month\`, reason, status)
       VALUES (?, ?, ?, ?, 'OPEN')`,
      [Number(payrollDetailId), Number(employeeId), yearMonth, reason]
    );
    return result.insertId;
  }

  async findById(id) {
    const [rows] = await this.db.execute(
      `SELECT pa.*, ${SQL_NAME_E} AS employee_name, e.email AS employee_email
       FROM payslip_appeals pa
       JOIN employees e ON e.emp_id = pa.employee_id
       WHERE pa.id = ? LIMIT 1`,
      [Number(id)]
    );
    return rows[0] || null;
  }

  async listByEmployee(employeeId) {
    const [rows] = await this.db.execute(
      `SELECT pa.*, ${SQL_NAME_E} AS employee_name
       FROM payslip_appeals pa
       JOIN employees e ON e.emp_id = pa.employee_id
       WHERE pa.employee_id = ?
       ORDER BY pa.created_at DESC`,
      [Number(employeeId)]
    );
    return rows;
  }

  async listForPayroll({ status } = {}) {
    let sql = `
      SELECT pa.*, ${SQL_NAME_E} AS employee_name, e.email AS employee_email
      FROM payslip_appeals pa
      JOIN employees e ON e.emp_id = pa.employee_id
    `;
    const params = [];
    if (status) {
      sql += ' WHERE pa.status = ?';
      params.push(status);
    } else {
      sql += " WHERE pa.status IN ('OPEN','IN_PROGRESS')";
    }
    sql += ' ORDER BY pa.created_at DESC';
    const [rows] = await this.db.execute(sql, params);
    return rows;
  }

  async listPendingHrApproval() {
    const [rows] = await this.db.execute(
      `SELECT pa.*, ${SQL_NAME_E} AS employee_name, e.email AS employee_email
       FROM payslip_appeals pa
       JOIN employees e ON e.emp_id = pa.employee_id
       WHERE pa.status = 'PENDING_HR_APPROVAL'
       ORDER BY pa.updated_at DESC`
    );
    return rows;
  }

  async updateStatus(id, status, { payrollResponse, resolvedBy } = {}) {
    const sets = ['status = ?'];
    const vals = [status];
    if (payrollResponse !== undefined) {
      sets.push('payroll_response = ?');
      vals.push(payrollResponse);
    }
    if (resolvedBy != null) {
      sets.push('resolved_by = ?', 'resolved_at = NOW()');
      vals.push(Number(resolvedBy));
    }
    vals.push(Number(id));
    await this.db.execute(
      `UPDATE payslip_appeals SET ${sets.join(', ')} WHERE id = ?`,
      vals
    );
  }

  // ── Correction workflow ────────────────────────────────────────────────────

  /** Insert a proposed correction (not yet applied to payroll_detail). */
  async insertCorrection({ appealId, payrollDetailId, proposedBy, fields }) {
    const activeCols = CORRECTION_FIELDS.filter((c) => fields[c] !== undefined);
    const colList = ['appeal_id', 'payroll_detail_id', 'proposed_by', ...activeCols];
    const vals = [
      Number(appealId),
      Number(payrollDetailId),
      Number(proposedBy),
      ...activeCols.map((c) => fields[c]),
    ];
    const placeholders = colList.map(() => '?').join(', ');
    const [result] = await this.db.execute(
      `INSERT INTO payslip_appeal_corrections (${colList.join(', ')}) VALUES (${placeholders})`,
      vals
    );
    return result.insertId;
  }

  /** Get the latest pending (not yet approved/rejected) correction for an appeal. */
  async findPendingCorrection(appealId) {
    const [rows] = await this.db.execute(
      `SELECT c.*,
              ${SQL_NAME_E} AS proposed_by_name
       FROM payslip_appeal_corrections c
       JOIN employees e ON e.emp_id = c.proposed_by
       WHERE c.appeal_id = ?
         AND c.approved_by IS NULL
         AND c.rejected_by IS NULL
       ORDER BY c.proposed_at DESC LIMIT 1`,
      [Number(appealId)]
    );
    return rows[0] || null;
  }

  async findCorrectionById(correctionId) {
    const [rows] = await this.db.execute(
      `SELECT * FROM payslip_appeal_corrections WHERE id = ? LIMIT 1`,
      [Number(correctionId)]
    );
    return rows[0] || null;
  }

  async approveCorrection(correctionId, approvedBy) {
    await this.db.execute(
      `UPDATE payslip_appeal_corrections
       SET approved_by = ?, approved_at = NOW()
       WHERE id = ?`,
      [Number(approvedBy), Number(correctionId)]
    );
  }

  async rejectCorrection(correctionId, rejectedBy, reason) {
    await this.db.execute(
      `UPDATE payslip_appeal_corrections
       SET rejected_by = ?, rejected_at = NOW(), rejection_reason = ?
       WHERE id = ?`,
      [Number(rejectedBy), reason, Number(correctionId)]
    );
  }
}

module.exports = PayslipAppealModel;
