import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FaCalculator,
  FaDatabase,
  FaPaperPlane,
  FaSyncAlt,
  FaTrashAlt,
} from 'react-icons/fa';
import {
  getPayrollDataRoster,
  getEmployeePayrollContext,
  updatePayrollDetail,
  generateEmployeePayroll,
  recalculatePayrollDetail,
  deletePayrollDetail,
} from '../../api/client';
import { resubmitRejectedSalary } from '../../api/payrollRejected.js';
import GcMonthPicker from '../../components/GcMonthPicker';
import {
  formatYearMonthEthiopic,
  payrollApiParams,
  getInitialEthiopianPayrollPeriod,
} from '../../utils/payrollPeriod';
import { formatEtb } from '../../utils/currency';
import { formatEthDateTime } from '../../utils/dateUtils';
import { PAYROLL_DETAIL_FIELDS, fmtPayrollNum } from '../../constants/payrollDetailFields';
import { isAttendanceBasedPolicy } from '../../utils/salaryPolicy';
import './PayrollDataExplorer.css';

const fmtMonth = formatYearMonthEthiopic;

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'payroll', label: 'Payroll detail' },
  { id: 'leave', label: 'Leave' },
  { id: 'bonuses', label: 'Bonuses' },
];

const ROSTER_FILTERS = [
  { id: 'all', label: 'All employees' },
  { id: 'att_approved', label: 'Attendance approved' },
  { id: 'has_payroll', label: 'Has payroll record' },
  { id: 'no_payroll', label: 'No payroll yet' },
  { id: 'has_attendance', label: 'Has attendance rows' },
];

const APPROVAL_LABEL = {
  approved: 'Approved',
  pending: 'Pending',
  none: 'Not submitted',
};

const DETAIL_STATUS_LABEL = {
  draft: 'Draft',
  rejected: 'Rejected',
  finalized: 'Finalized',
  pending_hr: 'Pending HR',
};

const formFromPayslip = (ps) => {
  const form = {};
  if (!ps) return form;
  PAYROLL_DETAIL_FIELDS.forEach(({ key }) => {
    if (ps[key] != null && ps[key] !== '') form[key] = String(ps[key]);
  });
  return form;
};

const payloadFromForm = (form) => {
  const payload = {};
  PAYROLL_DETAIL_FIELDS.forEach(({ key, api }) => {
    const raw = form[key];
    if (raw === undefined || raw === '') return;
    const n = Number(raw);
    if (Number.isFinite(n)) payload[api] = n;
  });
  return payload;
};

const fieldDiff = (a, b) => {
  if (a == null && b == null) return false;
  if (a == null || b == null) return true;
  return Math.abs(Number(a) - Number(b)) > 0.009;
};

