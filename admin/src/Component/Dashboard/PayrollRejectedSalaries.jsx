import React, { useCallback, useEffect, useState } from 'react';
import {
  FaCalculator,
  FaCheck,
  FaExclamationTriangle,
  FaPaperPlane,
  FaSyncAlt,
  FaTrashAlt,
} from 'react-icons/fa';
import {
  getRejectedSalaries,
  getRejectedSalary,
  updateRejectedSalary,
  recalculateRejectedSalary,
  resubmitRejectedSalary,
  deleteRejectedSalary,
} from '../../api/client';
import PayslipBreakdown from '../shared/PayslipBreakdown';
import { formatEtb } from '../../utils/currency';
import {
  formatYearMonthEthiopic,
  payrollApiParams,
  getInitialEthiopianPayrollPeriod,
} from '../../utils/payrollPeriod';
import GcMonthPicker from '../../components/GcMonthPicker';
import { formatEthDateTime } from '../../utils/dateUtils';
import { isAttendanceBasedPolicy } from '../../utils/salaryPolicy';
import './PayrollAppealsView.css';
import './PayrollWorkflow.css';

const EDIT_FIELDS = [
  { key: 'baseSalary', api: 'base_salary', label: 'Base Salary', type: 'money' },
  { key: 'paidDays', api: 'paid_days', label: 'Paid Days', type: 'days' },
  { key: 'presentDays', api: 'present_days', label: 'Present Days', type: 'days' },
  { key: 'lateDays', api: 'late_days', label: 'Late Days', type: 'days' },
  { key: 'halfDays', api: 'half_days', label: 'Half Days', type: 'days' },
  { key: 'leaveApprovedDays', api: 'leave_approved_days', label: 'Approved Leave Days', type: 'days' },
  { key: 'absentDays', api: 'absent_days', label: 'Absent Days', type: 'days' },
  { key: 'gross', api: 'gross', label: 'Gross Pay', type: 'money' },
  { key: 'bonus', api: 'bonus', label: 'Bonus', type: 'money' },
  { key: 'pensionEmployee', api: 'pension_employee', label: 'Pension (Employee)', type: 'money' },
  { key: 'pensionEmployer', api: 'pension_employer', label: 'Pension (Employer)', type: 'money' },
  { key: 'taxableIncome', api: 'taxable_income', label: 'Taxable Income', type: 'money' },
  { key: 'incomeTax', api: 'income_tax', label: 'Income Tax', type: 'money' },
  { key: 'absenceDeduction', api: 'absence_deduction', label: 'Absence Deduction', type: 'money' },
  { key: 'latePenalty', api: 'late_penalty', label: 'Late Penalty', type: 'money' },
  { key: 'earlyPenalty', api: 'early_penalty', label: 'Early Penalty', type: 'money' },
  { key: 'deductions', api: 'deductions', label: 'Other Deductions', type: 'money' },
  { key: 'unpaidLeaveDays', api: 'unpaid_leave_days', label: 'Unpaid Leave Days', type: 'days' },
  { key: 'unpaidLeaveDeduction', api: 'unpaid_leave_deduction', label: 'Unpaid Leave Deduction', type: 'money' },
  { key: 'netSalary', api: 'net_salary', label: 'Net Salary', type: 'money' },
];

const ATTENDANCE_ONLY_KEYS = new Set([
  'paidDays', 'presentDays', 'lateDays', 'halfDays',
  'leaveApprovedDays', 'absentDays', 'unpaidLeaveDays',
]);

const initialPayrollDate = new Date();
const fmtMonth = formatYearMonthEthiopic;

const recomputeNetFromComponents = (p) => {
  const pension = Number(p.pensionEmployee || 0);
  const tax = Number(p.incomeTax || 0);
  const absence = Number(p.absenceDeduction || 0);
  const late = Number(p.latePenalty || 0);
  const early = Number(p.earlyPenalty || 0);
  const unpaid = Number(p.unpaidLeaveDeduction || 0);
  const deductions = pension + tax + absence + late + early + unpaid;
  const net = Math.max(
    0,
    Number(p.gross || 0) + Number(p.bonus || 0) - deductions
  );
  return {
    ...p,
    deductions: Math.round(deductions * 100) / 100,
    netSalary: Math.round(net * 100) / 100,
  };
};

