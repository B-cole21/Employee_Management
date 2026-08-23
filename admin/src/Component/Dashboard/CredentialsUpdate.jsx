import React, { useState, useEffect } from 'react';
import { FaUser, FaLock, FaKey, FaSave, FaCheckCircle, FaExclamationCircle, FaEnvelope } from 'react-icons/fa';
import { updateSelfCredentials, getSelfProfile } from '../../api/client';
import './CredentialsUpdate.css';

const CredentialsUpdate = () => {
  const [form, setForm] = useState({ username: '', email: '', currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const userData = JSON.parse(sessionStorage.getItem('userData') || '{}');
        let email = userData.email || '';
        try {
          const profile = await getSelfProfile();
          if (!cancelled && profile?.email) email = profile.email;
        } catch {
          /* use session fallback */
        }
        if (!cancelled) {
          setForm((prev) => ({
            ...prev,
            username: userData.username || '',
            email: email || '',
          }));
        }
      } catch {
        /* ignore */
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    if (!form.username.trim()) {
      showToast('error', 'Username cannot be empty');
      return;
    }
    if (!form.email.trim()) {
      showToast('error', 'Email is required');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      showToast('error', 'Please enter a valid email address');
      return;
    }
    if (form.newPassword && !form.currentPassword) {
      showToast('error', 'Please enter your current password to set a new one');
      return;
    }
    if (form.newPassword && form.newPassword.length < 6) {
      showToast('error', 'New password must be at least 6 characters');
      return;
    }

    const payload = {
      username: form.username.trim(),
      email: form.email.trim(),
    };
    if (form.newPassword) {
      payload.currentPassword = form.currentPassword;
      payload.newPassword = form.newPassword;
    }

    try {
      setSaving(true);
      const data = await updateSelfCredentials(payload);
      setForm((prev) => ({ ...prev, currentPassword: '', newPassword: '' }));
      try {
        const userData = JSON.parse(sessionStorage.getItem('userData') || '{}');
        userData.username = data.username;
        userData.email = data.email;
        sessionStorage.setItem('userData', JSON.stringify(userData));
      } catch {
        /* ignore */
      }
      showToast('success', 'Account details updated successfully');
    } catch (e) {
      showToast('error', e.message || 'Failed to update credentials');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="credentials-update-container">
      <h2>Account Credentials</h2>
      <p className="credentials-subtitle">Update your username, email, or password</p>

      <div className="credentials-card">
        <p className="credentials-section-label">Identity</p>
        <div className="credentials-form">
          <div className="form-group">
            <label><FaUser /> Username</label>
            <div className="input-wrapper">
              <input
                type="text"
                name="username"
                value={form.username}
                onChange={handleChange}
                className="form-input"
                placeholder="Enter username"
                autoComplete="username"
              />
              <FaUser className="input-icon" />
            </div>
          </div>

          <div className="form-group">
            <label><FaEnvelope /> Email address</label>
            <div className="input-wrapper">
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                className="form-input"
                placeholder="Enter email address"
                autoComplete="email"
              />
              <FaEnvelope className="input-icon" />
            </div>
          </div>
        </div>

        <hr className="credentials-divider" />
        <p className="credentials-section-label">Change Password</p>

        <div className="credentials-form">
          <div className="form-group">
            <label><FaLock /> Current Password</label>
            <div className="input-wrapper">
              <input
                type="password"
                name="currentPassword"
                value={form.currentPassword}
                onChange={handleChange}
                className="form-input"
                placeholder="Enter current password"
                autoComplete="current-password"
              />
              <FaLock className="input-icon" />
            </div>
          </div>

          <div className="form-group">
            <label><FaKey /> New Password</label>
            <div className="input-wrapper">
              <input
                type="password"
                name="newPassword"
                value={form.newPassword}
                onChange={handleChange}
                className="form-input"
                placeholder="Leave blank to keep current"
                autoComplete="new-password"
              />
              <FaKey className="input-icon" />
            </div>
          </div>

          <button type="button" className="credentials-save-btn" disabled={saving} onClick={handleSave}>
            {saving ? (
              <><span className="btn-spinner" /> Saving...</>
            ) : (
              <><FaSave /> Save Changes</>
            )}
          </button>

          {toast && (
            <div className={`credentials-toast ${toast.type}`}>
              {toast.type === 'success'
                ? <FaCheckCircle />
                : <FaExclamationCircle />}
              {toast.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CredentialsUpdate;
