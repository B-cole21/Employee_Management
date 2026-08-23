import React, { useEffect, useMemo, useState } from 'react';
import { FaSync, FaCalculator, FaUsers, FaCalendarCheck, FaDollarSign, FaGift } from 'react-icons/fa';
import {
  getMonthlySalary,
  generateMonthlySalary,
  generateCustomPayroll,
  previewSalaryExport,
  exportMonthlySalaryExcel,
  exportMonthlySalaryPdf,
  getEmployees,
} from '../../api/client';
import PayrollExportPreview from './PayrollExportPreview';
import './SalaryReport.css';
import './PayrollExportPreview.css';

const SalaryReport = ({ actor = 'ADMIN' }) => {
  const today = new Date();
  const defaultMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const [month, setMonth] = useState(defaultMonth);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState([]);
  const [workingDays, setWorkingDays] = useState(0);
  const [employees, setEmployees] = useState([]);
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [exportPreview, setExportPreview] = useState(null);

  const getExportEmployeeIds = () =>
    selectedEmployees.length > 0 ? selectedEmployees : null;

  useEffect(() => {
    setExportPreview(null);
  }, [month, selectedEmployees]);

  const load = async (m) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getMonthlySalary(m);
      setWorkingDays(res.workingDays);
      setData(res.data || []);
    } catch (e) {
      console.error(e);
      setError(e.message || 'Failed to load salary report');
      setData([]);
      setWorkingDays(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(month); }, [month]);
  useEffect(() => {
    getEmployees().then(list => setEmployees(list || [])).catch(console.error);
  }, []);

  const totals = useMemo(() => ({
    totalSalary:   data.reduce((s, r) => s + Number(r.salaryAmount || 0), 0),
    totalBonus:    data.reduce((s, r) => s + Number(r.bonusAmount || 0), 0),
    totalGross:    data.reduce((s, r) => s + Number(r.totalAmount || r.salaryAmount || 0), 0),
    totalPaidDays: data.reduce((s, r) => s + Number(r.paidDays || 0), 0),
  }), [data]);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const [year, monthNum] = month.split('-');
      if (selectedEmployees.length > 0) await generateCustomPayroll(monthNum, year, selectedEmployees);
      else await generateMonthlySalary(month);
      await load(month);
      alert(selectedEmployees.length > 0 ? 'Custom payroll generated.' : 'Monthly salaries generated.');
    } catch (e) { alert(e.message || 'Failed to generate salary'); }
    finally { setLoading(false); }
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
      const data = await previewSalaryExport(month, getExportEmployeeIds());
      setExportPreview(data);
      if (!data?.rows?.length) {
        alert(data?.message || 'Nothing ready to export for this period.');
      }
    } catch (e) {
      alert(e.message || 'Failed to load export preview');
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = async () => {
    if (!exportPreview?.rows?.length) {
      alert('Preview the export first.');
      return;
    }
    setLoading(true);
    try {
      const blob = await exportMonthlySalaryExcel(month, getExportEmployeeIds());
      const suffix = exportPreview.exportType === 'custom' ? '_custom' : '';
      downloadBlob(blob, `salary_${month}${suffix}.xlsx`);
      const refreshed = await previewSalaryExport(month, getExportEmployeeIds());
      setExportPreview(refreshed);
    } catch (e) {
      alert(e.message || 'Failed to export Excel');
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!exportPreview?.rows?.length) {
      alert('Preview the export first.');
      return;
    }
    setLoading(true);
    try {
      const blob = await exportMonthlySalaryPdf(month, getExportEmployeeIds());
      const suffix = exportPreview.exportType === 'custom' ? '_custom' : '';
      downloadBlob(blob, `salary_${month}${suffix}.pdf`);
      const refreshed = await previewSalaryExport(month, getExportEmployeeIds());
      setExportPreview(refreshed);
    } catch (e) {
      alert(e.message || 'Failed to export PDF');
    } finally {
      setLoading(false);
    }
  };

  const exportScopeLabel =
    selectedEmployees.length > 0
      ? `${selectedEmployees.length} selected employee(s)`
      : 'All remaining (not yet exported)';

  return (
    <div className="sr-container">

      {/* ── Header ── */}
      <div className="sr-header">
        <div>
          <h2>Monthly Salary Report</h2>
          <p>Period: <strong>{month}</strong> · {data.length} employee{data.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="sr-controls">
          <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="sr-month-input" />
          <button disabled={loading} onClick={() => load(month)} className="sr-btn"><FaSync /> Refresh</button>
          {actor === 'PAYROLL_OFFICER' && (
            <button disabled={loading} onClick={handleGenerate} className="sr-btn primary">
              <FaCalculator /> Generate
            </button>
          )}
        </div>
      </div>

      {/* ── Custom selection (payroll officer only) ── */}
      {actor === 'PAYROLL_OFFICER' && (
        <div className="sr-card sr-export-card">
          <PayrollExportPreview
            preview={exportPreview}
            loading={loading}
            onLoadPreview={handlePreviewExport}
            onExportExcel={handleExportExcel}
            onExportPdf={handleExportPdf}
            monthLabel={month}
            scopeLabel={exportScopeLabel}
          />
        </div>
      )}

      {actor === 'PAYROLL_OFFICER' && (
        <div className="sr-card">
          <p className="sr-card-label">Custom Employee Selection <span>(optional — leave blank for all)</span></p>
          <select multiple value={selectedEmployees.map(String)}
            onChange={e => setSelectedEmployees(Array.from(e.target.selectedOptions).map(o => Number(o.value)))}
            className="sr-multi-select">
            {employees.map(emp => (
              <option key={emp.id} value={emp.id}>{emp.name}</option>
            ))}
          </select>
          {selectedEmployees.length > 0 && (
            <button className="sr-btn" style={{marginTop:8}} onClick={() => setSelectedEmployees([])}>Clear Selection</button>
          )}
        </div>
      )}

      {error && (
        <div className="sr-empty" role="alert">
          <span>⚠️</span>
          <p>{error}</p>
          <small>
            {actor === 'HR_MANAGER'
              ? 'If this persists, ask Payroll to generate payroll for this month first.'
              : 'Try another month or generate payroll for this period.'}
          </small>
        </div>
      )}

      {/* ── Summary stat cards ── */}
      <div className="sr-stats">
        <div className="sr-stat">
          <div className="sr-stat-icon blue"><FaCalendarCheck /></div>
          <div><p className="sr-stat-label">Working Days</p><p className="sr-stat-value">{workingDays}</p></div>
        </div>
        <div className="sr-stat">
          <div className="sr-stat-icon indigo"><FaUsers /></div>
          <div><p className="sr-stat-label">Employees</p><p className="sr-stat-value">{data.length}</p></div>
        </div>
        <div className="sr-stat">
          <div className="sr-stat-icon purple"><FaDollarSign /></div>
          <div><p className="sr-stat-label">Total Base Salary</p><p className="sr-stat-value">{totals.totalSalary.toLocaleString()} ETB</p></div>
        </div>
        <div className="sr-stat">
          <div className="sr-stat-icon amber"><FaGift /></div>
          <div><p className="sr-stat-label">Total Bonuses</p><p className="sr-stat-value">{totals.totalBonus.toLocaleString()} ETB</p></div>
        </div>
        <div className="sr-stat sr-stat-highlight">
          <div className="sr-stat-icon green"><FaDollarSign /></div>
          <div><p className="sr-stat-label">Total Gross Pay</p><p className="sr-stat-value">{totals.totalGross.toLocaleString()} ETB</p></div>
        </div>
      </div>

      {/* ── Employee cards ── */}
      {data.length === 0 ? (
        <div className="sr-empty">
          <span>📊</span>
          <p>No salary data for this period.</p>
          <small>
            {actor === 'HR_MANAGER'
              ? 'Payroll must generate salaries for this month before data appears here.'
              : 'Generate payroll first using the Generate button above.'}
          </small>
        </div>
      ) : (
        <div className="sr-employee-list">
          {data.map(row => (
            <div key={row.employeeId} className="sr-emp-card">

              {/* Employee info */}
              <div className="sr-emp-header">
                <div className="sr-emp-avatar">
                  {(row.name || '?').charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="sr-emp-name">{row.name || `Employee #${row.employeeId}`}</p>
                  <p className="sr-emp-dept">ID #{row.employeeId}</p>
                </div>
                <div className="sr-emp-total">
                  <p className="sr-emp-total-label">Total Pay</p>
                  <p className="sr-emp-total-value">{Number(row.totalAmount || row.salaryAmount || 0).toLocaleString()} ETB</p>
                </div>
              </div>

              {/* Two sections: attendance + salary */}
              <div className="sr-emp-body">

                <div className="sr-section">
                  <p className="sr-section-title">📅 Attendance</p>
                  <div className="sr-att-grid">
                    <div className="sr-att-item present">
                      <span className="sr-att-num">{row.presentDays ?? 0}</span>
                      <span className="sr-att-lbl">Present</span>
                    </div>
                    <div className="sr-att-item late">
                      <span className="sr-att-num">{row.lateDays ?? 0}</span>
                      <span className="sr-att-lbl">Late</span>
                    </div>
                    <div className="sr-att-item half">
                      <span className="sr-att-num">{row.halfDays ?? 0}</span>
                      <span className="sr-att-lbl">Half Day</span>
                    </div>
                    <div className="sr-att-item leave">
                      <span className="sr-att-num">{row.leaveDays ?? 0}</span>
                      <span className="sr-att-lbl">Leave</span>
                    </div>
                    <div className="sr-att-item paid">
                      <span className="sr-att-num">{row.paidDays ?? 0}</span>
                      <span className="sr-att-lbl">Paid Days</span>
                    </div>
                  </div>
                </div>

                <div className="sr-divider" />

                <div className="sr-section">
                  <p className="sr-section-title">💰 Salary Breakdown</p>
                  <div className="sr-salary-rows">
                    <div className="sr-salary-row">
                      <span>Base Salary</span>
                      <strong>{Number(row.baseSalary || 0).toLocaleString()} ETB</strong>
                    </div>
                    <div className="sr-salary-row">
                      <span>Bonus</span>
                      <strong className="amber">{Number(row.bonusAmount || 0).toLocaleString()} ETB</strong>
                    </div>
                    <div className="sr-salary-row total">
                      <span>Gross Pay</span>
                      <strong className="green">{Number(row.totalAmount || row.salaryAmount || 0).toLocaleString()} ETB</strong>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SalaryReport;
