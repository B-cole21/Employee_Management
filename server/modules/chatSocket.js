'use strict';

const jwt = require('jsonwebtoken');
const cookie = require('cookie');
const { TOKEN_COOKIE } = require('./middleware/authCookies');

function normalizeEmpId(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Real-time chat over Socket.IO.
 * Rooms: user:{empId} (personal), conv:{conversationId} (active thread).
 */
function attachChatSocket(io, { chatService, jwtSecret }) {
  const chatNs = io.of('/chat');
  const onlineUsers = new Map();

  const setOnline = (userId, socketId) => {
    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socketId);
  };

  const setOffline = (userId, socketId) => {
    const set = onlineUsers.get(userId);
    if (!set) return;
    set.delete(socketId);
    if (set.size === 0) onlineUsers.delete(userId);
  };

  const isOnline = (userId) => onlineUsers.has(userId);

  const broadcastPresence = (ioInstance, userId, online) => {
    ioInstance.emit('chat:presence', { userId, online });
  };

  /**
   * Push a persisted message to everyone in the thread + each participant's personal room.
   * Used by both Socket.IO `chat:send` and HTTP POST /messages so recipients get delivery
   * even if their socket was not connected when the sender emitted.
   */
  async function broadcastNewChatMessage(conversationId, message, senderId) {
    const convId = Number(conversationId);
    const sid = normalizeEmpId(senderId);
    const participantIds = await chatService.getParticipantIds(convId, null);
    const payload = { conversationId: convId, message };

    chatNs.to(`conv:${convId}`).emit('chat:message', payload);

    const preview =
      message.body || (message.attachment ? '📎 Attachment' : 'New message');

    for (const pid of participantIds) {
      const id = normalizeEmpId(pid);
      if (!id) continue;
      chatNs.to(`user:${id}`).emit('chat:message', payload);
      if (sid == null || id !== sid) {
        chatNs.to(`user:${id}`).emit('chat:notify', {
          conversationId: convId,
          message,
          preview,
        });
      }
    }
  }

  chatNs.use((socket, next) => {
    try {
      const parsed = cookie.parse(socket.handshake.headers?.cookie || '');
      const token =
        parsed[TOKEN_COOKIE] ||
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
      if (!token) return next(new Error('Unauthorized'));
      const payload = jwt.verify(token, jwtSecret);
      const id = normalizeEmpId(payload.id);
      if (!id) return next(new Error('Unauthorized'));
      socket.user = {
        id,
        role: payload.role,
        username: payload.username,
      };
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  chatNs.on('connection', (socket) => {
    const userId = socket.user.id;
    setOnline(userId, socket.id);
    socket.join(`user:${userId}`);
    broadcastPresence(chatNs, userId, true);

    socket.emit('chat:connected', {
      userId,
      onlineUserIds: [...onlineUsers.keys()],
    });

    socket.on('chat:join', async ({ conversationId }) => {
      try {
        const convId = Number(conversationId);
        if (!convId) return;
        await chatService.getConversationDetail(convId, userId);
        socket.join(`conv:${convId}`);
        socket.emit('chat:joined', { conversationId: convId });
      } catch (err) {
        socket.emit('chat:error', { message: err.message || 'Cannot join conversation' });
      }
    });

    socket.on('chat:leave', ({ conversationId }) => {
      const convId = Number(conversationId);
      if (convId) socket.leave(`conv:${convId}`);
    });

    socket.on('chat:typing', async ({ conversationId, isTyping }) => {
      try {
        const convId = Number(conversationId);
        if (!convId) return;
        await chatService.getConversationDetail(convId, userId);
        socket.to(`conv:${convId}`).emit('chat:typing', {
          conversationId: convId,
          userId,
          username: socket.user.username,
          isTyping: Boolean(isTyping),
        });
      } catch { /* ignore unauthorized typing */ }
    });

    socket.on('chat:send', async ({ conversationId, body, attachmentPath, attachmentName, attachmentMime }) => {
      try {
        const convId = Number(conversationId);
        const message = await chatService.sendMessage(convId, userId, {
          body,
          attachmentPath,
          attachmentName,
          attachmentMime,
        });

        await broadcastNewChatMessage(convId, message, userId);
        socket.emit('chat:sent', { conversationId: convId, message });
      } catch (err) {
        socket.emit('chat:error', { message: err.message || 'Failed to send message' });
      }
    });

    socket.on('chat:read', async ({ conversationId, messageId }) => {
      try {
        const convId = Number(conversationId);
        const result = await chatService.markConversationRead(convId, userId, messageId);
        socket.to(`conv:${convId}`).emit('chat:read', {
          conversationId: convId,
          userId,
          messageId: messageId ? Number(messageId) : null,
          unreadCount: result.unreadCount,
        });
        socket.emit('chat:read:ack', {
          conversationId: convId,
          unreadCount: result.unreadCount,
        });
      } catch (err) {
        socket.emit('chat:error', { message: err.message || 'Failed to mark read' });
      }
    });

    socket.on('disconnect', () => {
      setOffline(userId, socket.id);
      if (!isOnline(userId)) {
        broadcastPresence(chatNs, userId, false);
      }
    });
  });

  async function broadcastConversationPurged(conversationId, participantIds) {
    const convId = Number(conversationId);
    const payload = { conversationId: convId };
    chatNs.to(`conv:${convId}`).emit('chat:conversation:purged', payload);
    for (const pid of participantIds || []) {
      const id = normalizeEmpId(pid);
      if (id) chatNs.to(`user:${id}`).emit('chat:conversation:purged', payload);
    }
  }

  return { chatNs, onlineUsers, isOnline, broadcastNewChatMessage, broadcastConversationPurged };
}

module.exports = { attachChatSocket };
