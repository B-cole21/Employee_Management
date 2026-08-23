import React, { useEffect, useState } from 'react';
import { FaCalendarAlt, FaHistory } from 'react-icons/fa';
import {
  getPayrollArchiveMonths,
  previewSalaryExport,
  exportMonthlySalaryExcel,
  exportMonthlySalaryPdf,
} from '../../api/client';
import PayrollExportPreview from './PayrollExportPreview';
import {
  formatYearMonthEthiopic,
  payrollApiParams,
  ethiopianFromPayrollYearMonth,
} from '../../utils/payrollPeriod';
import GcMonthPicker from '../../components/GcMonthPicker';
import './PayrollWorkflow.css';
import './PayrollSalaryArchive.css';
import './PayrollExportPreview.css';

const PayrollSalaryArchive = () => {
  const init = getInitialEthiopianPayrollPeriod();
  const [gcYear, setGcYear] = useState(init.year);
  const [gcMonth, setGcMonth] = useState(init.month);
  const { yearMonth: month } = payrollApiParams(gcYear, gcMonth);
  const [availableMonths, setAvailableMonths] = useState([]);
  const [exportPreview, setExportPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState(null);

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 6000);
  };

  useEffect(() => {
    getPayrollArchiveMonths()
      .then((months) => {
        setAvailableMonths(months);
        if (months.length) {
          const pick = months[0];
          const eth = ethiopianFromPayrollYearMonth(pick);
          if (eth) {
            setEthYear(eth.year);
            setEthMonth(eth.month);
          }
        }
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    setExportPreview(null);
  }, [month]);

  const monthLabel = formatYearMonthEthiopic(month);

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
      const data = await previewSalaryExport(month, null, { archive: true });
      setExportPreview(data);
      if (!data?.rows?.length) {
        showMsg('error', data?.message || 'No salaries found for this month.');
      } else {
        showMsg(
          'success',
          `${data.employeeCount} employee(s) with HR-approved salary for ${monthLabel}.`
        );
      }
    } catch (e) {
      showMsg('error', e.message || 'Failed to load preview');
    } finally {
      setLoading(false);
    }
  };

  const handleExportExcel = async () => {
    if (!exportPreview?.rows?.length) {
      showMsg('error', 'Preview the export first.');
      return;
    }
    setLoading(true);
    try {
      const blob = await exportMonthlySalaryExcel(month, null, { archive: true });
      downloadBlob(blob, `payroll_archive_${month}.xlsx`);
      showMsg('success', `Downloaded Excel for ${monthLabel}.`);
      const refreshed = await previewSalaryExport(month, null, { archive: true });
      setExportPreview(refreshed);
    } catch (e) {
      showMsg('error', e.message || 'Failed to export Excel');
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!exportPreview?.rows?.length) {
      showMsg('error', 'Preview the export first.');
      return;
    }
    setLoading(true);
    try {
      const blob = await exportMonthlySalaryPdf(month, null, { archive: true });
      downloadBlob(blob, `payroll_archive_${month}.pdf`);
      showMsg('success', `Downloaded PDF for ${monthLabel}.`);
      const refreshed = await previewSalaryExport(month, null, { archive: true });
      setExportPreview(refreshed);
    } catch (e) {
      showMsg('error', e.message || 'Failed to export PDF');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="payroll-container psa-page">
      <header className="payroll-header">
        <div>
          <h2>
            <FaHistory aria-hidden style={{ marginRight: 10, verticalAlign: '-2px' }} />
            Past Month Salary Export
          </h2>
          <p className="payroll-subtitle">
            Download salary reports for previous months. Every employee with an HR-approved
            payslip is included. Bank details appear in the Excel file only.
          </p>
        </div>
        <span className="payroll-period-badge">
          <FaCalendarAlt aria-hidden />
          {monthLabel}
        </span>
      </header>

      <div className="psa-body">
        {msg && (
          <div className={`psa-msg psa-msg--${msg.type}`} role="status">
            {msg.text}
          </div>
        )}

        <div className="psa-month-panel payroll-card">
          <p className="psa-label">
            <FaCalendarAlt aria-hidden />
            Select payroll month
          </p>

          <div className="psa-month-toolbar">
            <div className="psa-month-picker-wrap">
              <label className="psa-month-picker-label">Payroll period</label>
              <GcMonthPicker
                year={gcYear}
                month={gcMonth}
                onChange={({ year: y, month: m }) => {
                  if (y !== '' && y != null) setGcYear(y);
                  if (m !== '' && m != null) setGcMonth(m);
                }}
              />
            </div>

            {availableMonths.length > 0 && (
              <div className="psa-quick-months">
                <span className="psa-quick-label">Quick pick — months with payroll data</span>
                <div className="psa-quick-btns" role="listbox" aria-label="Months with payroll">
                  {availableMonths.slice(0, 12).map((ym) => (
                    <button
                      key={ym}
                      type="button"
                      role="option"
                      aria-selected={month === ym}
                      className={`psa-quick-btn${month === ym ? ' active' : ''}`}
                      onClick={() => {
                        const eth = ethiopianFromPayrollYearMonth(ym);
                        if (eth) {
                          setEthYear(eth.year);
                          setEthMonth(eth.month);
                        }
                      }}
                    >
                      {formatYearMonthEthiopic(ym)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="psa-period-badge">
            Selected period:
            <strong>{monthLabel}</strong>
            <span className="psa-period-code">({month})</span>
          </div>

          <PayrollExportPreview
            preview={exportPreview}
            loading={loading}
            onLoadPreview={handlePreviewExport}
            onExportExcel={handleExportExcel}
            onExportPdf={handleExportPdf}
            monthLabel={monthLabel}
            scopeLabel="All employees with HR-approved salary this month"
            archiveMode
          />
        </div>
      </div>
    </div>
  );
};

export default PayrollSalaryArchive;
