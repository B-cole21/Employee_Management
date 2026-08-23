'use strict';

const {
  AuthorizationError,
  ValidationError,
  NotFoundError,
  InvalidOperationError,
} = require('../core/AppError');
const logger = require('../core/logger');

const DEFAULT_MAX_BONUS = 100000;

function audit(action, actor, meta = {}) {
  logger.info('bonus-audit', action, {
    actorId: actor?.id,
    actorRole: actor?.role,
    actorUsername: actor?.username,
    ...meta,
  });
}

function formatRow(r) {
  if (!r) return null;
  const dateStr =
    r.bonus_date instanceof Date
      ? r.bonus_date.toISOString().slice(0, 10)
      : String(r.bonus_date || '').slice(0, 10);
  return {
    id: r.id,
    employee_id: r.employee_id,
    employeeId: r.employee_id,
    employeeName: r.employee_name,
    amount: Number(r.amount),
    bonus_type: r.bonus_type,
    bonusType: r.bonus_type,
    description: r.description || '',
    bonus_date: dateStr,
    bonusDate: dateStr,
    bonus_status: r.bonus_status,
    bonusStatus: r.bonus_status,
    rejection_reason: r.rejection_reason || null,
    rejectionReason: r.rejection_reason || null,
    added_by: r.added_by,
    addedBy: r.added_by,
    addedByUsername: r.added_by_username || null,
    approved_by: r.approved_by,
    approvedBy: r.approved_by,
    approvedByUsername: r.approved_by_username || null,
    approved_at: r.approved_at,
    approvedAt: r.approved_at,
    rejected_by: r.rejected_by,
    rejectedBy: r.rejected_by,
    rejectedByUsername: r.rejected_by_username || null,
    rejected_at: r.rejected_at,
    rejectedAt: r.rejected_at,
    created_at: r.created_at,
    createdAt: r.created_at,
  };
}

class BonusService {
  constructor(bonusModel, notificationService = null, getSettings = null) {
    this.bonusModel = bonusModel;
    this.notificationService = notificationService;
    this.getSettings = getSettings;
  }

  async _getMaxBonusAmount(employeeId) {
    let max = DEFAULT_MAX_BONUS;
    if (this.getSettings) {
      try {
        const settings = await this.getSettings();
        const configured = Number(settings.bonus_max_amount);
        if (Number.isFinite(configured) && configured > 0) max = configured;
        const pct = Number(settings.bonus_max_percent_of_salary);
        if (Number.isFinite(pct) && pct > 0 && employeeId) {
          const base = await this.bonusModel.getEmployeeBaseSalary(employeeId);
          if (base > 0) {
            max = Math.min(max, round2(base * (pct / 100)));
          }
        }
      } catch (_) {
        /* use default */
      }
    }
    return max;
  }

