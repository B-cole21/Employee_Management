import { API_BASE, apiFetch, authHeaders, authHeadersNoJson } from './http.js';
import { handleMaintenanceResponse } from './config.js';

export const getAttendance = async (date) => {
	const url = date ? `${API_BASE}/attendance?date=${encodeURIComponent(date)}` : `${API_BASE}/attendance`;
	const res = await apiFetch(url, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch attendance');
	return data.data;
};

export const createAttendance = async (payload) => {
	const res = await apiFetch(`${API_BASE}/attendance`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to create attendance');
	return true;
};

export const updateAttendance = async (id, payload) => {
	const res = await apiFetch(`${API_BASE}/attendance/${id}`, {
		method: 'PUT',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update attendance');
	return true;
};

export const deleteAttendance = async (id) => {
	const res = await apiFetch(`${API_BASE}/attendance/${id}`, {
		method: 'DELETE',
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to delete attendance');
	return true;
};

// HR: monthly workflow statuses + summaries
export const getAttendanceWorkflow = async (month, year) => {
	const res = await apiFetch(
		`${API_BASE}/hr/attendance/workflow?month=${Number(month)}&year=${Number(year)}`,
		{ headers: authHeaders() }
	);
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load attendance workflow');
	return data.data;
};

// HR: full month attendance for all employees (overall review before approve)
export const getAttendanceReviewAll = async (month, year) => {
	const res = await apiFetch(
		`${API_BASE}/hr/attendance/review-all?month=${Number(month)}&year=${Number(year)}`,
		{ headers: authHeaders() }
	);
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load overall attendance review');
	return data.data;
};

// HR: full month attendance for one employee (review before approve)
export const getAttendanceReview = async (month, year, employeeId) => {
	const res = await apiFetch(
		`${API_BASE}/hr/attendance/review?month=${Number(month)}&year=${Number(year)}&employeeId=${Number(employeeId)}`,
		{ headers: authHeaders() }
	);
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load attendance review');
	return data.data;
};

// HR: submit attendance for a month (HR Manager workflow step 1)
export const submitAttendanceMonth = async (month, year, employeeIds = null) => {
	const payload = { month: Number(month), year: Number(year) };
	if (Array.isArray(employeeIds) && employeeIds.length > 0) {
		payload.employeeIds = employeeIds.map((id) => Number(id));
	}
	const res = await apiFetch(`${API_BASE}/hr/attendance/submit`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to submit attendance');
	return data.data;
};

// HR: attendance approval by month (custom or all)
export const approveAttendanceMonth = async (month, year, employeeIds = null) => {
	const payload = { month: Number(month), year: Number(year) };
	if (Array.isArray(employeeIds) && employeeIds.length > 0) {
		payload.employeeIds = employeeIds.map((id) => Number(id));
	}
	const res = await apiFetch(`${API_BASE}/hr/attendance/approve`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to approve attendance');
	return data.data;
};

const attendanceNoCache = () => ({
	cache: 'no-store',
	headers: {
		...authHeaders(),
		'Cache-Control': 'no-cache',
		Pragma: 'no-cache',
	},
});

// Employee self attendance
export const getSelfTodayAttendance = async () => {
	const res = await apiFetch(`${API_BASE}/attendance/self/today?_=${Date.now()}`, {
		...attendanceNoCache(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch today attendance');
	return data.data; // may be null
};

export const clockInSelf = async () => {
	const res = await apiFetch(`${API_BASE}/attendance/self/clock-in`, { method: 'POST', headers: authHeaders() });
	const data = await res.json().catch(() => ({}));
	if (!res.ok || !data.success) throw new Error(data.message || 'Clock-in failed');
	return data.data || true;
};

export const clockOutSelf = async () => {
	const res = await apiFetch(`${API_BASE}/attendance/self/clock-out`, { method: 'POST', headers: authHeaders() });
	const data = await res.json().catch(() => ({}));
	if (!res.ok || !data.success) throw new Error(data.message || 'Clock-out failed');
	return data.data || true;
};

export const getAttendanceSettings = async () => {
	const res = await apiFetch(`${API_BASE}/attendance/settings?_=${Date.now()}`, {
		...attendanceNoCache(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch clock settings');
	return data.data;
};

// HR: company closed days (holidays)
export const getClosedDays = async (yearMonth) => {
  const res = await apiFetch(
    `${API_BASE}/hr/closed-days?yearMonth=${encodeURIComponent(yearMonth)}`,
    { headers: authHeaders() }
  );
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load closed days');
  return data.data;
};

export const addClosedDay = async (date, title = '') => {
  const res = await apiFetch(`${API_BASE}/hr/closed-days`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ date, title }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to add closed day');
  return true;
};

export const removeClosedDay = async (date) => {
  const res = await apiFetch(`${API_BASE}/hr/closed-days/${encodeURIComponent(date)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to remove closed day');
  return true;
};

export const updateSelfCredentials = async ({ username, email, currentPassword, newPassword }) => {
	const res = await apiFetch(`${API_BASE}/self/credentials`, {
		method: 'PUT',
		headers: authHeaders(),
		body: JSON.stringify({ username, email, currentPassword, newPassword }),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update credentials');
	return data.data;
};