const formFromPayslip = (ps) => {
  const form = {};
  if (!ps) return form;
  EDIT_FIELDS.forEach(({ key }) => {
    if (ps[key] != null && ps[key] !== '') form[key] = String(ps[key]);
  });
  return form;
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

const PayrollRejectedSalaries = () => {
  const init = getInitialEthiopianPayrollPeriod();
  const [gcYear, setGcYear] = useState(init.year);
  const [gcMonth, setGcMonth] = useState(init.month);
  const { month, year } = payrollApiParams(gcYear, gcMonth);
  const [filterAllMonths, setFilterAllMonths] = useState(false);
  const [list, setList] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [payslipView, setPayslipView] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [previewTick, setPreviewTick] = useState(0);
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
      const data = await getRejectedSalaries(
        filterAllMonths ? null : month,
        filterAllMonths ? null : year
      );
      const rows = Array.isArray(data) ? data : [];
      setList(rows);
      if (selectedId && !rows.some((r) => r.payrollDetailId === selectedId)) {
        setSelectedId(null);
        setDetail(null);
      }
    } catch (e) {
      showMsg('error', e.message || 'Failed to load rejected salaries');
      setList([]);
    } finally {
      setLoadingList(false);
    }
  }, [filterAllMonths, month, year, selectedId]);

  const loadDetail = useCallback(async (id) => {
    if (!id) return;
    setLoadingDetail(true);
    try {
      const data = await getRejectedSalary(id);
      setDetail(data);
      const ps = data?.payslip || null;
      setPayslipView(ps);
      setEditForm(formFromPayslip(ps));
      setPreviewTick((t) => t + 1);
    } catch (e) {
      showMsg('error', e.message || 'Failed to load record');
      setDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const handleSelect = (id) => {
    setSelectedId(id);
    setDetail(null);
    setPayslipView(null);
  };

  const handleEditChange = (key, value) => {
    setEditForm((prev) => {
      const next = { ...prev, [key]: value };
      if (!detail?.payslip) return next;
      const computed = mergeFormIntoPayslip(detail.payslip, next);
      setPayslipView(computed);
      setPreviewTick((t) => t + 1);
      if (key !== 'netSalary') next.netSalary = String(computed.netSalary ?? '');
      if (key !== 'deductions') next.deductions = String(computed.deductions ?? '');
      return next;
    });
  };

  const buildFormPayload = () => {
    const payload = {};
    EDIT_FIELDS.forEach(({ key, api }) => {
      const raw = editForm[key];
      if (raw === undefined || raw === '') return;
      const next = Number(raw);
      if (Number.isFinite(next)) payload[api] = next;
    });
    return payload;
  };

  /** Only send manual earning fields so attendance recalc is not overwritten. */
  const buildRecalculateOverrides = () => {
    const payload = buildFormPayload();
    const saved = detail?.payslip;
    const manualApis = [
      'base_salary', 'gross', 'bonus',
      'pension_employee', 'pension_employer', 'taxable_income', 'income_tax',
      'absence_deduction', 'late_penalty', 'early_penalty', 'unpaid_leave_deduction',
    ];
    const out = {};
    manualApis.forEach((api) => {
      if (payload[api] === undefined) return;
      const key = EDIT_FIELDS.find((f) => f.api === api)?.key;
      const savedVal = key != null ? saved?.[key] : null;
      if (savedVal != null && Number(savedVal) === Number(payload[api])) return;
      out[api] = payload[api];
    });
    if (!Object.keys(out).length && payload.bonus !== undefined) {
      out.bonus = payload.bonus;
    }
    return out;
  };

  const applyServerPayslip = (data) => {
    setDetail(data);
    const ps = data?.payslip || null;
    setPayslipView(ps);
    setEditForm(formFromPayslip(ps));
    setPreviewTick((t) => t + 1);
  };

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

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedId) return;
    const payload = buildChangedPayload();
    if (!Object.keys(payload).length) {
      showMsg('error', 'Change at least one field before saving.');
      return;
    }
    setSaving(true);
    try {
      const data = await updateRejectedSalary(selectedId, payload);
      applyServerPayslip(data);
      showMsg('success', 'Rejected salary updated.');
      await loadList();
    } catch (err) {
      showMsg('error', err.message || 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleRecalculate = async () => {
    if (!selectedId) return;
    setSaving(true);
    try {
      const data = await recalculateRejectedSalary(selectedId, buildRecalculateOverrides());
      applyServerPayslip(data);
      showMsg(
        'success',
        `Recalculated from attendance. Net salary: ${formatEtb(data?.payslip?.netSalary)}.`
      );
      await loadList();
    } catch (err) {
      showMsg('error', err.message || 'Failed to recalculate');
    } finally {
      setSaving(false);
    }
  };

  const handleResubmit = async () => {
    if (!selectedId) return;
    if (!window.confirm('Resubmit this corrected salary to HR for approval?')) return;

    // Save pending edits first, then resubmit
    const pending = buildChangedPayload();
    if (Object.keys(pending).length) {
      setSaving(true);
      try {
        const data = await updateRejectedSalary(selectedId, pending);
        applyServerPayslip(data);
        showMsg('success', 'Changes saved before resubmission.');
      } catch (err) {
        showMsg('error', err.message || 'Failed to save changes');
        setSaving(false);
        return;
      }
    }

    setSaving(true);
    try {
      await resubmitRejectedSalary(selectedId);
      showMsg('success', 'Salary resubmitted to HR for approval.');
      setSelectedId(null);
      setDetail(null);
      await loadList();
    } catch (err) {
      showMsg('error', err.message || 'Failed to resubmit');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedId) return;
    if (
      !window.confirm(
        'Delete this rejected salary record? The employee will return to the new payroll queue for that month.'
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      await deleteRejectedSalary(selectedId);
      showMsg('success', 'Rejected salary record deleted.');
      setSelectedId(null);
      setDetail(null);
      await loadList();
    } catch (err) {
      showMsg('error', err.message || 'Failed to delete record');
    } finally {
      setSaving(false);
    }
  };

  const record = detail?.record;
  const payslip = payslipView || detail?.payslip;

  return (
    <div className="papl-container">
      <header className="papl-header">
        <div>
          <h2>
            <FaExclamationTriangle aria-hidden /> Rejected Salaries
          </h2>
          <p className="papl-subtitle">
            View, edit, recalculate, and resubmit salaries rejected by HR — same workflow as Payslip Appeals.
          </p>
        </div>
        <div className="papl-filters">
          <button
            type="button"
            className={`papl-filter-btn${!filterAllMonths ? ' active' : ''}`}
            onClick={() => setFilterAllMonths(false)}
          >
            By period
          </button>
          <button
            type="button"
            className={`papl-filter-btn${filterAllMonths ? ' active' : ''}`}
            onClick={() => setFilterAllMonths(true)}
          >
            All periods
          </button>
        </div>
      </header>

      {!filterAllMonths && (
        <div className="payroll-top-bar" style={{ padding: '0 28px 12px' }}>
          <div className="payroll-period-controls">
            <GcMonthPicker
              year={gcYear}
              month={gcMonth}
              onChange={({ year: y, month: m }) => {
                if (y !== '' && y != null) setGcYear(y);
                if (m !== '' && m != null) setGcMonth(m);
              }}
            />
          </div>
        </div>
      )}

      {msg && (
        <div className={`papl-msg papl-msg--${msg.type}`} role="status">
          {msg.text}
        </div>
      )}

      <div className="papl-layout">
        <aside className="papl-list-panel">
          <h3>Rejected ({list.length})</h3>
          {loadingList ? (
            <p className="papl-muted">Loading…</p>
          ) : list.length === 0 ? (
            <p className="papl-muted">No rejected salaries in this view.</p>
          ) : (
            <ul className="papl-list">
              {list.map((row) => (
                <li key={row.payrollDetailId}>
                  <button
                    type="button"
                    className={`papl-list-item${selectedId === row.payrollDetailId ? ' active' : ''}`}
                    onClick={() => handleSelect(row.payrollDetailId)}
                  >
                    <span className="papl-list-name">{row.employeeName}</span>
                    <span className="papl-list-period">{fmtMonth(row.yearMonth)}</span>
                    <span className="papl-status papl-status--open">
                      {formatEtb(
                        selectedId === row.payrollDetailId && payslip?.netSalary != null
                          ? payslip.netSalary
                          : row.netSalary
                      )}{' '}
                      net
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <main className="papl-detail-panel">
          {!selectedId ? (
            <p className="papl-muted papl-empty">Select a rejected salary to review and correct.</p>
          ) : loadingDetail ? (
            <p className="papl-muted">Loading record…</p>
          ) : !detail ? (
            <p className="papl-muted">Could not load this record.</p>
          ) : (
            <>
              <section className="papl-appeal-card">
                <h3>
                  {record.employeeName} — {fmtMonth(record.yearMonth)}
                </h3>
                {record.rejectionReason && (
                  <p className="papl-reason">
                    <strong>HR rejection reason:</strong> {record.rejectionReason}
                  </p>
                )}
                {record.rejectedAt && (
                  <p className="papl-hint papl-hint--muted">
                    Rejected on {formatEthDateTime(record.rejectedAt)}
                  </p>
                )}
                <span className="papl-status papl-status--open">Needs correction</span>
              </section>

              {payslip && (
                <>
                  <section className="papl-preview">
                    <h4>Current calculated salary</h4>
                    <PayslipBreakdown
                      key={`${selectedId}-${previewTick}`}
                      payslip={payslip}
                      variant="admin"
                      rowClassName="papl-row"
                      sectionClassName="papl-section"
                      sectionTitleClassName="papl-section-title"
                      subtotalClassName="papl-row-subtotal"
                      deductionClassName="papl-deduction"
                      netClassName="papl-net"
                    />
                  </section>

                  <form className="papl-edit-form" onSubmit={handleSave}>
                    <h4>Edit salary (Update)</h4>
                    <p className="papl-hint">
                      Adjust fields below and save. Net salary updates automatically when you change bonus or earnings.
                      Recalculate refreshes attendance-based fields and keeps your edited values.
                    </p>
                    <div className="papl-edit-grid">
                      {EDIT_FIELDS.filter(({ key }) => {
                        if (key === 'netSalary') return true;
                        if (ATTENDANCE_ONLY_KEYS.has(key) && !isAttendanceBasedPolicy(detail?.payslip?.salaryPolicy)) return false;
                        return true;
                      }).map(({ key, label, type }) => (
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
                    <div className="papl-edit-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      <button type="submit" className="papl-btn papl-btn--primary" disabled={saving}>
                        <FaCheck aria-hidden /> {saving ? 'Saving…' : 'Save changes'}
                      </button>
                      <button
                        type="button"
                        className="papl-btn"
                        disabled={saving}
                        onClick={handleRecalculate}
                      >
                        <FaSyncAlt aria-hidden /> Recalculate from attendance
                      </button>
                      <button
                        type="button"
                        className="papl-btn papl-btn--primary"
                        disabled={saving}
                        onClick={handleResubmit}
                      >
                        <FaPaperPlane aria-hidden /> Resubmit to HR
                      </button>
                      <button
                        type="button"
                        className="papl-btn papl-btn--muted"
                        disabled={saving}
                        onClick={handleDelete}
                      >
                        <FaTrashAlt aria-hidden /> Delete record
                      </button>
                    </div>
                  </form>
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default PayrollRejectedSalaries;
