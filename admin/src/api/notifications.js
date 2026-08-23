import { API_BASE, apiFetch, apiFetchWithRetry, authHeaders, authHeadersNoJson } from './http.js';
import { handleMaintenanceResponse } from './config.js';

// ── Notifications API ─────────────────────────────────────────────────────────

export const getNotifications = async () => {
  const res = await apiFetch(`${API_BASE}/notifications`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch notifications');
  return data.data;
};

export const getUnreadNotificationCount = async () => {
  const res = await apiFetchWithRetry(`${API_BASE}/notifications/unread-count`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch unread count');
  return data.data.count;
};

export const markNotificationRead = async (id) => {
  const res = await apiFetch(`${API_BASE}/notifications/${id}/read`, { method: 'PATCH', headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to mark notification read');
  return true;
};

export const markAllNotificationsRead = async () => {
  const res = await apiFetch(`${API_BASE}/notifications/read-all`, { method: 'PATCH', headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to mark all notifications read');
  return true;
};

export const deleteNotification = async (id) => {
  const res = await apiFetch(`${API_BASE}/notifications/${id}`, { method: 'DELETE', headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to delete notification');
  return true;
};
