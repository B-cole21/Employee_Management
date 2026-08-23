/** System access roles (matches employees.role ENUM). */
export const SYSTEM_ROLES = [
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'HR_MANAGER', label: 'HR Manager' },
  { value: 'PAYROLL_OFFICER', label: 'Payroll Officer' },
  { value: 'ADMIN', label: 'Admin' },
];

export const canHrEditSystemRole = (actor) => {
  const r = String(actor || '').toUpperCase();
  return r === 'HR_MANAGER' || r === 'ADMIN';
};
