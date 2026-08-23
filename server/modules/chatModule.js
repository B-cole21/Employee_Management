'use strict';

const ChatService = require('./services/ChatService');
const ChatController = require('./controllers/ChatController');

function buildChatModule(pool) {
  const chatService = new ChatService(pool);
  const chatController = new ChatController(chatService);
  return { chatService, chatController };
}

module.exports = { buildChatModule };
