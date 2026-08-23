'use strict';

const { AuthorizationError, InvalidOperationError, NotFoundError } = require('../core/AppError');
const { normalizeYearMonth } = require('../core/validators');
const { formatYearMonthEthiopic } = require('../core/dateUtils');

class AdminPayrollService {
  constructor({ payrollModel, notificationService, payrollConfigService }) {
    this.payrollModel = payrollModel;
    this.notificationService = notificationService;
    this.payrollConfigService = payrollConfigService;
  }

  assertHrApproverRole(user) {
    if (!user || user.role !== 'HR_MANAGER') {
      throw new AuthorizationError('HR Manager role required');
    }
  }

  _mapReviewLine(row) {
    return {
      employeeId: row.employee_id,
      employeeName: row.name || '',
      salaryPolicy: row.salary_policy,
      baseSalary: Number(row.base_salary || 0),
      paidDays: Number(row.paid_days || 0),
      gross: Number(row.gross || 0),
      bonus: Number(row.bonus || 0),
      deductions: Number(row.deductions || 0),
      netSalary: Number(row.net_salary || 0),
      detailStatus: row.detail_status || 'draft',
    };
  }

  async listPendingPayrolls(user) {
    this.assertHrApproverRole(user);
    const rows = await this.payrollModel.getRunsPendingAdminApproval();
    return rows.map((r) => ({
      runId: r.id,
      yearMonth: r.year_month,
      adminStatus: r.admin_status || 'pending',
      runStatus: r.run_status,
      draftCount: Number(r.draft_count || 0),
      draftNetTotal: Number(r.draft_net_total || 0),
    }));
  }

  async getPayrollReview(user, month, year) {
    this.assertHrApproverRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    const run = await this.payrollModel.getRun(yearMonth);
    if (!run) {
      throw new NotFoundError(`No payroll calculated for ${formatYearMonthEthiopic(yearMonth)}.`);
    }

    const draftLines = await this.payrollModel.getDraftPayrollLines(yearMonth);
    const lines = draftLines.map((r) => this._mapReviewLine(r));
    const totals = lines.reduce(
      (acc, row) => ({
        gross: acc.gross + row.gross,
        bonus: acc.bonus + row.bonus,
        deductions: acc.deductions + row.deductions,
        netSalary: acc.netSalary + row.netSalary,
      }),
      { gross: 0, bonus: 0, deductions: 0, netSalary: 0 }
    );

    return {
      yearMonth,
      runStatus: run.status,
      adminStatus: run.admin_status || (lines.length ? 'pending' : run.admin_status),
      rejectionReason: run.admin_rejection_reason || null,
      draftCount: lines.length,
      lines,
      totals,
      canApprove: lines.length > 0 && run.status !== 'finalized',
    };
  }

  async approvePayroll(user, month, year) {
    this.assertHrApproverRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    const run = await this.payrollModel.getRun(yearMonth);
    if (!run) {
      throw new NotFoundError(`No payroll calculated for ${formatYearMonthEthiopic(yearMonth)}.`);
    }
    if (run.status === 'finalized') {
      throw new InvalidOperationError(`Payroll for ${formatYearMonthEthiopic(yearMonth)} is already locked for the month.`);
    }

    const draftLines = await this.payrollModel.getDraftPayrollLines(yearMonth);
    if (!draftLines.length) {
      throw new InvalidOperationError(
        `No calculated salaries waiting for approval in ${formatYearMonthEthiopic(yearMonth)}.`
      );
    }

    const employeeIds = draftLines.map((r) => Number(r.employee_id));
    const finalizedCount = await this.payrollModel.finalizeAllDraftDetails(yearMonth, user.id);
    await this.payrollModel.markRunAdminApproved(yearMonth, user.id);

    if (this.notificationService) {
      for (const empId of employeeIds) {
        await this.notificationService
          .createNotification(
            empId,
            'PAYROLL_FINALIZED',
            'Payroll Complete',
            `Your payslip for ${formatYearMonthEthiopic(yearMonth)} has been approved. It is available in My Payslips.`,
            'payroll_run',
            run.id
          )
          .catch((err) => console.error(`[notify] admin payroll approve → emp ${empId}:`, err));
      }
      await this.notificationService
        .notifyRole(
          'PAYROLL_OFFICER',
          'PAYROLL_FINALIZED',
          'Payroll Approved',
          `HR approved calculated payroll for ${formatYearMonthEthiopic(yearMonth)} (${finalizedCount} employee(s)).`,
          'payroll_run',
          run.id
        )
        .catch((err) => console.error('[notify] admin payroll approve → payroll:', err));
    }

    return {
      yearMonth,
      approvedCount: finalizedCount,
      employeeIds,
      adminStatus: 'approved',
    };
  }

