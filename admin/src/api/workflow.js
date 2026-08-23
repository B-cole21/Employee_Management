import { API_BASE, apiFetch, authHeaders, authHeadersNoJson, parseApiResponse } from './http.js';

// ── Account Creation Workflow API ─────────────────────────────────────────────

export const submitEmployeeProfile = async (payload) => {
	const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
	const res = await apiFetch(`${API_BASE}/workflow/accounts/profile-request`, {
		method: 'POST',
		headers: isFormData ? authHeadersNoJson() : authHeaders(),
		body: isFormData ? payload : JSON.stringify(payload),
	});
	const data = await parseApiResponse(res);
	return data.data;
};

export const getCredentialsQueue = async () => {
	const res = await apiFetch(`${API_BASE}/workflow/accounts/credentials-queue`, {
		method: 'GET',
		headers: authHeaders(),
	});
	const data = await parseApiResponse(res);
	return Array.isArray(data.data) ? data.data : [];
};

export const assignAccountCredentials = async (id, payload) => {
	const empId = Number(id);
	if (!Number.isFinite(empId) || empId <= 0) {
		throw new Error('Invalid employee id for credential assignment');
	}
	const res = await apiFetch(`${API_BASE}/workflow/accounts/${empId}/credentials`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await parseApiResponse(res);
	return data.data;
};

// Face verification
export const verifyFace = async (faceImage) => {
	const res = await apiFetch(`${API_BASE}/face/verify`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify({ faceImage }),
	});
	const data = await res.json().catch(() => ({}));
	if (res.status === 413) {
		throw new Error('Photo is too large for the server. Please try again — the app will use a smaller capture.');
	}
	if (!res.ok || !data.success) {
		throw new Error(data.message || 'Face verification failed');
	}
	return data; // { verified, score, fallback?, message? }
};


