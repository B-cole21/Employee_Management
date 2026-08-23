import { API_BASE, apiFetch, authHeaders, authHeadersNoJson } from './http.js';
import { handleMaintenanceResponse } from './config.js';

export const getEmployees = async () => {
	const res = await apiFetch(`${API_BASE}/employees`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch employees');
	return data.data;
};

/**
 * Search active (non-deactivated) employees by ID, username, or name.
 * Used in bonus/payroll forms to prevent selecting inactive accounts.
 * @param {string} q - search term (numeric ID, username, or name fragment)
 */
export const searchActiveEmployees = async (q = '') => {
	const params = new URLSearchParams({ activeOnly: 'true' });
	if (q) params.set('q', q);
	const res = await apiFetch(`${API_BASE}/employees?${params.toString()}`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to search employees');
	return data.data;
};

export const createEmployee = async (payload) => {
	const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
	const res = await apiFetch(`${API_BASE}/employees`, {
		method: 'POST',
		headers: isFormData ? authHeadersNoJson() : authHeaders(),
		body: isFormData ? payload : JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to create employee');
	return data.data;
};

export const updateEmployee = async (id, payload) => {
	const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
	const res = await apiFetch(`${API_BASE}/employees/${id}`, {
		method: 'PUT',
		headers: isFormData ? authHeadersNoJson() : authHeaders(),
		body: isFormData ? payload : JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update employee');
	return true;
};

export const deleteEmployee = async (id) => {
	// Soft delete — deactivates instead of removing
	const res = await apiFetch(`${API_BASE}/employees/${id}/deactivate`, {
		method: 'PUT',
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to deactivate employee');
	return true;
};

export const deactivateEmployee = async (id) => {
	const res = await apiFetch(`${API_BASE}/employees/${id}/deactivate`, {
		method: 'PUT',
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to deactivate employee');
	return true;
};

export const reactivateEmployee = async (id) => {
	const res = await apiFetch(`${API_BASE}/employees/${id}/reactivate`, {
		method: 'PUT',
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to reactivate employee');
	return true;
};

export const terminateEmployee = async (id) => {
	const res = await apiFetch(`${API_BASE}/employees/${id}/terminate`, {
		method: 'PUT',
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to terminate employee');
	return true;
};

