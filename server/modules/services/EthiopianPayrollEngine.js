'use strict';

const { inferYearMonthFromRows } = require('./attendanceHelpers');

const DEFAULT_CONFIG = {
  workingDays: 26,
  hoursPerDay: 8,
  pensionEmployeeRate: 0.07,
  pensionEmployerRate: 0.11,
  latePenaltyRate: 0.25,
  halfDayPenaltyRate: 0.5,
  minimumPaidDays: 0,
  taxBrackets: [
    { from: 0, rate: 0, base: 0 },
    { from: 600, rate: 0.1, base: 0 },
    { from: 1650, rate: 0.15, base: 105 },
    { from: 3200, rate: 0.2, base: 337.5 },
    { from: 5250, rate: 0.25, base: 747.5 },
    { from: 7800, rate: 0.3, base: 1385 },
    { from: 10900, rate: 0.35, base: 2315 },
  ],
};

function mergeConfig(config) {
  if (!config) return { ...DEFAULT_CONFIG, taxBrackets: DEFAULT_CONFIG.taxBrackets.map((b) => ({ ...b })) };
  return {
    ...DEFAULT_CONFIG,
    ...config,
    taxBrackets: (config.taxBrackets || DEFAULT_CONFIG.taxBrackets).map((b) => ({ ...b })),
  };
}

/**
 * Compute income tax from configurable PAYE brackets.
 * Each bracket: tax = base + (taxableIncome - from) * rate when taxableIncome > from
 */
function computeIncomeTax(taxableIncome, config) {
  const cfg = mergeConfig(config);
  if (taxableIncome <= 0) return 0;
  const brackets = [...cfg.taxBrackets].sort((a, b) => b.from - a.from);
  for (const bracket of brackets) {
    if (taxableIncome > bracket.from) {
      return round2(bracket.base + (taxableIncome - bracket.from) * bracket.rate);
    }
  }
  return 0;
}

function computeFixedStaff(employee, summary, bonuses = 0, config) {
  const cfg = mergeConfig(config);
  const gross = Number(employee.base_salary) || 0;
  const dailyRate = gross / cfg.workingDays;
  const absentDays = Number(summary.absent_days) || 0;
  const lateDays = Number(summary.late_days) || 0;
  const halfDays = Number(summary.half_days) || 0;

  const pensionEmployee = round2(gross * cfg.pensionEmployeeRate);
  const pensionEmployer = round2(gross * cfg.pensionEmployerRate);
  const taxableIncome = round2(gross - pensionEmployee);
  const incomeTax = round2(computeIncomeTax(taxableIncome, cfg));
  const absenceDeduction = round2(absentDays * dailyRate);
  const latePenalty = round2(lateDays * dailyRate * cfg.latePenaltyRate);
  const earlyPenalty = round2(halfDays * dailyRate * cfg.halfDayPenaltyRate);
  const penaltyTotal = latePenalty + earlyPenalty;
  const netSalary = Math.max(
    0,
    round2(gross + bonuses - pensionEmployee - incomeTax - absenceDeduction - penaltyTotal)
  );

  return {
    salary_policy: 'FIXED_STAFF',
    gross: round2(gross),
    pension_employee: pensionEmployee,
    pension_employer: pensionEmployer,
    taxable_income: taxableIncome,
    income_tax: incomeTax,
    absence_deduction: absenceDeduction,
    late_penalty: latePenalty,
    early_penalty: earlyPenalty,
    bonus: round2(bonuses),
    deductions: round2(pensionEmployee + incomeTax + absenceDeduction + penaltyTotal),
    net_salary: netSalary,
  };
}

