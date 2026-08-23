import React, { useState, useEffect, useCallback } from 'react';
import { FaTools, FaSave, FaHistory, FaToggleOn, FaToggleOff } from 'react-icons/fa';
import { getAdminMaintenance, updateAdminMaintenance } from '../../api/client';
import { formatEthDateTime } from '../../utils/dateUtils';
import EthiopianDateTimeInput from '../../components/DateTimeInput';
import './MaintenanceSettings.css';

const MODE_OPTIONS = [
  { value: 'full_shutdown', label: 'Full shutdown', desc: 'Block all protected APIs and pages for normal users.' },
  { value: 'read_only', label: 'Read-only', desc: 'Users may view data (GET) but cannot create or change records.' },
];

const MaintenanceSettings = () => {
  const [config, setConfig] = useState({
    enabled: false,
    mode: 'off',
    message: '',
    estimatedReturnAt: '',
    supportContact: '',
    supportEmail: '',
  });
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getAdminMaintenance();
      setConfig({
        enabled: !!data.enabled,
        mode: data.mode || 'off',
        message: data.message || '',
        estimatedReturnAt: data.estimatedReturnAt || '',
        supportContact: data.supportContact || '',
        supportEmail: data.supportEmail || '',
      });
      setAudit(data.audit || []);
    } catch (e) {
      setMessage(e.message || 'Failed to load maintenance settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSave = async () => {
    try {
      setSaving(true);
      setMessage('');
      const mode = config.enabled ? config.mode : 'off';
      await updateAdminMaintenance({
        enabled: config.enabled,
        mode,
        message: config.message,
        estimatedReturnAt: config.estimatedReturnAt,
        supportContact: config.supportContact,
        supportEmail: config.supportEmail,
      });
      setMessage('Maintenance settings saved. Connected users will be notified in real time.');
      await load();
      setTimeout(() => setMessage(''), 5000);
    } catch (e) {
      setMessage(e.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = () => {
    setConfig((prev) => ({
      ...prev,
      enabled: !prev.enabled,
      mode: !prev.enabled && prev.mode === 'off' ? 'read_only' : prev.mode,
    }));
  };

  if (loading) {
    return (
      <div className="maint-settings loading">
        <div className="spinner" />
        <span>Loading maintenance controls…</span>
      </div>
    );
  }

  return (
    <div className="maint-settings">
      <div className="maint-settings-header">
        <h2><FaTools /> System Maintenance Mode</h2>
        <p>
          Super admin only. Restrict access during updates, migrations, or emergency fixes.
          Users with role <strong>ADMIN</strong> are super-admins and keep full access while maintenance is on.
        </p>
      </div>

      {message && (
        <div className={`maint-settings-msg ${message.includes('saved') || message.includes('notified') ? 'success' : 'error'}`}>
          {message}
        </div>
      )}

      <div className="maint-settings-card">
        <div className="maint-toggle-row">
          <div>
            <label>Maintenance active</label>
            <p className="hint">When on, normal users are blocked per the mode below.</p>
          </div>
          <button type="button" className={`toggle-btn ${config.enabled ? 'on' : ''}`} onClick={toggleEnabled}>
            {config.enabled ? <FaToggleOn /> : <FaToggleOff />}
            {config.enabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="maint-field">
          <label>Maintenance type</label>
          <div className="mode-options">
            {MODE_OPTIONS.map((opt) => (
              <label key={opt.value} className={`mode-option ${config.mode === opt.value ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="maint_mode"
                  value={opt.value}
                  checked={config.mode === opt.value}
                  disabled={!config.enabled}
                  onChange={() => setConfig((p) => ({ ...p, mode: opt.value }))}
                />
                <span className="mode-title">{opt.label}</span>
                <span className="mode-desc">{opt.desc}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="maint-field">
          <label htmlFor="maint_message">Message for users</label>
          <textarea
            id="maint_message"
            rows={4}
            value={config.message}
            onChange={(e) => setConfig((p) => ({ ...p, message: e.target.value }))}
            placeholder="Explain why the system is unavailable…"
          />
        </div>

        <div className="maint-grid">
          <div className="maint-field maint-field-full">
            <label htmlFor="maint_return">Estimated return</label>
            <EthiopianDateTimeInput
              id="maint_return"
              value={config.estimatedReturnAt}
              onChange={(iso) => setConfig((p) => ({ ...p, estimatedReturnAt: iso || '' }))}
            />
            <p className="hint">Shown on the maintenance page</p>
          </div>
          <div className="maint-field">
            <label htmlFor="maint_contact">Support contact</label>
            <input
              id="maint_contact"
              type="text"
              value={config.supportContact}
              onChange={(e) => setConfig((p) => ({ ...p, supportContact: e.target.value }))}
              placeholder="IT Helpdesk / +251…"
            />
          </div>
          <div className="maint-field">
            <label htmlFor="maint_email">Support email</label>
            <input
              id="maint_email"
              type="email"
              value={config.supportEmail}
              onChange={(e) => setConfig((p) => ({ ...p, supportEmail: e.target.value }))}
              placeholder="support@company.com"
            />
          </div>
        </div>

        <button type="button" className="maint-save-btn" onClick={handleSave} disabled={saving}>
          <FaSave /> {saving ? 'Saving…' : 'Apply maintenance settings'}
        </button>
      </div>

      <div className="maint-audit-section">
        <h3><FaHistory /> Maintenance audit log</h3>
        {audit.length === 0 ? (
          <p className="hint">No maintenance actions recorded yet.</p>
        ) : (
          <div className="maint-audit-table-wrap">
            <table className="maint-audit-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Action</th>
                  <th>Mode</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((row) => (
                  <tr key={row.id}>
                    <td>{formatEthDateTime(row.created_at)}</td>
                    <td><code>{row.action}</code></td>
                    <td>
                      {row.previous_mode} → {row.new_mode}
                      {row.new_enabled != null && (
                        <span className="audit-flag">{row.new_enabled ? ' ON' : ' OFF'}</span>
                      )}
                    </td>
                    <td>{row.performed_by_username || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default MaintenanceSettings;
