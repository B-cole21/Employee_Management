/** Payroll detail fields for forms (API uses snake_case). */
export const PAYROLL_DETAIL_FIELDS = [
  { key: 'baseSalary', api: 'base_salary', label: 'Base Salary', type: 'money' },
  { key: 'paidDays', api: 'paid_days', label: 'Paid Days', type: 'days' },
  { key: 'presentDays', api: 'present_days', label: 'Present Days', type: 'days' },
  { key: 'lateDays', api: 'late_days', label: 'Late Days', type: 'days' },
  { key: 'halfDays', api: 'half_days', label: 'Half Days', type: 'days' },
  { key: 'leaveApprovedDays', api: 'leave_approved_days', label: 'Approved Leave Days', type: 'days' },
  { key: 'absentDays', api: 'absent_days', label: 'Absent Days', type: 'days' },
  { key: 'gross', api: 'gross', label: 'Gross Pay', type: 'money' },
  { key: 'bonus', api: 'bonus', label: 'Bonus', type: 'money' },
  { key: 'pensionEmployee', api: 'pension_employee', label: 'Pension (Employee)', type: 'money' },
  { key: 'pensionEmployer', api: 'pension_employer', label: 'Pension (Employer)', type: 'money' },
  { key: 'taxableIncome', api: 'taxable_income', label: 'Taxable Income', type: 'money' },
  { key: 'incomeTax', api: 'income_tax', label: 'Income Tax', type: 'money' },
  { key: 'absenceDeduction', api: 'absence_deduction', label: 'Absence Deduction', type: 'money' },
  { key: 'latePenalty', api: 'late_penalty', label: 'Late Penalty', type: 'money' },
  { key: 'earlyPenalty', api: 'early_penalty', label: 'Early Penalty', type: 'money' },
  { key: 'deductions', api: 'deductions', label: 'Total Deductions', type: 'money' },
  { key: 'unpaidLeaveDays', api: 'unpaid_leave_days', label: 'Unpaid Leave Days', type: 'days' },
  { key: 'unpaidLeaveDeduction', api: 'unpaid_leave_deduction', label: 'Unpaid Leave Deduction', type: 'money' },
  { key: 'netSalary', api: 'net_salary', label: 'Net Salary', type: 'money' },
];

export const fmtPayrollNum = (v) =>
  v == null || v === ''
    ? '—'
    : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
