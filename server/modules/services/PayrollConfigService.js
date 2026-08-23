'use strict';

const { ValidationError, InvalidOperationError, NotFoundError } = require('../core/AppError');

const PAYROLL_KEYS = [
  'payroll_working_days',
  'payroll_hours_per_day',
  'payroll_pension_employee_rate',
  'payroll_pension_employer_rate',
  'payroll_late_penalty_rate',
  'payroll_half_day_penalty_rate',
  'payroll_minimum_paid_days',
  'payroll_auto_mark_saturdays',
  'payroll_tax_brackets',
];

const META_KEYS = [
  'payroll_rules_pending_json',
  'payroll_rules_pending_status',
  'payroll_rules_submitted_by',
  'payroll_rules_submitted_at',
  'payroll_rules_rejection_reason',
  'payroll_rules_rejected_by',
  'payroll_rules_rejected_at',
];

const DEFAULT_TAX_BRACKETS = [
  { from: 0, rate: 0, base: 0 },
  { from: 600, rate: 0.1, base: 0 },
  { from: 1650, rate: 0.15, base: 105 },
  { from: 3200, rate: 0.2, base: 337.5 },
  { from: 5250, rate: 0.25, base: 747.5 },
  { from: 7800, rate: 0.3, base: 1385 },
  { from: 10900, rate: 0.35, base: 2315 },
];

function defaultRules() {
  return {
    workingDays: 30,
    hoursPerDay: 8,
    pensionEmployeeRate: 0.07,
    pensionEmployerRate: 0.11,
    latePenaltyRate: 0.25,
    halfDayPenaltyRate: 0.5,
      minimumPaidDays: 0,
    auto_mark_saturdays: true,
    taxBrackets: DEFAULT_TAX_BRACKETS.map((b) => ({ ...b })),
  };
}

function parseRate(value, fallback, label) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    throw new ValidationError(`${label} must be a non-negative number`);
  }
  return n;
}

function parseTaxBrackets(raw) {
  if (!raw) return DEFAULT_TAX_BRACKETS.map((b) => ({ ...b }));
  let parsed;
  try {
    parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    throw new ValidationError('Tax brackets must be valid JSON');
  }
  if (!Array.isArray(parsed) || !parsed.length) {
    throw new ValidationError('At least one tax bracket is required');
  }
  const brackets = parsed.map((row, i) => {
    const from = Number(row.from);
    const rate = Number(row.rate);
    const base = Number(row.base ?? 0);
    if (!Number.isFinite(from) || from < 0) {
      throw new ValidationError(`Tax bracket ${i + 1}: "from" must be a non-negative number`);
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      throw new ValidationError(`Tax bracket ${i + 1}: rate must be between 0 and 1`);
    }
    if (!Number.isFinite(base) || base < 0) {
      throw new ValidationError(`Tax bracket ${i + 1}: base must be non-negative`);
    }
    return { from, rate, base };
  });
  brackets.sort((a, b) => a.from - b.from);
  return brackets;
}

class PayrollConfigService {
  constructor(db, notificationService = null) {
    this.db = db;
    this.notificationService = notificationService;
  }

  rulesFromMap(map) {
    const rules = defaultRules();
    if (!map || !Object.keys(map).length) return rules;

    if (map.payroll_working_days != null && map.payroll_working_days !== '') {
      rules.workingDays = parseRate(map.payroll_working_days, 26, 'Working days');
      if (rules.workingDays <= 0 || rules.workingDays > 31) {
        throw new ValidationError('Working days must be between 1 and 31');
      }
    }
    if (map.payroll_hours_per_day != null && map.payroll_hours_per_day !== '') {
      rules.hoursPerDay = parseRate(map.payroll_hours_per_day, 8, 'Hours per day');
      if (rules.hoursPerDay <= 0 || rules.hoursPerDay > 24) {
        throw new ValidationError('Hours per day must be between 1 and 24');
      }
    }
    if (map.payroll_pension_employee_rate != null && map.payroll_pension_employee_rate !== '') {
      rules.pensionEmployeeRate = parseRate(map.payroll_pension_employee_rate, 0.07, 'Employee pension rate');
      if (rules.pensionEmployeeRate > 1) throw new ValidationError('Employee pension rate cannot exceed 100%');
    }
    if (map.payroll_pension_employer_rate != null && map.payroll_pension_employer_rate !== '') {
      rules.pensionEmployerRate = parseRate(map.payroll_pension_employer_rate, 0.11, 'Employer pension rate');
      if (rules.pensionEmployerRate > 1) throw new ValidationError('Employer pension rate cannot exceed 100%');
    }
    if (map.payroll_late_penalty_rate != null && map.payroll_late_penalty_rate !== '') {
      rules.latePenaltyRate = parseRate(map.payroll_late_penalty_rate, 0.25, 'Late penalty rate');
      if (rules.latePenaltyRate > 2) throw new ValidationError('Late penalty rate seems too high (max 200%)');
    }
    if (map.payroll_half_day_penalty_rate != null && map.payroll_half_day_penalty_rate !== '') {
      rules.halfDayPenaltyRate = parseRate(map.payroll_half_day_penalty_rate, 0.5, 'Half-day penalty rate');
      if (rules.halfDayPenaltyRate > 2) throw new ValidationError('Half-day penalty rate seems too high (max 200%)');
    }
    if (map.payroll_minimum_paid_days != null && map.payroll_minimum_paid_days !== '') {
      rules.minimumPaidDays = parseRate(map.payroll_minimum_paid_days, 6, 'Minimum paid days');
      if (rules.minimumPaidDays < 0 || rules.minimumPaidDays > 31) {
        throw new ValidationError('Minimum paid days must be between 0 and 31');
      }
    }
    if (map.payroll_auto_mark_saturdays != null && map.payroll_auto_mark_saturdays !== '') {
      const val = String(map.payroll_auto_mark_saturdays).toLowerCase();
      rules.auto_mark_saturdays = val === 'true' || val === '1';
    }
    if (map.payroll_tax_brackets != null && map.payroll_tax_brackets !== '') {
      rules.taxBrackets = parseTaxBrackets(map.payroll_tax_brackets);
    }
    return rules;
  }

