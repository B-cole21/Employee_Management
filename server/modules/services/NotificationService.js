'use strict';

/**
 * NotificationService
 * Creates and stores in-app notifications for employees.
 * All public methods are fire-and-forget safe — callers should
 * .catch() errors rather than awaiting them on the critical path.
 */
class NotificationService {
  constructor(pool) {
    this.pool = pool;
  }

  /**
   * Persist a single notification record.
   */
  async createNotification(recipientId, type, title, message, refType = null, refId = null) {
    await this.pool.execute(
      `INSERT INTO notifications (recipient_id, type, title, message, ref_type, ref_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [recipientId, type, title, message, refType, refId]
    );
  }

  /**
   * Notify all active employees with a given role.
   * Each notification is individually try/caught so one failure doesn't block others.
   * @param {string|string[]} roles - e.g. 'HR_MANAGER' or ['ADMIN','HR_MANAGER']
   */
  async notifyRole(roles, type, title, message, refType = null, refId = null, excludeRecipientIds = []) {
    const roleList = Array.isArray(roles) ? roles : [roles];
    const exclude = new Set((excludeRecipientIds || []).map(Number).filter(Boolean));
    const placeholders = roleList.map(() => '?').join(',');
    const [rows] = await this.pool.execute(
      `SELECT emp_id FROM employees WHERE role IN (${placeholders}) AND is_active = TRUE`,
      roleList
    );
    for (const row of rows) {
      if (exclude.has(Number(row.emp_id))) continue;
      await this.createNotification(row.emp_id, type, title, message, refType, refId)
        .catch(err => console.error(`[notify] notifyRole ${type} → emp ${row.emp_id}:`, err));
    }
  }
}

module.exports = NotificationService;
