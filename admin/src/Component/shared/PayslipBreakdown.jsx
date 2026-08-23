import React from 'react';
import { formatEtb } from '../../utils/currency';
import { getSalaryPolicyLabel, isAttendanceBasedPolicy } from '../../utils/salaryPolicy';
import { formatYearMonthEthiopic } from '../../utils/payrollPeriod';

const fmtDays = (n) => {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  return v === 1 ? '1 day' : `${v} days`;
};

const hasAmount = (v) => v != null && !Number.isNaN(Number(v)) && Number(v) !== 0;

/**
 * Payslip layout by salary policy. Attendance rows only for attendance-based staff.
 * Fixed-salary staff see earnings, tax, pension, and other monetary lines only.
 */
const PayslipBreakdown = ({
  payslip,
  variant = 'employee',
  rowClassName = 'esp-row',
  sectionClassName = 'esp-section',
  sectionTitleClassName = 'esp-section-title',
  subtotalClassName = 'esp-row-subtotal',
  deductionClassName = 'esp-deduction',
  netClassName = 'esp-net-salary',
}) => {
  if (!payslip) return null;

  const isFinalized =
    payslip.detailStatus === 'finalized' || payslip.payrollStatus === 'finalized' || payslip.status === 'finalized';

  const attendanceBased = isAttendanceBasedPolicy(payslip.salaryPolicy);

  const RowEl = ({ label, value, deduction, subtotal }) => (
    <div className={`${rowClassName}${subtotal ? ` ${subtotalClassName}` : ''}`}>
      <span>{label}</span>
      <strong className={deduction ? deductionClassName : undefined}>{value}</strong>
    </div>
  );

  return (
    <>
      {variant === 'admin' && (
        <div className="payslip-meta-grid">
          <RowEl label="Employee ID" value={payslip.employeeId} />
          <RowEl label="Period" value={formatYearMonthEthiopic(payslip.yearMonth)} />
          <RowEl label="Salary Policy" value={getSalaryPolicyLabel(payslip.salaryPolicy)} />
          <RowEl label="Status" value={isFinalized ? 'Complete' : 'Pending'} />
        </div>
      )}

      {attendanceBased ? (
        <section className={sectionClassName}>
          <h4 className={sectionTitleClassName}>Attendance</h4>
          <RowEl label="Present Days" value={fmtDays(payslip.presentDays)} />
          <RowEl label="Late Days" value={fmtDays(payslip.lateDays)} />
          <RowEl label="Half Days" value={fmtDays(payslip.halfDays)} />
          <RowEl label="Absent Days" value={fmtDays(payslip.absentDays)} />
          <RowEl label="Approved Leave Days" value={fmtDays(payslip.leaveApprovedDays)} />
          <RowEl label="Paid Days (total)" value={fmtDays(payslip.paidDays)} subtotal />
        </section>
      ) : (
        <section className={sectionClassName}>
          <h4 className={sectionTitleClassName}>Salary</h4>
          <RowEl label="Policy" value={getSalaryPolicyLabel(payslip.salaryPolicy)} />
          <RowEl label="Monthly Base Salary" value={formatEtb(payslip.baseSalary)} />
        </section>
      )}

      <section className={sectionClassName}>
        <h4 className={sectionTitleClassName}>Earnings</h4>
        <RowEl label="Base Salary" value={formatEtb(payslip.baseSalary)} />
        <RowEl label="Bonus" value={formatEtb(payslip.bonus)} />
        <RowEl label="Gross Pay" value={formatEtb(payslip.gross)} subtotal />
      </section>

      <section className={sectionClassName}>
        <h4 className={sectionTitleClassName}>Deductions</h4>
        <RowEl label="Pension (Employee)" value={formatEtb(payslip.pensionEmployee)} deduction />
        <RowEl label="Pension (Employer)" value={formatEtb(payslip.pensionEmployer)} />
        <RowEl label="Taxable Income" value={formatEtb(payslip.taxableIncome)} />
        <RowEl label="Income Tax" value={formatEtb(payslip.incomeTax)} deduction />
        {hasAmount(payslip.absenceDeduction) && (
          <RowEl label="Absence Deduction" value={formatEtb(payslip.absenceDeduction)} deduction />
        )}
        {hasAmount(payslip.latePenalty) && (
          <RowEl label="Late Penalty" value={formatEtb(payslip.latePenalty)} deduction />
        )}
        {hasAmount(payslip.earlyPenalty) && (
          <RowEl label="Half-day / Early Leave Penalty" value={formatEtb(payslip.earlyPenalty)} deduction />
        )}
        {(payslip.unpaidLeaveDays > 0 || payslip.unpaidLeaveDeduction > 0) && (
          <>
            <RowEl label="Unpaid Leave Days" value={fmtDays(payslip.unpaidLeaveDays)} />
            <RowEl label="Unpaid Leave Deduction" value={formatEtb(payslip.unpaidLeaveDeduction)} deduction />
          </>
        )}
        <RowEl
          label="Total Deductions"
          value={formatEtb(payslip.totalDeductions ?? payslip.deductions)}
          deduction
          subtotal
        />
      </section>

      <div className={netClassName}>
        <span>Net Salary</span>
        <strong>{formatEtb(payslip.netSalary)}</strong>
      </div>
    </>
  );
};

export default PayslipBreakdown;
