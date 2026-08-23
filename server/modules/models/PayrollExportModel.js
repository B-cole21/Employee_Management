'use strict';

class PayrollExportModel {
  constructor(db) {
    this.db = db;
  }

  async getExportedEmployeeIds(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT employee_id FROM payroll_salary_export_lines WHERE \`year_month\` = ?`,
      [yearMonth]
    );
    return rows.map((r) => Number(r.employee_id));
  }

  async recordExport({ yearMonth, exportType, exportedBy, lines }) {
    const [result] = await this.db.execute(
      `INSERT INTO payroll_salary_exports (\`year_month\`, export_type, exported_by, employee_count)
       VALUES (?, ?, ?, ?)`,
      [yearMonth, exportType, Number(exportedBy), lines.length]
    );
    const exportId = result.insertId;
    for (const line of lines) {
      await this.db.execute(
        `INSERT INTO payroll_salary_export_lines
           (export_id, \`year_month\`, employee_id, payroll_detail_id)
         VALUES (?, ?, ?, ?)`,
        [exportId, yearMonth, Number(line.employeeId), Number(line.payrollDetailId)]
      );
    }
    return exportId;
  }
}

module.exports = PayrollExportModel;
