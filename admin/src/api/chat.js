import { SOCKET_URL } from './config.js';
import { API_BASE, apiFetch, apiFetchWithRetry, authHeaders, authHeadersNoJson } from './http.js';

const uploadsOrigin = () => {
  if (SOCKET_URL) return SOCKET_URL.replace(/\/$/, '');
  return typeof window !== 'undefined' ? window.location.origin : '';
};

export const getCurrentUserId = () => {
  const stored = sessionStorage.getItem('userId');
  if (stored) {
    const n = Number(stored);
    if (Number.isFinite(n) && n > 0) return n;
  }
  try {
    const u = JSON.parse(sessionStorage.getItem('userData') || '{}');
    const n = Number(u.id || u.emp_id);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
};

export const uploadUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  const base = uploadsOrigin();
  return `${base}${path.startsWith('/') ? '' : '/'}${path.replace(/^\/uploads\//, '/uploads/')}`;
};

export const getChatConversations = async (q = '') => {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  const res = await apiFetchWithRetry(`${API_BASE}/chat/conversations${qs}`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load conversations');
  return data.data;
};

/** Poll helper: returns null on 401/403 without throwing (avoids noisy errors when session is stale). */
export const pollChatConversations = async (q = '') => {
  const qs = q ? `?q=${encodeURIComponent(q)}` : '';
  const res = await apiFetch(`${API_BASE}/chat/conversations${qs}`, { headers: authHeaders() });
  if (res.status === 401 || res.status === 403) return null;
  const data = await res.json();
  if (!res.ok || !data.success) return null;
  return data.data;
};

export const getChatConversation = async (conversationId) => {
  const res = await apiFetch(`${API_BASE}/chat/conversations/${conversationId}`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load conversation');
  return data.data;
};

export const getChatUnreadTotal = async () => {
  const res = await apiFetchWithRetry(`${API_BASE}/chat/conversations/unread`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load unread count');
  return data.data.unreadTotal;
};

export const createDirectChat = async (recipientId) => {
  const res = await apiFetch(`${API_BASE}/chat/conversations/direct`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ recipientId }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to start conversation');
  return data.data;
};

export const postChatMessage = async (conversationId, { body, attachmentPath, attachmentName, attachmentMime }) => {
  const res = await apiFetch(`${API_BASE}/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ body, attachmentPath, attachmentName, attachmentMime }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to send message');
  return data.data;
};

export const getChatMessages = async (conversationId, { before, limit } = {}) => {
  const params = new URLSearchParams();
  if (before) params.set('before', before);
  if (limit) params.set('limit', limit);
  const qs = params.toString() ? `?${params}` : '';
  const res = await apiFetch(`${API_BASE}/chat/conversations/${conversationId}/messages${qs}`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load messages');
  return data.data;
};

export const markChatRead = async (conversationId, messageId) => {
  const res = await apiFetch(`${API_BASE}/chat/conversations/${conversationId}/read`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ messageId }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to mark as read');
  return data.data;
};

export const searchChatUsers = async (q) => {
  const res = await apiFetch(`${API_BASE}/chat/users/search?q=${encodeURIComponent(q)}`, {
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Search failed');
  return data.data;
};

export const deleteChatMessage = async (messageId) => {
  const res = await apiFetch(`${API_BASE}/chat/messages/${messageId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to delete message');
  return data.data;
};

export const deleteChatConversation = async (conversationId) => {
  const res = await apiFetch(`${API_BASE}/chat/conversations/${conversationId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to delete conversation');
  return data.data;
};

export const uploadChatAttachment = async (conversationId, file) => {
  const fd = new FormData();
  fd.append('file', file);
  const res = await apiFetch(`${API_BASE}/chat/conversations/${conversationId}/attachments`, {
    method: 'POST',
    headers: authHeadersNoJson(),
    body: fd,
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Upload failed');
  return data.data;
};
