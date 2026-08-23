import { API_BASE, apiFetch, authHeaders } from './http.js';

export const getRejectedSalaries = async (month = null, year = null) => {
	let url = `${API_BASE}/payroll/rejected`;
	if (month && year) {
		url += `?month=${encodeURIComponent(month)}&year=${encodeURIComponent(year)}`;
	}
	const res = await apiFetch(url, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load rejected salaries');
	return data.data;
};

export const getRejectedSalary = async (detailId) => {
	const res = await apiFetch(`${API_BASE}/payroll/rejected/${detailId}`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load rejected salary');
	return data.data;
};

export const updateRejectedSalary = async (detailId, payload) => {
	const res = await apiFetch(`${API_BASE}/payroll/rejected/${detailId}`, {
		method: 'PUT',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update rejected salary');
	return data.data;
};

export const recalculateRejectedSalary = async (detailId, overrides = {}) => {
	const res = await apiFetch(`${API_BASE}/payroll/rejected/${detailId}/recalculate`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(overrides || {}),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to recalculate salary');
	return data.data;
};

export const resubmitRejectedSalary = async (detailId) => {
	const res = await apiFetch(`${API_BASE}/payroll/rejected/${detailId}/resubmit`, {
		method: 'POST',
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to resubmit salary');
	return data.data;
};

export const resubmitRejectedSalariesBulk = async (month, year, detailIds = null) => {
	const body = { month: Number(month), year: Number(year) };
	if (Array.isArray(detailIds) && detailIds.length) body.detailIds = detailIds;
	const res = await apiFetch(`${API_BASE}/payroll/rejected/resubmit-bulk`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(body),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to resubmit salaries');
	return data.data;
};

export const deleteRejectedSalary = async (detailId) => {
	const res = await apiFetch(`${API_BASE}/payroll/rejected/${detailId}`, {
		method: 'DELETE',
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to delete rejected salary');
	return data.data;
};
