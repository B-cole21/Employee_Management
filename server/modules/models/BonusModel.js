'use strict';

const { SQL_NAME_E } = require('../core/employeeName');

const BONUS_SELECT = `
  SELECT b.id, b.employee_id, b.amount, b.bonus_type, b.description, b.bonus_date,
         b.bonus_status, b.rejection_reason, b.approved_by, b.approved_at,
         b.rejected_by, b.rejected_at, b.added_by, b.created_at, b.updated_at,
         ${SQL_NAME_E} AS employee_name,
         creator.username AS added_by_username,
         approver.username AS approved_by_username,
         rejector.username AS rejected_by_username
  FROM bonuses b
  JOIN employees e ON e.emp_id = b.employee_id
  LEFT JOIN employees creator ON creator.emp_id = b.added_by
  LEFT JOIN employees approver ON approver.emp_id = b.approved_by
  LEFT JOIN employees rejector ON rejector.emp_id = b.rejected_by
`;

class BonusModel {
  constructor(db) {
    this.db = db;
  }

  async findById(id) {
    const [rows] = await this.db.execute(`${BONUS_SELECT} WHERE b.id = ? LIMIT 1`, [Number(id)]);
    return rows[0] || null;
  }

  async list({ employeeId, status } = {}) {
    let sql = `${BONUS_SELECT} WHERE 1=1`;
    const params = [];
    if (employeeId) {
      sql += ' AND b.employee_id = ?';
      params.push(Number(employeeId));
    }
    if (status) {
      sql += ' AND b.bonus_status = ?';
      params.push(String(status).toUpperCase());
    }
    sql += ' ORDER BY b.created_at DESC, b.bonus_date DESC';
    const [rows] = await this.db.execute(sql, params);
    return rows;
  }

  async listPending() {
    return this.list({ status: 'PENDING' });
  }

  async countByStatus(status) {
    const [rows] = await this.db.execute(
      'SELECT COUNT(*) AS total FROM bonuses WHERE bonus_status = ?',
      [String(status).toUpperCase()]
    );
    return Number(rows[0]?.total || 0);
  }

  async insert({ employeeId, amount, bonusType, description, bonusDate, addedBy }) {
    const [result] = await this.db.execute(
      `INSERT INTO bonuses
         (employee_id, amount, bonus_type, description, bonus_date, bonus_status, added_by)
       VALUES (?, ?, ?, ?, ?, 'PENDING', ?)`,
      [employeeId, amount, bonusType || 'other', description || null, bonusDate, addedBy]
    );
    return result.insertId;
  }

  async updatePending(id, { amount, bonusType, description, bonusDate }) {
    const [result] = await this.db.execute(
      `UPDATE bonuses
       SET amount = ?, bonus_type = ?, description = ?, bonus_date = ?
       WHERE id = ? AND bonus_status = 'PENDING'`,
      [amount, bonusType || 'other', description || null, bonusDate, Number(id)]
    );
    return result.affectedRows > 0;
  }

  async deletePending(id) {
    const [result] = await this.db.execute(
      `DELETE FROM bonuses WHERE id = ? AND bonus_status = 'PENDING'`,
      [Number(id)]
    );
    return result.affectedRows > 0;
  }

  async approve(id, adminId) {
    const [result] = await this.db.execute(
      `UPDATE bonuses
       SET bonus_status = 'APPROVED',
           rejection_reason = NULL,
           approved_by = ?, approved_at = NOW(),
           rejected_by = NULL, rejected_at = NULL
       WHERE id = ? AND bonus_status = 'PENDING'`,
      [adminId, Number(id)]
    );
    return result.affectedRows > 0;
  }

  async reject(id, adminId, rejectionReason) {
    const [result] = await this.db.execute(
      `UPDATE bonuses
       SET bonus_status = 'REJECTED',
           rejection_reason = ?,
           rejected_by = ?, rejected_at = NOW(),
           approved_by = NULL, approved_at = NULL
       WHERE id = ? AND bonus_status = 'PENDING'`,
      [rejectionReason, adminId, Number(id)]
    );
    return result.affectedRows > 0;
  }

  async resubmitRejected(id, { amount, bonusType, description, bonusDate }) {
    const [result] = await this.db.execute(
      `UPDATE bonuses
       SET amount = ?, bonus_type = ?, description = ?, bonus_date = ?,
           bonus_status = 'PENDING',
           rejection_reason = NULL,
           rejected_by = NULL, rejected_at = NULL,
           approved_by = NULL, approved_at = NULL
       WHERE id = ? AND bonus_status = 'REJECTED'`,
      [amount, bonusType || 'other', description || null, bonusDate, Number(id)]
    );
    return result.affectedRows > 0;
  }

  async sumApprovedForPayrollMonth(employeeId, yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM bonuses
       WHERE employee_id = ? AND bonus_status = 'APPROVED'
         AND DATE_FORMAT(bonus_date, '%Y-%m') = ?`,
      [employeeId, yearMonth]
    );
    return Number(rows[0]?.total || 0);
  }

  async getEmployeeBaseSalary(employeeId) {
    const [rows] = await this.db.execute(
      'SELECT base_salary FROM employees WHERE emp_id = ? AND is_active = 1 LIMIT 1',
      [Number(employeeId)]
    );
    return Number(rows[0]?.base_salary || 0);
  }
}

module.exports = BonusModel;