  async approveEmployeePayrolls(user, month, year, employeeIds) {
    this.assertHrApproverRole(user);
    if (!employeeIds?.length) {
      throw new InvalidOperationError('At least one employee must be selected for approval.');
    }
    const yearMonth = normalizeYearMonth(month, year);
    const run = await this.payrollModel.getRun(yearMonth);
    if (!run) {
      throw new NotFoundError(`No payroll calculated for ${formatYearMonthEthiopic(yearMonth)}.`);
    }
    if (run.status === 'finalized') {
      throw new InvalidOperationError(`Payroll for ${formatYearMonthEthiopic(yearMonth)} is already locked for the month.`);
    }

    const ids = employeeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const approvedCount = await this.payrollModel.finalizeEmployees(yearMonth, ids, user.id);
    const remainingDraftCount = await this.payrollModel.countDraftDetails(yearMonth);

    if (remainingDraftCount === 0) {
      await this.payrollModel.markRunAdminApproved(yearMonth, user.id);
    }

    if (this.notificationService) {
      for (const empId of ids) {
        await this.notificationService
          .createNotification(
            empId,
            'PAYROLL_FINALIZED',
            'Payroll Complete',
            `Your payslip for ${formatYearMonthEthiopic(yearMonth)} has been approved. It is available in My Payslips.`,
            'payroll_run',
            run.id
          )
          .catch((err) => console.error(`[notify] admin payroll approve emp ${empId}:`, err));
      }
      await this.notificationService
        .notifyRole(
          'PAYROLL_OFFICER',
          'PAYROLL_FINALIZED',
          'Payroll Employees Approved',
          `HR approved ${approvedCount} employee(s) in ${formatYearMonthEthiopic(yearMonth)}${
            remainingDraftCount > 0 ? ` (${remainingDraftCount} still awaiting approval)` : ''
          }.`,
          'payroll_run',
          run.id
        )
        .catch((err) => console.error('[notify] admin approve employees → payroll:', err));
    }

    return {
      yearMonth,
      approvedCount,
      employeeIds: ids,
      remainingDraftCount,
      adminStatus: remainingDraftCount === 0 ? 'approved' : 'pending',
    };
  }

  async rejectPayroll(user, month, year, rejectionReason) {
    this.assertHrApproverRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    const run = await this.payrollModel.getRun(yearMonth);
    if (!run) {
      throw new NotFoundError(`No payroll calculated for ${formatYearMonthEthiopic(yearMonth)}.`);
    }
    if (run.status === 'finalized') {
      throw new InvalidOperationError(`Payroll for ${formatYearMonthEthiopic(yearMonth)} is already locked for the month.`);
    }
    const draftLines = await this.payrollModel.getDraftPayrollLines(yearMonth);
    if (!draftLines.length) {
      throw new InvalidOperationError(
        `No calculated salaries waiting for rejection in ${formatYearMonthEthiopic(yearMonth)}.`
      );
    }
    if (!rejectionReason || !String(rejectionReason).trim()) {
      throw new InvalidOperationError('Rejection reason is required.');
    }

    await this.payrollModel.markRunAdminRejected(yearMonth, user.id, String(rejectionReason).trim());
    const rejectedDetailCount = await this.payrollModel.rejectAllDraftDetails(
      yearMonth, user.id, String(rejectionReason).trim()
    );

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'PAYROLL_OFFICER',
          'PAYROLL_REJECTED',
          'Payroll Rejected',
          `HR rejected calculated payroll for ${formatYearMonthEthiopic(yearMonth)}. Reason: ${String(rejectionReason).trim()}`,
          'payroll_run',
          run.id
        )
        .catch((err) => console.error('[notify] admin payroll reject → payroll:', err));
    }

    return {
      yearMonth,
      adminStatus: 'rejected',
      rejectedDetailCount,
    };
  }

  async rejectEmployeePayrolls(user, month, year, employeeIds, rejectionReason) {
    this.assertHrApproverRole(user);
    if (!employeeIds?.length) {
      throw new InvalidOperationError('At least one employee must be selected for rejection.');
    }
    if (!rejectionReason || !String(rejectionReason).trim()) {
      throw new InvalidOperationError('Rejection reason is required.');
    }
    const yearMonth = normalizeYearMonth(month, year);
    const run = await this.payrollModel.getRun(yearMonth);
    if (!run) {
      throw new NotFoundError(`No payroll calculated for ${formatYearMonthEthiopic(yearMonth)}.`);
    }
    if (run.status === 'finalized') {
      throw new InvalidOperationError(`Payroll for ${formatYearMonthEthiopic(yearMonth)} is already locked.`);
    }

    const rejectedCount = await this.payrollModel.rejectEmployeeDetails(
      yearMonth, employeeIds, user.id, String(rejectionReason).trim()
    );
    if (!rejectedCount) {
      throw new InvalidOperationError('No draft payroll found for the selected employee(s).');
    }

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'PAYROLL_OFFICER',
          'PAYROLL_EMPLOYEE_REJECTED',
          'Payroll Employees Rejected',
          `HR rejected ${rejectedCount} employee(s) in ${formatYearMonthEthiopic(yearMonth)}. Reason: ${String(rejectionReason).trim()}`,
          'payroll_run',
          run.id
        )
        .catch((err) => console.error('[notify] admin reject employees → payroll:', err));
    }

    return { yearMonth, rejectedCount, employeeIds };
  }

  async getRulesReview(user) {
    this.assertHrApproverRole(user);
    if (!this.payrollConfigService) {
      throw new InvalidOperationError('Payroll rules service is not available');
    }
    return this.payrollConfigService.getAdminRulesReview();
  }

  async approveRules(user) {
    this.assertHrApproverRole(user);
    if (!this.payrollConfigService) {
      throw new InvalidOperationError('Payroll rules service is not available');
    }
    return this.payrollConfigService.approvePendingRules(user.id);
  }

  async rejectRules(user, rejectionReason) {
    this.assertHrApproverRole(user);
    if (!this.payrollConfigService) {
      throw new InvalidOperationError('Payroll rules service is not available');
    }
    return this.payrollConfigService.rejectPendingRules(user.id, rejectionReason);
  }
}

module.exports = AdminPayrollService;
