import React, { useCallback, useEffect, useState } from 'react';
import { FaCheck, FaCog, FaExchangeAlt, FaTimes } from 'react-icons/fa';
import {
  approveAdminPayrollRules,
  getAdminPayrollRulesReview,
  rejectAdminPayrollRules,
} from '../../api/client';
import { formatEthDateTime } from '../../utils/dateUtils';
import './PayrollRulesApprovalView.css';

const FIELD_ROWS = [
  { key: 'workingDays', label: 'Working days / month', format: (v) => v },
  { key: 'hoursPerDay', label: 'Hours per day', format: (v) => v },
  { key: 'pensionEmployeeRate', label: 'Employee pension rate', format: (v) => `${(Number(v) * 100).toFixed(1)}%` },
  { key: 'pensionEmployerRate', label: 'Employer pension rate', format: (v) => `${(Number(v) * 100).toFixed(1)}%` },
  { key: 'latePenaltyRate', label: 'Late penalty rate', format: (v) => `${(Number(v) * 100).toFixed(1)}%` },
  { key: 'halfDayPenaltyRate', label: 'Half-day / early penalty rate', format: (v) => `${(Number(v) * 100).toFixed(1)}%` },
];

const bracketsEqual = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);

const PayrollRulesApprovalView = () => {
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [msg, setMsg] = useState(null);

  const loadReview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAdminPayrollRulesReview();
      setReview(data);
    } catch (e) {
      setReview(null);
      setMsg({ type: 'error', text: e.message || 'Failed to load payroll rules review' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReview();
  }, [loadReview]);

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const handleApprove = async () => {
    if (!review?.canApprove) return;
    if (
      !window.confirm(
        'Approve these payroll business rules?\n\nNew salary calculations will use the updated rates immediately.'
      )
    ) {
      return;
    }
    setShowRejectForm(false);
    setRejectionReason('');
    setActionLoading(true);
    try {
      await approveAdminPayrollRules();
      showMsg('success', 'Payroll rules approved. Payroll Officer has been notified.');
      await loadReview();
    } catch (e) {
      showMsg('error', e.message || 'Failed to approve payroll rules');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSubmit = async () => {
    if (!review?.canApprove) return;
    const reason = rejectionReason.trim();
    if (!reason) return;
    setActionLoading(true);
    try {
      await rejectAdminPayrollRules(reason);
      showMsg('success', 'Payroll rules rejected. Payroll Officer has been notified.');
      setShowRejectForm(false);
      setRejectionReason('');
      await loadReview();
    } catch (e) {
      showMsg('error', e.message || 'Failed to reject payroll rules');
    } finally {
      setActionLoading(false);
    }
  };

  const active = review?.active;
  const pending = review?.pending;
  const bracketsChanged = active && pending && !bracketsEqual(active.taxBrackets, pending.taxBrackets);

  return (
    <div className="prav-container">
      <div className="prav-header">
        <div>
          <h2><FaCog /> Payroll Rules Approval</h2>
          <p className="prav-subtitle">
            Review business rules submitted by the Payroll Officer. Approve or reject with a reason — you do not edit rules here.
          </p>
        </div>
      </div>

      {msg && (
        <div className={`prav-toast prav-toast--${msg.type}`} role="alert">
          {msg.text}
        </div>
      )}

      {loading ? (
        <p className="prav-loading">Loading proposed payroll rules…</p>
      ) : !review?.canApprove ? (
        <div className="prav-empty">
          <FaExchangeAlt />
          <p>No payroll rule changes are waiting for your approval.</p>
          {active && (
            <div className="prav-active-note">
              <strong>Current approved rules</strong>
              <span>{active.workingDays} working days · Pension {(active.pensionEmployeeRate * 100).toFixed(0)}% / {(active.pensionEmployerRate * 100).toFixed(0)}%</span>
            </div>
          )}
        </div>
      ) : (
        <>
          {review.submittedAt && (
            <div className="prav-meta">
              Submitted {formatEthDateTime(review.submittedAt)}
            </div>
          )}

          <div className="prav-compare-wrap">
            <table className="prav-compare-table">
              <thead>
                <tr>
                  <th>Setting</th>
                  <th>Currently approved</th>
                  <th>Proposed</th>
                </tr>
              </thead>
              <tbody>
                {FIELD_ROWS.map(({ key, label, format }) => {
                  const changed = String(active[key]) !== String(pending[key]);
                  return (
                    <tr key={key} className={changed ? 'prav-changed' : ''}>
                      <td>{label}</td>
                      <td>{format(active[key])}</td>
                      <td>{format(pending[key])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="prav-brackets">
            <h3>Income tax brackets {bracketsChanged ? '(changed)' : '(unchanged)'}</h3>
            <div className="prav-brackets-grid">
              <div>
                <h4>Approved</h4>
                <table className="prav-bracket-table">
                  <thead>
                    <tr><th>From</th><th>Rate</th><th>Base</th></tr>
                  </thead>
                  <tbody>
                    {(active.taxBrackets || []).map((row, i) => (
                      <tr key={i}>
                        <td>{row.from}</td>
                        <td>{row.rate}</td>
                        <td>{row.base}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h4>Proposed</h4>
                <table className="prav-bracket-table">
                  <thead>
                    <tr><th>From</th><th>Rate</th><th>Base</th></tr>
                  </thead>
                  <tbody>
                    {(pending.taxBrackets || []).map((row, i) => (
                      <tr key={i}>
                        <td>{row.from}</td>
                        <td>{row.rate}</td>
                        <td>{row.base}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="prav-actions">
            <button
              type="button"
              className="prav-btn prav-btn--approve"
              disabled={actionLoading}
              onClick={handleApprove}
            >
              <FaCheck /> Approve payroll rules
            </button>
            {!showRejectForm && (
              <button
                type="button"
                className="prav-btn prav-btn--reject"
                disabled={actionLoading}
                onClick={() => setShowRejectForm(true)}
              >
                <FaTimes /> Reject
              </button>
            )}
          </div>

          {showRejectForm && (
            <div className="prav-reject-form">
              <label htmlFor="prav-rejection-reason">Rejection reason *</label>
              <textarea
                id="prav-rejection-reason"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Explain why these rules cannot be approved (Payroll Officer will see this)…"
                rows={4}
                disabled={actionLoading}
              />
              <div className="prav-reject-actions">
                <button
                  type="button"
                  className="prav-btn prav-btn--cancel"
                  disabled={actionLoading}
                  onClick={() => {
                    setShowRejectForm(false);
                    setRejectionReason('');
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="prav-btn prav-btn--reject-submit"
                  disabled={!rejectionReason.trim() || actionLoading}
                  onClick={handleRejectSubmit}
                >
                  {actionLoading ? 'Rejecting…' : 'Confirm rejection'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PayrollRulesApprovalView;
