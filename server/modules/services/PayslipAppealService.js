'use strict';

const {
  AuthorizationError,
  ValidationError,
  NotFoundError,
  InvalidOperationError,
} = require('../core/AppError');

function mapAppeal(row) {
  if (!row) return null;
  return {
    id: row.id,
    payrollDetailId: row.payroll_detail_id,
    employeeId: row.employee_id,
    employeeName: row.employee_name || '',
    employeeEmail: row.employee_email || '',
    yearMonth: row.year_month,
    reason: row.reason,
    status: row.status,
    payrollResponse: row.payroll_response || null,
    resolvedBy: row.resolved_by,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCorrection(row) {
  if (!row) return null;
  const FIELDS = [
    'base_salary','paid_days','present_days','late_days','half_days',
    'leave_approved_days','absent_days','gross','pension_employee','pension_employer',
    'taxable_income','income_tax','absence_deduction','late_penalty','early_penalty',
    'bonus','deductions','unpaid_leave_days','unpaid_leave_deduction','net_salary',
  ];
  const proposed = {};
  for (const f of FIELDS) {
    if (row[f] !== null && row[f] !== undefined) proposed[f] = Number(row[f]);
  }
  return {
    id: row.id,
    appealId: row.appeal_id,
    payrollDetailId: row.payroll_detail_id,
    proposedBy: row.proposed_by,
    proposedByName: row.proposed_by_name || null,
    proposedAt: row.proposed_at,
    approvedBy: row.approved_by || null,
    approvedAt: row.approved_at || null,
    rejectedBy: row.rejected_by || null,
    rejectedAt: row.rejected_at || null,
    rejectionReason: row.rejection_reason || null,
    proposed,
  };
}

function mapPayslipFromRow(row, mapFn) {
  if (!row || !mapFn) return null;
  const base = mapFn(row);
  return { ...base, payrollDetailId: row.payroll_detail_id || row.id };
}

const SELF_SERVICE_ROLES = ['ADMIN', 'HR_MANAGER', 'PAYROLL_OFFICER', 'EMPLOYEE'];

class PayslipAppealService {
  constructor({ payslipAppealModel, payrollModel, notificationService, mapPayslipRow }) {
    this.appealModel = payslipAppealModel;
    this.payrollModel = payrollModel;
    this.notificationService = notificationService;
    this.mapPayslipRow = mapPayslipRow;
  }

  _assertSelfService(actor) {
    if (!actor || !SELF_SERVICE_ROLES.includes(actor.role)) {
      throw new AuthorizationError('You do not have access to employee self-service');
    }
  }

  _assertPayroll(actor) {
    if (!actor || actor.role !== 'PAYROLL_OFFICER') {
      throw new AuthorizationError('Payroll Officer role required');
    }
  }

  _assertHr(actor) {
    if (!actor || actor.role !== 'HR_MANAGER') {
      throw new AuthorizationError('HR Manager role required');
    }
  }

  _num(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return Math.round(n * 100) / 100;
  }

  // ── Employee: submit appeal ────────────────────────────────────────────────

  async submitAppeal(actor, { payrollDetailId, reason }) {
    this._assertSelfService(actor);
    const detailId = Number(payrollDetailId);
    const text = String(reason || '').trim();
    if (!detailId) throw new ValidationError('payrollDetailId is required');
    if (text.length < 10) {
      throw new ValidationError('Please describe the issue in at least 10 characters');
    }

    const detail = await this.payrollModel.getDetailById(detailId);
    if (!detail) throw new NotFoundError('Payslip not found');
    if (Number(detail.employee_id) !== Number(actor.id)) {
      throw new AuthorizationError('You can only appeal your own payslip');
    }
    if (detail.detail_status !== 'finalized') {
      throw new InvalidOperationError('You can only appeal a completed payslip');
    }

    const existing = await this.appealModel.findOpenByDetailId(detailId);
    if (existing) {
      throw new InvalidOperationError('You already have an open appeal for this payslip');
    }

    const appealId = await this.appealModel.insert({
      payrollDetailId: detailId,
      employeeId: actor.id,
      yearMonth: detail.year_month,
      reason: text,
    });

    if (this.notificationService) {
      const name = detail.name || 'An employee';
      await this.notificationService
        .notifyRole(
          'PAYROLL_OFFICER',
          'PAYSLIP_APPEAL',
          'Payslip Appeal Submitted',
          `${name} reported an issue with the ${detail.year_month} payslip. Review and correct in Payslip Appeals.`,
          'payslip_appeal',
          appealId
        )
        .catch((err) => console.error('[notify] payslip appeal:', err));
    }

    return mapAppeal(await this.appealModel.findById(appealId));
  }

  async listSelfAppeals(actor) {
    this._assertSelfService(actor);
    const rows = await this.appealModel.listByEmployee(actor.id);
    return rows.map(mapAppeal);
  }

  // ── Payroll: list & view appeals ──────────────────────────────────────────

  async listPayrollAppeals(actor, { status } = {}) {
    this._assertPayroll(actor);
    const rows = await this.appealModel.listForPayroll({ status });
    return rows.map(mapAppeal);
  }

  async getAppealForPayroll(actor, appealId) {
    this._assertPayroll(actor);
    const row = await this.appealModel.findById(appealId);
    if (!row) throw new NotFoundError('Appeal not found');

    const detail = await this.payrollModel.getDetailById(row.payroll_detail_id);
    if (!detail) throw new NotFoundError('Linked payslip not found');

    if (row.status === 'OPEN') {
      await this.appealModel.updateStatus(appealId, 'IN_PROGRESS');
      row.status = 'IN_PROGRESS';
    }

    // Include any pending correction so payroll can see what they already proposed
    const pendingCorrection = await this.appealModel.findPendingCorrection(appealId);

    return {
      appeal: mapAppeal(row),
      payslip: mapPayslipFromRow(detail, this.mapPayslipRow),
      pendingCorrection: pendingCorrection ? mapCorrection(pendingCorrection) : null,
    };
  }

  // ── Payroll: propose a correction (does NOT write to payroll_detail yet) ──

  _recomputeDependents(proposedFields, currentDetail) {
    const gross        = proposedFields.gross        !== undefined ? Number(proposedFields.gross)        : Number(currentDetail.gross || 0);
    const bonus        = proposedFields.bonus        !== undefined ? Number(proposedFields.bonus)        : Number(currentDetail.bonus || 0);
    const pensionEmp   = proposedFields.pension_employee !== undefined ? Number(proposedFields.pension_employee) : Number(currentDetail.pension_employee || 0);
    const incomeTaxVal = proposedFields.income_tax   !== undefined ? Number(proposedFields.income_tax)   : Number(currentDetail.income_tax || 0);
    const latePenalty  = proposedFields.late_penalty !== undefined ? Number(proposedFields.late_penalty) : Number(currentDetail.late_penalty || 0);
    const earlyPenalty = proposedFields.early_penalty!== undefined ? Number(proposedFields.early_penalty): Number(currentDetail.early_penalty || 0);
    const absenceDed   = proposedFields.absence_deduction !== undefined ? Number(proposedFields.absence_deduction) : Number(currentDetail.absence_deduction || 0);
    const unpaidLeaveDed = proposedFields.unpaid_leave_deduction !== undefined ? Number(proposedFields.unpaid_leave_deduction) : Number(currentDetail.unpaid_leave_deduction || 0);

    const deductions = Math.round(
      (pensionEmp + incomeTaxVal + latePenalty + earlyPenalty + absenceDed + unpaidLeaveDed) * 100
    ) / 100;
    const netSalary = Math.max(0, Math.round((gross + bonus - deductions) * 100) / 100);

    const currentDed = this._num(currentDetail.deductions);
    const currentNet = this._num(currentDetail.net_salary);

    const result = { ...proposedFields };
    if (deductions !== currentDed) result.deductions = deductions;
    if (netSalary !== currentNet) result.net_salary = netSalary;
    return result;
  }

  async proposeCorrection(actor, appealId, payload) {
    this._assertPayroll(actor);

    const row = await this.appealModel.findById(appealId);
    if (!row) throw new NotFoundError('Appeal not found');
    if (!['OPEN', 'IN_PROGRESS'].includes(row.status)) {
      throw new InvalidOperationError('This appeal is not open for corrections');
    }

    const detail = await this.payrollModel.getDetailById(row.payroll_detail_id);
    if (!detail) throw new NotFoundError('Linked payslip not found');

    // Build fields — only include values that actually changed
    const ALLOWED = [
      'base_salary','paid_days','present_days','late_days','half_days',
      'leave_approved_days','absent_days','gross','pension_employee','pension_employer',
      'taxable_income','income_tax','absence_deduction','late_penalty','early_penalty',
      'bonus','deductions','unpaid_leave_days','unpaid_leave_deduction','net_salary',
    ];
    const fields = {};
    for (const key of ALLOWED) {
      if (payload[key] !== undefined && payload[key] !== '') {
        const n = this._num(payload[key]);
        if (n === null) throw new ValidationError(`Invalid number for ${key}`);
        // Only include if value actually changed
        if (detail[key] === undefined || Number(detail[key]) !== n) {
          fields[key] = n;
        }
      }
    }

    if (!Object.keys(fields).length) {
      throw new ValidationError('No changes detected — adjust at least one field before submitting for approval');
    }

    // Recalculate deductions and net_salary so the stored correction is always consistent
    const complete = await this._recomputeDependents(fields, detail);
    Object.assign(fields, complete);

    // Delete any previous pending correction for this appeal (replace with new one)
    const existing = await this.appealModel.findPendingCorrection(appealId);
    if (existing) {
      await this.appealModel.rejectCorrection(existing.id, actor.id, 'Superseded by new correction');
    }

    const correctionId = await this.appealModel.insertCorrection({
      appealId: Number(appealId),
      payrollDetailId: row.payroll_detail_id,
      proposedBy: actor.id,
      fields,
    });

    // Move appeal to PENDING_HR_APPROVAL
    await this.appealModel.updateStatus(appealId, 'PENDING_HR_APPROVAL');

    // Notify HR
    if (this.notificationService) {
      const empName = row.employee_name || 'An employee';
      await this.notificationService
        .notifyRole(
          'HR_MANAGER',
          'PAYSLIP_APPEAL',            // safe type — exists in all DB versions
          'Payslip Correction Needs Approval',
          `Payroll proposed a payslip correction for ${empName} (${row.year_month}). Review and approve in Payslip Appeals.`,
          'payslip_appeal',
          Number(appealId)
        )
        .catch((err) => console.error('[notify] correction pending:', err));
    }

    return {
      correctionId,
      appeal: mapAppeal(await this.appealModel.findById(appealId)),
      correction: mapCorrection(await this.appealModel.findCorrectionById(correctionId)),
    };
  }

  // ── HR: list corrections pending approval ─────────────────────────────────

  async listHrPendingCorrections(actor) {
    this._assertHr(actor);
    const rows = await this.appealModel.listPendingHrApproval();
    return rows.map(mapAppeal);
  }

  async getHrCorrectionDetail(actor, appealId) {
    this._assertHr(actor);
    const row = await this.appealModel.findById(appealId);
    if (!row) throw new NotFoundError('Appeal not found');
    if (row.status !== 'PENDING_HR_APPROVAL') {
      throw new InvalidOperationError('This appeal is not pending HR approval');
    }

    const detail = await this.payrollModel.getDetailById(row.payroll_detail_id);
    if (!detail) throw new NotFoundError('Linked payslip not found');

    const correction = await this.appealModel.findPendingCorrection(appealId);
    if (!correction) throw new NotFoundError('No pending correction found for this appeal');

    return {
      appeal: mapAppeal(row),
      currentPayslip: mapPayslipFromRow(detail, this.mapPayslipRow),
      correction: mapCorrection(correction),
    };
  }

  // ── HR: approve correction → apply to payroll_detail + notify employee ────

  async approveCorrection(actor, appealId, { hrResponse }) {
    this._assertHr(actor);

    const row = await this.appealModel.findById(appealId);
    if (!row) throw new NotFoundError('Appeal not found');
    if (row.status !== 'PENDING_HR_APPROVAL') {
      throw new InvalidOperationError('This appeal is not pending HR approval');
    }

    // Raw DB row — use snake_case fields directly
    const correctionRow = await this.appealModel.findPendingCorrection(appealId);
    if (!correctionRow) throw new NotFoundError('No pending correction found');

    const response = String(hrResponse || '').trim();
    if (!response) throw new ValidationError('Please add a response message for the employee');

    // Get the current payroll detail
    const detail = await this.payrollModel.getDetailById(correctionRow.payroll_detail_id);
    if (!detail) throw new NotFoundError('Linked payslip not found');

    // Build the fields object from the raw correction row (snake_case, non-null only)
    const FIELDS = [
      'base_salary','paid_days','present_days','late_days','half_days',
      'leave_approved_days','absent_days','gross','pension_employee','pension_employer',
      'taxable_income','income_tax','absence_deduction','late_penalty','early_penalty',
      'bonus','deductions','unpaid_leave_days','unpaid_leave_deduction','net_salary',
    ];
    const proposed = {};
    for (const f of FIELDS) {
      if (correctionRow[f] !== null && correctionRow[f] !== undefined) {
        proposed[f] = Number(correctionRow[f]);
      }
    }

    if (!Object.keys(proposed).length) {
      throw new InvalidOperationError('Correction has no fields to apply');
    }

    // Merge proposed changes onto current values
    const merged = {};
    for (const f of FIELDS) {
      merged[f] = proposed[f] !== undefined ? proposed[f] : Number(detail[f] || 0);
    }

    // Recalculate dependent fields so net_salary stays consistent
    const { computeIncomeTax, mergeConfig } = require('./EthiopianPayrollEngine');
    const cfg = mergeConfig(null);

    const gross         = merged.gross;
    const bonus         = merged.bonus;
    const latePenalty   = merged.late_penalty;
    const earlyPenalty  = merged.early_penalty;
    const absenceDeduction = merged.absence_deduction;
    const unpaidLeaveDeduction = merged.unpaid_leave_deduction;

    // Only recalculate pension/tax/net if gross or bonus changed
    let pensionEmployee = merged.pension_employee;
    let pensionEmployer = merged.pension_employer;
    let taxableIncome   = merged.taxable_income;
    let incomeTax       = merged.income_tax;

    if (proposed.gross !== undefined || proposed.bonus !== undefined) {
      pensionEmployee  = Math.round(gross * cfg.pensionEmployeeRate * 100) / 100;
      pensionEmployer  = Math.round(gross * cfg.pensionEmployerRate * 100) / 100;
      taxableIncome    = Math.round((gross - pensionEmployee) * 100) / 100;
      incomeTax        = computeIncomeTax(taxableIncome, cfg);
    }

    const totalDeductions = Math.round(
      (pensionEmployee + incomeTax + latePenalty + earlyPenalty + absenceDeduction + unpaidLeaveDeduction) * 100
    ) / 100;

    const netSalary = Math.max(
      0,
      Math.round((gross + bonus - totalDeductions) * 100) / 100
    );

    // Final fields to write — always include recalculated net_salary
    const fieldsToApply = {
      ...proposed,
      pension_employee: pensionEmployee,
      pension_employer: pensionEmployer,
      taxable_income:   taxableIncome,
      income_tax:       incomeTax,
      deductions:       totalDeductions,
      net_salary:       netSalary,
    };

    // Apply to payroll_detail
    const ok = await this.payrollModel.updateDetailManual(
      correctionRow.payroll_detail_id,
      fieldsToApply
    );
    if (!ok) throw new InvalidOperationError('Failed to apply payslip correction');

    // Mark correction approved
    await this.appealModel.approveCorrection(correctionRow.id, actor.id);

    // Resolve the appeal
    await this.appealModel.updateStatus(appealId, 'RESOLVED', {
      payrollResponse: response,
      resolvedBy: actor.id,
    });

    // Notify employee
    if (this.notificationService) {
      await this.notificationService
        .createNotification(
          row.employee_id,
          'PAYSLIP_APPEAL_RESOLVED',
          'Your Payslip Has Been Updated',
          response,
          'payslip_appeal',
          Number(appealId)
        )
        .catch((err) => console.error('[notify] correction approved:', err));
    }

    return mapAppeal(await this.appealModel.findById(appealId));
  }

  // ── HR: reject correction → send back to payroll ──────────────────────────

  async rejectCorrection(actor, appealId, { hrResponse }) {
    this._assertHr(actor);

    const row = await this.appealModel.findById(appealId);
    if (!row) throw new NotFoundError('Appeal not found');
    if (row.status !== 'PENDING_HR_APPROVAL') {
      throw new InvalidOperationError('This appeal is not pending HR approval');
    }

    const correction = await this.appealModel.findPendingCorrection(appealId);
    if (!correction) throw new NotFoundError('No pending correction found');

    const reason = String(hrResponse || '').trim();
    if (!reason) throw new ValidationError('Please explain why the correction was rejected');

    // Mark correction rejected
    await this.appealModel.rejectCorrection(correction.id, actor.id, reason);

    // Move appeal back to IN_PROGRESS so payroll can revise
    await this.appealModel.updateStatus(appealId, 'IN_PROGRESS');

    // Notify payroll officer
    if (this.notificationService) {
      const empName = row.employee_name || 'An employee';
      await this.notificationService
        .notifyRole(
          'PAYROLL_OFFICER',
          'PAYSLIP_APPEAL',            // safe type — exists in all DB versions
          'Payslip Correction Rejected by HR',
          `HR rejected the payslip correction for ${empName} (${row.year_month}): ${reason}`,
          'payslip_appeal',
          Number(appealId)
        )
        .catch((err) => console.error('[notify] correction rejected:', err));
    }

    return mapAppeal(await this.appealModel.findById(appealId));
  }

  // ── Payroll: dismiss appeal (no changes needed) ───────────────────────────

  async dismissAppeal(actor, appealId, { payrollResponse }) {
    this._assertPayroll(actor);
    const row = await this.appealModel.findById(appealId);
    if (!row) throw new NotFoundError('Appeal not found');
    if (!['OPEN', 'IN_PROGRESS'].includes(row.status)) {
      throw new InvalidOperationError('This appeal is already closed');
    }

    const response = String(payrollResponse || '').trim();
    if (!response) throw new ValidationError('Please add a response for the employee');

    await this.appealModel.updateStatus(appealId, 'DISMISSED', {
      payrollResponse: response,
      resolvedBy: actor.id,
    });

    if (this.notificationService) {
      await this.notificationService
        .createNotification(
          row.employee_id,
          'PAYSLIP_APPEAL_RESOLVED',
          'Payslip Appeal Closed',
          response,
          'payslip_appeal',
          Number(appealId)
        )
        .catch((err) => console.error('[notify] appeal dismissed:', err));
    }

    return mapAppeal(await this.appealModel.findById(appealId));
  }
}

module.exports = PayslipAppealService;