  _validateAmount(amount, employeeId) {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) {
      throw new ValidationError('Bonus amount must be greater than zero');
    }
    return round2(n);
  }

  async _assertAmountWithinLimit(amount, employeeId) {
    const max = await this._getMaxBonusAmount(employeeId);
    if (amount > max) {
      throw new ValidationError(`Bonus amount cannot exceed ETB ${max.toLocaleString()}`);
    }
  }

  _assertPayrollOfficer(actor) {
    if (!actor || actor.role !== 'PAYROLL_OFFICER') {
      throw new AuthorizationError('Payroll Officer role required');
    }
  }

  _assertHrApprover(actor) {
    if (!actor || actor.role !== 'HR_MANAGER') {
      throw new AuthorizationError('Only HR Manager can approve or reject bonuses');
    }
  }

  _assertMgmtRead(actor) {
    if (!actor || !['ADMIN', 'HR_MANAGER', 'PAYROLL_OFFICER'].includes(actor.role)) {
      throw new AuthorizationError('Management role required');
    }
  }

  /** Requester cannot approve/reject their own submission (e.g. payroll self-request). */
  _assertApproverNotRequester(actor, row) {
    if (row?.added_by && Number(row.added_by) === Number(actor.id)) {
      throw new InvalidOperationError(
        'You cannot approve or reject a bonus request you submitted. Another approver must review it.'
      );
    }
  }

  _assertPayrollCannotApprove(actor) {
    if (actor.role === 'PAYROLL_OFFICER') {
      throw new AuthorizationError('Payroll Officers cannot approve or reject bonuses');
    }
  }

  async _assertPayrollNotFinalized(employeeId, bonusDate) {
    if (!employeeId || !bonusDate) return;
    const yearMonth = String(bonusDate).slice(0, 7);
    const [rows] = await this.bonusModel.db.execute(
      `SELECT pd.status
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       WHERE pd.employee_id = ? AND pr.year_month = ? AND pd.status = 'finalized'
       LIMIT 1`,
      [Number(employeeId), yearMonth]
    );
    if (rows.length > 0) {
      throw new InvalidOperationError(
        `Payroll for ${yearMonth} is already finalized for this employee. Cannot create or modify bonuses for a finalized period.`
      );
    }
  }

  async list(actor, { employeeId, status } = {}) {
    this._assertMgmtRead(actor);
    const rows = await this.bonusModel.list({ employeeId, status });
    return rows.map(formatRow);
  }

  async listPendingForHr(actor) {
    this._assertHrApprover(actor);
    const rows = await this.bonusModel.listPending();
    return rows.map(formatRow);
  }

  async getPendingCount(actor) {
    this._assertHrApprover(actor);
    return this.bonusModel.countByStatus('PENDING');
  }

  async listSelf(employeeId) {
    const rows = await this.bonusModel.list({ employeeId });
    return rows
      .filter((r) => ['APPROVED', 'PENDING'].includes(r.bonus_status))
      .map(formatRow);
  }

  async createRequest(actor, payload) {
    this._assertPayrollOfficer(actor);
    const { employeeId, amount, bonusType, description, bonusDate } = payload || {};
    if (!employeeId || !bonusDate) {
      throw new ValidationError('employeeId and bonusDate are required');
    }
    const reason = String(description || '').trim();
    if (!reason) {
      throw new ValidationError('Bonus reason is required');
    }

    const validAmount = this._validateAmount(amount);
    await this._assertAmountWithinLimit(validAmount, employeeId);
    await this._assertPayrollNotFinalized(employeeId, bonusDate);

    const insertId = await this.bonusModel.insert({
      employeeId: Number(employeeId),
      amount: validAmount,
      bonusType: bonusType || 'other',
      description: reason,
      bonusDate,
      addedBy: actor.id,
    });

    audit('BONUS_REQUEST_CREATED', actor, {
      bonusId: insertId,
      employeeId: Number(employeeId),
      amount: validAmount,
      bonusDate,
    });

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'HR_MANAGER',
          'BONUS_PENDING',
          'Bonus Approval Required',
          `Payroll submitted a bonus of ETB ${validAmount} for ${reason.slice(0, 80)}. Review in Bonus Approvals.`,
          'bonus',
          insertId
        )
        .catch((err) => logger.error('bonus-audit', 'notify HR failed', { err: err.message }));
    }

    const row = await this.bonusModel.findById(insertId);
    return formatRow(row);
  }

  async resubmitRejected(actor, bonusId, payload) {
    this._assertPayrollOfficer(actor);
    const row = await this.bonusModel.findById(bonusId);
    if (!row) throw new NotFoundError('Bonus not found');
    if (row.bonus_status !== 'REJECTED') {
      throw new InvalidOperationError('Only rejected bonus requests can be resubmitted');
    }

    const amount = payload.amount !== undefined ? this._validateAmount(payload.amount) : Number(row.amount);
    await this._assertAmountWithinLimit(amount, row.employee_id);

    const description =
      payload.description !== undefined ? String(payload.description || '').trim() : row.description;
    if (!description) throw new ValidationError('Bonus reason is required');

    const bonusDate = payload.bonusDate ?? row.bonus_date;
    await this._assertPayrollNotFinalized(row.employee_id, bonusDate);
    const ok = await this.bonusModel.resubmitRejected(bonusId, {
      amount,
      bonusType: payload.bonusType ?? row.bonus_type,
      description,
      bonusDate,
    });
    if (!ok) throw new InvalidOperationError('Bonus could not be resubmitted');

    audit('BONUS_REQUEST_RESUBMITTED', actor, {
      bonusId: Number(bonusId),
      employeeId: Number(row.employee_id),
      amount,
    });

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'HR_MANAGER',
          'BONUS_PENDING',
          'Bonus Resubmitted for Approval',
          `Payroll corrected and resubmitted a bonus of ETB ${amount} (${description.slice(0, 80)}). Review in Bonus Approvals.`,
          'bonus',
          Number(bonusId)
        )
        .catch((err) => logger.error('bonus-audit', 'notify HR resubmit failed', { err: err.message }));

      if (Number(row.employee_id) !== Number(actor.id)) {
        await this.notificationService
          .createNotification(
            Number(row.employee_id),
            'BONUS_PENDING',
            'Bonus request resubmitted',
            `Your bonus request of ETB ${amount} was corrected and sent back to HR for approval.`,
            'bonus',
            Number(bonusId)
          )
          .catch((err) => logger.error('bonus-audit', 'notify employee resubmit failed', { err: err.message }));
      }
    }

    return formatRow(await this.bonusModel.findById(bonusId));
  }

  async updatePending(actor, bonusId, payload) {
    this._assertPayrollOfficer(actor);
    const row = await this.bonusModel.findById(bonusId);
    if (!row) throw new NotFoundError('Bonus not found');
    if (row.bonus_status !== 'PENDING') {
      throw new InvalidOperationError('Only pending bonus requests can be edited');
    }
    const amount = payload.amount !== undefined ? this._validateAmount(payload.amount) : Number(row.amount);
    await this._assertAmountWithinLimit(amount, row.employee_id);

    const description =
      payload.description !== undefined ? String(payload.description || '').trim() : row.description;
    if (!description) throw new ValidationError('Bonus reason is required');

    const bonusDate = payload.bonusDate ?? row.bonus_date;
    await this._assertPayrollNotFinalized(row.employee_id, bonusDate);
    const ok = await this.bonusModel.updatePending(bonusId, {
      amount,
      bonusType: payload.bonusType ?? row.bonus_type,
      description,
      bonusDate,
    });
    if (!ok) throw new InvalidOperationError('Bonus could not be updated');

    audit('BONUS_REQUEST_UPDATED', actor, { bonusId: Number(bonusId), amount });
    return formatRow(await this.bonusModel.findById(bonusId));
  }

  async deletePending(actor, bonusId) {
    this._assertPayrollOfficer(actor);
    const row = await this.bonusModel.findById(bonusId);
    if (!row) throw new NotFoundError('Bonus not found');
    if (row.bonus_status !== 'PENDING') {
      throw new InvalidOperationError('Only pending bonus requests can be deleted');
    }
    const ok = await this.bonusModel.deletePending(bonusId);
    if (!ok) throw new InvalidOperationError('Bonus could not be deleted');

    audit('BONUS_REQUEST_DELETED', actor, { bonusId: Number(bonusId) });
    return true;
  }

  async approve(actor, bonusId) {
    this._assertHrApprover(actor);
    this._assertPayrollCannotApprove(actor);

    const row = await this.bonusModel.findById(bonusId);
    if (!row) throw new NotFoundError('Bonus not found');
    if (row.bonus_status !== 'PENDING') {
      throw new InvalidOperationError('Only pending bonuses can be approved');
    }
    this._assertApproverNotRequester(actor, row);

    const ok = await this.bonusModel.approve(bonusId, actor.id);
    if (!ok) throw new InvalidOperationError('Bonus could not be approved');

    audit('BONUS_APPROVED', actor, {
      bonusId: Number(bonusId),
      employeeId: row.employee_id,
      amount: Number(row.amount),
    });

    if (this.notificationService) {
      await this.notificationService
        .createNotification(
          row.employee_id,
          'BONUS_ADDED',
          'Bonus Approved',
          `Your bonus of ETB ${Number(row.amount)} has been approved and will be included in payroll.`,
          'bonus',
          bonusId
        )
        .catch((err) => logger.error('bonus-audit', 'notify employee failed', { err: err.message }));

      if (row.added_by) {
        await this.notificationService
          .createNotification(
            row.added_by,
            'BONUS_APPROVED',
            'Bonus Request Approved',
            `HR approved your bonus request of ETB ${Number(row.amount)}.`,
            'bonus',
            bonusId
          )
          .catch((err) => logger.error('bonus-audit', 'notify payroll failed', { err: err.message }));
      }
    }

    return formatRow(await this.bonusModel.findById(bonusId));
  }

  async reject(actor, bonusId, rejectionReason) {
    this._assertHrApprover(actor);
    this._assertPayrollCannotApprove(actor);

    const reason = String(rejectionReason || '').trim();
    if (!reason) throw new ValidationError('Rejection reason is required');

    const row = await this.bonusModel.findById(bonusId);
    if (!row) throw new NotFoundError('Bonus not found');
    if (row.bonus_status !== 'PENDING') {
      throw new InvalidOperationError('Only pending bonuses can be rejected');
    }
    this._assertApproverNotRequester(actor, row);

    const ok = await this.bonusModel.reject(bonusId, actor.id, reason);
    if (!ok) throw new InvalidOperationError('Bonus could not be rejected');

    audit('BONUS_REJECTED', actor, {
      bonusId: Number(bonusId),
      employeeId: row.employee_id,
      rejectionReason: reason,
    });

    if (this.notificationService && row.added_by) {
      await this.notificationService
        .createNotification(
          row.added_by,
          'BONUS_REJECTED',
          'Bonus Request Rejected',
          `HR rejected your bonus request: ${reason}`,
          'bonus',
          bonusId
        )
        .catch((err) => logger.error('bonus-audit', 'notify payroll failed', { err: err.message }));
    }

    return formatRow(await this.bonusModel.findById(bonusId));
  }

  async sumApprovedForPayroll(employeeId, yearMonth) {
    return this.bonusModel.sumApprovedForPayrollMonth(employeeId, yearMonth);
  }
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

module.exports = BonusService;
