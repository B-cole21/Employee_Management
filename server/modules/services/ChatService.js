'use strict';

const { employeeDisplayName } = require('../core/employeeName');

const ChatModel = require('../models/ChatModel');
const { ValidationError, AuthorizationError, NotFoundError } = require('../core/AppError');

/** Roles employees may message (not other employees). */
const STAFF_CHAT_ROLES = ['ADMIN', 'HR_MANAGER', 'PAYROLL_OFFICER'];

function normalizeRole(role) {
  return String(role || '').toUpperCase();
}

function isEmployeeRole(role) {
  return normalizeRole(role) === 'EMPLOYEE';
}

class ChatService {
  constructor(pool) {
    this.model = new ChatModel(pool);
    this.pool = pool;
    this.onConversationPurged = null;
  }

  setConversationPurgedBroadcaster(fn) {
    this.onConversationPurged = typeof fn === 'function' ? fn : null;
  }

  /** Direct-thread member ids without re-joining or clearing hidden_at. */
  async getDirectMemberIdsReadOnly(conversationId) {
    const conv = await this.model.getConversation(conversationId);
    if (!conv || conv.type !== 'direct') return [];

    const creatorId = Number(conv.created_by);
    const peerId = Number(conv.direct_peer_id);
    if (creatorId > 0 && peerId > 0 && creatorId !== peerId) {
      return [creatorId, peerId];
    }

    const [partRows] = await this.pool.execute(
      `SELECT employee_id FROM chat_participants
       WHERE conversation_id = ? ORDER BY joined_at ASC LIMIT 2`,
      [conversationId]
    );
    const unique = [...new Set(partRows.map((r) => Number(r.employee_id)).filter((id) => id > 0))];
    if (unique.length >= 2) return unique.slice(0, 2);
    if (creatorId > 0 && unique.length === 1) {
      const other = unique[0] === creatorId ? peerId : unique[0];
      if (other > 0 && other !== creatorId) return [creatorId, other];
    }
    return unique;
  }

  /**
   * When both actors in a direct chat have removed all of their own messages,
   * permanently delete the conversation from the database.
   */
  async tryPurgeDirectConversation(conversationId) {
    const convId = Number(conversationId);
    const conv = await this.model.getConversation(convId);
    if (!conv || conv.type !== 'direct') {
      return { purged: false, conversationId: convId };
    }

    const memberIds = await this.getDirectMemberIdsReadOnly(convId);
    if (memberIds.length !== 2) {
      return { purged: false, conversationId: convId };
    }

    const counts = await this.model.countMessagesBySenders(convId, memberIds);
    const allCleared = memberIds.every((id) => (counts.get(Number(id)) || 0) === 0);
    if (!allCleared) {
      return { purged: false, conversationId: convId };
    }

    await this.model.permanentlyDeleteConversation(convId);

    if (this.onConversationPurged) {
      await this.onConversationPurged(convId, memberIds);
    }

    return { purged: true, conversationId: convId };
  }

  formatMessage(row) {
    return {
      id: row.id,
      conversationId: row.conversation_id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      senderUsername: row.sender_username,
      senderRole: row.sender_role,
      body: row.body,
      attachment: row.attachment_path
        ? {
            path: row.attachment_path,
            name: row.attachment_name,
            mime: row.attachment_mime,
            url: `/uploads/${row.attachment_path.replace(/\\/g, '/')}`,
          }
        : null,
      createdAt: row.created_at,
    };
  }

