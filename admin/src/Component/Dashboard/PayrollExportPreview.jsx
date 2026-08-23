import React from 'react';
import { FaDownload, FaEye } from 'react-icons/fa';
import { formatEtb } from '../../utils/currency';
import './PayrollExportPreview.css';

/**
 * Shows payroll export preview and download actions (HR-finalized only).
 */
const PayrollExportPreview = ({
  preview,
  loading,
  onLoadPreview,
  onExportExcel,
  onExportPdf,
  monthLabel,
  scopeLabel,
  archiveMode = false,
}) => {
  const hasRows = preview?.rows?.length > 0;

  const exportTypeLabel =
    preview?.exportType === 'archive'
      ? 'Archive export'
      : preview?.exportType === 'custom'
        ? 'Custom export'
        : 'Monthly export';

  return (
    <div
      className={`payroll-export-preview${archiveMode ? ' payroll-export-preview--archive' : ''}`}
    >
      <div className="payroll-export-preview-header">
        <p className="payroll-export-preview-title">
          <FaEye aria-hidden /> Export salary report
        </p>
      
        <button
          type="button"
          className="payroll-btn"
          disabled={loading}
          onClick={onLoadPreview}
        >
          <FaEye /> Preview what will be exported
        </button>
      </div>

      {preview && (
        <div className="payroll-export-preview-body">
          {preview.message && !hasRows && (
            <p className="payroll-export-preview-empty" role="status">
              {preview.message}
            </p>
          )}

          

          {preview.skippedNotFinalized?.length > 0 && (
            <div className="payroll-export-skipped payroll-export-skipped--warn">
              <strong>Not HR-approved yet (skipped):</strong>{' '}
              {preview.skippedNotFinalized.map((s) => s.name || `#${s.employeeId}`).join(', ')}
            </div>
          )}

          {hasRows && (
            <>
              <p className="payroll-export-preview-summary">
                <strong>{preview.employeeCount}</strong> employee(s) · {exportTypeLabel} ·{' '}
                Total net: <strong>{formatEtb(preview.totals?.netSalary)}</strong>
                {monthLabel ? ` · ${monthLabel}` : ''}
              </p>
              <div className="payroll-review-table-wrap">
                <table className="payroll-review-table payroll-export-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name</th>
                      <th>Paid days</th>
                      <th>Gross</th>
                      <th>Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.employeeId}>
                        <td>{row.employeeId}</td>
                        <td>{row.name}</td>
                        <td>{row.paidDays}</td>
                        <td>{formatEtb(row.gross)}</td>
                        <td className="payroll-review-net">{formatEtb(row.netSalary)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4}>
                        <strong>Total net</strong>
                      </td>
                      <td className="payroll-review-net">
                        <strong>{formatEtb(preview.totals?.netSalary)}</strong>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="payroll-btn-row">
                <button
                  type="button"
                  className="payroll-btn primary"
                  disabled={loading}
                  onClick={onExportExcel}
                >
                  <FaDownload /> Download Excel
                </button>
                <button
                  type="button"
                  className="payroll-btn"
                  disabled={loading}
                  onClick={onExportPdf}
                >
                  <FaDownload /> Download PDF
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default PayrollExportPreview;
