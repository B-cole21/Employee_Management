class AttendanceWorkflowModel {
  constructor(db) {
    this.db = db;
  }

  async getStatus(empId, yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT employee_id, \`year_month\`, status, approved_by, approved_at
       FROM attendance_monthly_approval
       WHERE employee_id = ? AND \`year_month\` = ?
       LIMIT 1`,
      [empId, yearMonth]
    );
    return rows[0] || null;
  }

  async getStatusesForMonth(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT employee_id, \`year_month\`, status, approved_by, approved_at
       FROM attendance_monthly_approval
       WHERE \`year_month\` = ?`,
      [yearMonth]
    );
    return rows;
  }

  async setSubmitted(empId, yearMonth) {
    await this.db.execute(
      `INSERT INTO attendance_monthly_approval (employee_id, \`year_month\`, status)
       VALUES (?, ?, 'pending')
       ON DUPLICATE KEY UPDATE status = 'pending', approved_by = NULL, approved_at = NULL`,
      [empId, yearMonth]
    );
  }

  async setApproved(empId, yearMonth, approvedBy) {
    await this.db.execute(
      `INSERT INTO attendance_monthly_approval (employee_id, \`year_month\`, status, approved_by, approved_at)
       VALUES (?, ?, 'approved', ?, NOW())
       ON DUPLICATE KEY UPDATE status = 'approved', approved_by = VALUES(approved_by), approved_at = VALUES(approved_at)`,
      [empId, yearMonth, approvedBy]
    );
  }

  async clearStatus(empId, yearMonth) {
    await this.db.execute(
      `DELETE FROM attendance_monthly_approval
       WHERE employee_id = ? AND \`year_month\` = ?`,
      [empId, yearMonth]
    );
  }
}

module.exports = AttendanceWorkflowModel;
