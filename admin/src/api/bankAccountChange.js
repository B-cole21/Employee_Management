import { API_BASE, apiFetch, authHeaders } from './http.js';

export const getSelfBankChange = async () => {
  const res = await apiFetch(`${API_BASE}/employee/self/bank-change`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load bank details');
  return data.data;
};

export const submitBankChangeRequest = async (payload) => {
  const res = await apiFetch(`${API_BASE}/employee/self/bank-change`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to submit request');
  return data.data;
};

export const getHrBankChangeRequests = async (status = 'pending', yearMonth = '') => {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (yearMonth) params.set('yearMonth', yearMonth);
  const qs = params.toString();
  const res = await apiFetch(`${API_BASE}/hr/bank-change-requests${qs ? '?' + qs : ''}`, { headers: authHeaders() });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load requests');
  return data.data;
};

export const approveBankChangeRequest = async (id) => {
  const res = await apiFetch(`${API_BASE}/hr/bank-change-requests/${id}/approve`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to approve');
  return data.data;
};

export const rejectBankChangeRequest = async (id, reason) => {
  const res = await apiFetch(`${API_BASE}/hr/bank-change-requests/${id}/reject`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ reason }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to reject');
  return data.data;
};