  toPublicShape(rules) {
    return {
      workingDays: rules.workingDays,
      hoursPerDay: rules.hoursPerDay,
      pensionEmployeeRate: rules.pensionEmployeeRate,
      pensionEmployerRate: rules.pensionEmployerRate,
      latePenaltyRate: rules.latePenaltyRate,
      halfDayPenaltyRate: rules.halfDayPenaltyRate,
      minimumPaidDays: rules.minimumPaidDays,
      autoMarkSaturdays: rules.auto_mark_saturdays,
      taxBrackets: rules.taxBrackets,
    };
  }

  async _upsertSetting(key, value) {
    await this.db.execute(
      `INSERT INTO admin_settings (setting_key, setting_value)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value == null ? '' : String(value)]
    );
  }

  async _loadActiveMap() {
    const placeholders = PAYROLL_KEYS.map(() => '?').join(', ');
    const [rows] = await this.db.execute(
      `SELECT setting_key, setting_value FROM admin_settings WHERE setting_key IN (${placeholders})`,
      PAYROLL_KEYS
    );
    return Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  }

  async _loadMetaMap() {
    const placeholders = META_KEYS.map(() => '?').join(', ');
    const [rows] = await this.db.execute(
      `SELECT setting_key, setting_value FROM admin_settings WHERE setting_key IN (${placeholders})`,
      META_KEYS
    );
    return Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  }

  async _saveActiveRules(validated) {
    const entries = [
      ['payroll_working_days', String(validated.workingDays)],
      ['payroll_hours_per_day', String(validated.hoursPerDay)],
      ['payroll_pension_employee_rate', String(validated.pensionEmployeeRate)],
      ['payroll_pension_employer_rate', String(validated.pensionEmployerRate)],
      ['payroll_late_penalty_rate', String(validated.latePenaltyRate)],
      ['payroll_half_day_penalty_rate', String(validated.halfDayPenaltyRate)],
      ['payroll_minimum_paid_days', String(validated.minimumPaidDays)],
      ['payroll_auto_mark_saturdays', validated.autoMarkSaturdays ? 'true' : 'false'],
      ['payroll_tax_brackets', JSON.stringify(validated.taxBrackets)],
    ];
    for (const [key, value] of entries) {
      await this._upsertSetting(key, value);
    }
  }

  async _clearPending() {
    await this._upsertSetting('payroll_rules_pending_json', '');
    await this._upsertSetting('payroll_rules_pending_status', '');
    await this._upsertSetting('payroll_rules_submitted_by', '');
    await this._upsertSetting('payroll_rules_submitted_at', '');
    await this._upsertSetting('payroll_rules_rejection_reason', '');
    await this._upsertSetting('payroll_rules_rejected_by', '');
    await this._upsertSetting('payroll_rules_rejected_at', '');
  }

  async _clearRejectionMeta() {
    await this._upsertSetting('payroll_rules_rejection_reason', '');
    await this._upsertSetting('payroll_rules_rejected_by', '');
    await this._upsertSetting('payroll_rules_rejected_at', '');
  }

  _parsePendingRules(meta) {
    const raw = meta.payroll_rules_pending_json;
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return this.toPublicShape(this.validateInput(parsed));
    } catch {
      return null;
    }
  }

  async _buildContext() {
    const activeMap = await this._loadActiveMap();
    const meta = await this._loadMetaMap();
    const active = this.toPublicShape(this.rulesFromMap(activeMap));
    const rawStatus = (meta.payroll_rules_pending_status || '').trim();
    const pendingStatus =
      rawStatus === 'pending' || rawStatus === 'rejected' ? rawStatus : null;
    const pending = pendingStatus ? this._parsePendingRules(meta) : null;
    const lastRejection =
      pendingStatus === 'rejected' && meta.payroll_rules_rejection_reason
        ? {
            reason: meta.payroll_rules_rejection_reason,
            rejectedAt: meta.payroll_rules_rejected_at || null,
            rejectedBy: meta.payroll_rules_rejected_by
              ? Number(meta.payroll_rules_rejected_by)
              : null,
          }
        : null;

    return {
      active,
      pending,
      pendingStatus,
      submittedAt: meta.payroll_rules_submitted_at || null,
      submittedBy: meta.payroll_rules_submitted_by ? Number(meta.payroll_rules_submitted_by) : null,
      lastRejection,
      hasPendingApproval: pendingStatus === 'pending' && Boolean(pending),
    };
  }

  validateInput(payload) {
    const map = {
      payroll_working_days: payload.workingDays,
      payroll_hours_per_day: payload.hoursPerDay,
      payroll_pension_employee_rate: payload.pensionEmployeeRate,
      payroll_pension_employer_rate: payload.pensionEmployerRate,
      payroll_late_penalty_rate: payload.latePenaltyRate,
      payroll_half_day_penalty_rate: payload.halfDayPenaltyRate,
      payroll_minimum_paid_days: payload.minimumPaidDays,
      payroll_auto_mark_saturdays: payload.autoMarkSaturdays ? 'true' : 'false',
      payroll_tax_brackets: JSON.stringify(payload.taxBrackets || []),
    };
    return this.rulesFromMap(map);
  }

  /** Active approved rules — used by payroll engine. */
  async getRulesForEngine() {
    const map = await this._loadActiveMap();
    return this.rulesFromMap(map);
  }

  /** Payroll officer: active rules + any pending submission. */
  async getOfficerRulesView() {
    const ctx = await this._buildContext();
    const draft = ctx.pending || ctx.active;
    return {
      ...ctx,
      draft,
    };
  }

  /** Submit rule changes for admin approval (does not affect live payroll). */
  async submitPendingRules(payload, userId) {
    const validated = this.validateInput(payload);
    const shape = this.toPublicShape(validated);
    await this._clearRejectionMeta();
    await this._upsertSetting('payroll_rules_pending_json', JSON.stringify(shape));
    await this._upsertSetting('payroll_rules_pending_status', 'pending');
    await this._upsertSetting('payroll_rules_submitted_by', userId);
    await this._upsertSetting('payroll_rules_submitted_at', new Date().toISOString());

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'HR_MANAGER',
          'PAYROLL_FINALIZED',
          'Payroll Rules Awaiting Approval',
          'Payroll Officer submitted updated payroll business rules. Review and approve in Payroll Rules Approval.',
          null,
          null
        )
        .catch((err) => console.error('[notify] payroll rules pending:', err));
    }

    return this.getOfficerRulesView();
  }

  /** Admin review: compare active vs pending proposal. */
  async getAdminRulesReview() {
    const ctx = await this._buildContext();
    if (!ctx.hasPendingApproval) {
      return { ...ctx, canApprove: false };
    }
    return { ...ctx, canApprove: true };
  }

  /** Admin approves pending rules — copies them to active settings. */
  async approvePendingRules(adminId) {
    const meta = await this._loadMetaMap();
    if (meta.payroll_rules_pending_status !== 'pending') {
      throw new NotFoundError('No payroll rule changes are waiting for approval.');
    }
    const pending = this._parsePendingRules(meta);
    if (!pending) {
      throw new InvalidOperationError('Pending payroll rules are invalid. Ask Payroll to resubmit.');
    }

    const validated = this.validateInput(pending);
    await this._saveActiveRules(validated);
    await this._clearPending();

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'PAYROLL_OFFICER',
          'PAYROLL_FINALIZED',
          'Payroll Rules Approved',
          'HR approved your payroll business rules. New salary calculations will use the updated rates.',
          null,
          null
        )
        .catch((err) => console.error('[notify] payroll rules approved:', err));
    }

    return {
      approved: true,
      approvedBy: adminId,
      active: this.toPublicShape(validated),
    };
  }

  /** Admin rejects pending rules — Payroll Officer may revise and resubmit. */
  async rejectPendingRules(adminId, rejectionReason) {
    const reason = String(rejectionReason || '').trim();
    if (!reason) {
      throw new ValidationError('Rejection reason is required');
    }

    const meta = await this._loadMetaMap();
    if (meta.payroll_rules_pending_status !== 'pending') {
      throw new NotFoundError('No payroll rule changes are waiting for approval.');
    }

    await this._upsertSetting('payroll_rules_pending_status', 'rejected');
    await this._upsertSetting('payroll_rules_rejection_reason', reason);
    await this._upsertSetting('payroll_rules_rejected_by', String(adminId));
    await this._upsertSetting('payroll_rules_rejected_at', new Date().toISOString());

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'PAYROLL_OFFICER',
          'PAYROLL_FINALIZED',
          'Payroll Rules Rejected',
          `HR rejected your payroll business rules proposal. Reason: ${reason}`,
          null,
          null
        )
        .catch((err) => console.error('[notify] payroll rules rejected:', err));
    }

    return {
      rejected: true,
      rejectedBy: adminId,
      rejectionReason: reason,
    };
  }
}

module.exports = PayrollConfigService;
