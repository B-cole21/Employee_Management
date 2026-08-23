'use strict';

const fs = require('fs');
const path = require('path');
const { SQL_NAME, SQL_NAME_E, SQL_NAME_OE } = require('../core/employeeName');

class ChatModel {
  constructor(pool) {
    this.pool = pool;
  }

  async getEmployee(empId) {
    const [rows] = await this.pool.execute(
      `SELECT emp_id, first_name, last_name, grandfather_name, username, role, is_active
       FROM employees WHERE emp_id = ? AND is_active = 1 LIMIT 1`,
      [empId]
    );
    return rows[0] || null;
  }

  async findDirectConversation(userA, userB) {
    const a = Number(userA);
    const b = Number(userB);
    if (!a || !b) return null;

    const [exact] = await this.pool.execute(
      `SELECT c.id
       FROM chat_conversations c
       INNER JOIN chat_participants p1 ON p1.conversation_id = c.id AND p1.employee_id = ?
       INNER JOIN chat_participants p2 ON p2.conversation_id = c.id AND p2.employee_id = ?
       WHERE c.type = 'direct'
       LIMIT 1`,
      [a, b]
    );
    if (exact[0]?.id) return exact[0].id;

    // Reuse a broken direct thread that only lists one party (common cause of "recipient never sees chat")
    for (const [soloId, otherId] of [[a, b], [b, a]]) {
      const [orphan] = await this.pool.execute(
        `SELECT c.id
         FROM chat_conversations c
         INNER JOIN chat_participants p1 ON p1.conversation_id = c.id AND p1.employee_id = ?
         WHERE c.type = 'direct'
           AND NOT EXISTS (
             SELECT 1 FROM chat_participants p2
             WHERE p2.conversation_id = c.id AND p2.employee_id = ?
           )
           AND (SELECT COUNT(*) FROM chat_participants px WHERE px.conversation_id = c.id) < 2
         ORDER BY c.updated_at DESC
         LIMIT 1`,
        [soloId, otherId]
      );
      if (orphan[0]?.id) {
        await this.addParticipant(orphan[0].id, otherId);
        await this.setDirectPeer(orphan[0].id, otherId);
        return orphan[0].id;
      }
    }

    return null;
  }

  async createConversation({ type, directPeerId, title, createdBy }) {
    const [result] = await this.pool.execute(
      `INSERT INTO chat_conversations (type, direct_peer_id, title, created_by)
       VALUES (?, ?, ?, ?)`,
      [type || 'direct', directPeerId || null, title || null, createdBy]
    );
    return result.insertId;
  }

  async setDirectPeer(conversationId, peerId) {
    try {
      await this.pool.execute(
        `UPDATE chat_conversations SET direct_peer_id = ? WHERE id = ? AND type = 'direct'`,
        [Number(peerId), Number(conversationId)]
      );
    } catch (err) {
      if (err.code !== 'ER_BAD_FIELD_ERROR') throw err;
    }
  }

  async addParticipant(conversationId, employeeId) {
    try {
      await this.pool.execute(
        `INSERT INTO chat_participants (conversation_id, employee_id, hidden_at)
         VALUES (?, ?, NULL)
         ON DUPLICATE KEY UPDATE hidden_at = NULL`,
        [conversationId, employeeId]
      );
    } catch (err) {
      if (err.code !== 'ER_BAD_FIELD_ERROR') throw err;
      await this.pool.execute(
        `INSERT IGNORE INTO chat_participants (conversation_id, employee_id)
         VALUES (?, ?)`,
        [conversationId, employeeId]
      );
    }
  }

  async getConversation(conversationId) {
    const [rows] = await this.pool.execute(
      `SELECT c.id, c.type, c.direct_peer_id, c.title, c.created_by, c.created_at, c.updated_at
       FROM chat_conversations c
       WHERE c.id = ? LIMIT 1`,
      [conversationId]
    );
    return rows[0] || null;
  }