  formatConversation(row, currentUserId) {
    const uid = Number(currentUserId);
    let title = row.title;
    let subtitle = null;
    let peerId = null;
    let peerRole = null;
    let peerName = null;

    if (row.peer_info) {
      const peerPart = String(row.peer_info).split('##')[0];
      const parts = peerPart.split('||');
      if (parts.length >= 1) {
        peerId = Number(parts[0]) || null;
        const name = (parts[1] || '').trim();
        peerRole = parts[2] || null;
        const username = (parts[3] || '').trim();
        peerName = name || username || null;
      }
    }

    const lastSenderId = Number(row.last_message_sender_id);

    if (!peerId && row.direct_peer_id != null && row.created_by != null) {
      const createdBy = Number(row.created_by);
      const directPeer = Number(row.direct_peer_id);
      if (createdBy === uid && directPeer > 0) peerId = directPeer;
      else if (directPeer === uid && createdBy > 0) peerId = createdBy;
      else if (directPeer > 0 && directPeer !== uid) peerId = directPeer;
      else if (createdBy > 0 && createdBy !== uid) peerId = createdBy;
    }

    if (!peerName && lastSenderId && lastSenderId !== uid) {
      const senderName = (row.last_message_sender_name || '').trim();
      if (senderName) {
        peerName = senderName;
        if (!peerRole) peerRole = row.last_message_sender_role || null;
        if (!peerId) peerId = lastSenderId;
      }
    }

    title = peerName || title || 'Direct message';
    subtitle = peerRole || null;

    return {
      id: row.id,
      type: row.type,
      title,
      subtitle,
      peerId,
      peerName,
      peerRole,
      lastMessage: row.last_message_body
        ? {
            body: row.last_message_body,
            at: row.last_message_at,
            senderId: lastSenderId,
            senderName: row.last_message_sender_name,
            senderRole: row.last_message_sender_role,
            isMine: lastSenderId === uid,
          }
        : null,
      unreadCount: Number(row.unread_count || 0),
      updatedAt: row.updated_at,
    };
  }

  assertMayMessageRecipient(actorRole, recipientRole) {
    if (isEmployeeRole(actorRole) && isEmployeeRole(recipientRole)) {
      throw new AuthorizationError(
        'Employees cannot chat with other employees. Contact Admin, HR, or Payroll only.'
      );
    }
  }

  async assertEmployeePeerPolicy(userId, conversationId) {
    const uid = Number(userId);
    const actor = await this.model.getEmployee(uid);
    if (!actor || !isEmployeeRole(actor.role)) return;

    const peer = await this.model.getDirectPeer(conversationId, uid);
    if (peer && isEmployeeRole(peer.role)) {
      throw new AuthorizationError(
        'Employees cannot access chats with other employees. Contact Admin, HR, or Payroll only.'
      );
    }
  }

  async assertCanAccessConversation(userId, conversation) {
    if (!conversation) throw new NotFoundError('Conversation not found');

    if (conversation.type !== 'direct') {
      throw new AuthorizationError('Conversation not available');
    }

    const uid = Number(userId);
    const allowed = await this.getDirectMemberIds(conversation.id);
    if (!allowed.includes(uid)) {
      throw new AuthorizationError('You do not have access to this private conversation');
    }

    await this.assertEmployeePeerPolicy(uid, conversation.id);
  }

  async listConversations(userId, search) {
    const uid = Number(userId);
    const actor = await this.model.getEmployee(uid);
    const actorIsEmployee = actor && isEmployeeRole(actor.role);
    const rows = await this.model.listConversationsForUser(userId, search?.trim() || null);
    const filtered = [];
    for (const row of rows) {
      if (row.type === 'direct') {
        const members = await this.getDirectMemberIds(row.id);
        if (!members.includes(uid)) continue;
        if (actorIsEmployee) {
          const peer = await this.model.getDirectPeer(row.id, uid);
          if (peer && isEmployeeRole(peer.role)) continue;
        }
      }
      filtered.push(row);
    }
    return filtered.map((r) => this.formatConversation(r, userId));
  }

  async getUnreadTotal(userId) {
    const uid = Number(userId);
    const actor = await this.model.getEmployee(uid);
    if (!actor || !isEmployeeRole(actor.role)) {
      return this.model.getTotalUnread(userId);
    }

    const rows = await this.model.listConversationsForUser(userId, null);
    let total = 0;
    for (const row of rows) {
      if (row.type === 'direct') {
        const peer = await this.model.getDirectPeer(row.id, uid);
        if (peer && isEmployeeRole(peer.role)) continue;
      }
      total += Number(row.unread_count || 0);
    }
    return total;
  }

