import { API_BASE, apiFetch, authHeaders } from './http.js';

export const getPayrollDataRoster = async (month, year) => {
  const res = await apiFetch(
    `${API_BASE}/payroll/data/roster?month=${encodeURIComponent(month)}&year=${encodeURIComponent(year)}`,
    { headers: authHeaders() }
  );
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load roster');
  return data.data;
};

export const getEmployeePayrollContext = async (empId, month, year) => {
  const res = await apiFetch(
    `${API_BASE}/payroll/data/employee/${empId}?month=${encodeURIComponent(month)}&year=${encodeURIComponent(year)}`,
    { headers: authHeaders() }
  );
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to load employee payroll data');
  return data.data;
};

export const updatePayrollDetail = async (detailId, payload) => {
  const res = await apiFetch(`${API_BASE}/payroll/data/detail/${detailId}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to update payroll');
  return data.data;
};

export const generateEmployeePayroll = async (empId, month, year) => {
  const res = await apiFetch(`${API_BASE}/payroll/data/employee/${empId}/generate`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ month: Number(month), year: Number(year) }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to generate payroll');
  return data.data;
};

export const recalculatePayrollDetail = async (detailId, overrides = {}) => {
  const res = await apiFetch(`${API_BASE}/payroll/rejected/${detailId}/recalculate`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(overrides),
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || 'Failed to recalculate');
  return data.data;
};

export { deleteRejectedSalary as deletePayrollDetail } from './payrollRejected.js';