  async isParticipant(conversationId, employeeId) {
    try {
      const [rows] = await this.pool.execute(
        `SELECT 1 FROM chat_participants
         WHERE conversation_id = ? AND employee_id = ? AND hidden_at IS NULL LIMIT 1`,
        [conversationId, employeeId]
      );
      return rows.length > 0;
    } catch (err) {
      if (err.code !== 'ER_BAD_FIELD_ERROR') throw err;
      const [rows] = await this.pool.execute(
        `SELECT 1 FROM chat_participants
         WHERE conversation_id = ? AND employee_id = ? LIMIT 1`,
        [conversationId, employeeId]
      );
      return rows.length > 0;
    }
  }

  async hideConversationForUser(conversationId, employeeId) {
    try {
      await this.pool.execute(
        `UPDATE chat_participants
         SET hidden_at = CURRENT_TIMESTAMP
         WHERE conversation_id = ? AND employee_id = ?`,
        [conversationId, employeeId]
      );
    } catch (err) {
      if (err.code !== 'ER_BAD_FIELD_ERROR') throw err;
      await this.pool.execute(
        'DELETE FROM chat_participants WHERE conversation_id = ? AND employee_id = ?',
        [conversationId, employeeId]
      );
    }
  }

  async deleteOwnMessage(messageId, userId) {
    const row = await this.getMessageById(messageId);
    if (!row) return null;
    if (Number(row.sender_id) !== Number(userId)) {
      const { AuthorizationError } = require('../core/AppError');
      throw new AuthorizationError('You can only delete your own messages');
    }
    if (row.attachment_path) {
      const uploadsRoot = path.join(__dirname, '../../uploads');
      const full = path.join(uploadsRoot, row.attachment_path);
      try {
        if (fs.existsSync(full)) fs.unlinkSync(full);
      } catch { /* ignore file errors */ }
    }
    await this.pool.execute(
      'DELETE FROM chat_messages WHERE id = ? AND sender_id = ?',
      [messageId, userId]
    );
    return row;
  }

  async deleteOwnMessagesInConversation(conversationId, userId) {
    const [rows] = await this.pool.execute(
      'SELECT id, attachment_path FROM chat_messages WHERE conversation_id = ? AND sender_id = ?',
      [conversationId, userId]
    );
    const uploadsRoot = path.join(__dirname, '../../uploads');
    for (const row of rows) {
      if (row.attachment_path) {
        const full = path.join(uploadsRoot, row.attachment_path);
        try {
          if (fs.existsSync(full)) fs.unlinkSync(full);
        } catch { /* ignore */ }
      }
    }
    const [result] = await this.pool.execute(
      'DELETE FROM chat_messages WHERE conversation_id = ? AND sender_id = ?',
      [conversationId, userId]
    );
    return result.affectedRows;
  }

  async countMessagesBySenders(conversationId, senderIds) {
    const ids = (senderIds || []).map(Number).filter((id) => id > 0);
    const map = new Map();
    for (const id of ids) map.set(id, 0);
    if (!ids.length) return map;

    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await this.pool.execute(
      `SELECT sender_id, COUNT(*) AS c FROM chat_messages
       WHERE conversation_id = ? AND sender_id IN (${placeholders})
       GROUP BY sender_id`,
      [conversationId, ...ids]
    );
    for (const row of rows) {
      map.set(Number(row.sender_id), Number(row.c));
    }
    return map;
  }

  async permanentlyDeleteConversation(conversationId) {
    const [rows] = await this.pool.execute(
      `SELECT attachment_path FROM chat_messages
       WHERE conversation_id = ? AND attachment_path IS NOT NULL`,
      [conversationId]
    );
    const uploadsRoot = path.join(__dirname, '../../uploads');
    for (const row of rows) {
      const full = path.join(uploadsRoot, row.attachment_path);
      try {
        if (fs.existsSync(full)) fs.unlinkSync(full);
      } catch { /* ignore */ }
    }
    await this.pool.execute('DELETE FROM chat_conversations WHERE id = ?', [conversationId]);
  }

  async ensureParticipant(conversationId, employeeId) {
    await this.addParticipant(conversationId, employeeId);
  }

