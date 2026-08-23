import React, { useState, useEffect } from 'react';
import {
  FaCalculator, FaCheckCircle, FaUsers, FaCalendarAlt, FaClipboardList,
  FaSearch, FaTimes, FaUser, FaExclamationTriangle
} from 'react-icons/fa';
import {
  getApprovedAttendance, previewPayroll, generateCustomPayroll,
  getPayrollMonthStatus,
  previewSalaryExport,
  exportMonthlySalaryExcel, exportMonthlySalaryPdf, getEmployees
} from '../../api/client';
import PayrollExportPreview from './PayrollExportPreview';
import './PayrollExportPreview.css';
import { formatEtb } from '../../utils/currency';
import {
  formatYearMonthEthiopic,
  formatMessageYearMonths,
  payrollApiParams,
  ethiopianFromPayrollYearMonth,
} from '../../utils/payrollPeriod';
import GcMonthPicker from '../../components/GcMonthPicker';
import './PayrollWorkflow.css';

const PayrollWorkflow = () => {
  const now = new Date();
  const [gcYear, setGcYear] = useState(now.getFullYear());
  const [gcMonth, setGcMonth] = useState(now.getMonth() + 1);
  const gregorian = payrollApiParams(gcYear, gcMonth);
  const { month, year, yearMonth: monthYearKey, label: periodLabel } = gregorian;
  const [employees, setEmployees] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [approvedData, setApprovedData] = useState([]);
  const [salaryPreview, setSalaryPreview] = useState(null);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);
  const [approvedLoaded, setApprovedLoaded] = useState(false);
  const [monthStatus, setMonthStatus] = useState(null);
  const [exportPreview, setExportPreview] = useState(null);

  const refreshMonthStatus = async () => {
    try {
      const data = await getPayrollMonthStatus(month, year);
      setMonthStatus(data);
    } catch {
      setMonthStatus(null);
    }
  };

  useEffect(() => {
    getEmployees().then(setEmployees).catch(console.error);
  }, []);

  useEffect(() => {
    refreshMonthStatus();
  }, [month, year]);

  const getTargetEmployeeIds = () =>
    selectedEmployeeId ? [Number(selectedEmployeeId)] : null;

  const getExportEmployeeIds = () => getTargetEmployeeIds();

  useEffect(() => {
    setExportPreview(null);
  }, [month, year, selectedEmployeeId]);

  const selectedEmployee = employees.find(e => String(e.id) === String(selectedEmployeeId));

  const filteredEmployees = employees.filter(emp => {
    const q = employeeSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (emp.name || '').toLowerCase().includes(q) ||
      (emp.email || '').toLowerCase().includes(q) ||
      (emp.username || '').toLowerCase().includes(q) ||
      String(emp.id).includes(q)
    );
  }).slice(0, 12);

  const resetReview = () => {
    setSalaryPreview(null);
    setReviewConfirmed(false);
  };

  const handleSelectEmployee = (emp) => {
    setSelectedEmployeeId(String(emp.id));
    setEmployeeSearch(emp.name || '');
    setShowSearchResults(false);
    setApprovedData([]);
    setApprovedLoaded(false);
    resetReview();
  };

  const handleClearEmployee = () => {
    setSelectedEmployeeId('');
    setEmployeeSearch('');
    setShowSearchResults(false);
    setApprovedData([]);
    setApprovedLoaded(false);
    resetReview();
  };

  const handleEthPeriodChange = ({ year: y, month: m }) => {
    if (y !== '' && y != null) setGcYear(y);
    if (m !== '' && m != null) setGcMonth(m);
    setApprovedData([]);
    setApprovedLoaded(false);
    resetReview();
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const handleLoadApproved = async () => {
    setLoading(true);
    setApprovedData([]);
    setApprovedLoaded(false);
    resetReview();
    try {
      const { items, meta } = await getApprovedAttendance(month, year, getTargetEmployeeIds());
      const approved = (items || []).filter((r) => !r.isRejected);
      setApprovedData(approved);
      setApprovedLoaded(true);
      if (!items?.length) {
        const status = await getPayrollMonthStatus(month, year).catch(() => null);
        setMonthStatus(status);
        const period = formatYearMonthEthiopic(meta?.yearMonth || monthYearKey);
        if (meta?.approvedTotal > 0 && meta?.pendingCount === 0) {
          showMsg(
            'success',
            `All ${meta.approvedTotal} approved employee(s) already have payroll for ${period}.`
          );
        } else if (meta?.approvedTotal === 0) {
          showMsg(
            'error',
            `No HR-approved attendance for ${period}. Approve attendance in HR for this exact month, then reload.`
          );
        } else {
          showMsg('error', `No pending approved attendance for ${period}.`);
        }
      } else {
        await refreshMonthStatus();
      }
    } catch (e) {
      showMsg('error', e.message || 'Failed to load approved attendance');
    } finally {
      setLoading(false);
    }
  };

  const handlePreviewSalaries = async () => {
    if (!approvedData.length) {
      showMsg('error', 'Load approved attendance first (Step 1).');
      return;
    }
    setLoading(true);
    resetReview();
    try {
      const data = await previewPayroll(month, year, getTargetEmployeeIds());
      setSalaryPreview(data);
      if (!data?.lines?.length) showMsg('error', 'No salary lines to review for this period.');
      else {
        showMsg('success', `Salary preview ready for ${data.lines.length} employee(s). Review before generating.`);
        await refreshMonthStatus();
      }
    } catch (e) {
      showMsg('error', e.message || 'Failed to preview salaries');
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePayroll = async () => {
    if (!reviewConfirmed || !salaryPreview?.lines?.length) {
      showMsg('error', 'Review salaries in Step 2 and confirm before generating payroll.');
      return;
    }
    setLoading(true);
    try {
      const previewIds = (salaryPreview?.lines ?? []).map((l) => Number(l.employeeId));
      const targetIds =
        getTargetEmployeeIds() ||
        (previewIds.length === 1 ? previewIds : null);
      const result = await generateCustomPayroll(month, year, targetIds);
      await refreshMonthStatus();
      const generatedIds = result?.employeeIds ?? targetIds ?? [];
      setApprovedData((prev) =>
        prev.filter((r) => !generatedIds.includes(Number(r.employeeId)))
      );
      setSalaryPreview((prev) =>
        prev
          ? {
              ...prev,
              lines: (prev.lines ?? []).filter(
                (l) => !generatedIds.includes(Number(l.employeeId))
              ),
            }
          : prev
      );
      resetReview();
      const count = result?.employeeCount ?? generatedIds.length;
      showMsg(
        'success',
        `Payroll calculated for ${count} employee(s) and sent to HR for approval. Employees will be notified after approval.`
      );
      alert(`✅ Success: Payroll calculated for ${count} employee(s) and sent to HR for approval.`);
    } catch (e) {
      showMsg('error', e.message || 'Failed to generate payroll');
      alert(`❌ Error: ${e.message || 'Failed to generate payroll'}`);
    } finally {
      setLoading(false);
    }
  };

  const downloadBlob = (blob, filename) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handlePreviewExport = async () => {
    setLoading(true);
    setExportPreview(null);
    try {
      const data = await previewSalaryExport(`${year}-${month}`, getExportEmployeeIds());
      setExportPreview(data);
      if (!data?.rows?.length) {
        showMsg('error', data?.message || 'Nothing ready to export for this period.');
      } else {
        showMsg(
          'success',
          `Export preview: ${data.employeeCount} HR-approved employee(s) ready.`
        );
      }
    } catch (e) {
      showMsg('error', e.message || 'Failed to load export preview');
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = async () => {
    if (!exportPreview?.rows?.length) {
      showMsg('error', 'Click “Preview what will be exported” first.');
      return;
    }
    setLoading(true);
    try {
      const blob = await exportMonthlySalaryExcel(`${year}-${month}`, getExportEmployeeIds());
      const suffix = exportPreview.exportType === 'custom' ? '_custom' : '';
      downloadBlob(blob, `payroll_${year}-${month}${suffix}.xlsx`);
      showMsg('success', `Exported ${exportPreview.employeeCount} employee(s) to Excel.`);
      const refreshed = await previewSalaryExport(`${year}-${month}`, getExportEmployeeIds());
      setExportPreview(refreshed);
    } catch (e) {
      showMsg('error', e.message || 'Failed to export Excel');
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!exportPreview?.rows?.length) {
      showMsg('error', 'Click “Preview what will be exported” first.');
      return;
    }
    setLoading(true);
    try {
      const blob = await exportMonthlySalaryPdf(`${year}-${month}`, getExportEmployeeIds());
      const suffix = exportPreview.exportType === 'custom' ? '_custom' : '';
      downloadBlob(blob, `payroll_${year}-${month}${suffix}.pdf`);
      showMsg('success', `Exported ${exportPreview.employeeCount} employee(s) to PDF.`);
      const refreshed = await previewSalaryExport(`${year}-${month}`, getExportEmployeeIds());
      setExportPreview(refreshed);
    } catch (e) {
      showMsg('error', e.message || 'Failed to export PDF');
    } finally {
      setLoading(false);
    }
  };

  const monthYearLabel = periodLabel;
  const monthName = periodLabel;
  const scopeLabel = selectedEmployee ? selectedEmployee.name : 'All employees';

  const payrollProgress =
    monthStatus?.approvedCount > 0
      ? `${monthStatus.generatedCount} / ${monthStatus.approvedCount} processed` +
        (monthStatus.pendingCount > 0 ? ` · ${monthStatus.pendingCount} pending` : '') +
        (monthStatus.draftCount > 0 ? ` · ${monthStatus.draftCount} awaiting HR` : '') +
        (monthStatus.adminApproved ? ' · HR approved' : '') +
        (monthStatus.adminRejected ? ' · HR rejected' : '') +
        (monthStatus.rejectedDetailCount > 0 ? ` · ${monthStatus.rejectedDetailCount} rejected` : '')
      : null;

  return (
    <div className="payroll-container">
      <div className="payroll-header">
        <div>
          <h2>New Payroll Processing</h2>
        </div>
      </div>

      <div className="payroll-top-bar">
        <div className="payroll-period-strip">
          <p className="payroll-top-label">
            <FaCalendarAlt /> Payroll Period
          </p>
          <div className="payroll-period-controls">
            <GcMonthPicker
              year={gcYear}
              month={gcMonth}
              onChange={handleEthPeriodChange}
            />
          </div>
        </div>

        <div className="payroll-employee-search">
          <p className="payroll-top-label">
            <FaUser /> Find Employee <span className="payroll-optional"></span>
          </p>
          <div className="payroll-search-wrap">
            <FaSearch className="payroll-search-icon" aria-hidden="true" />
            <input
              type="text"
              className="payroll-input payroll-search-input"
              placeholder="Search by name, ID, or email…"
              value={employeeSearch}
              onChange={e => {
                setEmployeeSearch(e.target.value);
                setShowSearchResults(true);
                if (!e.target.value.trim()) handleClearEmployee();
              }}
              onFocus={() => setShowSearchResults(true)}
              aria-label="Search employee"
              autoComplete="off"
            />
            {(employeeSearch || selectedEmployeeId) && (
              <button
                type="button"
                className="payroll-search-clear"
                onClick={handleClearEmployee}
                aria-label="Clear employee filter"
              >
                <FaTimes />
              </button>
            )}
          </div>

          {showSearchResults && employeeSearch.trim() && !selectedEmployeeId && filteredEmployees.length > 0 && (
            <ul className="payroll-search-results" role="listbox">
              {filteredEmployees.map(emp => (
                <li key={emp.id}>
                  <button
                    type="button"
                    className="payroll-search-result-item"
                    onClick={() => handleSelectEmployee(emp)}
                    role="option"
                  >
                    <span className="payroll-result-name">{emp.name}</span>
                    <span className="payroll-result-meta">ID {emp.id}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {showSearchResults && employeeSearch.trim() && !selectedEmployeeId && filteredEmployees.length === 0 && (
            <p className="payroll-search-no-match">No employees match &quot;{employeeSearch}&quot;</p>
          )}

          {selectedEmployee && (
            <div className="payroll-selected-chip">
              <FaUser />
              <span>
                <strong>{selectedEmployee.name}</strong>
                <small>ID {selectedEmployee.id}</small>
              </span>
              <button type="button" onClick={handleClearEmployee} aria-label="Remove employee filter">
                <FaTimes />
              </button>
            </div>
          )}

          {!selectedEmployeeId && !employeeSearch.trim() && (
            <p className="payroll-hint payroll-hint--inline">Leave empty to run payroll for all employees.</p>
          )}
        </div>
      </div>

      <p className="payroll-scope-banner">
        <FaCalendarAlt /> {monthName} {year} · <FaUser /> {scopeLabel}
      </p>

      <div className="payroll-actions-bar">
        {payrollProgress && (
          <span className="payroll-progress-status">{payrollProgress}</span>
        )}
      </div>

      <div className="payroll-progress" aria-hidden="true">
        <div className="payroll-progress-item"><span>1</span><strong>Attendance</strong></div>
        <div className="payroll-progress-item"><span>2</span><strong>Review</strong></div>
        <div className="payroll-progress-item"><span>3</span><strong>Generate</strong></div>
      </div>

      {msg && (
        <div className={`payroll-toast ${msg.type}`} role="alert">
          {msg.type === 'success' ? <FaCheckCircle /> : '⚠️'} {msg.text}
        </div>
      )}

      {monthStatus?.rejectedDetailCount > 0 && (
        <div className="payroll-rejection-banner" role="alert">
          <FaExclamationTriangle />
          <div className="payroll-rejection-banner-text">
            <strong>{monthStatus.rejectedDetailCount} rejected salary row(s) this period</strong>
            <p>Open <strong>Rejected Salaries</strong> in the sidebar to edit and resubmit them to HR.</p>
          </div>
        </div>
      )}

      <div className="payroll-body">
        <div className="payroll-card">
          <div className="payroll-step-header">
            <span className="payroll-step-badge">Step 1</span>
            <span className="payroll-step-title">View Approved Attendance</span>

          </div>
          <button
            type="button"
            className="payroll-btn primary"
            disabled={loading}
            onClick={handleLoadApproved}
          >
            <FaUsers /> Load Approved Attendance
          </button>
          {approvedData.length > 0 && (
            <div className="payroll-approved-list">
              {approvedData.map(row => (
                <div key={row.employeeId} className="payroll-approved-row">
                  <span className="payroll-approved-name">
                    {row.employeeName ||
                      employees.find((e) => String(e.id) === String(row.employeeId))?.name ||
                      `Employee #${row.employeeId}`}
                  </span>
                  <span className="payroll-approved-badge">
                    <FaCheckCircle /> {row.approvalStatus}
                  </span>
                  <span className="payroll-approved-days">{row.attendance?.length ?? 0} records</span>
                </div>
              ))}
            </div>
          )}
          {approvedLoaded && !approvedData.length ? (
            <div className="payroll-empty-state">
              <FaClipboardList />
              {monthStatus?.approvedCount > 0 && monthStatus?.pendingCount === 0
                ? `Everyone with approved attendance already has payroll for ${monthYearLabel}.`
                : monthStatus?.approvedCount === 0
                  ? `No HR-approved attendance for ${monthYearLabel}. Match this period with HR approval, then reload.`
                  : `No pending approved attendance for ${scopeLabel} in ${monthName} ${year}.`}
            </div>
          ) : null}
        </div>

        <div className="payroll-card">
          <div className="payroll-step-header">
            <span className="payroll-step-badge step2">Step 2</span>
            <span className="payroll-step-title">Review Salaries</span>
            <span className="payroll-step-desc">Preview net pay for each employee before saving payroll</span>
          </div>
          <button
            className="payroll-btn"
            disabled={loading || !approvedData.length}
            onClick={handlePreviewSalaries}
          >
            <FaClipboardList /> Calculate &amp; Preview Salaries
          </button>
          {salaryPreview?.lines?.length > 0 && (
            <>
              <div className="payroll-review-table-wrap">
                <table className="payroll-review-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Policy</th>
                      <th>Base</th>
                      <th>Gross</th>
                      <th>Bonus</th>
                      <th>Deductions</th>
                      <th>Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaryPreview.lines.map((row) => (
                      <tr key={row.employeeId}>
                        <td>{row.employeeName}</td>
                        <td>{row.salaryPolicy}</td>
                        <td>{formatEtb(row.baseSalary)}</td>
                        <td>{formatEtb(row.gross)}</td>
                        <td>{formatEtb(row.bonus)}</td>
                        <td>{formatEtb(row.deductions)}</td>
                        <td className="payroll-review-net">{formatEtb(row.netSalary)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={6}><strong>Total</strong></td>
                      <td className="payroll-review-net">
                        <strong>{formatEtb(salaryPreview.totals?.netSalary)}</strong>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <label className="payroll-review-confirm">
                <input
                  type="checkbox"
                  checked={reviewConfirmed}
                  onChange={(e) => setReviewConfirmed(e.target.checked)}
                />
                I have reviewed these salary amounts and approve generating payroll for {monthYearLabel}.
              </label>
            </>
          )}
        </div>

        <div className="payroll-card">
          <div className="payroll-step-header">
            <span className="payroll-step-badge step3">Step 3</span>
            <span className="payroll-step-title">Generate Payroll</span>
            <span className="payroll-step-desc">Save payroll after review — uses the amounts shown above</span>
          </div>
          <div className="payroll-btn-row">
            <button
              className="payroll-btn primary"
              disabled={loading || !reviewConfirmed || !salaryPreview?.lines?.length}
              onClick={handleGeneratePayroll}
              title={!reviewConfirmed ? 'Complete salary review first' : undefined}
            >
              <FaCalculator /> Generate Payroll for {monthYearLabel}
            </button>
          </div>
          <PayrollExportPreview
            preview={exportPreview}
            loading={loading}
            onLoadPreview={handlePreviewExport}
            onExportExcel={handleExportExcel}
            onExportPdf={handleExportPdf}
            monthLabel={monthName}
            scopeLabel={scopeLabel}
          />
          {monthStatus?.draftCount > 0 && (
            <p className="payroll-hint" style={{ marginTop: 12 }}>
              {monthStatus.draftCount} calculated salary row(s) waiting for HR approval in Payroll Approval.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default PayrollWorkflow;
