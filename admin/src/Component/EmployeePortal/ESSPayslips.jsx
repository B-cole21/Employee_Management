import React, { useEffect, useState } from 'react';
import { FaExclamationCircle } from 'react-icons/fa';
import { getSelfPayslips, submitPayslipAppeal, getSelfPayslipAppeals } from '../../api/client';
import PayslipBreakdown from '../shared/PayslipBreakdown';
import { getSalaryPolicyLabel } from '../../utils/salaryPolicy';
import { formatYearMonthEthiopic } from '../../utils/payrollPeriod';
import './ESSPayslips.css';

const fmtETB = (value) => {
  const num = Number(value) || 0;
  return `ETB ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const fmtYearMonth = formatYearMonthEthiopic;

const APPEAL_STATUS_LABEL = {
  OPEN: 'Submitted',
  IN_PROGRESS: 'Under review',
  PENDING_HR_APPROVAL: 'Awaiting HR approval',
  RESOLVED: 'Resolved',
  DISMISSED: 'Closed',
};

const OPEN_APPEAL_STATUSES = new Set(['OPEN', 'IN_PROGRESS', 'PENDING_HR_APPROVAL']);

function samePayrollDetail(a, payrollDetailId) {
  return Number(a.payrollDetailId) === Number(payrollDetailId);
}

function normalizeAppealStatus(status) {
  return String(status || '').toUpperCase();
}

function normalizeAppeals(list) {
  return (Array.isArray(list) ? list : []).map((a) => ({
    ...a,
    status: normalizeAppealStatus(a.status),
  }));
}

function pickDisplayAppeal(appeals, payrollDetailId) {
  if (!payrollDetailId) return null;
  const forDetail = appeals.filter((a) => samePayrollDetail(a, payrollDetailId));
  if (!forDetail.length) return null;
  const open = forDetail.find((a) => OPEN_APPEAL_STATUSES.has(a.status));
  if (open) return open;
  return forDetail.reduce((latest, a) =>
    !latest || new Date(a.createdAt) > new Date(latest.createdAt) ? a : latest
  );
}

function findOpenAppeal(appeals, payrollDetailId) {
  if (!payrollDetailId) return null;
  const detailId = Number(payrollDetailId);
  return (
    appeals.find(
      (a) =>
        Number(a.payrollDetailId) === detailId && OPEN_APPEAL_STATUSES.has(a.status)
    ) || null
  );
}

const ESSPayslips = () => {
  const [payslips, setPayslips] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAppealForm, setShowAppealForm] = useState(false);
  const [appealReason, setAppealReason] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealMsg, setAppealMsg] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [payslipList, appealList] = await Promise.all([
        getSelfPayslips(),
        getSelfPayslipAppeals().catch(() => []),
      ]);
      const list = Array.isArray(payslipList) ? payslipList : [];
      setPayslips(list);
      setAppeals(normalizeAppeals(appealList));
      if (list.length > 0) setSelected((prev) => prev || list[0]);
    } catch (err) {
      setError(err.message || 'Failed to load payslips.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedAppeal = selected?.payrollDetailId
    ? pickDisplayAppeal(appeals, selected.payrollDetailId)
    : null;

  const openAppealOnSelected = selected?.payrollDetailId
    ? findOpenAppeal(appeals, selected.payrollDetailId)
    : null;

  const isFinalized =
    selected?.detailStatus === 'finalized' ||
    selected?.payrollStatus === 'finalized' ||
    selected?.status === 'finalized';

  const canAppeal =
    isFinalized && Boolean(selected?.payrollDetailId) && !openAppealOnSelected;

  const hadResolvedAppeal =
    Boolean(selectedAppeal) && !OPEN_APPEAL_STATUSES.has(selectedAppeal.status);

  const handleSubmitAppeal = async (e) => {
    e.preventDefault();
    const reason = appealReason.trim();
    if (reason.length < 10) {
      setAppealMsg('Please describe the issue in at least 10 characters.');
      return;
    }
    setAppealSubmitting(true);
    setAppealMsg('');
    try {
      await submitPayslipAppeal({
        payrollDetailId: selected.payrollDetailId,
        reason,
      });
      setAppealReason('');
      setShowAppealForm(false);
      setAppealMsg('Your report was sent to Payroll. They will review and fix your payslip.');
      await loadData();
    } catch (err) {
      setAppealMsg(err.message || 'Failed to submit report');
    } finally {
      setAppealSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="esp-loading">
        <div className="esp-spinner" aria-label="Loading payslips" />
        <p>Loading your payslips…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="esp-error" role="alert">
        <span className="esp-error-icon">⚠️</span>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="esp-container">
      <aside className="esp-month-list" aria-label="Payslip months">
        <h3 className="esp-panel-title">My Payslips</h3>
        {payslips.length === 0 ? (
          <p className="esp-empty-list">No payslip records available</p>
        ) : (
          <ul className="esp-month-items">
            {payslips.map((ps) => {
              const appeal = pickDisplayAppeal(appeals, ps.payrollDetailId);
              return (
                <li key={ps.yearMonth}>
                  <button
                    type="button"
                    className={`esp-month-btn${selected?.yearMonth === ps.yearMonth ? ' active' : ''}`}
                    onClick={async () => {
                      setShowAppealForm(false);
                      setAppealMsg('');
                      try {
                        const payslipList = await getSelfPayslips();
                        const list = Array.isArray(payslipList) ? payslipList : [];
                        setPayslips(list);
                        const updated = list.find((p) => p.yearMonth === ps.yearMonth);
                        setSelected(updated || ps);
                      } catch {
                        setSelected(ps);
                      }
                    }}
                    aria-pressed={selected?.yearMonth === ps.yearMonth}
                  >
                    <span className="esp-month-label">
                      {fmtYearMonth(ps.yearMonth)}
                      {isFinalizedStatus(ps) ? (
                        <span className="esp-complete-badge" title="Payroll complete">Complete</span>
                      ) : (
                        <span className="esp-draft-badge" title="Payroll still processing">Pending</span>
                      )}
                      {appeal && (
                        <span className={`esp-appeal-badge esp-appeal-badge--${appeal.status.toLowerCase()}`}>
                          {APPEAL_STATUS_LABEL[appeal.status] || appeal.status}
                        </span>
                      )}
                    </span>
                    <span className="esp-month-net">{fmtETB(ps.netSalary)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <main className="esp-detail-panel" aria-label="Payslip detail">
        {!selected ? (
          <div className="esp-no-selection">
            <span className="esp-no-selection-icon">📄</span>
            <p>Select a month to view your payslip.</p>
          </div>
        ) : (
          <div className="esp-payslip" id="esp-printable">
            <div className="esp-payslip-header">
              <div>
                <h2 className="esp-payslip-title">Payslip</h2>
                <p className="esp-payslip-period">{fmtYearMonth(selected.yearMonth)}</p>
                {selected.salaryPolicy && (
                  <p className="esp-payslip-meta">{getSalaryPolicyLabel(selected.salaryPolicy)}</p>
                )}
              </div>
              <button
                type="button"
                className="esp-print-btn"
                onClick={() => window.print()}
                aria-label="Print or save as PDF"
              >
                🖨️ Print / Save as PDF
              </button>
            </div>

            <PayslipBreakdown payslip={selected} variant="employee" />

            {selectedAppeal && (
              <div className={`esp-appeal-status esp-appeal-status--${selectedAppeal.status.toLowerCase()}`}>
                <strong>
                  {openAppealOnSelected ? 'Your report:' : 'Previous report:'}
                </strong>{' '}
                {APPEAL_STATUS_LABEL[selectedAppeal.status] || selectedAppeal.status}
                {selectedAppeal.payrollResponse && (
                  <p className="esp-appeal-response">
                    <strong>Payroll response:</strong> {selectedAppeal.payrollResponse}
                  </p>
                )}
                {hadResolvedAppeal && canAppeal && (
                  <p className="esp-appeal-response">
                    If the updated payslip is still wrong, you can submit a new report below.
                  </p>
                )}
              </div>
            )}

            {canAppeal && !showAppealForm && (
              <button
                type="button"
                className="esp-appeal-btn"
                onClick={() => setShowAppealForm(true)}
              >
                <FaExclamationCircle aria-hidden />{' '}
                {hadResolvedAppeal
                  ? 'Report another issue with this payslip'
                  : 'Report an issue with this payslip'}
              </button>
            )}

            {showAppealForm && (
              <form className="esp-appeal-form" onSubmit={handleSubmitAppeal}>
                <h3>Report payslip issue</h3>
                <p>Describe what is wrong (wrong amount, missing bonus, attendance days, etc.). Payroll will be notified.</p>
                <textarea
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  rows={4}
                  required
                  minLength={10}
                  placeholder="Explain the problem with this payslip…"
                />
                <div className="esp-appeal-form-actions">
                  <button type="button" className="esp-appeal-cancel" onClick={() => setShowAppealForm(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="esp-appeal-submit" disabled={appealSubmitting}>
                    {appealSubmitting ? 'Sending…' : 'Submit report'}
                  </button>
                </div>
              </form>
            )}

            {appealMsg && <p className="esp-appeal-msg" role="status">{appealMsg}</p>}

            {isFinalized && canAppeal && !showAppealForm && !hadResolvedAppeal && (
              <p className="esp-payslip-footer-note">Your payroll for this month is complete.</p>
            )}
            {!isFinalized && (
              <p className="esp-payslip-footer-note esp-payslip-footer-note--pending">
                Payroll is still being processed for this month.
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

function isFinalizedStatus(ps) {
  return ps.detailStatus === 'finalized' || ps.payrollStatus === 'finalized' || ps.status === 'finalized';
}

export default ESSPayslips;
