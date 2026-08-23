import React, { useCallback, useEffect, useState } from 'react';
import { FaCheck, FaTimes, FaPaperPlane, FaExclamationCircle, FaEye } from 'react-icons/fa';
import {
  getPayrollPayslipAppeals,
  getPayrollPayslipAppeal,
  proposePayslipCorrection,
  dismissPayslipAppeal,
} from '../../api/client';
import PayslipBreakdown from '../shared/PayslipBreakdown';
import { formatYearMonthEthiopic } from '../../utils/payrollPeriod';
import { formatEthDateTime } from '../../utils/dateUtils';
import './PayrollAppealsView.css';

const STATUS_LABEL = {
  OPEN: 'New',
  IN_PROGRESS: 'In progress',
  PENDING_HR_APPROVAL: 'Awaiting HR',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
};

const EDIT_FIELDS = [
  { key: 'baseSalary',           api: 'base_salary',            label: 'Base Salary',            type: 'money' },
  { key: 'paidDays',             api: 'paid_days',              label: 'Paid Days',              type: 'days'  },
  { key: 'presentDays',          api: 'present_days',           label: 'Present Days',           type: 'days'  },
  { key: 'lateDays',             api: 'late_days',              label: 'Late Days',              type: 'days'  },
  { key: 'halfDays',             api: 'half_days',              label: 'Half Days',              type: 'days'  },
  { key: 'leaveApprovedDays',    api: 'leave_approved_days',    label: 'Approved Leave Days',    type: 'days'  },
  { key: 'absentDays',           api: 'absent_days',            label: 'Absent Days',            type: 'days'  },
  { key: 'gross',                api: 'gross',                  label: 'Gross Pay',              type: 'money' },
  { key: 'bonus',                api: 'bonus',                  label: 'Bonus',                  type: 'money' },
  { key: 'pensionEmployee',      api: 'pension_employee',       label: 'Pension (Employee)',      type: 'money' },
  { key: 'pensionEmployer',      api: 'pension_employer',       label: 'Pension (Employer)',      type: 'money' },
  { key: 'taxableIncome',        api: 'taxable_income',         label: 'Taxable Income',         type: 'money' },
  { key: 'incomeTax',            api: 'income_tax',             label: 'Income Tax',             type: 'money' },
  { key: 'absenceDeduction',     api: 'absence_deduction',      label: 'Absence Deduction',      type: 'money' },
  { key: 'latePenalty',          api: 'late_penalty',           label: 'Late Penalty',           type: 'money' },
  { key: 'earlyPenalty',         api: 'early_penalty',          label: 'Early Penalty',          type: 'money' },
  { key: 'deductions',           api: 'deductions',             label: 'Other Deductions',       type: 'money' },
  { key: 'unpaidLeaveDays',      api: 'unpaid_leave_days',      label: 'Unpaid Leave Days',      type: 'days'  },
  { key: 'unpaidLeaveDeduction', api: 'unpaid_leave_deduction', label: 'Unpaid Leave Deduction', type: 'money' },
  { key: 'netSalary',            api: 'net_salary',             label: 'Net Salary',             type: 'money' },
];

const fmtMonth = formatYearMonthEthiopic;

const fmtNum = (v) =>
  v == null ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const recomputeNetFromComponents = (p) => {
  const pension = Number(p.pensionEmployee || 0);
  const tax = Number(p.incomeTax || 0);
  const absence = Number(p.absenceDeduction || 0);
  const late = Number(p.latePenalty || 0);
  const early = Number(p.earlyPenalty || 0);
  const unpaid = Number(p.unpaidLeaveDeduction || 0);
  const deductions = pension + tax + absence + late + early + unpaid;
  const net = Math.max(0, Number(p.gross || 0) + Number(p.bonus || 0) - deductions);
  return {
    ...p,
    deductions: Math.round(deductions * 100) / 100,
    netSalary: Math.round(net * 100) / 100,
  };
};

const mergeFormIntoPayslip = (base, form) => {
  const merged = { ...base };
  EDIT_FIELDS.forEach(({ key }) => {
    const raw = form[key];
    if (raw === undefined || raw === '') return;
    const n = Number(raw);
    if (Number.isFinite(n)) merged[key] = n;
  });
  return recomputeNetFromComponents(merged);
};

