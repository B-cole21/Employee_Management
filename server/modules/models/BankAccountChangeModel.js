'use strict';

const { SQL_NAME_E } = require('../core/employeeName');

class BankAccountChangeModel {
  constructor(db) {
    this.db = db;
  }

  async getPendingForEmployee(employeeId) {
    const [rows] = await this.db.execute(
      `SELECT * FROM bank_account_change_requests
       WHERE employee_id = ? AND status = 'PENDING'
       ORDER BY created_at DESC LIMIT 1`,
      [Number(employeeId)]
    );
    return rows[0] || null;
  }

  async createRequest(data) {
    const [result] = await this.db.execute(
      `INSERT INTO bank_account_change_requests (
         employee_id, current_bank_name, current_account_number, current_account_holder_name,
         requested_bank_name, requested_account_number, requested_account_holder_name, note, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
      [
        data.employeeId,
        data.currentBankName,
        data.currentAccountNumber,
        data.currentAccountHolderName,
        data.requestedBankName,
        data.requestedAccountNumber,
        data.requestedAccountHolderName,
        data.note,
      ]
    );
    return result.insertId;
  }

  async listForHr(status, yearMonth) {
    let sql = `
      SELECT r.*, ${SQL_NAME_E} AS employee_name, e.username AS employee_username
      FROM bank_account_change_requests r
      JOIN employees e ON e.emp_id = r.employee_id
      WHERE 1=1`;
    const params = [];
    if (status && status !== 'all') {
      sql += ' AND r.status = ?';
      params.push(String(status).toUpperCase());
    }
    if (yearMonth) {
      sql += ' AND DATE_FORMAT(r.created_at, \'%Y-%m\') = ?';
      params.push(yearMonth);
    }
    sql += ' ORDER BY r.created_at DESC';
    const [rows] = await this.db.execute(sql, params);
    return rows;
  }

  async getById(id) {
    const [rows] = await this.db.execute(
      `SELECT r.*, ${SQL_NAME_E} AS employee_name, e.username AS employee_username,
              rev.username AS reviewer_username
       FROM bank_account_change_requests r
       JOIN employees e ON e.emp_id = r.employee_id
       LEFT JOIN employees rev ON rev.emp_id = r.reviewed_by
       WHERE r.id = ? LIMIT 1`,
      [Number(id)]
    );
    return rows[0] || null;
  }

  async markApproved(id, reviewerId) {
    const [result] = await this.db.execute(
      `UPDATE bank_account_change_requests
       SET status = 'APPROVED', reviewed_by = ?, reviewed_at = NOW(), rejection_reason = NULL
       WHERE id = ? AND status = 'PENDING'`,
      [Number(reviewerId), Number(id)]
    );
    return result.affectedRows > 0;
  }

  async markRejected(id, reviewerId, reason) {
    const [result] = await this.db.execute(
      `UPDATE bank_account_change_requests
       SET status = 'REJECTED', reviewed_by = ?, reviewed_at = NOW(), rejection_reason = ?
       WHERE id = ? AND status = 'PENDING'`,
      [Number(reviewerId), reason, Number(id)]
    );
    return result.affectedRows > 0;
  }

  async applyBankingToEmployee(employeeId, banking) {
    const [result] = await this.db.execute(
      `UPDATE employees
       SET bank_name = ?, account_number = ?, account_holder_name = ?
       WHERE emp_id = ?`,
      [banking.bankName, banking.accountNumber, banking.accountHolderName, Number(employeeId)]
    );
    return result.affectedRows > 0;
  }

  async listHistoryForEmployee(employeeId, limit = 10) {
    const [rows] = await this.db.execute(
      `SELECT id, status, requested_bank_name, requested_account_number,
              requested_account_holder_name, rejection_reason, created_at, reviewed_at
       FROM bank_account_change_requests
       WHERE employee_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [Number(employeeId), Number(limit)]
    );
    return rows;
  }
}

module.exports = BankAccountChangeModel;