function computeAttendanceBased(employee, summary, bonuses = 0, config) {
  const cfg = mergeConfig(config);
  const baseSalary = Number(employee.base_salary) || 0;
  const minPaidDays = cfg.minimumPaidDays || 0;
  const paidDays = Math.max(minPaidDays, Number(summary.paid_days) || 0);
  const lateDays = Number(summary.late_days) || 0;
  const halfDays = Number(summary.half_days) || 0;

  const dailyRate = baseSalary / cfg.workingDays;

  const gross = round2(baseSalary * (paidDays / cfg.workingDays));
  const pensionEmployee = round2(gross * cfg.pensionEmployeeRate);
  const pensionEmployer = round2(gross * cfg.pensionEmployerRate);
  const taxableIncome = round2(gross - pensionEmployee);
  const incomeTax = round2(computeIncomeTax(taxableIncome, cfg));
  const latePenalty = round2(lateDays * dailyRate * cfg.latePenaltyRate);
  const earlyPenalty = round2(halfDays * dailyRate * cfg.halfDayPenaltyRate);
  const penaltyTotal = latePenalty + earlyPenalty;
  const netSalary = Math.max(
    0,
    round2(gross + bonuses - pensionEmployee - incomeTax - penaltyTotal)
  );

  return {
    salary_policy: 'ATTENDANCE_BASED',
    gross,
    pension_employee: pensionEmployee,
    pension_employer: pensionEmployer,
    taxable_income: taxableIncome,
    income_tax: incomeTax,
    absence_deduction: 0,
    late_penalty: latePenalty,
    early_penalty: earlyPenalty,
    bonus: round2(bonuses),
    deductions: round2(pensionEmployee + incomeTax + penaltyTotal),
    net_salary: netSalary,
  };
}

const MONTHLY_WORKING_DAYS = 30;

function aggregateAttendance(rows, config, yearMonth = null) {
  const cfg = mergeConfig(config);
  const ym = yearMonth || inferYearMonthFromRows(rows);
  const expandedRows = rows || [];
  let presentDays = 0;
  let halfDays = 0;
  let lateDays = 0;
  let leaveApprovedDays = 0;

  for (const r of expandedRows) {
    switch (r.status) {
      case 'present':
        presentDays++;
        break;
      case 'half_day':
        halfDays++;
        break;
      case 'late':
        lateDays++;
        break;
      case 'leave_approved':
        leaveApprovedDays++;
        break;
      default:
        break;
    }
  }

  const absentDays = Math.max(0, MONTHLY_WORKING_DAYS - presentDays - lateDays - halfDays - leaveApprovedDays);

  return {
    present_days: presentDays,
    paid_days: presentDays + lateDays + halfDays * 0.5 + leaveApprovedDays,
    late_days: lateDays,
    half_days: halfDays,
    absent_days: absentDays,
    leave_approved_days: leaveApprovedDays,
  };
}

function computePayroll(employee, attendanceRows, bonuses = 0, unpaidLeaveDays = 0, config = null, yearMonth = null) {
  const cfg = mergeConfig(config);
  const ym = yearMonth || inferYearMonthFromRows(attendanceRows);
  const rowsForPayroll = attendanceRows || [];
  const summary = aggregateAttendance(rowsForPayroll, cfg, ym);
  const minPaidDays = cfg.minimumPaidDays || 0;

  const adjustedSummary = {
    ...summary,
    paid_days: Math.max(minPaidDays, summary.paid_days - unpaidLeaveDays),
    absent_days:
      employee.salary_policy === 'FIXED_STAFF'
        ? unpaidLeaveDays
        : summary.absent_days + unpaidLeaveDays,
  };

  let result;
  if (employee.salary_policy === 'FIXED_STAFF') {
    result = computeFixedStaff(employee, adjustedSummary, bonuses, cfg);
  } else {
    result = computeAttendanceBased(employee, adjustedSummary, bonuses, cfg);
  }

  result.unpaid_leave_days = unpaidLeaveDays;
  result.unpaid_leave_deduction =
    unpaidLeaveDays > 0
      ? round2((Number(employee.base_salary) / cfg.workingDays) * unpaidLeaveDays)
      : 0;

  if (result.unpaid_leave_deduction > 0) {
    result.deductions = round2(result.deductions + result.unpaid_leave_deduction);
    result.net_salary = Math.max(0, round2(result.net_salary - result.unpaid_leave_deduction));
  }

  return result;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

module.exports = {
  computeIncomeTax,
  computeFixedStaff,
  computeAttendanceBased,
  aggregateAttendance,
  computePayroll,
  mergeConfig,
  DEFAULT_CONFIG,
  WORKING_DAYS: DEFAULT_CONFIG.workingDays,
};
