import { API_BASE, apiFetch, authHeaders, authHeadersNoJson, parseApiResponse } from './http.js';
import { handleMaintenanceResponse } from './config.js';

export const getMonthlySalary = async (month) => {
	const res = await apiFetch(`${API_BASE}/salary?month=${encodeURIComponent(month)}`, { headers: authHeaders() });
	const data = await res.json().catch(() => ({}));
	if (!res.ok || !data.success) {
		throw new Error(data.message || (res.status === 404 ? 'Salary API not found — restart the server' : 'Failed to load salary report'));
	}
	return data.data; // { workingDays, data: [...] }
};

export const generateMonthlySalary = async (month) => {
	const res = await apiFetch(`${API_BASE}/salary/generate?month=${encodeURIComponent(month)}`, {
		method: 'POST',
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to generate salary');
	return true;
};

export const generateCustomPayroll = async (month, year, employeeIds = null) => {
	const payload = { month: Number(month), year: Number(year) };
	if (Array.isArray(employeeIds) && employeeIds.length > 0) {
		payload.employeeIds = employeeIds.map((id) => Number(id));
	}
	const res = await apiFetch(`${API_BASE}/payroll/generate`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to generate payroll');
	return data.data;
};

function salaryExportQuery(month, employeeIds, { archive = false } = {}) {
	const q = new URLSearchParams({ month });
	if (employeeIds?.length) {
		q.set('employeeIds', employeeIds.map(String).join(','));
	}
	if (archive) {
		q.set('archive', '1');
	}
	return q.toString();
}

/** Months with HR-finalized payroll (for past-month salary download). */
export const getPayrollArchiveMonths = async () => {
	const res = await apiFetch(`${API_BASE}/salary/export/months`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	if (!res.ok || !data.success) {
		throw new Error(data.message || 'Failed to load payroll months');
	}
	return Array.isArray(data.data) ? data.data : [];
};

/** Preview HR-approved salaries that will be included in the next export. */
export const previewSalaryExport = async (month, employeeIds = null, { archive = false } = {}) => {
	const res = await apiFetch(
		`${API_BASE}/salary/export/preview?${salaryExportQuery(month, employeeIds, { archive })}`,
		{ headers: authHeaders() }
	);
	const data = await parseApiResponse(res);
	if (!res.ok || !data.success) {
		throw new Error(data.message || 'Failed to load export preview');
	}
	return data.data;
};

export const exportMonthlySalaryExcel = async (month, employeeIds = null, { archive = false } = {}) => {
	const res = await apiFetch(
		`${API_BASE}/salary/export?${salaryExportQuery(month, employeeIds, { archive })}`,
		{ headers: authHeaders() }
	);
	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		throw new Error(err.message || 'Failed to export salary excel');
	}
	const blob = await res.blob();
	return blob;
};

export const exportMonthlySalaryPdf = async (month, employeeIds = null, { archive = false } = {}) => {
	const res = await apiFetch(
		`${API_BASE}/salary/export/pdf?${salaryExportQuery(month, employeeIds, { archive })}`,
		{ headers: authHeaders() }
	);
	if (!res.ok) {
		const err = await res.json().catch(() => ({}));
		throw new Error(err.message || 'Failed to export salary PDF');
	}
	const blob = await res.blob();
	return blob;
};

// Leave Requests API
export const createLeaveRequest = async (payload) => {
	const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
	const res = await apiFetch(`${API_BASE}/leave-requests`, {
		method: 'POST',
		headers: isFormData ? authHeadersNoJson() : authHeaders(),
		body: isFormData ? payload : JSON.stringify(payload),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to create leave request');
	return data.data;
};

export const getSelfLeaveRequests = async () => {
	const res = await apiFetch(`${API_BASE}/leave-requests/self`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch leave requests');
	return data.data;
};

export const getAllLeaveRequests = async (status) => {
	const params = new URLSearchParams();
	if (status) params.set('status', status);
	const qs = params.toString();
	const url = qs ? `${API_BASE}/leave-requests?${qs}` : `${API_BASE}/leave-requests`;
	const res = await apiFetch(url, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch leave requests');
	return data.data;
};

export const approveLeaveRequest = async (id, approvedLeaveType) => {
	const res = await apiFetch(`${API_BASE}/leave-requests/${id}/approve`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify({ approvedLeaveType }),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to approve leave request');
	return true;
};

export const rejectLeaveRequest = async (id, rejectionReason) => {
	const res = await apiFetch(`${API_BASE}/leave-requests/${id}/reject`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify({ rejectionReason }),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to reject leave request');
	return true;
};

export const getLeaveAuditTrail = async (id) => {
	const res = await apiFetch(`${API_BASE}/leave-requests/${id}/audit`, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch audit trail');
	return data.data;
};

export const downloadLeaveCertificate = async (id, employeeName) => {
	const res = await apiFetch(`${API_BASE}/leave-requests/${id}/certificate`);
	if (!res.ok) {
		const data = await res.json().catch(() => ({}));
		throw new Error(data.message || 'Failed to download certificate');
	}
	const blob = await res.blob();
	const url  = URL.createObjectURL(blob);
	const a    = document.createElement('a');
	a.href     = url;
	a.download = `leave_certificate_${(employeeName || 'employee').replace(/\s+/g, '_')}_${id}.png`;
	a.click();
	URL.revokeObjectURL(url);
};

// Bonuses API (approval workflow)
export const createBonus = async (payload) => {
	const res = await apiFetch(`${API_BASE}/bonuses`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await parseApiResponse(res);
	return data.data;
};

export const getAllBonuses = async (employeeId, status) => {
	const params = new URLSearchParams();
	if (employeeId) params.set('employeeId', String(employeeId));
	if (status) params.set('status', String(status));
	const qs = params.toString();
	const url = qs ? `${API_BASE}/bonuses?${qs}` : `${API_BASE}/bonuses`;
	const res = await apiFetch(url, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return data.data;
};

export const getPendingBonuses = async () => {
	const res = await apiFetch(`${API_BASE}/bonuses/pending`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return data.data;
};

export const getPendingBonusCount = async () => {
	const res = await apiFetch(`${API_BASE}/bonuses/pending/count`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return Number(data.data?.count ?? 0);
};

export const approveBonus = async (id) => {
	const res = await apiFetch(`${API_BASE}/bonuses/${id}/approve`, {
		method: 'POST',
		headers: authHeaders(),
	});
	const data = await parseApiResponse(res);
	return data.data;
};

export const rejectBonus = async (id, rejectionReason) => {
	const res = await apiFetch(`${API_BASE}/bonuses/${id}/reject`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify({ rejectionReason }),
	});
	const data = await parseApiResponse(res);
	return data.data;
};

export const updateBonus = async (id, payload) => {
	const res = await apiFetch(`${API_BASE}/bonuses/${id}`, {
		method: 'PUT',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	await parseApiResponse(res);
	return true;
};

export const resubmitBonus = async (id, payload) => {
	const res = await apiFetch(`${API_BASE}/bonuses/${id}/resubmit`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(payload),
	});
	const data = await parseApiResponse(res);
	return data.data;
};

export const deleteBonus = async (id) => {
	const res = await apiFetch(`${API_BASE}/bonuses/${id}`, {
		method: 'DELETE',
		headers: authHeaders(),
	});
	await parseApiResponse(res);
	return true;
};

export const getSelfBonuses = async () => {
	const res = await apiFetch(`${API_BASE}/bonuses/self`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return data.data;
};

export const getDashboardStats = async () => {
	const res = await apiFetch(`${API_BASE}/dashboard/stats`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return data.data;
};

// Payroll Officer: get approved attendance for a month
export const getApprovedAttendance = async (month, year, employeeIds = null) => {
	let url = `${API_BASE}/payroll/attendance/approved?month=${month}&year=${year}`;
	if (Array.isArray(employeeIds) && employeeIds.length > 0) {
		url += `&employeeIds=${employeeIds.join(',')}`;
	}
	const res = await apiFetch(url, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch approved attendance');
	const payload = data.data;
	if (payload && Array.isArray(payload.items)) return payload;
	if (Array.isArray(payload)) return { items: payload, meta: null };
	return { items: [], meta: null };
};

// Payroll Officer: calculate salary for one employee
export const calculateEmployeeSalary = async (empId, month, year) => {
	const res = await apiFetch(`${API_BASE}/payroll/salary/calculate?empId=${empId}&month=${month}&year=${year}`, {
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to calculate salary');
	return data.data;
};

// Payroll Officer: preview salaries before generating payroll
export const previewPayroll = async (month, year, employeeIds = null) => {
	let url = `${API_BASE}/payroll/preview?month=${month}&year=${year}`;
	if (Array.isArray(employeeIds) && employeeIds.length > 0) {
		url += `&employeeIds=${employeeIds.join(',')}`;
	}
	const res = await apiFetch(url, { headers: authHeaders() });
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to preview payroll');
	return data.data;
};

export const getPayrollMonthStatus = async (month, year) => {
	const res = await apiFetch(
		`${API_BASE}/payroll/month-status?month=${encodeURIComponent(month)}&year=${encodeURIComponent(year)}`,
		{ headers: authHeaders() }
	);
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load payroll status');
	return data.data;
};

// Payroll Officer: get payslip for one employee
export const getPayslip = async (empId, month, year) => {
	const res = await apiFetch(`${API_BASE}/payroll/payslip?empId=${empId}&month=${month}&year=${year}`, {
		headers: authHeaders(),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to fetch payslip');
	return data.data;
};

// Payroll Officer: lock/finalize payroll for a month
export const lockPayroll = async (month, year, employeeIds = null) => {
	const body = { month: Number(month), year: Number(year) };
	if (employeeIds && employeeIds.length) body.employeeIds = employeeIds;
	const res = await apiFetch(`${API_BASE}/payroll/lock`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify(body),
	});
	const data = await res.json();
	if (!res.ok || !data.success) throw new Error(data.message || 'Failed to lock payroll');
	return true;
};

// Admin: payroll calculated by payroll officer — review and approve only
export const getAdminPayrollPending = async () => {
	const res = await apiFetch(`${API_BASE}/admin/payroll/pending`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return data.data;
};

export const getAdminPayrollReview = async (month, year) => {
	const res = await apiFetch(
		`${API_BASE}/admin/payroll/review?month=${encodeURIComponent(month)}&year=${encodeURIComponent(year)}`,
		{ headers: authHeaders() }
	);
	const data = await parseApiResponse(res);
	return data.data;
};

export const approveAdminPayroll = async (month, year) => {
  const res = await apiFetch(`${API_BASE}/admin/payroll/approve`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ month: Number(month), year: Number(year) }),
  });
  const data = await parseApiResponse(res);
  return data.data;
};

export const approveAdminPayrollEmployees = async (month, year, employeeIds) => {
  const res = await apiFetch(`${API_BASE}/admin/payroll/approve-employees`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ month: Number(month), year: Number(year), employeeIds }),
  });
  const data = await parseApiResponse(res);
  return data.data;
};

export const rejectAdminPayroll = async (month, year, rejectionReason) => {
  const res = await apiFetch(`${API_BASE}/admin/payroll/reject`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ month: Number(month), year: Number(year), rejectionReason }),
  });
  const data = await parseApiResponse(res);
  return data.data;
};

export const rejectAdminPayrollEmployees = async (month, year, employeeIds, rejectionReason) => {
  const res = await apiFetch(`${API_BASE}/admin/payroll/reject-employees`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ month: Number(month), year: Number(year), employeeIds, rejectionReason }),
  });
  const data = await parseApiResponse(res);
  return data.data;
};

export const getPayrollRules = async () => {
	const res = await apiFetch(`${API_BASE}/payroll/rules`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return data.data;
};

export const submitPayrollRules = async (rules) => {
	const res = await apiFetch(`${API_BASE}/payroll/rules`, {
		method: 'PUT',
		headers: authHeaders(),
		body: JSON.stringify(rules),
	});
	const data = await parseApiResponse(res);
	return data.data;
};

export const getAdminPayrollRulesReview = async () => {
	const res = await apiFetch(`${API_BASE}/admin/payroll/rules/review`, { headers: authHeaders() });
	const data = await parseApiResponse(res);
	return data.data;
};

export const approveAdminPayrollRules = async () => {
	const res = await apiFetch(`${API_BASE}/admin/payroll/rules/approve`, {
		method: 'POST',
		headers: authHeaders(),
	});
	const data = await parseApiResponse(res);
	return data.data;
};

export const rejectAdminPayrollRules = async (rejectionReason) => {
	const res = await apiFetch(`${API_BASE}/admin/payroll/rules/reject`, {
		method: 'POST',
		headers: authHeaders(),
		body: JSON.stringify({ rejectionReason }),
	});
	const data = await parseApiResponse(res);
	return data.data;
};
