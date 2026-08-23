import { API_BASE, apiFetch, authHeaders, authHeadersNoJson } from './http.js';
import { handleMaintenanceResponse } from './config.js';

export const getAdminSettings = async () => {
	const res = await apiFetch(`${API_BASE}/admin/settings`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch admin settings');
	return data.data;
};

export const updateAdminSettings = async (settings) => {
	const res = await apiFetch(`${API_BASE}/admin/settings`, {
		method: 'PUT',
		headers: authHeaders(),
		body: JSON.stringify({ settings }),
	});
	const data = await res.json();
	handleMaintenanceResponse(res, data);
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update admin settings');
	return data.data || true;
};

// Maintenance mode API
export const getMaintenanceStatus = async () => {
	const res = await apiFetch(`${API_BASE}/maintenance/status`, {
		headers: { Accept: 'application/json' },
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch maintenance status');
	return data.data;
};

export const getAdminMaintenance = async () => {
	const res = await apiFetch(`${API_BASE}/admin/maintenance`, { headers: authHeaders() });
	const data = await res.json();
	handleMaintenanceResponse(res, data);
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch maintenance settings');
	return data.data;
};

export const updateAdminMaintenance = async (payload) => {
	const res = await apiFetch(`${API_BASE}/admin/maintenance`, {
		method: 'PUT',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	handleMaintenanceResponse(res, data);
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update maintenance');
	return data.data;
};
