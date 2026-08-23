import React, { useEffect, useRef, useState } from 'react';
import { FaCheckCircle, FaTimesCircle, FaUniversity, FaCalendarAlt } from 'react-icons/fa';
import {
  getHrBankChangeRequests,
  approveBankChangeRequest,
  rejectBankChangeRequest,
} from '../../api/client';
import {
  formatEthDateTime,
  ETHIOPIAN_MONTHS,
  todayEthiopian,
  ethiopianMonthToGregorianYearMonth,
  formatEthiopianMonthLabel,
} from '../../utils/dateUtils';
import './BankAccountRequests.css';

const BankField = ({ label, value }) => (
  <p className="bkr-field">
    <span className="bkr-field-label">{label}</span>
    {value || '—'}
  </p>
);

const ethMonthOptions = () => {
  const today = todayEthiopian();
  if (!today) return [];
  const opts = [];
  for (let i = 0; i < 12; i++) {
    let m = today.month - i;
    let y = today.year;
    while (m < 1) { m += 12; y--; }
    const gregYm = ethiopianMonthToGregorianYearMonth(y, m);
    if (!gregYm) continue;
    opts.push({ value: gregYm, label: formatEthiopianMonthLabel(y, m) });
  }
  return opts;
};

const BankAccountRequests = () => {
  const [requests, setRequests] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [yearMonth, setYearMonth] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState(null);
  const monthRef = useRef(null);

  const load = async (status, ym) => {
    setLoading(true);
    setError('');
    try {
      const list = await getHrBankChangeRequests(status === 'all' ? 'all' : status, ym);
      setRequests(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(e.message || 'Failed to load');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(filter, yearMonth);
  }, [filter, yearMonth]);

  const showSuccess = (text) => {
    setSuccess(text);
    setTimeout(() => setSuccess(''), 4000);
  };

  const handleApprove = async (req) => {
    setBusyId(req.id);
    try {
      await approveBankChangeRequest(req.id);
      showSuccess(`Bank details updated for ${req.employeeName}.`);
      await load(filter, yearMonth);
    } catch (e) {
      setError(e.message || 'Approve failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) return;
    setBusyId(rejectingId);
    try {
      await rejectBankChangeRequest(rejectingId, rejectReason.trim());
      setRejectingId(null);
      setRejectReason('');
      showSuccess('Request rejected.');
      await load(filter);
    } catch (e) {
      setError(e.message || 'Reject failed');
    } finally {
      setBusyId(null);
    }
  };

  const statusKey = (s) => (s || '').toLowerCase();

  return (
    <div className="bkr-page">
      <header className="bkr-header">
        <h2 className="bkr-header-title">
          <FaUniversity aria-hidden />
          Bank account change requests
        </h2>
        <p className="bkr-header-desc">
          Review employee requests to update salary bank details. Approving writes the new
          bank name, account number, and account holder to their profile.
        </p>
      </header>

      <div className="bkr-filters-row">
        <div className="bkr-filters" role="tablist" aria-label="Filter requests">
          {['pending', 'approved', 'rejected', 'all'].map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={filter === s}
              className={`bkr-filter-btn${filter === s ? ' active' : ''}`}
              onClick={() => setFilter(s)}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <div className="bkr-month-wrap">
          <FaCalendarAlt aria-hidden />
          <select
            ref={monthRef}
            className="bkr-month-select"
            value={yearMonth}
            onChange={(e) => setYearMonth(e.target.value)}
            aria-label="Filter by month"
          >
            <option value="">All months</option>
            {ethMonthOptions().map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="bkr-alert bkr-alert-error" role="alert">{error}</div>}
      {success && <div className="bkr-alert bkr-alert-success" role="status">{success}</div>}

      {loading ? (
        <p className="bkr-loading">Loading requests…</p>
      ) : requests.length === 0 ? (
        <p className="bkr-empty">No requests for this filter.</p>
      ) : (
        <div className="bkr-list">
          {requests.map((req) => {
            const sk = statusKey(req.status);
            return (
              <article key={req.id} className={`bkr-card bkr-card--${sk}`}>
                <div className="bkr-card-head">
                  <div>
                    <h3>{req.employeeName || `Employee #${req.employeeId}`}</h3>
                    <p className="bkr-card-sub">
                      Request #{req.id}
                      {req.createdAt ? ` · ${formatEthDateTime(req.createdAt)}` : ''}
                    </p>
                  </div>
                  <span className={`bkr-status bkr-status--${sk}`}>{req.status}</span>
                </div>

                <div className="bkr-card-body">
                  <div className="bkr-compare">
                    <div className="bkr-compare-col">
                      <h4>Current on file</h4>
                      <BankField label="Bank" value={req.currentBankName} />
                      <BankField label="Account number" value={req.currentAccountNumber} />
                      <BankField label="Account holder" value={req.currentAccountHolderName} />
                    </div>
                    <div className="bkr-compare-col bkr-compare-col--new">
                      <h4>Requested</h4>
                      <BankField label="Bank" value={req.requestedBankName} />
                      <BankField label="Account number" value={req.requestedAccountNumber} />
                      <BankField label="Account holder" value={req.requestedAccountHolderName} />
                    </div>
                  </div>

                  {req.note && (
                    <p className="bkr-note">
                      <strong>Employee note:</strong> {req.note}
                    </p>
                  )}
                  {req.rejectionReason && (
                    <p className="bkr-note bkr-note--reject">
                      <strong>Rejection reason:</strong> {req.rejectionReason}
                    </p>
                  )}
                </div>

                {req.status === 'PENDING' && (
                  <div className="bkr-card-actions">
                    <button
                      type="button"
                      className="bkr-btn bkr-btn-approve"
                      disabled={busyId === req.id}
                      onClick={() => handleApprove(req)}
                    >
                      <FaCheckCircle aria-hidden />
                      Approve &amp; update profile
                    </button>
                    <button
                      type="button"
                      className="bkr-btn bkr-btn-reject"
                      disabled={busyId === req.id}
                      onClick={() => {
                        setRejectingId(req.id);
                        setRejectReason('');
                      }}
                    >
                      <FaTimesCircle aria-hidden />
                      Reject
                    </button>
                  </div>
                )}

                {rejectingId === req.id && (
                  <div className="bkr-reject-box">
                    <label htmlFor={`rej-${req.id}`}>Rejection reason (required)</label>
                    <textarea
                      id={`rej-${req.id}`}
                      rows={3}
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Explain why this request cannot be approved"
                    />
                    <div className="bkr-reject-actions">
                      <button
                        type="button"
                        className="bkr-btn bkr-btn-reject"
                        disabled={!rejectReason.trim() || busyId === req.id}
                        onClick={handleReject}
                      >
                        Confirm reject
                      </button>
                      <button
                        type="button"
                        className="bkr-btn bkr-btn-muted"
                        onClick={() => setRejectingId(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BankAccountRequests;
