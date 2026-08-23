'use strict';

const SETTING_KEYS = [
  'maintenance_enabled',
  'maintenance_mode',
  'maintenance_message',
  'maintenance_estimated_return',
  'maintenance_support_contact',
  'maintenance_support_email',
];

const VALID_MODES = ['off', 'full_shutdown', 'read_only'];
/** In this project, ADMIN is the super-admin (no separate SUPER_ADMIN role in DB). */
const SUPER_ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

function normalizeMaintenanceMode(raw) {
  const m = String(raw || 'off').toLowerCase().trim().replace(/-/g, '_');
  if (m === 'readonly') return 'read_only';
  if (VALID_MODES.includes(m)) return m;
  return 'off';
}

class MaintenanceService {
  constructor(pool) {
    this.pool = pool;
    this._cache = null;
    this._cacheAt = 0;
    this._cacheTtlMs = 3000;
  }

  static isSuperAdmin(role) {
    const r = String(role || '').toUpperCase().trim();
    return SUPER_ADMIN_ROLES.includes(r);
  }

  _parseState(rows) {
    const map = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
    const enabledFlag = map.maintenance_enabled === 'true';
    let mode = normalizeMaintenanceMode(map.maintenance_mode);
    // Enabled in DB but missing/invalid mode → read-only (do not lock everyone out)
    if (enabledFlag && mode === 'off') mode = 'read_only';
    return {
      enabled: enabledFlag && mode !== 'off',
      mode: enabledFlag ? mode : 'off',
      message: map.maintenance_message || 'The system is under maintenance.',
      estimatedReturnAt: map.maintenance_estimated_return || null,
      supportContact: map.maintenance_support_contact || 'IT Support',
      supportEmail: map.maintenance_support_email || '',
    };
  }

  async getState(force = false) {
    const now = Date.now();
    if (!force && this._cache && now - this._cacheAt < this._cacheTtlMs) {
      return this._cache;
    }
    const [rows] = await this.pool.execute(
      `SELECT setting_key, setting_value FROM admin_settings
       WHERE setting_key IN (${SETTING_KEYS.map(() => '?').join(',')})`,
      SETTING_KEYS
    );
    this._cache = this._parseState(rows);
    this._cacheAt = now;
    return this._cache;
  }

  invalidateCache() {
    this._cache = null;
    this._cacheAt = 0;
  }

  toPublicPayload(state) {
    return {
      enabled: state.enabled,
      mode: state.mode,
      message: state.message,
      estimatedReturnAt: state.estimatedReturnAt,
      supportContact: state.supportContact,
      supportEmail: state.supportEmail,
    };
  }

  async upsertSetting(key, value) {
    await this.pool.execute(
      `INSERT INTO admin_settings (setting_key, setting_value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, String(value)]
    );
  }

  async logAudit(entry) {
    await this.pool.execute(
      `INSERT INTO maintenance_audit_log
        (action, previous_enabled, new_enabled, previous_mode, new_mode, message_snapshot,
         performed_by, performed_by_username, performed_by_role, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.action,
        entry.previousEnabled ?? null,
        entry.newEnabled ?? null,
        entry.previousMode ?? null,
        entry.newMode ?? null,
        entry.messageSnapshot ?? null,
        entry.performedBy ?? null,
        entry.performedByUsername ?? null,
        entry.performedByRole ?? null,
        entry.ipAddress ?? null,
        entry.userAgent ?? null,
      ]
    );
  }

  /** True if maintenance was turned off recently (for post-login “system ready” notice). */
  async wasRecentlyDisabled(hours = 168) {
    try {
      const h = Math.min(Math.max(Number(hours) || 168, 1), 720);
      const [rows] = await this.pool.execute(
        `SELECT id, created_at FROM maintenance_audit_log
         WHERE action = 'MAINTENANCE_DISABLED'
           AND created_at >= DATE_SUB(NOW(), INTERVAL ${h} HOUR)
         ORDER BY created_at DESC
         LIMIT 1`
      );
      return rows[0] || null;
    } catch (err) {
      console.error('[MaintenanceService.wasRecentlyDisabled]', err.message);
      return null;
    }
  }

  /**
   * Login notice for non–super-admin staff.
   * @returns {{ notice: 'read_only'|'system_ready'|null, eventId: number|null }}
   */
  async getLoginNoticeForStaff() {
    const state = await this.getState();
    if (state.enabled && state.mode === 'read_only') {
      return { notice: 'read_only', eventId: null, maintenance: this.toPublicPayload(state) };
    }
    if (!state.enabled) {
      const recent = await this.wasRecentlyDisabled(168);
      if (recent) {
        return {
          notice: 'system_ready',
          eventId: recent.id,
          maintenance: this.toPublicPayload(state),
        };
      }
    }
    return { notice: null, eventId: null, maintenance: this.toPublicPayload(state) };
  }

  async getAuditLog(limit = 50) {
    const lim = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const [rows] = await this.pool.execute(
      `SELECT id, action, previous_enabled, new_enabled, previous_mode, new_mode,
              message_snapshot, performed_by, performed_by_username, performed_by_role,
              ip_address, created_at
       FROM maintenance_audit_log
       ORDER BY created_at DESC
       LIMIT ${lim}`
    );
    return rows;
  }

  async updateMaintenance(user, body, meta = {}) {
    const previous = await this.getState(true);
    const enabled = body.enabled === true || body.enabled === 'true';
    let mode = normalizeMaintenanceMode(body.mode);
    if (!enabled) {
      mode = 'off';
    } else if (mode === 'off') {
      mode = 'read_only';
    }

    const message = body.message != null ? String(body.message).trim() : previous.message;
    const estimatedReturnAt = body.estimatedReturnAt != null
      ? String(body.estimatedReturnAt).trim()
      : previous.estimatedReturnAt;
    const supportContact = body.supportContact != null
      ? String(body.supportContact).trim()
      : previous.supportContact;
    const supportEmail = body.supportEmail != null
      ? String(body.supportEmail).trim()
      : previous.supportEmail;

    await this.upsertSetting('maintenance_enabled', enabled ? 'true' : 'false');
    await this.upsertSetting('maintenance_mode', mode);
    await this.upsertSetting('maintenance_message', message);
    await this.upsertSetting('maintenance_estimated_return', estimatedReturnAt || '');
    await this.upsertSetting('maintenance_support_contact', supportContact);
    await this.upsertSetting('maintenance_support_email', supportEmail);

    this.invalidateCache();
    const next = await this.getState(true);

    const action = !previous.enabled && next.enabled
      ? 'MAINTENANCE_ENABLED'
      : previous.enabled && !next.enabled
        ? 'MAINTENANCE_DISABLED'
        : 'MAINTENANCE_UPDATED';

    await this.logAudit({
      action,
      previousEnabled: previous.enabled ? 1 : 0,
      newEnabled: next.enabled ? 1 : 0,
      previousMode: previous.mode,
      newMode: next.mode,
      messageSnapshot: message,
      performedBy: user?.id ?? null,
      performedByUsername: user?.username ?? null,
      performedByRole: user?.role ?? null,
      ipAddress: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    });

    return next;
  }
}

module.exports = MaintenanceService;
module.exports.SUPER_ADMIN_ROLES = SUPER_ADMIN_ROLES;
module.exports.VALID_MODES = VALID_MODES;