  async createDirectConversation(userId, recipientId) {
    const uid = Number(userId);
    const rid = Number(recipientId);
    if (!uid || !rid || rid === uid) {
      throw new ValidationError('Invalid recipient');
    }

    const actor = await this.model.getEmployee(uid);
    if (!actor) throw new AuthorizationError('Your account is not active');

    const recipient = await this.model.getEmployee(rid);
    if (!recipient) throw new NotFoundError('Recipient not found');

    this.assertMayMessageRecipient(actor.role, recipient.role);

    let convId = await this.model.findDirectConversation(uid, rid);
    if (!convId) {
      convId = await this.model.createConversation({
        type: 'direct',
        directPeerId: rid,
        title: null,
        createdBy: uid,
      });
    } else {
      await this.model.setDirectPeer(convId, rid);
    }
    await this.getDirectMemberIds(convId);

    return this.getConversationDetail(convId, uid);
  }

  /**
   * Exactly two users may access a direct thread — never Admin/HR/Payroll/Employee by role alone.
   * Uses conversation metadata (created_by + direct_peer_id) as the source of truth.
   */
  async getDirectMemberIds(conversationId) {
    const conv = await this.model.getConversation(conversationId);
    if (!conv || conv.type !== 'direct') return [];

    const creatorId = Number(conv.created_by);
    let peerId = Number(conv.direct_peer_id);

    let unique = [];

    if (creatorId > 0 && peerId > 0 && creatorId !== peerId) {
      unique = [creatorId, peerId];
    } else {
      const [partRows] = await this.pool.execute(
        `SELECT employee_id FROM chat_participants
         WHERE conversation_id = ? ORDER BY joined_at ASC LIMIT 2`,
        [conversationId]
      );
      unique = partRows.map((r) => Number(r.employee_id)).filter((id) => id > 0);

      if (unique.length < 2 && creatorId > 0) {
        const other = unique.find((id) => id !== creatorId);
        peerId = other || peerId;
        unique = [...new Set([creatorId, peerId].filter((id) => id > 0))].slice(0, 2);
      }
    }

    if (unique.length === 0) return [];

    if (unique.length === 2 && peerId > 0 && creatorId > 0 && creatorId !== peerId) {
      await this.model.setDirectPeer(conversationId, peerId);
    }

    const placeholders = unique.map(() => '?').join(',');
    await this.pool.execute(
      `DELETE FROM chat_participants
       WHERE conversation_id = ? AND employee_id NOT IN (${placeholders})`,
      [conversationId, ...unique]
    );

    for (const id of unique) {
      await this.model.ensureParticipant(conversationId, id);
    }

    return unique;
  }

  /** Ensure direct threads only contain the two intended parties. */
  async syncDirectParticipants(conversationId) {
    await this.getDirectMemberIds(conversationId);
  }

  async getConversationDetail(conversationId, userId) {
    const conv = await this.model.getConversation(conversationId);
    await this.assertCanAccessConversation(userId, conv);

    const unread = await this.model.getUnreadCount(conversationId, userId);
    let title = conv.title;
    let peer = null;

    peer = await this.model.getDirectPeer(conversationId, userId);
    const peerName = employeeDisplayName(peer);
    title = peerName || 'Direct message';

    return {
      id: conv.id,
      type: conv.type,
      title,
      peerId: peer?.emp_id,
      peerRole: peer?.role || null,
      peerName: peerName || null,
      peer: peer
        ? { id: peer.emp_id, name: peerName, username: peer.username, role: peer.role }
        : null,
      unreadCount: unread,
      updatedAt: conv.updated_at,
    };
  }

