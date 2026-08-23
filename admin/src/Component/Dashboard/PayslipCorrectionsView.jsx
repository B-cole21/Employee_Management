import React, { useCallback, useEffect, useState } from 'react';
import { FaCheck, FaTimes, FaExclamationCircle } from 'react-icons/fa';
import {
  getHrPendingCorrections,
  getHrCorrectionDetail,
  approvePayslipCorrection,
  rejectPayslipCorrection,
} from '../../api/client';
import PayslipBreakdown from '../shared/PayslipBreakdown';
import { formatYearMonthEthiopic } from '../../utils/payrollPeriod';
import { formatEthDateTime } from '../../utils/dateUtils';
import './PayrollAppealsView.css'; // reuse same styles

const fmtMonth = formatYearMonthEthiopic;

const fmtNum = (v) =>
  v == null ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Map camelCase payslip keys → snake_case correction keys
const FIELD_MAP = [
  { key: 'baseSalary',           api: 'base_salary',            label: 'Base Salary' },
  { key: 'paidDays',             api: 'paid_days',              label: 'Paid Days' },
  { key: 'presentDays',          api: 'present_days',           label: 'Present Days' },
  { key: 'lateDays',             api: 'late_days',              label: 'Late Days' },
  { key: 'halfDays',             api: 'half_days',              label: 'Half Days' },
  { key: 'leaveApprovedDays',    api: 'leave_approved_days',    label: 'Approved Leave Days' },
  { key: 'absentDays',           api: 'absent_days',            label: 'Absent Days' },
  { key: 'gross',                api: 'gross',                  label: 'Gross Pay' },
  { key: 'bonus',                api: 'bonus',                  label: 'Bonus' },
  { key: 'pensionEmployee',      api: 'pension_employee',       label: 'Pension (Employee)' },
  { key: 'pensionEmployer',      api: 'pension_employer',       label: 'Pension (Employer)' },
  { key: 'taxableIncome',        api: 'taxable_income',         label: 'Taxable Income' },
  { key: 'incomeTax',            api: 'income_tax',             label: 'Income Tax' },
  { key: 'absenceDeduction',     api: 'absence_deduction',      label: 'Absence Deduction' },
  { key: 'latePenalty',          api: 'late_penalty',           label: 'Late Penalty' },
  { key: 'earlyPenalty',         api: 'early_penalty',          label: 'Early Penalty' },
  { key: 'deductions',           api: 'deductions',             label: 'Other Deductions' },
  { key: 'unpaidLeaveDays',      api: 'unpaid_leave_days',      label: 'Unpaid Leave Days' },
  { key: 'unpaidLeaveDeduction', api: 'unpaid_leave_deduction', label: 'Unpaid Leave Deduction' },
  { key: 'netSalary',            api: 'net_salary',             label: 'Net Salary' },
];

