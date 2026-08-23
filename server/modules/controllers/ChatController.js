'use strict';

const { AppError } = require('../core/AppError');

class ChatController {
  constructor(chatService) {
    this.service = chatService;
  }

  handleError(res, err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code });
    }
    console.error('[ChatController]', err);
    return res.status(500).json({ success: false, message: 'Server error' });
  }

  listConversations = async (req, res) => {
    try {
      const data = await this.service.listConversations(req.user.id, req.query.q);
      const unreadTotal = await this.service.getUnreadTotal(req.user.id);
      return res.json({ success: true, data: { conversations: data, unreadTotal } });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  createDirect = async (req, res) => {
    try {
      const data = await this.service.createDirectConversation(
        req.user.id,
        req.body.recipientId
      );
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getConversation = async (req, res) => {
    try {
      const data = await this.service.getConversationDetail(
        Number(req.params.id),
        req.user.id
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  getMessages = async (req, res) => {
    try {
      const data = await this.service.getMessages(Number(req.params.id), req.user.id, {
        beforeId: req.query.before,
        limit: req.query.limit,
      });
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  sendMessage = async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const senderId = Number(req.user.id);
      const data = await this.service.sendMessage(convId, senderId, {
        body: req.body.body,
        attachmentPath: req.body.attachmentPath,
        attachmentName: req.body.attachmentName,
        attachmentMime: req.body.attachmentMime,
      });
      const broadcast = req.app.locals.broadcastChatMessage;
      if (typeof broadcast === 'function') {
        await broadcast(convId, data, senderId);
      }
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  markRead = async (req, res) => {
    try {
      const data = await this.service.markConversationRead(
        Number(req.params.id),
        req.user.id,
        req.body.messageId
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  searchUsers = async (req, res) => {
    try {
      const data = await this.service.searchUsers(req.user.id, req.query.q, req.user.role);
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  deleteMessage = async (req, res) => {
    try {
      const data = await this.service.deleteMessage(
        Number(req.params.messageId),
        Number(req.user.id)
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  deleteConversation = async (req, res) => {
    try {
      const data = await this.service.deleteConversationForUser(
        Number(req.params.id),
        Number(req.user.id)
      );
      return res.json({ success: true, data });
    } catch (err) {
      return this.handleError(res, err);
    }
  };

  unreadTotal = async (req, res) => {
    try {
      const unreadTotal = await this.service.getUnreadTotal(req.user.id);
      return res.json({ success: true, data: { unreadTotal } });
    } catch (err) {
      return this.handleError(res, err);
    }
  };
}

module.exports = ChatController;