const PayrollAppealsView = () => {
  const [filter, setFilter] = useState('active');
  const [appeals, setAppeals] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [payslipView, setPayslipView] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dismissMsg, setDismissMsg] = useState('');
  const [msg, setMsg] = useState(null);

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 6000);
  };

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const status = filter === 'active' ? undefined : filter;
      const data = await getPayrollPayslipAppeals(status);
      const list = Array.isArray(data) ? data : [];
      const filtered =
        filter === 'active'
          ? list.filter((a) => ['OPEN', 'IN_PROGRESS'].includes(a.status))
          : list;
      setAppeals(filtered);
      if (selectedId && !filtered.some((a) => a.id === selectedId)) {
        setSelectedId(null);
        setDetail(null);
      }
    } catch (e) {
      showMsg('error', e.message || 'Failed to load appeals');
      setAppeals([]);
    } finally {
      setLoadingList(false);
    }
  }, [filter, selectedId]);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    setLoadingDetail(true);
    try {
      const data = await getPayrollPayslipAppeal(id);
      setDetail(data);
      const ps = data?.payslip || {};
      setPayslipView(ps);
      const form = {};
      EDIT_FIELDS.forEach(({ key }) => {
        if (ps[key] != null) form[key] = String(ps[key]);
      });
      setEditForm(form);
      setDismissMsg('');
    } catch (e) {
      showMsg('error', e.message || 'Failed to load appeal');
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { if (selectedId) loadDetail(selectedId); }, [selectedId, loadDetail]);

  const handleSelect = (id) => {
    setSelectedId(id);
    setDetail(null);
  };

  const handleEditChange = (key, value) => {
    setEditForm((prev) => {
      const next = { ...prev, [key]: value };
      if (!payslipView) return next;
      const computed = mergeFormIntoPayslip(payslipView, next);
      setPayslipView(computed);
      if (key !== 'netSalary') next.netSalary = String(computed.netSalary ?? '');
      if (key !== 'deductions') next.deductions = String(computed.deductions ?? '');
      return next;
    });
  };

  /** Build only the changed fields to send to the backend. */
  const buildChangedPayload = () => {
    const payslip = detail?.payslip;
    const payload = {};
    EDIT_FIELDS.forEach(({ key, api }) => {
      const raw = editForm[key];
      if (raw === undefined || raw === '') return;
      const orig = payslip?.[key];
      const next = Number(raw);
      if (!Number.isFinite(next)) return;
      if (orig != null && Number(orig) === next) return;
      payload[api] = next;
    });
    return payload;
  };

  /** Submit proposed correction to HR for approval. */
  const handleProposeCorrection = async (e) => {
    e.preventDefault();
    if (!selectedId) return;

    const payload = buildChangedPayload();
    if (!Object.keys(payload).length) {
      showMsg('error', 'Change at least one field before submitting for HR approval.');
      return;
    }

    setSaving(true);
    try {
      await proposePayslipCorrection(selectedId, payload);
      showMsg('success', 'Correction submitted to HR for approval. The payslip will only update after HR approves.');
      setSelectedId(null);
      setDetail(null);
      await loadList();
    } catch (err) {
      showMsg('error', err.message || 'Failed to submit correction');
    } finally {
      setSaving(false);
    }
  };

  /** Dismiss the appeal — no changes needed. */
  const handleDismiss = async () => {
    if (!selectedId) return;
    const text = dismissMsg.trim();
    if (text.length < 5) {
      showMsg('error', 'Add a short message for the employee (at least 5 characters).');
      return;
    }
    setSaving(true);
    try {
      await dismissPayslipAppeal(selectedId, { payrollResponse: text });
      showMsg('success', 'Appeal dismissed.');
      setSelectedId(null);
      setDetail(null);
      await loadList();
    } catch (err) {
      showMsg('error', err.message || 'Failed to dismiss appeal');
    } finally {
      setSaving(false);
    }
  };

  const appeal = detail?.appeal;
  const payslip = detail?.payslip;
  const pendingCorrection = detail?.pendingCorrection;
  const canEdit = appeal && ['OPEN', 'IN_PROGRESS'].includes(appeal.status);
  const awaitingHr = appeal?.status === 'PENDING_HR_APPROVAL';

  return (
    <div className="papl-container">
      <header className="papl-header">
        <div>
          <h2><FaExclamationCircle aria-hidden /> Payslip Appeals</h2>
          <p className="papl-subtitle">
            Review employee reports, propose corrections, and submit to HR for approval.
            The payslip is only updated after HR approves.
          </p>
        </div>
        <div className="papl-filters">
          {[
            { id: 'active',              label: 'Active' },
            { id: 'OPEN',                label: 'New' },
            { id: 'IN_PROGRESS',         label: 'In progress' },
            { id: 'PENDING_HR_APPROVAL', label: 'Awaiting HR' },
            { id: 'RESOLVED',            label: 'Resolved' },
            { id: 'DISMISSED',           label: 'Dismissed' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              className={`papl-filter-btn${filter === f.id ? ' active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      {msg && (
        <div className={`papl-msg papl-msg--${msg.type}`} role="status">
          {msg.text}
        </div>
      )}

      <div className="papl-layout">
        <aside className="papl-list-panel">
          <h3>Reports ({appeals.length})</h3>
          {loadingList ? (
            <p className="papl-muted">Loading…</p>
          ) : appeals.length === 0 ? (
            <p className="papl-muted">No appeals in this filter.</p>
          ) : (
            <ul className="papl-list">
              {appeals.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className={`papl-list-item${selectedId === a.id ? ' active' : ''}`}
                    onClick={() => handleSelect(a.id)}
                  >
                    <span className="papl-list-name">{a.employeeName || `Employee #${a.employeeId}`}</span>
                    <span className="papl-list-period">{fmtMonth(a.yearMonth)}</span>
                    <span className={`papl-status papl-status--${a.status.toLowerCase()}`}>
                      {STATUS_LABEL[a.status] || a.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <main className="papl-detail-panel">
          {!selectedId ? (
            <p className="papl-muted papl-empty">Select an appeal to review.</p>
          ) : loadingDetail ? (
            <p className="papl-muted">Loading appeal…</p>
          ) : !detail ? (
            <p className="papl-muted">Could not load this appeal.</p>
          ) : (
            <>
              {/* Appeal summary */}
              <section className="papl-appeal-card">
                <h3>{appeal.employeeName} — {fmtMonth(appeal.yearMonth)}</h3>
                <p className="papl-reason">
                  <strong>Employee report:</strong> {appeal.reason}
                </p>
                <span className={`papl-status papl-status--${appeal.status.toLowerCase()}`}>
                  {STATUS_LABEL[appeal.status]}
                </span>
              </section>

              {/* Awaiting HR — show what was proposed */}
              {awaitingHr && pendingCorrection && (
                <section className="papl-pending-hr">
                  <h4><FaEye aria-hidden /> Correction submitted to HR</h4>
                  <p className="papl-hint">
                    The following changes are waiting for HR approval. The payslip has <strong>not</strong> been updated yet.
                  </p>
                  <table className="papl-diff-table">
                    <thead>
                      <tr><th>Field</th><th>Current</th><th>Proposed</th></tr>
                    </thead>
                    <tbody>
                      {EDIT_FIELDS.filter(({ api }) => pendingCorrection.proposed[api] !== undefined).map(({ api, label }) => (
                        <tr key={api} className="papl-diff-changed">
                          <td>{label}</td>
                          <td>{fmtNum(payslip?.[EDIT_FIELDS.find(f => f.api === api)?.key])}</td>
                          <td className="papl-diff-new">{fmtNum(pendingCorrection.proposed[api])}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="papl-hint papl-hint--muted">
                    Proposed by {pendingCorrection.proposedByName} on {formatEthDateTime(pendingCorrection.proposedAt)}
                  </p>
                </section>
              )}

              {/* Current payslip preview / live preview while editing */}
              {payslipView && !awaitingHr && (
                <>
                  <section className="papl-preview">
                    <h4>{canEdit ? 'Preview with changes' : 'Current payslip'}</h4>
                    <PayslipBreakdown
                      payslip={payslipView}
                      variant="admin"
                      rowClassName="papl-row"
                      sectionClassName="papl-section"
                      sectionTitleClassName="papl-section-title"
                      subtotalClassName="papl-row-subtotal"
                      deductionClassName="papl-deduction"
                      netClassName="papl-net"
                    />
                  </section>

                  {canEdit && (
                    <form className="papl-edit-form" onSubmit={handleProposeCorrection}>
                      <h4>Propose correction</h4>
                      <p className="papl-hint">
                        Adjust the fields below. When you submit, the changes go to <strong>HR for approval</strong> — the payslip is only updated after HR approves.
                      </p>
                      <div className="papl-edit-grid">
                        {EDIT_FIELDS.map(({ key, label, type }) => (
                          <label key={key} className="papl-field">
                            <span>{label}</span>
                            <input
                              type="number"
                              step={type === 'days' ? '1' : '0.01'}
                              value={editForm[key] ?? ''}
                              onChange={(e) => handleEditChange(key, e.target.value)}
                            />
                          </label>
                        ))}
                      </div>
                      <button type="submit" className="papl-btn papl-btn--primary" disabled={saving}>
                        <FaPaperPlane aria-hidden /> {saving ? 'Submitting…' : 'Submit to HR for approval'}
                      </button>
                    </form>
                  )}

                  {canEdit && (
                    <section className="papl-dismiss">
                      <h4>Dismiss appeal</h4>
                      <p className="papl-hint">If no changes are needed, dismiss with an explanation for the employee.</p>
                      <textarea
                        rows={3}
                        value={dismissMsg}
                        onChange={(e) => setDismissMsg(e.target.value)}
                        placeholder="Explain why no changes are needed…"
                      />
                      <button
                        type="button"
                        className="papl-btn papl-btn--muted"
                        disabled={saving}
                        onClick={handleDismiss}
                      >
                        <FaTimes aria-hidden /> Dismiss appeal
                      </button>
                    </section>
                  )}
                </>
              )}

              {appeal.payrollResponse && !canEdit && !awaitingHr && (
                <p className="papl-closed-response">
                  <strong>Response sent to employee:</strong> {appeal.payrollResponse}
                </p>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default PayrollAppealsView;
