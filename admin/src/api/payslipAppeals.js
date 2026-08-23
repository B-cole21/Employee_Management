import { API_BASE, apiFetch, authHeaders, parseApiResponse } from './http.js';

// ── Employee ──────────────────────────────────────────────────────────────────

export const submitPayslipAppeal = async (payload) => {
	const res = await apiFetch(`${API_BASE}/employee/self/payslip-appeals`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to submit appeal');
	return data.data;
};

export const getSelfPayslipAppeals = async () => {
	const res = await apiFetch(`${API_BASE}/employee/self/payslip-appeals`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return Array.isArray(data.data) ? data.data : [];
};

// ── Payroll Officer ───────────────────────────────────────────────────────────

export const getPayrollPayslipAppeals = async (status) => {
	const q = status ? `?status=${encodeURIComponent(status)}` : '';
	const res = await apiFetch(`${API_BASE}/payroll/payslip-appeals${q}`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load appeals');
	return data.data;
};

export const getPayrollPayslipAppeal = async (id) => {
	const res = await apiFetch(`${API_BASE}/payroll/payslip-appeals/${id}`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load appeal');
	return data.data;
};

/** Payroll proposes a correction — NOT applied until HR approves. */
export const proposePayslipCorrection = async (appealId, payload) => {
	const res = await apiFetch(`${API_BASE}/payroll/payslip-appeals/${appealId}/propose`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to propose correction');
	return data.data;
};

/** Payroll dismisses an appeal (no changes needed). */
export const dismissPayslipAppeal = async (appealId, payload) => {
	const res = await apiFetch(`${API_BASE}/payroll/payslip-appeals/${appealId}/dismiss`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to dismiss appeal');
	return data.data;
};

// ── HR Manager ────────────────────────────────────────────────────────────────

export const getHrPendingCorrections = async () => {
	const res = await apiFetch(`${API_BASE}/hr/payslip-corrections`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load corrections');
	return data.data;
};

export const getHrCorrectionDetail = async (appealId) => {
	const res = await apiFetch(`${API_BASE}/hr/payslip-corrections/${appealId}`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load correction detail');
	return data.data;
};

export const approvePayslipCorrection = async (appealId, payload) => {
	const res = await apiFetch(`${API_BASE}/hr/payslip-corrections/${appealId}/approve`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to approve correction');
	return data.data;
};

export const rejectPayslipCorrection = async (appealId, payload) => {
	const res = await apiFetch(`${API_BASE}/hr/payslip-corrections/${appealId}/reject`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to reject correction');
	return data.data;
};