  async insertMessage({ conversationId, senderId, body, attachmentPath, attachmentName, attachmentMime }) {
    const [result] = await this.pool.execute(
      `INSERT INTO chat_messages
         (conversation_id, sender_id, body, attachment_path, attachment_name, attachment_mime)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        conversationId,
        senderId,
        body || null,
        attachmentPath || null,
        attachmentName || null,
        attachmentMime || null,
      ]
    );
    await this.pool.execute(
      'UPDATE chat_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [conversationId]
    );
    return result.insertId;
  }

  async getMessageById(messageId) {
    const [rows] = await this.pool.execute(
      `SELECT m.*, ${SQL_NAME_E} AS sender_name, e.username AS sender_username, e.role AS sender_role
       FROM chat_messages m
       INNER JOIN employees e ON e.emp_id = m.sender_id
       WHERE m.id = ? LIMIT 1`,
      [messageId]
    );
    return rows[0] || null;
  }

  async getMessages(conversationId, { beforeId, limit = 50 }) {
    const params = [conversationId];
    let sql = `
      SELECT m.id, m.conversation_id, m.sender_id, m.body,
             m.attachment_path, m.attachment_name, m.attachment_mime, m.created_at,
             ${SQL_NAME_E} AS sender_name, e.username AS sender_username, e.role AS sender_role
      FROM chat_messages m
      INNER JOIN employees e ON e.emp_id = m.sender_id
      WHERE m.conversation_id = ?`;
    if (beforeId) {
      sql += ' AND m.id < ?';
      params.push(beforeId);
    }
    sql += ' ORDER BY m.id DESC LIMIT ?';
    params.push(Number(limit));
    const [rows] = await this.pool.execute(sql, params);
    return rows.reverse();
  }

  async markRead(conversationId, employeeId, messageId) {
    await this.pool.execute(
      `UPDATE chat_participants
       SET last_read_message_id = GREATEST(COALESCE(last_read_message_id, 0), ?),
           last_read_at = CURRENT_TIMESTAMP
       WHERE conversation_id = ? AND employee_id = ?`,
      [messageId, conversationId, employeeId]
    );
  }

  async getUnreadCount(conversationId, employeeId) {
    const [rows] = await this.pool.execute(
      `SELECT COUNT(*) AS cnt
       FROM chat_messages m
       INNER JOIN chat_participants p
         ON p.conversation_id = m.conversation_id AND p.employee_id = ?
       WHERE m.conversation_id = ?
         AND m.sender_id != ?
         AND m.id > COALESCE(p.last_read_message_id, 0)`,
      [employeeId, conversationId, employeeId]
    );
    return Number(rows[0]?.cnt || 0);
  }

  async getTotalUnread(employeeId) {
    const [rows] = await this.pool.execute(
      `SELECT COUNT(*) AS cnt
       FROM chat_messages m
       INNER JOIN chat_participants p
         ON p.conversation_id = m.conversation_id AND p.employee_id = ?
       WHERE m.sender_id != ?
         AND m.id > COALESCE(p.last_read_message_id, 0)`,
      [employeeId, employeeId]
    );
    return Number(rows[0]?.cnt || 0);
  }

  async listConversationsForUser(employeeId, search) {
    const user = await this.getEmployee(employeeId);
    if (!user) return [];

    const eid = Number(employeeId);
    const params = [
      eid,
      eid,
      eid,
      eid,
      eid,
      eid,
      eid,
      eid,
      eid,
      eid,
    ];

    let searchSql = '';
    if (search) {
      const q = `%${search}%`;
      searchSql = ` AND (
        c.title LIKE ? OR
        EXISTS (
          SELECT 1 FROM chat_participants op
          INNER JOIN employees oe ON oe.emp_id = op.employee_id
          WHERE op.conversation_id = c.id AND op.employee_id != ?
            AND (${SQL_NAME_OE} LIKE ? OR oe.username LIKE ?)
        )
      )`;
      params.push(q, employeeId, q, q);
    }

    const [rows] = await this.pool.execute(
      `SELECT c.id, c.type, c.title, c.created_by, c.direct_peer_id, c.updated_at,
              (
                SELECT m.body FROM chat_messages m
                WHERE m.conversation_id = c.id
                ORDER BY m.id DESC LIMIT 1
              ) AS last_message_body,
              (
                SELECT m.created_at FROM chat_messages m
                WHERE m.conversation_id = c.id
                ORDER BY m.id DESC LIMIT 1
              ) AS last_message_at,
              (
                SELECT m.sender_id FROM chat_messages m
                WHERE m.conversation_id = c.id
                ORDER BY m.id DESC LIMIT 1
              ) AS last_message_sender_id,
              (
                SELECT ${SQL_NAME_E} FROM chat_messages m
                INNER JOIN employees e ON e.emp_id = m.sender_id
                WHERE m.conversation_id = c.id
                ORDER BY m.id DESC LIMIT 1
              ) AS last_message_sender_name,
              (
                SELECT e.role FROM chat_messages m
                INNER JOIN employees e ON e.emp_id = m.sender_id
                WHERE m.conversation_id = c.id
                ORDER BY m.id DESC LIMIT 1
              ) AS last_message_sender_role,
              (
                SELECT COUNT(*) FROM chat_messages um
                LEFT JOIN chat_participants up
                  ON up.conversation_id = um.conversation_id AND up.employee_id = ?
                WHERE um.conversation_id = c.id
                  AND um.sender_id != ?
                  AND um.id > COALESCE(up.last_read_message_id, 0)
              ) AS unread_count,
              (
                SELECT CONCAT(
                  e.emp_id, '||',
                  NULLIF(TRIM(CONCAT(COALESCE(e.first_name,''), ' ', COALESCE(e.last_name,''))), ''), '||',
                  IFNULL(e.role, ''), '||',
                  IFNULL(e.username, '')
                )
                FROM employees e
                WHERE e.emp_id = (
                  CASE
                    WHEN c.created_by = ? AND c.direct_peer_id IS NOT NULL AND c.direct_peer_id != ?
                      THEN c.direct_peer_id
                    WHEN c.direct_peer_id = ? AND c.created_by IS NOT NULL AND c.created_by != ?
                      THEN c.created_by
                    ELSE COALESCE(
                      (
                        SELECT op.employee_id FROM chat_participants op
                        WHERE op.conversation_id = c.id AND op.employee_id != ?
                        ORDER BY op.joined_at ASC LIMIT 1
                      ),
                      IF(c.direct_peer_id IS NOT NULL AND c.direct_peer_id != ?, c.direct_peer_id, NULL),
                      IF(c.created_by IS NOT NULL AND c.created_by != ?, c.created_by, NULL)
                    )
                  END
                )
                LIMIT 1
              ) AS peer_info
       FROM chat_conversations c
       WHERE c.type = 'direct'
         AND EXISTS (
           SELECT 1 FROM chat_participants p
           WHERE p.conversation_id = c.id AND p.employee_id = ?
             AND (p.hidden_at IS NULL)
         )
       ${searchSql}
       ORDER BY c.updated_at DESC
       LIMIT 100`,
      params
    );
    return rows;
  }

  async searchStaff(excludeId, query, limit = 30, options = {}) {
    const q = `%${query}%`;
    const { recipientRoles } = options;
    const params = [excludeId, q, q];
    let roleFilter = '';
    if (Array.isArray(recipientRoles) && recipientRoles.length > 0) {
      roleFilter = ` AND role IN (${recipientRoles.map(() => '?').join(', ')})`;
      params.push(...recipientRoles);
    }
    params.push(Number(limit));
    const [rows] = await this.pool.execute(
      `SELECT emp_id, first_name, last_name, grandfather_name, username, role
       FROM employees
       WHERE is_active = 1 AND workflow_status = 'ACTIVE' AND status != 'terminated'
         AND emp_id != ?
         AND (${SQL_NAME} LIKE ? OR username LIKE ?)
         ${roleFilter}
       ORDER BY first_name ASC, last_name ASC
       LIMIT ?`,
      params
    );
    return rows;
  }

  async getDirectPeer(conversationId, employeeId) {
    const [rows] = await this.pool.execute(
      `SELECT e.emp_id, e.first_name, e.last_name, e.grandfather_name, e.username, e.role
       FROM chat_participants p
       INNER JOIN employees e ON e.emp_id = p.employee_id
       WHERE p.conversation_id = ? AND p.employee_id != ?
       LIMIT 1`,
      [conversationId, employeeId]
    );
    return rows[0] || null;
  }
}

module.exports = ChatModel;
