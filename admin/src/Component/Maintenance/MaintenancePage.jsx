import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaTools, FaEnvelope, FaPhone, FaClock, FaSignInAlt, FaEye } from 'react-icons/fa';
import { getMaintenanceStatus, isFullShutdown, isReadOnlyMaintenance } from '../../api/client';
import { formatEthDateTime } from '../../utils/dateUtils';
import './MaintenancePage.css';

const formatReturnTime = (value) => {
  if (!value) return null;
  const d = new Date(value);
  if (!Number.isNaN(d.getTime())) {
    return formatEthDateTime(d);
  }
  return value;
};

const MaintenancePage = () => {
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getMaintenanceStatus()
      .then((data) => {
        if (cancelled) return;
        setInfo(data);
        sessionStorage.setItem('maintenanceInfo', JSON.stringify(data));
        if (!data?.enabled) {
          navigate('/login', { replace: true });
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [navigate]);

  const readOnly = isReadOnlyMaintenance(info);
  const fullShutdown = isFullShutdown(info);

  const modeLabel = readOnly
    ? 'Read-only maintenance'
    : fullShutdown
      ? 'Full shutdown'
      : 'Maintenance';

  return (
    <div className="maint-page">
      <div className="maint-card">
        <div className="maint-icon-wrap" aria-hidden="true">
          <FaTools className="maint-icon" />
        </div>

        <h1>System Maintenance</h1>
        <p className={`maint-mode-badge ${readOnly ? 'read-only' : ''}`}>{modeLabel}</p>

        {loading ? (
          <p className="maint-message">Loading maintenance details…</p>
        ) : (
          <>
            <p className="maint-message">
              {info?.message || 'The system is temporarily unavailable. Please try again later.'}
            </p>
            {readOnly && (
              <p className="maint-readonly-hint">
                <FaEye aria-hidden="true" />
                You can still <strong>sign in</strong> to view records. Creating or editing data is
                disabled until maintenance ends.
              </p>
            )}
          </>
        )}

        {info?.estimatedReturnAt && (
          <div className="maint-meta">
            <FaClock aria-hidden="true" />
            <div>
              <strong>Estimated return</strong>
              <span>{formatReturnTime(info.estimatedReturnAt)}</span>
            </div>
          </div>
        )}

        <div className="maint-contact">
          <h2>Need help?</h2>
          {info?.supportContact && (
            <p>
              <FaPhone aria-hidden="true" />
              <span>{info.supportContact}</span>
            </p>
          )}
          {info?.supportEmail && (
            <p>
              <FaEnvelope aria-hidden="true" />
              <a href={`mailto:${info.supportEmail}`}>{info.supportEmail}</a>
            </p>
          )}
        </div>

        <button
          type="button"
          className="maint-login-btn"
          onClick={() => navigate('/login')}
        >
          <FaSignInAlt /> {readOnly ? 'Sign in (read-only)' : 'Return to login'}
        </button>

        <p className="maint-footnote">
          {readOnly
            ? 'Administrators (ADMIN role) have full access during read-only maintenance.'
            : 'Only administrators (ADMIN role) can sign in during a full shutdown.'}
        </p>
      </div>
    </div>
  );
};

export default MaintenancePage;
