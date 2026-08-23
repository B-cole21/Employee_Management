import { io } from 'socket.io-client';
import { getCurrentUserId } from '../api/client';
import {
  cancelScheduledSocketDisconnect,
  getSocketServerUrl,
  isBackendReachable,
  scheduleSocketDisconnect,
} from './socketBase';

let chatSocket = null;
let boundUserId = null;
const teardownTimer = { current: null };
const listeners = new Map();

function emitLocal(event, payload) {
  const set = listeners.get(event);
  if (set) set.forEach((fn) => fn(payload));
}

export function onChatEvent(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => listeners.get(event)?.delete(handler);
}

function attachSocketListeners() {
  if (!chatSocket) return;
  const relay = (event) => {
    chatSocket.off(event);
    chatSocket.on(event, (payload) => emitLocal(event, payload));
  };
  [
    'chat:connected',
    'chat:message',
    'chat:notify',
    'chat:typing',
    'chat:presence',
    'chat:read',
    'chat:read:ack',
    'chat:sent',
    'chat:error',
    'chat:joined',
    'chat:conversation:purged',
  ].forEach(relay);
}

export async function connectChatSocket() {
  cancelScheduledSocketDisconnect(teardownTimer);

  const userId = getCurrentUserId();
  if (!userId) return null;

  if (chatSocket && boundUserId === userId && chatSocket.connected) return chatSocket;

  const reachable = await isBackendReachable();
  if (!reachable) return null;

  if (chatSocket && boundUserId !== userId) {
    try {
      chatSocket.removeAllListeners();
      if (chatSocket.connected) chatSocket.disconnect();
      else chatSocket.close();
    } catch { /* ignore */ }
    chatSocket = null;
    boundUserId = null;
  }

  if (!chatSocket) {
    const origin = getSocketServerUrl();
    chatSocket = io(`${origin}/chat`, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      withCredentials: true,
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: 10,
    });

    chatSocket.on('connect_error', () => {
      /* silent */
    });
  }

  boundUserId = userId;
  attachSocketListeners();

  if (!chatSocket.connected) {
    chatSocket.connect();
  }

  return chatSocket;
}

export function disconnectChatSocket() {
  scheduleSocketDisconnect(
    () => chatSocket,
    (v) => { chatSocket = v; },
    teardownTimer
  );
  boundUserId = null;
}

export function getChatSocket() {
  return chatSocket;
}

export function joinConversation(conversationId) {
  connectChatSocket();
  chatSocket?.emit('chat:join', { conversationId: Number(conversationId) });
}

export function leaveConversation(conversationId) {
  chatSocket?.emit('chat:leave', { conversationId: Number(conversationId) });
}

export function sendChatMessage(payload) {
  chatSocket?.emit('chat:send', payload);
}

export function emitTyping(conversationId, isTyping) {
  chatSocket?.emit('chat:typing', { conversationId: Number(conversationId), isTyping });
}

export function emitRead(conversationId, messageId) {
  chatSocket?.emit('chat:read', { conversationId: Number(conversationId), messageId });
}
