/** Salary / attendance policy (matches employees.salary_policy in DB). */

export const SALARY_POLICY_OPTIONS = [
  {
    value: 'ATTENDANCE_BASED',
    code: 'ATTENDANCE_BASED',
    label: 'Attendance-based',
    
  },
  {
    value: 'FIXED_STAFF',
    code: 'FIXED_STAFF',
    label: 'Fixed salary',
   
  },
];

/** True when employee must clock attendance (pay is attendance-based). */
export const isAttendanceBasedPolicy = (policy) => {
  const p = String(policy || 'ATTENDANCE_BASED').toUpperCase().replace(/-/g, '_');
  return p !== 'FIXED_STAFF';
};

export const getSalaryPolicyLabel = (policy) => {
  const opt = SALARY_POLICY_OPTIONS.find((o) => o.value === policy);
  return opt ? opt.label : policy || '—';
};

export const getSalaryPolicyHint = (policy) => {
  const opt = SALARY_POLICY_OPTIONS.find((o) => o.value === policy);
  return opt ? opt.hint : '';
};

/** When policy changes, derive attendance_required for forms. */
export const attendanceRequiredForPolicy = (policy) => isAttendanceBasedPolicy(policy);

export const getSalaryPolicyFromSession = () => {
  try {
    const u = JSON.parse(sessionStorage.getItem('userData') || '{}');
    return u.salary_policy || u.salaryPolicy || null;
  } catch {
    return null;
  }
};
