import React, { useState, useEffect, useCallback } from 'react';
import { FaCheck, FaTimes, FaCalendarAlt, FaClipboardList, FaFileInvoiceDollar, FaExclamationTriangle, FaTrashAlt } from 'react-icons/fa';
import {
  getAdminPayrollPending,
  getAdminPayrollReview,
  approveAdminPayroll,
  approveAdminPayrollEmployees,
  rejectAdminPayroll,
  rejectAdminPayrollEmployees,
} from '../../api/client';
import { formatEtb } from '../../utils/currency';
import { getSalaryPolicyLabel } from '../../utils/salaryPolicy';
import {
  formatYearMonthEthiopic,
  formatMessageYearMonths,
  payrollApiParams,
  ethiopianFromPayrollYearMonth,
} from '../../utils/payrollPeriod';
import GcMonthPicker from '../../components/GcMonthPicker';
import './PayrollApprovalView.css';

const PayrollApprovalView = () => {
  const initialPayrollDate = new Date();
  const [gcYear, setGcYear] = useState(initialPayrollDate.getFullYear());
  const [gcMonth, setGcMonth] = useState(initialPayrollDate.getMonth() + 1);
  const [pending, setPending] = useState([]);
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [showRejectAllModal, setShowRejectAllModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [selectedRejectChip, setSelectedRejectChip] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);

  const REJECT_REASONS = [
    'Incorrect salary calculations — please review and recalculate',
    'Attendance data mismatch — please verify approved attendance',
    'Missing employee data — some employees not included',
    'Deductions or bonuses need correction',
    'Policy rates not updated — please submit new payroll rules first',
    'Other',
  ];

  const loadPending = useCallback(async () => {
    try {
      const data = await getAdminPayrollPending();
      setPending(data || []);
    } catch {
      setPending([]);
    }
  }, []);

  const gregorian = payrollApiParams(gcYear, gcMonth);
  const { month, year, yearMonth: monthYearKey, label: periodLabel } = gregorian;

  const loadReview = useCallback(async () => {
    if (!month || !year) return;
    setLoading(true);
    setReview(null);
    try {
      const data = await getAdminPayrollReview(month, year);
      setReview(data);
    } catch (e) {
      setMsg({ type: 'error', text: formatMessageYearMonths(e.message) || 'Failed to load payroll review' });
      setReview(null);
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  useEffect(() => {
    loadReview();
  }, [loadReview]);

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const pickPeriod = (ym) => {
    const eth = ethiopianFromPayrollYearMonth(ym);
    if (eth) {
      setEthYear(eth.year);
      setEthMonth(eth.month);
    }
  };

  const fmtPeriod = (ym) => formatYearMonthEthiopic(ym);

  const handleApproveSelected = async () => {
    if (!review?.canApprove || !selectedEmployeeIds.length) return;
    if (
      !window.confirm(
        `Approve ${selectedEmployeeIds.length} selected employee(s) for ${fmtPeriod(review.yearMonth)}?\n\nOnly the selected staff will be finalized and notified.`
      )
    ) {
      return;
    }
    setActionLoading(true);
    try {
      const [y, m] = review.yearMonth.split('-');
      const result = await approveAdminPayrollEmployees(m, y, selectedEmployeeIds);
      showMsg(
        'success',
        `Approved ${result.approvedCount} employee(s) in ${fmtPeriod(result.yearMonth)}.${
          result.remainingDraftCount > 0
            ? ` ${result.remainingDraftCount} still waiting for approval.`
            : ''
        }`
      );
      setSelectedEmployeeIds([]);
      await loadPending();
      await loadReview();
    } catch (e) {
      showMsg('error', formatMessageYearMonths(e.message) || 'Failed to approve selected employees');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveAll = async () => {
    if (!review?.canApprove) return;
    if (
      !window.confirm(
        `Approve ALL ${review.lines.length} employee(s) for ${fmtPeriod(review.yearMonth)}?\n\nEveryone listed will be finalized and notified.`
      )
    ) {
      return;
    }
    setActionLoading(true);
    try {
      const [y, m] = review.yearMonth.split('-');
      const result = await approveAdminPayroll(m, y);
      showMsg(
        'success',
        `Approved payroll for ${result.approvedCount} employee(s) in ${fmtPeriod(result.yearMonth)}.`
      );
      setSelectedEmployeeIds([]);
      await loadPending();
      await loadReview();
    } catch (e) {
      showMsg('error', formatMessageYearMonths(e.message) || 'Failed to approve payroll');
    } finally {
      setActionLoading(false);
    }
  };

  const toggleEmployee = (empId) => {
    setSelectedEmployeeIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const selectAll = () => {
    if (!review?.lines) return;
    if (selectedEmployeeIds.length === review.lines.length) {
      setSelectedEmployeeIds([]);
    } else {
      setSelectedEmployeeIds(review.lines.map((l) => l.employeeId));
    }
  };

  const handleReject = async () => {
    if (!review?.canApprove || !rejectionReason.trim() || !selectedEmployeeIds.length) return;
    setRejectSubmitting(true);
    try {
      const [y, m] = review.yearMonth.split('-');
      const result = await rejectAdminPayrollEmployees(m, y, selectedEmployeeIds, rejectionReason.trim());
      showMsg('success', `Rejected ${result.rejectedCount} employee(s) in ${fmtPeriod(result.yearMonth)}.`);
      setShowRejectModal(false);
      setRejectionReason('');
      setSelectedRejectChip('');
      setSelectedEmployeeIds([]);
      await loadPending();
      await loadReview();
    } catch (e) {
      showMsg('error', e.message || 'Failed to reject selected employees');
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handleRejectAll = async () => {
    if (!review?.canApprove || !rejectionReason.trim()) return;
    setRejectSubmitting(true);
    try {
      const [y, m] = review.yearMonth.split('-');
      const result = await rejectAdminPayroll(m, y, rejectionReason.trim());
      showMsg('success', `Rejected entire payroll for ${fmtPeriod(result.yearMonth)}.`);
      setShowRejectAllModal(false);
      setRejectionReason('');
      setSelectedRejectChip('');
      setSelectedEmployeeIds([]);
      await loadPending();
      await loadReview();
    } catch (e) {
      showMsg('error', e.message || 'Failed to reject payroll');
    } finally {
      setRejectSubmitting(false);
    }
  };

  return (
    <div className="pav-container">
      <div className="pav-header">
        <div>
          <h2>Payroll Approval</h2>
          <p className="pav-subtitle">
            Review salaries calculated by the Payroll Officer. You approve — you do not calculate payroll here.
          </p>
        </div>
      </div>

      {msg && (
        <div className={`pav-toast pav-toast--${msg.type}`} role="alert">
          {msg.text}
        </div>
      )}

      {pending.length > 0 && (
        <div className="pav-pending-strip">
          <p className="pav-pending-title">
            <FaClipboardList /> Awaiting your approval
          </p>
          <div className="pav-pending-chips">
            {pending.map((row) => (
              <button
                key={row.yearMonth}
                type="button"
                className={`pav-pending-chip${row.yearMonth === monthYearKey ? ' active' : ''}`}
                onClick={() => pickPeriod(row.yearMonth)}
              >
                {fmtPeriod(row.yearMonth)} · {row.draftCount} staff · {formatEtb(row.draftNetTotal)} net
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="pav-toolbar">
        <div className="pav-period">
          <label>Payroll period</label>
          <GcMonthPicker
            year={gcYear}
            month={gcMonth}
            onChange={({ year: y, month: m }) => {
              if (y !== '' && y != null) setGcYear(y);
              if (m !== '' && m != null) setGcMonth(m);
              setSelectedEmployeeIds([]);
            }}
          />
        </div>
        <button type="button" className="pav-btn" disabled={loading || !month} onClick={loadReview}>
          <FaCalendarAlt /> Refresh
        </button>
      </div>

      {review?.rejectionReason && (
        <div className="pav-rejection-banner" role="alert">
          <FaExclamationTriangle />
          <div className="pav-rejection-banner-text">
            <strong>Previously Rejected</strong>
            <p>Reason: {review.rejectionReason}</p>
          </div>
        </div>
      )}

      {loading ? (
        <p className="pav-loading">Loading calculated salaries…</p>
      ) : !review?.lines?.length ? (
        <div className="pav-empty">
          <FaFileInvoiceDollar />
          <p>No calculated salaries waiting for approval in {periodLabel}.</p>
        </div>
      ) : (
        <>
          <div className="pav-review-table-wrap">
            <table className="pav-review-table">
              <thead>
                <tr>
                  <th style={{ width: 40 }}>
                    <input
                      type="checkbox"
                      checked={review.lines.length > 0 && selectedEmployeeIds.length === review.lines.length}
                      onChange={selectAll}
                    />
                  </th>
                  <th>Employee</th>
                  <th>Policy</th>
                  <th>Base</th>
                  <th>Gross</th>
                  <th>Bonus</th>
                  <th>Deductions</th>
                  <th>Net (ETB)</th>
                </tr>
              </thead>
              <tbody>
                {review.lines.map((line) => (
                  <tr key={line.employeeId} className={selectedEmployeeIds.includes(line.employeeId) ? 'pav-row-selected' : ''}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedEmployeeIds.includes(line.employeeId)}
                        onChange={() => toggleEmployee(line.employeeId)}
                      />
                    </td>
                    <td>
                      <strong>{line.employeeName}</strong>
                      <small>ID {line.employeeId}</small>
                    </td>
                    <td>{getSalaryPolicyLabel(line.salaryPolicy)}</td>
                    <td>{formatEtb(line.baseSalary)}</td>
                    <td>{formatEtb(line.gross)}</td>
                    <td>{formatEtb(line.bonus)}</td>
                    <td>{formatEtb(line.deductions)}</td>
                    <td className="pav-net">{formatEtb(line.netSalary)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td />
                  <td colSpan={2}>
                    <strong>Total ({review.lines.length} employees)</strong>
                  </td>
                  <td>{formatEtb(review.totals?.gross)}</td>
                  <td>{formatEtb(review.totals?.bonus)}</td>
                  <td>{formatEtb(review.totals?.deductions)}</td>
                  <td className="pav-net">{formatEtb(review.totals?.netSalary)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {review.canApprove ? (
            <div className="pav-actions">
              <button
                type="button"
                className="pav-btn pav-btn--approve"
                disabled={actionLoading || !selectedEmployeeIds.length}
                onClick={handleApproveSelected}
                title={!selectedEmployeeIds.length ? 'Select employee(s) in the table first' : undefined}
              >
                <FaCheck /> Approve selected ({selectedEmployeeIds.length})
              </button>
              <button
                type="button"
                className="pav-btn pav-btn--approve-all"
                disabled={actionLoading}
                onClick={handleApproveAll}
              >
                <FaCheck /> Approve all ({review.lines.length})
              </button>
              <button
                type="button"
                className="pav-btn pav-btn--reject"
                disabled={actionLoading || !selectedEmployeeIds.length}
                onClick={() => setShowRejectModal(true)}
              >
                <FaTimes /> Reject selected ({selectedEmployeeIds.length})
              </button>
              <button
                type="button"
                className="pav-btn pav-btn--reject-all"
                disabled={actionLoading}
                onClick={() => setShowRejectAllModal(true)}
                title="Reject the entire payroll for this month"
              >
                <FaTrashAlt /> Reject All
              </button>
            </div>
          ) : (
            <p className="pav-hint">This period has no salaries waiting for approval.</p>
          )}

          {showRejectModal && (
            <div className="pav-modal-overlay" onClick={() => setShowRejectModal(false)}>
              <div className="pav-modal" onClick={(e) => e.stopPropagation()}>
                <h3>Reject Selected Employees</h3>
                <p>Rejecting <strong>{selectedEmployeeIds.length} employee(s)</strong> in {fmtPeriod(review.yearMonth)}. These will be sent back for recalculation.</p>
                <div className="pav-reject-reasons">
                  {REJECT_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className={`pav-reason-chip${selectedRejectChip === reason ? ' active' : ''}`}
                      onClick={() => {
                        if (selectedRejectChip === reason) {
                          setSelectedRejectChip('');
                          setRejectionReason('');
                        } else {
                          setSelectedRejectChip(reason);
                          setRejectionReason(reason === 'Other' ? '' : reason);
                        }
                      }}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
                {selectedRejectChip === 'Other' && (
                  <textarea
                    className="pav-textarea"
                    rows={3}
                    placeholder="Enter custom rejection reason…"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                  />
                )}
                {selectedRejectChip === 'Other' && !rejectionReason.trim() && (
                  <p className="pav-field-hint">Please enter a custom rejection reason.</p>
                )}
                {selectedRejectChip && selectedRejectChip !== 'Other' && (
                  <textarea
                    className="pav-textarea pav-textarea--readonly"
                    rows={2}
                    value={rejectionReason}
                    readOnly
                  />
                )}
                {!selectedRejectChip && (
                  <p className="pav-field-hint">Please select or enter a rejection reason.</p>
                )}
                <div className="pav-modal-actions">
                  <button
                    type="button"
                    className="pav-btn"
                    disabled={rejectSubmitting}
                    onClick={() => { setShowRejectModal(false); setSelectedRejectChip(''); setRejectionReason(''); setSelectedEmployeeIds([]); }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="pav-btn pav-btn--reject"
                    disabled={rejectSubmitting || !rejectionReason.trim()}
                    onClick={() => {
                      setShowRejectModal(false);
                      setSelectedRejectChip('');
                      handleReject();
                    }}
                  >
                    {rejectSubmitting ? 'Rejecting…' : 'Confirm Rejection'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {showRejectAllModal && (
            <div className="pav-modal-overlay" onClick={() => setShowRejectAllModal(false)}>
              <div className="pav-modal" onClick={(e) => e.stopPropagation()}>
                <h3>Reject Entire Payroll</h3>
                <p>You are about to reject <strong>all {review.lines.length} employee(s)</strong> in {fmtPeriod(review.yearMonth)}. The Payroll Officer will need to correct and re-submit.</p>
                <div className="pav-reject-reasons">
                  {REJECT_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className={`pav-reason-chip${selectedRejectChip === reason ? ' active' : ''}`}
                      onClick={() => {
                        if (selectedRejectChip === reason) {
                          setSelectedRejectChip('');
                          setRejectionReason('');
                        } else {
                          setSelectedRejectChip(reason);
                          setRejectionReason(reason === 'Other' ? '' : reason);
                        }
                      }}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
                {selectedRejectChip === 'Other' && (
                  <textarea
                    className="pav-textarea"
                    rows={3}
                    placeholder="Enter custom rejection reason…"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                  />
                )}
                {selectedRejectChip === 'Other' && !rejectionReason.trim() && (
                  <p className="pav-field-hint">Please enter a custom rejection reason.</p>
                )}
                {selectedRejectChip && selectedRejectChip !== 'Other' && (
                  <textarea
                    className="pav-textarea pav-textarea--readonly"
                    rows={2}
                    value={rejectionReason}
                    readOnly
                  />
                )}
                {!selectedRejectChip && (
                  <p className="pav-field-hint">Please select or enter a rejection reason.</p>
                )}
                <div className="pav-modal-actions">
                  <button
                    type="button"
                    className="pav-btn"
                    disabled={rejectSubmitting}
                    onClick={() => { setShowRejectAllModal(false); setSelectedRejectChip(''); setRejectionReason(''); }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="pav-btn pav-btn--reject"
                    disabled={rejectSubmitting || !rejectionReason.trim()}
                    onClick={() => {
                      setShowRejectAllModal(false);
                      setSelectedRejectChip('');
                      handleRejectAll();
                    }}
                  >
                    {rejectSubmitting ? 'Rejecting…' : 'Reject All'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default PayrollApprovalView;
