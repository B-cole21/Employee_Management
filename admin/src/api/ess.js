import { API_BASE, apiFetch, authHeaders, authHeadersNoJson } from './http.js';
import { handleMaintenanceResponse } from './config.js';

// ── Employee Self-Service (ESS) API ──────────────────────────────────────────

export const getSelfProfile = async () => {
	const res = await apiFetch(`${API_BASE}/employee/self/profile`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch profile');
	return data.data;
};

export const getSelfPayslips = async () => {
	const res = await apiFetch(`${API_BASE}/employee/self/payslips`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch payslips');
	return data.data;
};

export const getSelfAttendance = async ({ month, gcYear, gcMonth } = {}) => {
	const params = new URLSearchParams();
	if (gcYear != null && gcMonth != null) {
		params.set('gcYear', String(gcYear));
		params.set('gcMonth', String(gcMonth));
	} else if (month) {
		params.set('month', month);
	}
	const qs = params.toString();
	const url = qs
		? `${API_BASE}/employee/self/attendance?${qs}`
		: `${API_BASE}/employee/self/attendance`;
	const res = await apiFetch(url, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch attendance');
	return data.data;
};

export const getSelfLeaveHistory = async () => {
	const res = await apiFetch(`${API_BASE}/employee/self/leave`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch leave history');
	return data.data;
};

export const submitLeaveRequest = async (formData) => {
	const res = await apiFetch(`${API_BASE}/employee/self/leave`, {
		method: 'POST',
		headers: authHeadersNoJson(),
		body: formData,
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to submit leave request');
	return data.data;
};
