const { NotFoundError } = require('../core/AppError');

class LeaveModel {
  constructor(db) {
    this.db = db;
  }

  async getLeaveById(leaveId) {
    const [rows] = await this.db.execute(
      `SELECT id, employee_id, status FROM leave_requests WHERE id = ? LIMIT 1`,
      [leaveId]
    );
    if (!rows[0]) throw new NotFoundError('Leave request not found');
    return rows[0];
  }

  async approveLeave(leaveId, approvedBy) {
    const [result] = await this.db.execute(
      `UPDATE leave_requests
       SET status = 'approved', approved_by = ?, approved_at = NOW(), rejection_reason = NULL
       WHERE id = ?`,
      [approvedBy, leaveId]
    );
    if (!result.affectedRows) throw new NotFoundError('Leave request not found');
    return true;
  }

  async rejectLeave(leaveId, approvedBy, reason = null) {
    const [result] = await this.db.execute(
      `UPDATE leave_requests
       SET status = 'rejected', approved_by = ?, approved_at = NOW(), rejection_reason = ?
       WHERE id = ?`,
      [approvedBy, reason, leaveId]
    );
    if (!result.affectedRows) throw new NotFoundError('Leave request not found');
    return true;
  }
}

module.exports = LeaveModel;
