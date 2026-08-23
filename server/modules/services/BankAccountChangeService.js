'use strict';

const {
  ValidationError,
  NotFoundError,
  InvalidOperationError,
  AuthorizationError,
} = require('../core/AppError');
const { validateBankChangeRequest } = require('../core/employeeValidation');
const { isBankAccountLocked, normalizeStoredAccountNumber } = require('../core/ethiopianBanks');
const { employeeDisplayName } = require('../core/employeeName');

function formatRequest(row) {
  if (!row) return null;
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name || null,
    employeeUsername: row.employee_username || null,
    currentBankName: row.current_bank_name,
    currentAccountNumber: row.current_account_number,
    currentAccountHolderName: row.current_account_holder_name,
    requestedBankName: row.requested_bank_name,
    requestedAccountNumber: row.requested_account_number,
    requestedAccountHolderName: row.requested_account_holder_name,
    note: row.note || null,
    status: row.status,
    rejectionReason: row.rejection_reason || null,
    reviewedBy: row.reviewed_by,
    reviewerUsername: row.reviewer_username || null,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

class BankAccountChangeService {
  constructor(model, notificationService = null) {
    this.model = model;
    this.notificationService = notificationService;
  }

  async _getEmployeeRow(empId) {
    const [rows] = await this.model.db.execute(
      `SELECT emp_id, workflow_status, bank_name, account_number, account_holder_name,
              first_name, last_name, username
       FROM employees WHERE emp_id = ? AND is_active = 1 LIMIT 1`,
      [Number(empId)]
    );
    if (!rows[0]) throw new NotFoundError('Employee not found');
    return rows[0];
  }

  async getSelfContext(employeeId) {
    const emp = await this._getEmployeeRow(employeeId);
    const pending = await this.model.getPendingForEmployee(employeeId);
    const history = await this.model.listHistoryForEmployee(employeeId, 8);
    return {
      current: {
        bankName: emp.bank_name,
        accountNumber: emp.account_number,
        accountHolderName: emp.account_holder_name || '',
      },
      bankLocked: isBankAccountLocked(emp),
      canRequest: isBankAccountLocked(emp) && !pending,
      pendingRequest: formatRequest(
        pending
          ? { ...pending, employee_name: employeeDisplayName(emp), employee_username: emp.username }
          : null
      ),
      history: history.map((h) => ({
        id: h.id,
        status: h.status,
        requestedBankName: h.requested_bank_name,
        requestedAccountNumber: h.requested_account_number,
        requestedAccountHolderName: h.requested_account_holder_name,
        rejectionReason: h.rejection_reason,
        createdAt: h.created_at,
        reviewedAt: h.reviewed_at,
      })),
    };
  }

  async submitRequest(employeeId, body) {
    const emp = await this._getEmployeeRow(employeeId);
    if (!isBankAccountLocked(emp)) {
      throw new InvalidOperationError(
        'Bank details can be edited on your profile until your account is fully approved.'
      );
    }
    const pending = await this.model.getPendingForEmployee(employeeId);
    if (pending) {
      throw new InvalidOperationError('You already have a pending bank change request.');
    }

    const validated = validateBankChangeRequest(body || {});
    const currentAcct = normalizeStoredAccountNumber(emp.account_number);
    const sameBank =
      (emp.bank_name || '').trim() === validated.bank_name
      && currentAcct === validated.account_number
      && (emp.account_holder_name || '').trim() === validated.account_holder_name;
    if (sameBank) {
      throw new ValidationError('New bank details are the same as your current details.');
    }

    const id = await this.model.createRequest({
      employeeId: Number(employeeId),
      currentBankName: emp.bank_name,
      currentAccountNumber: emp.account_number,
      currentAccountHolderName: emp.account_holder_name,
      requestedBankName: validated.bank_name,
      requestedAccountNumber: validated.account_number,
      requestedAccountHolderName: validated.account_holder_name,
      note: validated.note,
    });

    if (this.notificationService) {
      const name = employeeDisplayName(emp) || emp.username || 'An employee';
      await this.notificationService
        .notifyRole(
          'HR_MANAGER',
          'BANK_CHANGE_REQUEST',
          'Bank account change request',
          `${name} requested to update salary bank details. Review in People & HR.`,
          'bank_account_change',
          id
        )
        .catch(() => {});
    }

    const row = await this.model.getById(id);
    return formatRequest(row);
  }

  assertHrRole(user) {
    if (!user || !['HR_MANAGER', 'ADMIN'].includes(user.role)) {
      throw new AuthorizationError('HR access required');
    }
  }

  async listForHr(user, status, yearMonth) {
    this.assertHrRole(user);
    const rows = await this.model.listForHr(status, yearMonth);
    return rows.map(formatRequest);
  }

  async approve(user, requestId) {
    this.assertHrRole(user);
    const row = await this.model.getById(requestId);
    if (!row) throw new NotFoundError('Request not found');
    if (row.status !== 'PENDING') {
      throw new InvalidOperationError('Only pending requests can be approved');
    }

    const ok = await this.model.applyBankingToEmployee(row.employee_id, {
      bankName: row.requested_bank_name,
      accountNumber: row.requested_account_number,
      accountHolderName: row.requested_account_holder_name,
    });
    if (!ok) throw new InvalidOperationError('Failed to update employee bank details');

    const marked = await this.model.markApproved(requestId, user.id);
    if (!marked) throw new InvalidOperationError('Request is no longer pending');

    if (this.notificationService) {
      await this.notificationService
        .createNotification(
          row.employee_id,
          'BANK_CHANGE_APPROVED',
          'Bank details updated',
          'HR approved your bank account change. Your profile now shows the new details.',
          'bank_account_change',
          requestId
        )
        .catch(() => {});
    }

    return formatRequest(await this.model.getById(requestId));
  }

  async reject(user, requestId, reason) {
    this.assertHrRole(user);
    const trimmed = String(reason || '').trim();
    if (trimmed.length < 3) {
      throw new ValidationError('Rejection reason is required (at least 3 characters).');
    }

    const row = await this.model.getById(requestId);
    if (!row) throw new NotFoundError('Request not found');
    if (row.status !== 'PENDING') {
      throw new InvalidOperationError('Only pending requests can be rejected');
    }

    const marked = await this.model.markRejected(requestId, user.id, trimmed.slice(0, 500));
    if (!marked) throw new InvalidOperationError('Request is no longer pending');

    if (this.notificationService) {
      await this.notificationService
        .createNotification(
          row.employee_id,
          'BANK_CHANGE_REJECTED',
          'Bank change rejected',
          `Your bank account change request was rejected: ${trimmed}`,
          'bank_account_change',
          requestId
        )
        .catch(() => {});
    }

    return formatRequest(await this.model.getById(requestId));
  }
}

module.exports = BankAccountChangeService;