const PayslipCorrectionsView = () => {
  const [appeals, setAppeals] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [hrResponse, setHrResponse] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 6000);
  };

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await getHrPendingCorrections();
      setAppeals(Array.isArray(data) ? data : []);
    } catch (e) {
      showMsg('error', e.message || 'Failed to load corrections');
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    setLoadingDetail(true);
    try {
      const data = await getHrCorrectionDetail(id);
      setDetail(data);
      setHrResponse('');
    } catch (e) {
      showMsg('error', e.message || 'Failed to load correction detail');
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { if (selectedId) loadDetail(selectedId); }, [selectedId, loadDetail]);

  const handleApprove = async () => {
    const text = hrResponse.trim();
    if (text.length < 5) {
      showMsg('error', 'Add a message for the employee (at least 5 characters).');
      return;
    }
    setSaving(true);
    try {
      await approvePayslipCorrection(selectedId, { hrResponse: text });
      showMsg('success', 'Correction approved. Payslip updated and employee notified.');
      setSelectedId(null);
      setDetail(null);
      await loadList();
    } catch (err) {
      showMsg('error', err.message || 'Failed to approve correction');
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    const text = hrResponse.trim();
    if (text.length < 5) {
      showMsg('error', 'Explain why the correction is rejected (at least 5 characters).');
      return;
    }
    setSaving(true);
    try {
      await rejectPayslipCorrection(selectedId, { hrResponse: text });
      showMsg('success', 'Correction rejected. Payroll has been notified to revise.');
      setSelectedId(null);
      setDetail(null);
      await loadList();
    } catch (err) {
      showMsg('error', err.message || 'Failed to reject correction');
    } finally {
      setSaving(false);
    }
  };

  const appeal = detail?.appeal;
  const currentPayslip = detail?.currentPayslip;
  const correction = detail?.correction;

  return (
    <div className="papl-container">
      <header className="papl-header">
        <div>
          <h2><FaExclamationCircle aria-hidden /> Payslip Correction Approvals</h2>
          <p className="papl-subtitle">
            Review payslip corrections proposed by Payroll. Approve to apply the change and notify the employee, or reject to send it back.
          </p>
        </div>
      </header>

      {msg && (
        <div className={`papl-msg papl-msg--${msg.type}`} role="status">
          {msg.text}
        </div>
      )}

      <div className="papl-layout">
        <aside className="papl-list-panel">
          <h3>Pending ({appeals.length})</h3>
          {loadingList ? (
            <p className="papl-muted">Loading…</p>
          ) : appeals.length === 0 ? (
            <p className="papl-muted">No corrections pending approval.</p>
          ) : (
            <ul className="papl-list">
              {appeals.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className={`papl-list-item${selectedId === a.id ? ' active' : ''}`}
                    onClick={() => { setSelectedId(a.id); setDetail(null); }}
                  >
                    <span className="papl-list-name">{a.employeeName || `Employee #${a.employeeId}`}</span>
                    <span className="papl-list-period">{fmtMonth(a.yearMonth)}</span>
                    <span className="papl-status papl-status--pending_hr_approval">Awaiting HR</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <main className="papl-detail-panel">
          {!selectedId ? (
            <p className="papl-muted papl-empty">Select a correction to review.</p>
          ) : loadingDetail ? (
            <p className="papl-muted">Loading…</p>
          ) : !detail ? (
            <p className="papl-muted">Could not load this correction.</p>
          ) : (
            <>
              {/* Appeal context */}
              <section className="papl-appeal-card">
                <h3>{appeal.employeeName} — {fmtMonth(appeal.yearMonth)}</h3>
                <p className="papl-reason">
                  <strong>Employee's original report:</strong> {appeal.reason}
                </p>
              </section>

              {/* Diff table — before vs proposed */}
              <section className="papl-preview">
                <h4>Proposed changes</h4>
                <p className="papl-hint">
                  Only changed fields are shown. Approve to apply them to the payslip and notify the employee.
                </p>
                <table className="papl-diff-table">
                  <thead>
                    <tr><th>Field</th><th>Current value</th><th>Proposed value</th></tr>
                  </thead>
                  <tbody>
                    {FIELD_MAP.filter(({ api }) => correction.proposed[api] !== undefined).map(({ key, api, label }) => (
                      <tr key={api} className="papl-diff-changed">
                        <td>{label}</td>
                        <td>{fmtNum(currentPayslip?.[key])}</td>
                        <td className="papl-diff-new">{fmtNum(correction.proposed[api])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="papl-hint papl-hint--muted">
                  Proposed by {correction.proposedByName} on {formatEthDateTime(correction.proposedAt)}
                </p>
              </section>

              {/* Full current payslip for reference */}
              <section className="papl-preview">
                <h4>Full current payslip (for reference)</h4>
                <PayslipBreakdown
                  payslip={currentPayslip}
                  variant="admin"
                  rowClassName="papl-row"
                  sectionClassName="papl-section"
                  sectionTitleClassName="papl-section-title"
                  subtotalClassName="papl-row-subtotal"
                  deductionClassName="papl-deduction"
                  netClassName="papl-net"
                />
              </section>

              {/* Approve / Reject */}
              <section className="papl-resolve">
                <h4>Your decision</h4>
                <p className="papl-hint">
                  This message will be sent to the employee if you approve, or to Payroll if you reject.
                </p>
                <textarea
                  rows={3}
                  value={hrResponse}
                  onChange={(e) => setHrResponse(e.target.value)}
                  placeholder="Add a message…"
                />
                <div className="papl-resolve-actions">
                  <button
                    type="button"
                    className="papl-btn papl-btn--success"
                    disabled={saving}
                    onClick={handleApprove}
                  >
                    <FaCheck aria-hidden /> Approve &amp; update payslip
                  </button>
                  <button
                    type="button"
                    className="papl-btn papl-btn--danger"
                    disabled={saving}
                    onClick={handleReject}
                  >
                    <FaTimes aria-hidden /> Reject — send back to Payroll
                  </button>
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default PayslipCorrectionsView;
