'use strict';

const ExcelJS = require('exceljs');
const { SQL_NAME_E } = require('../core/employeeName');
const PDFDocument = require('pdfkit');
const { ValidationError, InvalidOperationError } = require('../core/AppError');
const { formatYearMonthEthiopic } = require('../core/dateUtils');

class PayrollExportService {
  constructor(db, payrollExportModel) {
    this.db = db;
    this.exportModel = payrollExportModel;
  }

  _parseEmployeeIds(raw) {
    if (raw == null || raw === '') return null;
    const ids = String(raw)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    return ids.length ? [...new Set(ids)] : null;
  }

  async _fetchPayrollRows(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT
         pd.id AS payroll_detail_id,
         e.emp_id AS employeeId,
         ${SQL_NAME_E} AS name,
         e.bank_name AS bank_name,
         e.account_holder_name AS account_holder_name,
         e.account_number AS account_number,
         pd.base_salary,
         pd.paid_days,
         pd.absent_days,
         pd.gross,
         pd.bonus,
         pd.deductions,
         pd.net_salary,
         pd.status AS detail_status,
         pr.status AS payroll_status,
         pr.admin_status
       FROM payroll_run pr
       JOIN payroll_detail pd ON pd.payroll_run_id = pr.id
       JOIN employees e ON e.emp_id = pd.employee_id
        WHERE pr.\`year_month\` = ? AND pd.status = 'finalized'
        ORDER BY e.first_name ASC, e.last_name ASC`,
      [yearMonth]
    );
    return rows;
  }

  _mapExportRow(r, yearMonth) {
    const accountRaw = r.account_number ?? r.accountNumber ?? '';
    return {
      payrollDetailId: r.payroll_detail_id,
      employeeId: r.employeeId,
      name: r.name || '',
      bankName: String(r.bank_name ?? r.bankName ?? '').trim(),
      accountHolderName: String(r.account_holder_name ?? r.accountHolderName ?? '').trim(),
      accountNumber: accountRaw === null || accountRaw === undefined ? '' : String(accountRaw).trim(),
      payrollStatus: r.detail_status || 'draft',
      baseSalary: Number(r.base_salary || 0),
      paidDays: Number(r.paid_days || 0),
      absentDays: Number(r.absent_days || 0),
      gross: Number(r.gross || 0),
      bonus: Number(r.bonus || 0),
      deductions: Number(r.deductions || 0),
      netSalary: Number(r.net_salary || 0),
      month: yearMonth,
      runStatus: r.payroll_status,
      adminStatus: r.admin_status,
    };
  }

  _isArchiveMode(archive) {
    return archive === true || archive === 1 || archive === '1' || archive === 'true';
  }

  /** Months that have at least one HR-finalized payroll row (for archive month picker). */
  async listArchiveMonths() {
    const [rows] = await this.db.execute(
      `SELECT DISTINCT pr.\`year_month\` AS ym
       FROM payroll_run pr
       JOIN payroll_detail pd ON pd.payroll_run_id = pr.id
       WHERE pd.status = 'finalized'
       ORDER BY pr.\`year_month\` DESC`
    );
    return rows.map((r) => r.ym);
  }

  /**
   * Resolve rows eligible for export.
   * - Only HR-finalized payslips (pd.status = 'finalized')
   * - custom: explicit employeeIds; monthly: skip employees already exported this month
   * - archive: all finalized for month (past months, re-download anytime, no export tracking)
   */
  async resolveExportBundle(yearMonth, { employeeIds: employeeIdsRaw, archive } = {}) {
    if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
      throw new ValidationError('month is required in format YYYY-MM');
    }

    const isArchive = this._isArchiveMode(archive);
    const requestedIds = isArchive ? null : this._parseEmployeeIds(employeeIdsRaw);
    let exportType = isArchive ? 'archive' : requestedIds?.length ? 'custom' : 'monthly';
    const allRows = await this._fetchPayrollRows(yearMonth);

    if (!allRows.length) {
      return {
        yearMonth,
        exportType,
        rows: [],
        skippedNotFinalized: [],
        skippedAlreadyExported: [],
        message: 'No payroll data for this month. Generate payroll and have HR approve first.',
      };
    }

    const exportedSet = isArchive
      ? new Set()
      : new Set(await this.exportModel.getExportedEmployeeIds(yearMonth));
    const skippedNotFinalized = [];
    const skippedAlreadyExported = [];
    const eligible = [];

    for (const r of allRows) {
      const row = this._mapExportRow(r, yearMonth);
      const empId = Number(row.employeeId);

      if (requestedIds && !requestedIds.includes(empId)) {
        continue;
      }

      if (row.payrollStatus !== 'finalized') {
        if (isArchive || !requestedIds || requestedIds.includes(empId)) {
          skippedNotFinalized.push({
            employeeId: empId,
            name: row.name,
            status: row.payrollStatus,
          });
        }
        continue;
      }

      if (!isArchive && exportedSet.has(empId)) {
        skippedAlreadyExported.push({
          employeeId: empId,
          name: row.name,
        });
        continue;
      }

      if (isArchive) {
        eligible.push(row);
      } else if (!requestedIds && exportType === 'monthly') {
        eligible.push(row);
      } else if (requestedIds) {
        eligible.push(row);
      }
    }

    if (exportType === 'custom' && requestedIds) {
      const inPayroll = new Set(allRows.map((r) => Number(r.employeeId)));
      const foundIds = new Set(eligible.map((r) => r.employeeId));
      for (const id of requestedIds) {
        if (!inPayroll.has(id)) {
          if (!skippedNotFinalized.some((s) => s.employeeId === id)) {
            skippedNotFinalized.push({
              employeeId: id,
              name: `Employee #${id}`,
              status: 'no_payroll',
            });
          }
          continue;
        }
        if (
          !foundIds.has(id) &&
          !skippedNotFinalized.some((s) => s.employeeId === id) &&
          exportedSet.has(id)
        ) {
          const name =
            allRows.find((r) => Number(r.employeeId) === id)?.name || `Employee #${id}`;
          if (!skippedAlreadyExported.some((s) => s.employeeId === id)) {
            skippedAlreadyExported.push({ employeeId: id, name: name || '' });
          }
        }
      }
    }

    const totals = eligible.reduce(
      (acc, r) => ({
        gross: acc.gross + r.gross,
        bonus: acc.bonus + r.bonus,
        deductions: acc.deductions + r.deductions,
        netSalary: acc.netSalary + r.netSalary,
      }),
      { gross: 0, bonus: 0, deductions: 0, netSalary: 0 }
    );

    let message = null;
    if (!eligible.length) {
      if (isArchive) {
        message = 'No HR-approved salaries found for this month.';
      } else if (skippedAlreadyExported.length && exportType === 'monthly') {
        message =
          'All HR-approved salaries for this month were already exported. Use custom export only for new employees not yet exported.';
      } else if (skippedNotFinalized.length) {
        message =
          'No HR-approved (finalized) salaries ready to export. Wait for HR approval in Payroll Approval.';
      } else {
        message = 'No employees match this export.';
      }
    }

    return {
      yearMonth,
      exportType,
      rows: eligible,
      skippedNotFinalized,
      skippedAlreadyExported,
      employeeCount: eligible.length,
      totals,
      message,
    };
  }

  async previewExport(yearMonth, options = {}) {
    return this.resolveExportBundle(yearMonth, options);
  }

  async getExportRows(yearMonth, options = {}) {
    const bundle = await this.resolveExportBundle(yearMonth, options);
    if (!bundle.rows.length) {
      return { bundle, rows: null };
    }
    return { bundle, rows: bundle.rows };
  }

  shouldRecordExport(bundle) {
    return bundle?.exportType !== 'archive';
  }

  async recordExport(bundle, exportedBy) {
    if (!this.shouldRecordExport(bundle)) return null;
    if (!bundle?.rows?.length) {
      throw new InvalidOperationError('Nothing to record — export had no rows');
    }
    await this.exportModel.recordExport({
      yearMonth: bundle.yearMonth,
      exportType: bundle.exportType,
      exportedBy,
      lines: bundle.rows.map((r) => ({
        employeeId: r.employeeId,
        payrollDetailId: r.payrollDetailId,
      })),
    });
  }

  async _getWorkingDays() {
    try {
      const [rows] = await this.db.execute(
        `SELECT setting_value FROM admin_settings WHERE setting_key = 'payroll_working_days' LIMIT 1`
      );
      const n = Number(rows[0]?.setting_value);
      return Number.isFinite(n) && n > 0 ? n : 26;
    } catch {
      return 26;
    }
  }

  /** Monthly salary report for SalaryReport UI (HR-finalized only). */
  async getMonthlySalaryReport(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT
         e.emp_id AS employeeId,
         ${SQL_NAME_E} AS name,
         pd.base_salary,
         pd.paid_days,
         pd.present_days,
         pd.late_days,
         pd.half_days,
         pd.leave_approved_days,
         pd.absent_days,
         pd.gross,
         pd.bonus,
         pd.net_salary,
         pd.status AS detail_status
       FROM payroll_run pr
       JOIN payroll_detail pd ON pd.payroll_run_id = pr.id
       JOIN employees e ON e.emp_id = pd.employee_id
       WHERE pr.\`year_month\` = ? AND pd.status = 'finalized'
       ORDER BY e.first_name ASC, e.last_name ASC`,
      [yearMonth]
    );

    const workingDays = await this._getWorkingDays();
    if (!rows.length) {
      return { workingDays, data: [] };
    }

    return {
      workingDays,
      data: rows.map((r) => ({
        employeeId: r.employeeId,
        name: r.name || '',
        baseSalary: Number(r.base_salary || 0),
        salaryAmount: Number(r.gross || 0),
        bonusAmount: Number(r.bonus || 0),
        totalAmount: Number(r.net_salary || 0),
        paidDays: Number(r.paid_days || 0),
        presentDays: Number(r.present_days || 0),
        lateDays: Number(r.late_days || 0),
        halfDays: Number(r.half_days || 0),
        leaveDays: Number(r.leave_approved_days || 0),
        absentDays: Number(r.absent_days || 0),
      })),
    };
  }

  async buildExcel(yearMonth, rows) {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(`Payroll ${formatYearMonthEthiopic(yearMonth)}`);

    const headers = [
      'Employee ID',
      'Name',
      'Account Holder Name',
      'Bank',
      'Account Number',
      'Month',
      'Paid Days',
      'Base Salary (ETB)',
      'Gross (ETB)',
      'Bonus (ETB)',
      'Deductions (ETB)',
      'Net Salary (ETB)',
    ];
    const colWidths = [12, 24, 26, 30, 22, 10, 10, 16, 14, 12, 14, 14];
    headers.forEach((_, i) => {
      sheet.getColumn(i + 1).width = colWidths[i];
    });

    sheet.addRow(headers);
    sheet.getRow(1).font = { bold: true };

    const accountColIndex = headers.indexOf('Account Number') + 1;

    for (const r of rows) {
      const dataRow = sheet.addRow([
        r.employeeId,
        r.name || '',
        r.accountHolderName || '',
        r.bankName || '',
        r.accountNumber != null && r.accountNumber !== '' ? String(r.accountNumber) : '',
        r.month || yearMonth,
        r.paidDays ?? 0,
        r.baseSalary ?? 0,
        r.gross ?? 0,
        r.bonus ?? 0,
        r.deductions ?? 0,
        r.netSalary ?? 0,
      ]);
      dataRow.getCell(accountColIndex).numFmt = '@';
    }

    return workbook.xlsx.writeBuffer();
  }

  async buildPdf(yearMonth, rows, { exportType } = {}) {
    const typeLabel =
      exportType === 'archive' ? 'Archive' : exportType === 'custom' ? 'Custom' : 'Monthly';
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(16).text(`${typeLabel} Payroll Export — ${formatYearMonthEthiopic(yearMonth)}`, { align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(9).fillColor('#444').text(
        `HR-approved salaries only · Generated ${new Date().toLocaleString()} · ${rows.length} employee(s)`,
        { align: 'center' }
      );
      doc.moveDown(1);
      doc.fillColor('#000');

      const cols = [
        { label: 'ID', w: 32 },
        { label: 'Name', w: 72 },
        { label: 'Holder', w: 72 },
        { label: 'Bank', w: 78 },
        { label: 'Account', w: 72 },
        { label: 'Net (ETB)', w: 58 },
      ];

      let y = doc.y;
      let x = 40;
      doc.fontSize(8).font('Helvetica-Bold');
      cols.forEach((c) => {
        doc.text(c.label, x, y, { width: c.w, lineBreak: false });
        x += c.w;
      });
      y += 14;
      doc.font('Helvetica').fontSize(7);

      for (const r of rows) {
        if (y > 520) {
          doc.addPage({ layout: 'landscape', margin: 40 });
          y = 40;
        }
        x = 40;
        const cells = [
          String(r.employeeId),
          r.name,
          r.accountHolderName || '—',
          r.bankName || '—',
          r.accountNumber || '—',
          Number(r.netSalary).toLocaleString('en-US', { minimumFractionDigits: 2 }),
        ];
        cells.forEach((text, i) => {
          doc.text(String(text).slice(0, 42), x, y, { width: cols[i].w, lineBreak: false });
          x += cols[i].w;
        });
        y += 12;
      }

      doc.end();
    });
  }
}

module.exports = PayrollExportService;