const PayrollDataExplorer = () => {
  const init = getInitialEthiopianPayrollPeriod();
  const [gcYear, setGcYear] = useState(init.year);
  const [gcMonth, setGcMonth] = useState(init.month);
  const { month, year, yearMonth, label: periodLabel } = payrollApiParams(gcYear, gcMonth);

  const [roster, setRoster] = useState([]);
  const [monthStatus, setMonthStatus] = useState(null);
  const [search, setSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [tab, setTab] = useState('overview');
  const [ctx, setCtx] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [loadingCtx, setLoadingCtx] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 6000);
  };

  const loadRoster = useCallback(async () => {
    if (!month || !year) return;
    setLoadingRoster(true);
    try {
      const data = await getPayrollDataRoster(month, year);
      const list = data?.employees || [];
      setRoster(list);
      setMonthStatus(data?.monthStatus || null);
      if (selectedId && !list.some((e) => e.employeeId === selectedId)) {
        setSelectedId(null);
        setCtx(null);
      }
    } catch (e) {
      showMsg('error', e.message || 'Failed to load employee roster');
      setRoster([]);
    } finally {
      setLoadingRoster(false);
    }
  }, [month, year, selectedId]);

  const loadContext = useCallback(async (empId) => {
    if (!empId || !month || !year) return;
    setLoadingCtx(true);
    try {
      const data = await getEmployeePayrollContext(empId, month, year);
      setCtx(data);
      setEditForm(formFromPayslip(data?.storedPayroll || data?.calculatedFromAttendance));
    } catch (e) {
      showMsg('error', e.message || 'Failed to load employee data');
      setCtx(null);
    } finally {
      setLoadingCtx(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  useEffect(() => {
    if (selectedId) loadContext(selectedId);
    else setCtx(null);
  }, [selectedId, loadContext]);

  const filteredRoster = useMemo(() => {
    let list = roster;
    switch (rosterFilter) {
      case 'att_approved':
        list = list.filter((e) => e.attendanceApproval === 'approved');
        break;
      case 'has_payroll':
        list = list.filter((e) => e.hasPayrollRecord);
        break;
      case 'no_payroll':
        list = list.filter((e) => !e.hasPayrollRecord);
        break;
      case 'has_attendance':
        list = list.filter((e) => (e.attendanceRecordCount || 0) > 0);
        break;
      default:
        break;
    }
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (e) =>
        (e.employeeName || '').toLowerCase().includes(q) ||
        String(e.employeeId).includes(q) ||
        (e.position || '').toLowerCase().includes(q)
    );
  }, [roster, search, rosterFilter]);

  const selectedRoster = roster.find((e) => e.employeeId === selectedId);
  const salaryPolicy = ctx?.employee?.salaryPolicy ?? selectedRoster?.salaryPolicy ?? null;
  const showAttendanceTab = isAttendanceBasedPolicy(salaryPolicy);
  const isFixedSalary = salaryPolicy && !showAttendanceTab;
  const payrollFields = isFixedSalary
    ? PAYROLL_DETAIL_FIELDS.filter((f) => f.type !== 'days')
    : PAYROLL_DETAIL_FIELDS;
  const visibleTabs = useMemo(
    () => TABS.filter((t) => t.id !== 'attendance' || showAttendanceTab),
    [showAttendanceTab]
  );
  const perms = ctx?.permissions || {};
  const stored = ctx?.storedPayroll;
  const calculated = ctx?.calculatedFromAttendance;
  const calcError = calculated?.error;

  useEffect(() => {
    if (!showAttendanceTab && tab === 'attendance') {
      setTab('overview');
    }
  }, [showAttendanceTab, tab]);

  const refreshAll = async () => {
    await loadRoster();
    if (selectedId) await loadContext(selectedId);
  };

  const handleSelect = (id) => {
    setSelectedId(id);
    setTab('overview');
  };

  const handleEditChange = (key, value) => {
    setEditForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    const detailId = stored?.payrollDetailId;
    if (!detailId) {
      showMsg('error', 'No payroll record to update. Generate payroll first.');
      return;
    }
    const payload = payloadFromForm(editForm);
    if (!Object.keys(payload).length) {
      showMsg('error', 'Change at least one field before saving.');
      return;
    }
    setBusy(true);
    try {
      await updatePayrollDetail(detailId, payload);
      showMsg('success', 'Payroll detail updated.');
      await refreshAll();
    } catch (e) {
      showMsg('error', e.message || 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRecalculate = async () => {
    const detailId = stored?.payrollDetailId;
    if (!detailId) return;
    setBusy(true);
    try {
      const overrides = payloadFromForm(editForm);
      await recalculatePayrollDetail(detailId, overrides);
      showMsg('success', 'Recalculated from approved attendance.');
      await refreshAll();
    } catch (e) {
      showMsg('error', e.message || 'Recalculate failed');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerate = async () => {
    if (!selectedId) return;
    if (!window.confirm('Generate payroll for this employee for the selected month?')) return;
    setBusy(true);
    try {
      await generateEmployeePayroll(selectedId, month, year);
      showMsg('success', 'Payroll generated.');
      await refreshAll();
      setTab('payroll');
    } catch (e) {
      showMsg('error', e.message || 'Generate failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    const detailId = stored?.payrollDetailId;
    if (!detailId) return;
    if (!window.confirm('Delete this rejected payroll record? You can regenerate after fixing attendance.')) return;
    setBusy(true);
    try {
      await deletePayrollDetail(detailId);
      showMsg('success', 'Payroll record deleted.');
      await refreshAll();
    } catch (e) {
      showMsg('error', e.message || 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResubmit = async () => {
    const detailId = stored?.payrollDetailId;
    if (!detailId) return;
    setBusy(true);
    try {
      await resubmitRejectedSalary(detailId);
      showMsg('success', 'Resubmitted to HR for approval.');
      await refreshAll();
    } catch (e) {
      showMsg('error', e.message || 'Resubmit failed');
    } finally {
      setBusy(false);
    }
  };

  const renderCompare = () => {
    if (calcError) {
      return <p className="pde-hint">Could not calculate from attendance: {calcError}</p>;
    }
    if (!calculated && !stored) {
      return (
        <p className="pde-hint">
          {showAttendanceTab
            ? 'No payroll data for this month. Generate payroll after attendance is approved.'
            : 'No payroll data for this month. Generate payroll for this fixed-salary employee.'}
        </p>
      );
    }
    const sourceCalc = calculated && !calculated.error ? calculated : null;
    return (
      <div className="pde-compare" role="table">
        <div className="pde-compare-head">Field</div>
        <div className="pde-compare-head">
          {showAttendanceTab ? 'From attendance (calc)' : 'Calculated'}
        </div>
        <div className="pde-compare-head">Stored in DB</div>
        {payrollFields.map(({ key, label }) => {
          const cVal = sourceCalc?.[key];
          const sVal = stored?.[key];
          const diff = sourceCalc && stored ? fieldDiff(cVal, sVal) : false;
          return (
            <React.Fragment key={key}>
              <div className="pde-compare-cell label">{label}</div>
              <div className={`pde-compare-cell num ${diff ? 'pde-diff' : ''}`}>
                {sourceCalc ? fmtPayrollNum(cVal) : '—'}
              </div>
              <div className={`pde-compare-cell num ${diff ? 'pde-diff' : ''}`}>
                {stored ? fmtPayrollNum(sVal) : '—'}
              </div>
            </React.Fragment>
          );
        })}
        <div className="pde-compare-cell label">Net (summary)</div>
        <div className="pde-compare-cell num">
          {sourceCalc ? formatEtb(sourceCalc.netSalary) : '—'}
        </div>
        <div className="pde-compare-cell num">
          {stored ? formatEtb(stored.netSalary) : '—'}
        </div>
      </div>
    );
  };

  const renderOverview = () => {
    if (!ctx) return null;
    const att = ctx.attendance || {};
    const sum = att.summary || {};
    const run = ctx.payrollRun;
    const rec = ctx.payrollRecord;
    return (
      <>
        <div className="pde-cards">
          <div className="pde-card">
            <div className="pde-card-label">Pay period</div>
            <div className="pde-card-value">{periodLabel || fmtMonth(ctx.yearMonth)}</div>
          </div>
          {showAttendanceTab && (
            <div className="pde-card">
              <div className="pde-card-label">Attendance approval</div>
              <div className="pde-card-value">
                {APPROVAL_LABEL[att.approvalStatus] || att.approvalStatus}
              </div>
            </div>
          )}
          <div className="pde-card">
            <div className="pde-card-label">Payroll detail (DB)</div>
            <div className="pde-card-value">
              {stored
                ? DETAIL_STATUS_LABEL[stored.detailStatus] || stored.detailStatus
                : 'Not generated'}
            </div>
          </div>
          <div className="pde-card">
            <div className="pde-card-label">Net salary (stored)</div>
            <div className="pde-card-value">
              {stored?.netSalary != null ? formatEtb(stored.netSalary) : '—'}
            </div>
          </div>
          <div className="pde-card">
            <div className="pde-card-label">Base salary</div>
            <div className="pde-card-value">{formatEtb(ctx.employee?.baseSalary)}</div>
          </div>
          <div className="pde-card">
            <div className="pde-card-label">Unpaid leave days</div>
            <div className="pde-card-value">{sum.unpaidLeaveDays ?? '—'}</div>
          </div>
          <div className="pde-card">
            <div className="pde-card-label">Approved bonuses (month)</div>
            <div className="pde-card-value">{formatEtb(sum.approvedBonusTotal)}</div>
          </div>
        </div>
        {run && (
          <div className="pde-detail-grid">
            <div className="pde-detail-item">
              <span>Month run status</span>
              <strong>{run.runStatus || '—'}</strong>
            </div>
            <div className="pde-detail-item">
              <span>HR admin review</span>
              <strong>{run.adminStatus || '—'}</strong>
            </div>
          </div>
        )}
        {rec?.rejectionReason && (
          <div className="pde-banner pde-banner--warn">
            Rejected: {rec.rejectionReason}
          </div>
        )}
        <p className="pde-hint">
          {showAttendanceTab
            ? 'Open Attendance for daily rows, Payroll detail to compare calculated vs stored amounts and edit draft/rejected records, Leave for requests this month, and Bonuses for all bonus rows.'
            : 'Fixed-salary staff — attendance is not tracked here. Use Payroll detail, Leave, and Bonuses for this month.'}
        </p>
        {monthStatus && (
          <p className="pde-hint">
            Month progress: {monthStatus.generatedCount ?? 0}/{monthStatus.approvedCount ?? 0} payroll
            generated
            {monthStatus.rejectedDetailCount > 0
              ? ` · ${monthStatus.rejectedDetailCount} rejected`
              : ''}
            {monthStatus.monthFinalized ? ' · month finalized' : ''}
          </p>
        )}
      </>
    );
  };

  const renderAttendance = () => {
    if (!ctx) return null;
    const att = ctx.attendance || {};
    const summary = att.summary || {};
    const records = att.records || [];
    return (
      <>
        {att.approvedByName && (
          <p className="pde-hint">
            Approved by {att.approvedByName}
            {att.approvedAt ? ` · ${formatEthDateTime(att.approvedAt)}` : ''}
          </p>
        )}
        <div className="pde-cards">
          <div className="pde-card">
            <div className="pde-card-label">Paid days</div>
            <div className="pde-card-value">{summary.paidDays ?? '—'}</div>
          </div>
          <div className="pde-card">
            <div className="pde-card-label">Late days</div>
            <div className="pde-card-value">{summary.lateDays ?? '—'}</div>
          </div>
          <div className="pde-card">
            <div className="pde-card-label">Absent days</div>
            <div className="pde-card-value">{summary.absentDays ?? '—'}</div>
          </div>
          <div className="pde-card">
            <div className="pde-card-label">Overtime hours</div>
            <div className="pde-card-value">{summary.overtimeHours ?? '—'}</div>
          </div>
        </div>
        <h3 className="pde-section-title">Daily records ({records.length})</h3>
        <div className="pde-table-wrap">
          <table className="pde-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Status</th>
                <th>Clock in</th>
                <th>Clock out</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <tr>
                  <td colSpan={5}>No attendance records for this month.</td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id || r.date}>
                    <td>{r.date ? formatEthDateTime(r.date) : '—'}</td>
                    <td>{r.status || '—'}</td>
                    <td>{r.clockIn || '—'}</td>
                    <td>{r.clockOut || '—'}</td>
                    <td>{r.notes || ''}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  const renderPayrollMeta = () => {
    const rec = ctx?.payrollRecord;
    if (!rec) return null;
    return (
      <div className="pde-detail-grid">
        <div className="pde-detail-item">
          <span>Detail ID</span>
          <strong>{rec.payrollDetailId}</strong>
        </div>
        <div className="pde-detail-item">
          <span>Status</span>
          <strong>{DETAIL_STATUS_LABEL[rec.detailStatus] || rec.detailStatus}</strong>
        </div>
        <div className="pde-detail-item">
          <span>Run status</span>
          <strong>{rec.runStatus || '—'}</strong>
        </div>
        <div className="pde-detail-item">
          <span>Admin status</span>
          <strong>{rec.adminStatus || '—'}</strong>
        </div>
        {rec.finalizedAt && (
          <div className="pde-detail-item">
            <span>Finalized</span>
            <strong>{formatEthDateTime(rec.finalizedAt)}</strong>
          </div>
        )}
        {rec.rejectedAt && (
          <div className="pde-detail-item">
            <span>Rejected</span>
            <strong>{formatEthDateTime(rec.rejectedAt)}</strong>
          </div>
        )}
      </div>
    );
  };

  const renderPayroll = () => {
    if (!ctx) return null;
    const canEdit = perms.canEditPayroll && stored?.payrollDetailId;
    return (
      <>
        {ctx.calculationNote && (
          <div className="pde-banner pde-banner--warn">{ctx.calculationNote}</div>
        )}
        {renderPayrollMeta()}
        <h3 className="pde-section-title">Calculated vs payroll_detail (database)</h3>
        <p className="pde-hint">
          Highlighted values differ between the live engine calculation and the stored payroll_detail
          row. Use this to cross-check before processing or fixing payroll.
        </p>
        {renderCompare()}
        {stored && (
          <>
            <h3 className="pde-section-title" style={{ marginTop: 24 }}>
              Stored payroll_detail (read-only)
            </h3>
            <div className="pde-detail-grid">
              {payrollFields.map(({ key, label }) => (
                <div className="pde-detail-item" key={key}>
                  <span>{label}</span>
                  <strong>{fmtPayrollNum(stored[key])}</strong>
                </div>
              ))}
            </div>
          </>
        )}
        {canEdit && (
          <>
            <h3 className="pde-section-title">Edit payroll detail (draft / rejected)</h3>
            <div className="pde-form-grid">
              {payrollFields.map(({ key, label, type }) => (
                <div className="pde-field" key={key}>
                  <label htmlFor={`pde-${key}`}>{label}</label>
                  <input
                    id={`pde-${key}`}
                    type="number"
                    step={type === 'days' ? '1' : '0.01'}
                    value={editForm[key] ?? ''}
                    onChange={(e) => handleEditChange(key, e.target.value)}
                  />
                </div>
              ))}
            </div>
            <div className="pde-actions" style={{ marginTop: 16 }}>
              <button type="button" className="pde-btn pde-btn--primary" disabled={busy} onClick={handleSave}>
                Save changes
              </button>
              {perms.canRecalculate && showAttendanceTab && (
                <button type="button" className="pde-btn" disabled={busy} onClick={handleRecalculate}>
                  <FaCalculator /> Recalculate from attendance
                </button>
              )}
              {stored?.detailStatus === 'rejected' && (
                <button type="button" className="pde-btn pde-btn--primary" disabled={busy} onClick={handleResubmit}>
                  <FaPaperPlane /> Resubmit to HR
                </button>
              )}
            </div>
          </>
        )}
      </>
    );
  };

  const renderBonuses = () => {
    const bonuses = ctx?.bonuses || [];
    return (
      <>
        <h3 className="pde-section-title">Bonuses this month</h3>
        <div className="pde-table-wrap">
          <table className="pde-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th className="num">Amount</th>
                <th>Status</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {bonuses.length === 0 ? (
                <tr>
                  <td colSpan={5}>No bonuses for this period.</td>
                </tr>
              ) : (
                bonuses.map((b) => (
                  <tr key={b.id}>
                    <td>{b.bonusDate ? formatEthDateTime(b.bonusDate) : '—'}</td>
                    <td>{b.bonusType || '—'}</td>
                    <td className="num">{formatEtb(b.amount)}</td>
                    <td>{b.status || '—'}</td>
                    <td>{b.description || ''}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  const renderLeave = () => {
    const leaves = ctx?.leaveRequests || [];
    return (
      <>
        <h3 className="pde-section-title">Leave requests this month</h3>
        <div className="pde-table-wrap">
          <table className="pde-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Approved type</th>
                <th>Status</th>
                <th>Start</th>
                <th>End</th>
                <th className="num">Days</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {leaves.length === 0 ? (
                <tr>
                  <td colSpan={7}>No leave requests overlapping this month.</td>
                </tr>
              ) : (
                leaves.map((l) => (
                  <tr key={l.id}>
                    <td>{l.leaveType || '—'}</td>
                    <td>{l.approvedLeaveType || '—'}</td>
                    <td>{l.status || '—'}</td>
                    <td>{l.startDate ? formatEthDateTime(l.startDate) : '—'}</td>
                    <td>{l.endDate ? formatEthDateTime(l.endDate) : '—'}</td>
                    <td className="num">{l.totalDays ?? '—'}</td>
                    <td>{l.reason || ''}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  const renderPanel = () => {
    if (loadingCtx) return <div className="pde-loading">Loading employee data…</div>;
    if (!ctx) return null;
    switch (tab) {
      case 'attendance':
        return renderAttendance();
      case 'payroll':
        return renderPayroll();
      case 'bonuses':
        return renderBonuses();
      case 'leave':
        return renderLeave();
      default:
        return renderOverview();
    }
  };

  return (
    <div className="pde-page">
      <header className="pde-header">
        <h2>
          <FaDatabase style={{ marginRight: 8, color: '#667eea' }} />
          Payroll Data
        </h2>
        <p className="pde-subtitle">
          Full per-employee view for a month: attendance, payroll_detail in the database, calculated
          salary from attendance, leave, and bonuses. Use filters to find anyone on the roster.
        </p>
      </header>

      {msg && (
        <div className={`pde-msg pde-msg--${msg.type === 'error' ? 'error' : 'success'}`}>{msg.text}</div>
      )}

      <div className="pde-layout">
        <aside className="pde-sidebar">
          <div className="pde-sidebar-head">
            <label>Pay period</label>
            <GcMonthPicker
              year={gcYear}
              month={gcMonth}
              onChange={({ year: y, month: m }) => {
                if (y !== '' && y != null) setGcYear(y);
                if (m !== '' && m != null) setGcMonth(m);
                setSelectedId(null);
                setCtx(null);
              }}
            />
            <select
              className="pde-filter"
              value={rosterFilter}
              onChange={(e) => setRosterFilter(e.target.value)}
              aria-label="Filter employees"
            >
              {ROSTER_FILTERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
            <input
              type="search"
              className="pde-search"
              placeholder="Search employees…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="pde-roster">
            {loadingRoster ? (
              <div className="pde-roster-empty">Loading roster…</div>
            ) : filteredRoster.length === 0 ? (
              <div className="pde-roster-empty">
                No employees match this filter for {periodLabel || 'this month'}.
              </div>
            ) : (
              filteredRoster.map((e) => {
                const payKey = e.payrollDetailStatus || 'none';
                return (
                  <button
                    key={e.employeeId}
                    type="button"
                    className={`pde-roster-item${selectedId === e.employeeId ? ' active' : ''}`}
                    onClick={() => handleSelect(e.employeeId)}
                  >
                    <div className="pde-roster-name">{e.employeeName}</div>
                    <div className="pde-roster-meta">
                      {e.position ? `${e.position} · ` : ''}ID {e.employeeId}
                      {e.netSalary != null ? ` · ${formatEtb(e.netSalary)}` : ''}
                    </div>
                    <div className="pde-roster-badges">
                      {e.payrollDetailStatus ? (
                        <span className={`pde-badge pde-badge--${payKey === 'finalized' ? 'finalized' : payKey}`}>
                          {DETAIL_STATUS_LABEL[payKey] || payKey}
                        </span>
                      ) : (
                        <span className="pde-badge pde-badge--none">No payroll</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section className="pde-main">
          {!selectedId ? (
            <div className="pde-main-empty">
              Select any active employee to view attendance, payroll detail, leave, and bonuses for
              this month.
            </div>
          ) : (
            <>
              <div className="pde-main-head">
                <div>
                  <h3 className="pde-main-title">
                    {ctx?.employee?.name || selectedRoster?.employeeName || `Employee #${selectedId}`}
                  </h3>
                  <p className="pde-main-sub">
                    {ctx?.employee?.position || selectedRoster?.position || ''}
                    {periodLabel ? ` · ${periodLabel}` : ''}
                  </p>
                </div>
                <div className="pde-actions">
                  <button type="button" className="pde-btn" disabled={busy || loadingCtx} onClick={refreshAll}>
                    <FaSyncAlt /> Refresh
                  </button>
                  {perms.canGenerate && (
                    <button type="button" className="pde-btn pde-btn--primary" disabled={busy} onClick={handleGenerate}>
                      Generate payroll
                    </button>
                  )}
                  {perms.canDeletePayroll && (
                    <button type="button" className="pde-btn pde-btn--danger" disabled={busy} onClick={handleDelete}>
                      <FaTrashAlt /> Delete record
                    </button>
                  )}
                </div>
              </div>
              <nav className="pde-tabs">
                {visibleTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`pde-tab${tab === t.id ? ' active' : ''}`}
                    onClick={() => setTab(t.id)}
                  >
                    {t.label}
                    {t.id === 'leave' && ctx?.leaveRequests?.length > 0 && ` (${ctx.leaveRequests.length})`}
                    {t.id === 'bonuses' && ctx?.bonuses?.length > 0 && ` (${ctx.bonuses.length})`}
                  </button>
                ))}
              </nav>
              <div className="pde-panel">{renderPanel()}</div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default PayrollDataExplorer;