  async getMessages(conversationId, userId, options = {}) {
    const conv = await this.model.getConversation(conversationId);
    await this.assertCanAccessConversation(userId, conv);

    const rows = await this.model.getMessages(conversationId, {
      beforeId: options.beforeId ? Number(options.beforeId) : null,
      limit: Math.min(Number(options.limit) || 50, 100),
    });

    return rows.map((r) => this.formatMessage(r));
  }

  async sendMessage(conversationId, userId, { body, attachmentPath, attachmentName, attachmentMime }) {
    const trimmed = (body || '').trim();
    if (!trimmed && !attachmentPath) {
      throw new ValidationError('Message cannot be empty');
    }

    const conv = await this.model.getConversation(conversationId);
    await this.assertCanAccessConversation(userId, conv);

    if (conv.type === 'direct') {
      const uid = Number(userId);
      const members = await this.getDirectMemberIds(conversationId);
      if (!members.includes(uid)) {
        throw new AuthorizationError('You cannot send messages in this private conversation');
      }
    }

    const messageId = await this.model.insertMessage({
      conversationId,
      senderId: userId,
      body: trimmed || null,
      attachmentPath,
      attachmentName,
      attachmentMime,
    });

    const row = await this.model.getMessageById(messageId);
    return this.formatMessage(row);
  }

  async markConversationRead(conversationId, userId, messageId) {
    const conv = await this.model.getConversation(conversationId);
    await this.assertCanAccessConversation(userId, conv);

    const mid = messageId ? Number(messageId) : null;
    if (mid) {
      await this.model.markRead(conversationId, userId, mid);
    } else {
      const [rows] = await this.pool.execute(
        'SELECT id FROM chat_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1',
        [conversationId]
      );
      if (rows[0]) await this.model.markRead(conversationId, userId, rows[0].id);
    }

    return { unreadCount: await this.model.getUnreadCount(conversationId, userId) };
  }

  async deleteMessage(messageId, userId) {
    const mid = Number(messageId);
    const uid = Number(userId);
    const row = await this.model.getMessageById(mid);
    if (!row) throw new NotFoundError('Message not found');

    const conv = await this.model.getConversation(row.conversation_id);
    await this.assertCanAccessConversation(uid, conv);

    await this.model.deleteOwnMessage(mid, uid);
    const purge = await this.tryPurgeDirectConversation(row.conversation_id);
    return {
      conversationId: row.conversation_id,
      deletedMessageId: mid,
      conversationPurged: purge.purged,
    };
  }

  async deleteConversationForUser(conversationId, userId) {
    const convId = Number(conversationId);
    const uid = Number(userId);
    const conv = await this.model.getConversation(convId);
    await this.assertCanAccessConversation(uid, conv);

    const deletedCount = await this.model.deleteOwnMessagesInConversation(convId, uid);
    await this.model.hideConversationForUser(convId, uid);
    const purge = await this.tryPurgeDirectConversation(convId);

    return {
      conversationId: convId,
      deletedMessageCount: deletedCount,
      conversationPurged: purge.purged,
    };
  }

  async searchUsers(userId, query, actorRole = null) {
    if (!query || query.trim().length < 1) {
      throw new ValidationError('Search query is required');
    }
    const recipientRoles = isEmployeeRole(actorRole) ? STAFF_CHAT_ROLES : null;
    const rows = await this.model.searchStaff(userId, query.trim(), 30, { recipientRoles });
    return rows.map((e) => ({
      id: e.emp_id,
      name: employeeDisplayName(e),
      username: e.username,
      role: e.role,
    }));
  }

  async getParticipantIds(conversationId, excludeUserId = null) {
    const conv = await this.model.getConversation(conversationId);
    if (!conv) return [];

    const ids = await this.getDirectMemberIds(conversationId);
    const ex = excludeUserId != null ? Number(excludeUserId) : null;
    if (ex == null) return ids;
    return ids.filter((id) => id !== ex);
  }
}

module.exports = ChatService;
