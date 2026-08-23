import React, { useState, useEffect } from 'react';
import {
  FaEye, FaEyeSlash, FaKey, FaChevronDown, FaChevronUp, FaUser,
} from 'react-icons/fa';
import { getCredentialsQueue, assignAccountCredentials } from '../../api/client';
import { API_BASE, apiFetch, parseApiResponse } from '../../api/http';
import { getStoredUser } from '../../utils/session';
import { validateAssignCredentialsForm } from '../../utils/employeeValidation';
import './AssignCredentials.css';

const emptyCreds = { username: '', password: '' };

const AssignCredentialsView = () => {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [form, setForm] = useState(emptyCreds);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const fetchQueue = async () => {
    setLoading(true);
    setError('');
    const role = String(getStoredUser()?.role || getStoredUser()?.actor || '').toUpperCase();
    if (role && role !== 'ADMIN') {
      setError('Only administrators can assign login credentials. Sign in with an Admin account.');
      setLoading(false);
      return;
    }
    try {
      const health = await apiFetch(`${API_BASE}/health`, { headers: { Accept: 'application/json' } });
      await parseApiResponse(health);
      setQueue(await getCredentialsQueue());
    } catch (err) {
      const msg = err.message || 'Failed to load accounts';
      setError(
        msg.includes('JSON') || msg.includes('empty response')
          ? 'Cannot reach the API server. In the server folder run: npm run dev (port 8000). Keep the admin app running with npm run dev.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchQueue(); }, []);

  const openAssign = (account) => {
    if (expandedId === account.id) {
      setExpandedId(null);
      setForm(emptyCreds);
      setFieldErrors({});
    } else {
      setExpandedId(account.id);
      setForm(emptyCreds);
      setFieldErrors({});
      setSuccess('');
      setError('');
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e, account) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const empId = Number(account?.id);
    if (!Number.isFinite(empId) || empId <= 0) {
      setError('Invalid employee record. Refresh the page and try again.');
      return;
    }
    const { valid, errors } = validateAssignCredentialsForm(form);
    if (!valid) {
      setFieldErrors(errors);
      setError('Please fix the highlighted fields.');
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await assignAccountCredentials(empId, {
        username: form.username.trim(),
        password: form.password,
      });
      setQueue((prev) => prev.filter((a) => Number(a.id) !== empId));
      setExpandedId(null);
      setForm(emptyCreds);
      setSuccess(`Credentials assigned for ${account.name || 'employee'}. The account is now active and can log in.`);
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError(err.message || 'Failed to assign credentials');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="create-account-container">
        <p className="assign-creds-loading">Loading accounts awaiting credentials…</p>
      </div>
    );
  }

  return (
    <div className="create-account-container assign-creds-container">
      <div className="create-account-card assign-creds-card">
        <div className="card-header">
          <FaKey className="card-icon" />
          <div>
            <h2>Assign Login Credentials</h2>
          
          </div>
        </div>

        {success && <div className="alert alert-success">{success}</div>}
        {error && <div className="alert alert-error">{error}</div>}

        {queue.length === 0 ? (
          <div className="assign-creds-empty">
            <FaUser />
            <p><strong>No accounts awaiting credentials.</strong></p>
          </div>
        ) : (
          <ul className="assign-creds-list">
            {queue.map((account) => {
              const isOpen = expandedId === account.id;
              return (
                <li key={account.id} className={`assign-creds-item ${isOpen ? 'open' : ''}`}>
                  <button
                    type="button"
                    className="assign-creds-summary"
                    onClick={() => openAssign(account)}
                  >
                    <div>
                      <strong>{account.name || 'Unnamed employee'}</strong>
                      <span className="assign-creds-meta">
                        {account.position || '—'} · <span className="assign-creds-role">{account.role}</span>
                      </span>
                      {account.email && <span className="assign-creds-email">{account.email}</span>}
                    </div>
                    {isOpen ? <FaChevronUp /> : <FaChevronDown />}
                  </button>

                  {isOpen && (
                    <form className="assign-creds-form" onSubmit={(e) => handleSubmit(e, account)} noValidate>
                      <div className="form-group">
                        <label htmlFor={`username-${account.id}`}>Username *</label>
                        <input
                          id={`username-${account.id}`}
                          name="username"
                          type="text"
                          value={form.username}
                          onChange={handleChange}
                          placeholder="e.g. john.doe"
                          className={fieldErrors.username ? 'input-error' : ''}
                          autoComplete="off"
                          required
                          minLength={3}
                          maxLength={50}
                        />
                        <span className="field-hint">Must be unique, include a letter, and cannot be only numbers.</span>
                        {fieldErrors.username && <span className="field-error">{fieldErrors.username}</span>}
                      </div>

                      <div className="form-group">
                        <label htmlFor={`password-${account.id}`}>Password *</label>
                        <div className="password-wrapper">
                          <input
                            id={`password-${account.id}`}
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            value={form.password}
                            onChange={handleChange}
                            placeholder="At least 6 characters"
                            className={fieldErrors.password ? 'input-error' : ''}
                            required
                            minLength={6}
                            maxLength={128}
                          />
                          <button
                            type="button"
                            className="toggle-password"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                          >
                            {showPassword ? <FaEyeSlash /> : <FaEye />}
                          </button>
                        </div>
                        {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
                      </div>

                      <button type="submit" className="submit-btn" disabled={submitting}>
                        {submitting ? 'Saving…' : 'Assign credentials'}
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

export default AssignCredentialsView;
