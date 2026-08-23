import React, { useState, useEffect } from 'react';
import { FaDollarSign, FaGift, FaStar, FaCalendarAlt, FaFileAlt } from 'react-icons/fa';
import { getSelfBonuses } from '../../api/client';
import { formatEthDate } from '../../utils/dateUtils';
import './ESSBonuses.css';

// ── Helpers ───────────────────────────────────────────────────────────────────

const TYPE_STYLES = {
  performance: { bg: '#dbeafe', color: '#1d4ed8', label: 'Performance' },
  annual:      { bg: '#dcfce7', color: '#15803d', label: 'Annual' },
  project:     { bg: '#f3e8ff', color: '#7e22ce', label: 'Project' },
  holiday:     { bg: '#fef9c3', color: '#a16207', label: 'Holiday' },
  other:       { bg: '#f1f5f9', color: '#475569', label: 'Other' },
};

const STATUS_STYLES = {
  PENDING:  { bg: '#fef9c3', color: '#a16207', label: 'Pending approval' },
  APPROVED: { bg: '#dcfce7', color: '#15803d', label: 'Approved' },
  REJECTED: { bg: '#fee2e2', color: '#b91c1c', label: 'Rejected' },
};

const bonusStatusKey = (b) =>
  String(b.bonusStatus || b.bonus_status || 'APPROVED').toUpperCase();

const getStatusStyle = (status) =>
  STATUS_STYLES[String(status || '').toUpperCase()] || STATUS_STYLES.APPROVED;

const getTypeStyle = (type) =>
  TYPE_STYLES[(type || '').toLowerCase()] || TYPE_STYLES.other;

const fmtETB = (amount) =>
  `ETB ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtDate = (d) => formatEthDate(d, { style: 'short' });

// ── Component ─────────────────────────────────────────────────────────────────

const ESSBonuses = () => {
  const [bonuses, setBonuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  useEffect(() => {
    getSelfBonuses()
      .then((data) => setBonuses(data || []))
      .catch((e) => setError(e.message || 'Failed to load bonuses.'))
      .finally(() => setLoading(false));
  }, []);

  // ── Derived stats ──────────────────────────────────────────────────────────
  const total = bonuses
    .filter((b) => bonusStatusKey(b) === 'APPROVED')
    .reduce((s, b) => s + Number(b.amount || 0), 0);
  const pendingCount = bonuses.filter((b) => bonusStatusKey(b) === 'PENDING').length;
  const byType     = bonuses.reduce((acc, b) => {
    const key = (b.bonus_type || b.bonusType || 'other').toLowerCase();
    acc[key] = (acc[key] || 0) + Number(b.amount || 0);
    return acc;
  }, {});

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="essb-container">
      {/* Page header */}
      <div className="essb-page-header">
        <h2 className="essb-title">💰 My Bonuses</h2>
        
      </div>

      {/* Loading */}
      {loading && (
        <div className="essb-loading" aria-live="polite">
          <div className="essb-spinner" aria-hidden="true" />
          <span>Loading your bonuses…</span>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="essb-error" role="alert">⚠️ {error}</div>
      )}

      {/* Content */}
      {!loading && !error && (
        <>
          {/* Summary cards */}
          <div className="essb-summary-row">
            <div className="essb-summary-card essb-summary-card--total">
              
              <div className="essb-summary-body">
                <span className="essb-summary-label">Approved total</span>
                <span className="essb-summary-value">{fmtETB(total)}</span>
              </div>
            </div>
            {pendingCount > 0 && (
              <div className="essb-summary-card essb-summary-card--pending">
                <div className="essb-summary-icon" style={{ color: '#a16207' }}>⏳</div>
                <div className="essb-summary-body">
                  <span className="essb-summary-label">Pending approval</span>
                  <span className="essb-summary-value" style={{ color: '#a16207' }}>{pendingCount}</span>
                </div>
              </div>
            )}
            <div className="essb-summary-card essb-summary-card--count">
              <div className="essb-summary-icon"><FaGift /></div>
              <div className="essb-summary-body">
                <span className="essb-summary-label">Total Bonuses</span>
                <span className="essb-summary-value">{bonuses.length}</span>
              </div>
            </div>
            {Object.entries(byType).map(([type, amount]) => {
              const ts = getTypeStyle(type);
              return (
                <div
                  key={type}
                  className="essb-summary-card essb-summary-card--type"
                  style={{ borderTopColor: ts.color }}
                >
                  <div className="essb-summary-icon" style={{ color: ts.color }}><FaStar /></div>
                  <div className="essb-summary-body">
                    <span className="essb-summary-label">{ts.label}</span>
                    <span className="essb-summary-value" style={{ color: ts.color }}>
                      {fmtETB(amount)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Empty state */}
          {bonuses.length === 0 ? (
            <div className="essb-empty">
              <span className="essb-empty-icon">🎁</span>
              <p>No bonuses yet. Keep up the great work!</p>
            </div>
          ) : (
            /* Bonuses table */
            <div className="essb-table-wrapper">
              <table className="essb-table" aria-label="My bonuses">
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Type</th>
                    <th>Amount</th>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Requested by</th>
                  </tr>
                </thead>
                <tbody>
                  {bonuses.map((b) => {
                    const ts  = getTypeStyle(b.bonus_type || b.bonusType);
                    const ss  = getStatusStyle(bonusStatusKey(b));
                    const amt = Number(b.amount || 0);
                    return (
                      <tr key={b.id} className="essb-row">
                        <td>
                          <span
                            className="essb-type-badge"
                            style={{ background: ss.bg, color: ss.color }}
                          >
                            {ss.label}
                          </span>
                        </td>
                        <td>
                          <span
                            className="essb-type-badge"
                            style={{ background: ts.bg, color: ts.color }}
                          >
                            {ts.label}
                          </span>
                        </td>
                        <td className="essb-amount">{fmtETB(amt)}</td>
                        <td className="essb-date">
                          <FaCalendarAlt className="essb-date-icon" aria-hidden="true" />
                          {fmtDate(b.bonus_date || b.bonusDate)}
                        </td>
                        <td className="essb-desc">
                          {b.description
                            ? <><FaFileAlt className="essb-desc-icon" aria-hidden="true" /> {b.description}</>
                            : <span className="essb-na">—</span>}
                        </td>
                        <td className="essb-by">{b.addedByUsername || b.added_by_username || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ESSBonuses;
