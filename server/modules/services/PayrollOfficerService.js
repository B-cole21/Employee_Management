'use strict';

const { AuthorizationError, InvalidOperationError, NotFoundError, ValidationError } = require('../core/AppError');
const { assertRequired, normalizeYearMonth } = require('../core/validators');
const { formatYearMonthEthiopic } = require('../core/dateUtils');
const { computePayroll, aggregateAttendance } = require('./EthiopianPayrollEngine');
const {
  expandAttendanceForPayroll,
  sqlDateToEatIso,
  formatTimeEAT,
} = require('./attendanceHelpers');

class PayrollOfficerService {
  constructor({ employeeModel, attendanceModel, attendanceWorkflowModel, payrollModel, notificationService, payrollConfigService }) {
    this.employeeModel           = employeeModel;
    this.attendanceModel         = attendanceModel;
    this.attendanceWorkflowModel = attendanceWorkflowModel;
    this.payrollModel            = payrollModel;
    this.notificationService     = notificationService;
    this.payrollConfigService    = payrollConfigService;
  }

  _mapPayslipRow(row) {
    if (!row) return null;
    const num = (v) => (v != null && v !== '' ? Number(v) : null);
    return {
      payrollDetailId: row.payroll_detail_id,
      employeeId: row.employee_id,
      employeeName: row.name || '',
      yearMonth: row.year_month,
      payrollStatus: row.payroll_status,
      detailStatus: row.detail_status || 'draft',
      payrollComplete: row.detail_status === 'finalized',
      salaryPolicy: row.salary_policy,
      baseSalary: num(row.base_salary),
      paidDays: num(row.paid_days),
      presentDays: num(row.present_days),
      lateDays: num(row.late_days),
      halfDays: num(row.half_days),
      leaveApprovedDays: num(row.leave_approved_days),
      absentDays: num(row.absent_days),
      gross: num(row.gross),
      pensionEmployee: num(row.pension_employee),
      pensionEmployer: num(row.pension_employer),
      taxableIncome: num(row.taxable_income),
      incomeTax: num(row.income_tax),
      absenceDeduction: num(row.absence_deduction),
      latePenalty: num(row.late_penalty),
      earlyPenalty: num(row.early_penalty),
      overtime: num(row.overtime),
      bonus: num(row.bonus),
      deductions: num(row.deductions),
      netSalary: num(row.net_salary),
      unpaidLeaveDays: num(row.unpaid_leave_days),
      unpaidLeaveDeduction: num(row.unpaid_leave_deduction),
    };
  }

  async _notifyPayrollRecipients(employeeIds, { title, message, runId }) {
    if (!this.notificationService || !employeeIds?.length) return;
    for (const empId of employeeIds) {
      await this.notificationService
        .createNotification(
          empId,
          'PAYROLL_FINALIZED',
          title,
          message,
          'payroll_run',
          runId
        )
        .catch((err) => console.error(`[notify] payroll → emp ${empId}:`, err));
    }
  }

  assertPayrollRole(user) {
    if (!user || user.role !== 'PAYROLL_OFFICER') {
      throw new AuthorizationError('Payroll Officer role required');
    }
  }

  async ensureMonthApprovedForEmployees(yearMonth, employeeIds) {
    const employees = await this.employeeModel.getEmployeesByIds(employeeIds.map(Number));
    if (!employees.length) throw new InvalidOperationError('No employees found for payroll');
    for (const emp of employees) {
      const status = await this.attendanceWorkflowModel.getStatus(Number(emp.id), yearMonth);
      if (!status || status.status !== 'approved') {
        throw new InvalidOperationError(
          `Payroll must only use approved attendance. Employee ${emp.id} is not approved for ${formatYearMonthEthiopic(yearMonth)}`
        );
      }
    }
    return employees;
  }

  async _getProcessedEmployeeIdSet(yearMonth) {
    const ids = await this.payrollModel.getGeneratedEmployeeIds(yearMonth);
    return new Set(ids.map(Number));
  }

  async _getFinalizedEmployeeIdSet(yearMonth) {
    const [rows] = await this.payrollModel.db.execute(
      `SELECT DISTINCT pd.employee_id
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       WHERE pr.\`year_month\` = ? AND pd.status = 'finalized'`,
      [yearMonth]
    );
    return new Set(rows.map((r) => Number(r.employee_id)));
  }

  async getApprovedAttendance(user, month, year, employeeIds = null) {
    this.assertPayrollRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    const processed = await this._getProcessedEmployeeIdSet(yearMonth);
    const statusRows = await this.attendanceWorkflowModel.getStatusesForMonth(yearMonth);
    const approvedIdSet = new Set(
      statusRows.filter((r) => r.status === 'approved').map((r) => Number(r.employee_id))
    );
    const rejectedInfo = await this.payrollModel.getRejectedEmployeeInfo(yearMonth);
    const rejectedMap = new Map(rejectedInfo.map((r) => [r.employeeId, r]));

    let employees;
    if (employeeIds && employeeIds.length) {
      const ids = employeeIds.map(Number);
      for (const id of ids) {
        const emps = await this.employeeModel.getEmployeesByIds([id]);
        const name = emps[0]?.name || `Employee ${id}`;
        if (!approvedIdSet.has(id)) {
          const row = statusRows.find((r) => Number(r.employee_id) === id);
          throw new InvalidOperationError(
            `Attendance for ${name} is not approved for ${formatYearMonthEthiopic(yearMonth)} (status: ${row?.status || 'not submitted'}). Select the same month and year HR used when approving.`
          );
        }
      }
      employees = await this.employeeModel.getEmployeesByIds(ids);
    } else {
      employees = approvedIdSet.size
        ? await this.employeeModel.getEmployeesByIds([...approvedIdSet])
        : [];
    }

    const result = [];
    for (const emp of employees) {
      if (!this._isActiveEmployee(emp)) continue;
      if (processed.has(Number(emp.id))) continue;
      const attendance = await this.attendanceModel.getMonthlyAttendanceForEmployee(emp.id, yearMonth);
      const rejected = rejectedMap.get(Number(emp.id));
      result.push({
        employeeId: emp.id,
        employeeName: emp.name,
        yearMonth,
        approvalStatus: 'approved',
        attendance,
        isRejected: !!rejected,
        rejectionReason: rejected?.rejectionReason || null,
      });
    }

    return {
      items: result,
      meta: {
        yearMonth,
        approvedTotal: approvedIdSet.size,
        alreadyProcessed: [...approvedIdSet].filter((id) => processed.has(id)).length,
        pendingCount: result.length,
        rejectedCount: rejectedInfo.length,
      },
    };
  }

  async _resolvePayrollEmployees(yearMonth, employeeIds = null) {
    if (employeeIds && employeeIds.length) {
      return this.ensureMonthApprovedForEmployees(yearMonth, employeeIds);
    }
    const statusRows = await this.attendanceWorkflowModel.getStatusesForMonth(yearMonth);
    const approvedIds = statusRows
      .filter((r) => r.status === 'approved')
      .map((r) => Number(r.employee_id));
    if (!approvedIds.length) {
      throw new InvalidOperationError(
        `No approved attendance found for ${formatYearMonthEthiopic(yearMonth)}. HR must approve attendance first.`
      );
    }
    const employees = await this.employeeModel.getEmployeesByIds(approvedIds);
    const activeEmployees = employees.filter((e) => this._isActiveEmployee(e));
    if (!activeEmployees.length) {
      throw new InvalidOperationError(
        `No active employees with approved attendance for ${formatYearMonthEthiopic(yearMonth)}.`
      );
    }
    return activeEmployees;
  }

  async _fetchBonusTotal(employeeId, yearMonth) {
    try {
      const [bonusRows] = await this.payrollModel.db.execute(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM bonuses
         WHERE employee_id = ? AND bonus_status = 'APPROVED'
           AND DATE_FORMAT(bonus_date, '%Y-%m') = ?`,
        [employeeId, yearMonth]
      );
      return Number((bonusRows[0] || {}).total || 0);
    } catch (_) {
      return 0;
    }
  }

  async _fetchUnpaidLeaveDays(employeeId, yearMonth) {
    try {
      const [leaveRows] = await this.payrollModel.db.execute(
        `SELECT SUM(total_days) AS total FROM leave_requests
         WHERE employee_id = ? AND status = 'approved'
           AND (
             UPPER(COALESCE(approved_leave_type, '')) = 'UNPAID'
             OR leave_type IN ('UNPAID', 'STUDY')
           )
           AND DATE_FORMAT(start_date, '%Y-%m') = ?`,
        [employeeId, yearMonth]
      );
      return Number((leaveRows[0] || {}).total || 0);
    } catch (_) {
      return 0;
    }
  }

  async _computeEmployeePayrollLine(emp, yearMonth) {
    const attendance = await this.attendanceModel.getMonthlyAttendanceForEmployee(emp.id, yearMonth);
    const rules = this.payrollConfigService
      ? await this.payrollConfigService.getRulesForEngine()
      : null;
    const closedDays = await this.attendanceModel.getClosedDaysForMonth(yearMonth);
    const expandedAttendance =
      emp.salary_policy === 'FIXED_STAFF'
        ? attendance
        : await expandAttendanceForPayroll(this.attendanceModel.db, attendance, yearMonth, rules, closedDays);
    const bonusTotal = await this._fetchBonusTotal(emp.id, yearMonth);
    const unpaidLeaveDays = await this._fetchUnpaidLeaveDays(emp.id, yearMonth);
    const summary = aggregateAttendance(expandedAttendance, rules, yearMonth);
    const result = computePayroll(emp, expandedAttendance, bonusTotal, unpaidLeaveDays, rules, yearMonth);

    const presentDays = attendance.filter((a) => a.status === 'present').length;
    const halfDays = summary.half_days ?? attendance.filter((a) => a.status === 'half_day').length;
    const workingDays = rules?.workingDays ?? 26;
    const paidDays =
      result.salary_policy === 'ATTENDANCE_BASED'
        ? summary.paid_days - unpaidLeaveDays
        : workingDays;
    const absentDays =
      result.salary_policy === 'FIXED_STAFF'
        ? unpaidLeaveDays
        : summary.absent_days + unpaidLeaveDays;

    return {
      employeeId: emp.id,
      employeeName: emp.name || emp.username || `Employee #${emp.id}`,
      salaryPolicy: result.salary_policy,
      baseSalary: Number(emp.base_salary || emp.salary || 0),
      paidDays: Math.max(0, paidDays),
      presentDays,
      lateDays: summary.late_days,
      halfDays,
      leaveApprovedDays: summary.leave_approved_days,
      absentDays,
      gross: result.gross,
      pensionEmployee: result.pension_employee,
      pensionEmployer: result.pension_employer,
      taxableIncome: result.taxable_income,
      incomeTax: result.income_tax,
      absenceDeduction: result.absence_deduction,
      latePenalty: result.late_penalty,
      earlyPenalty: result.early_penalty,
      overtime: result.overtime,
      bonus: result.bonus,
      deductions: result.deductions,
      netSalary: result.net_salary,
      unpaidLeaveDays: result.unpaid_leave_days || 0,
      unpaidLeaveDeduction: result.unpaid_leave_deduction || 0,
    };
  }

  async calculateSalary(user, empId, month, year) {
    this.assertPayrollRole(user);
    assertRequired(empId, 'empId');
    const yearMonth = normalizeYearMonth(month, year);

    const status = await this.attendanceWorkflowModel.getStatus(Number(empId), yearMonth);
    if (!status || status.status !== 'approved') {
      throw new InvalidOperationError('Payroll must only use attendance with status = "Approved"');
    }

    const employee = await this.employeeModel.getEmployeeById(Number(empId));
    const line = await this._computeEmployeePayrollLine(employee, yearMonth);
    return { ...line, yearMonth };
  }

  async previewPayroll(user, month, year, employeeIds = null) {
    this.assertPayrollRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    let employees = await this._resolvePayrollEmployees(yearMonth, employeeIds);
    if (!employeeIds?.length) {
      const finalized = await this._getFinalizedEmployeeIdSet(yearMonth);
      employees = employees.filter((e) => !finalized.has(Number(e.id)));
    }
    if (!employees.length) {
      throw new InvalidOperationError(
        'No employees to preview. All approved employees already have finalized payroll for this month.'
      );
    }

    const lines = [];
    for (const emp of employees) {
      lines.push(await this._computeEmployeePayrollLine(emp, yearMonth));
    }
    const totals = lines.reduce(
      (acc, row) => ({
        gross: acc.gross + row.gross,
        bonus: acc.bonus + row.bonus,
        deductions: acc.deductions + row.deductions,
        netSalary: acc.netSalary + row.netSalary,
      }),
      { gross: 0, bonus: 0, deductions: 0, netSalary: 0 }
    );
    return {
      yearMonth,
      employeeCount: lines.length,
      lines,
      totals,
    };
  }

  async generatePayroll(user, month, year, employeeIds = null) {
    this.assertPayrollRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    const run = await this.payrollModel.createRunIfMissing(yearMonth);

    let employees = await this._resolvePayrollEmployees(yearMonth, employeeIds);
    if (!employeeIds?.length) {
      const finalized = await this._getFinalizedEmployeeIdSet(yearMonth);
      employees = employees.filter((e) => !finalized.has(Number(e.id)));
    }
    if (!employees.length) {
      throw new InvalidOperationError(
        'No employees to process. All approved employees already have finalized payroll for this month.'
      );
    }

    await this.payrollModel.assertEmployeesEditable(
      yearMonth,
      employees.map((e) => Number(e.id))
    );

    for (const emp of employees) {
      const line = await this._computeEmployeePayrollLine(emp, yearMonth);
      await this.payrollModel.upsertPayrollDetail(run.id, {
          employeeId: emp.id,
          salaryPolicy: line.salaryPolicy,
          baseSalary: line.baseSalary,
          paidDays: line.paidDays,
          presentDays: line.presentDays,
          lateDays: line.lateDays,
          halfDays: line.halfDays,
          leaveApprovedDays: line.leaveApprovedDays,
          absentDays: line.absentDays,
          gross: line.gross,
          pensionEmployee: line.pensionEmployee,
          pensionEmployer: line.pensionEmployer,
          taxableIncome: line.taxableIncome,
          incomeTax: line.incomeTax,
          absenceDeduction: line.absenceDeduction,
          latePenalty: line.latePenalty,
          earlyPenalty: line.earlyPenalty,
          overtime: line.overtime,
          bonus: line.bonus,
          deductions: line.deductions,
          netSalary: line.netSalary,
          unpaidLeaveDays: line.unpaidLeaveDays,
          unpaidLeaveDeduction: line.unpaidLeaveDeduction,
      });
    }

    await this.payrollModel.markRunPendingAdminApproval(yearMonth);

    const result = {
      runId: run.id,
      yearMonth,
      employeeCount: employees.length,
      employeeIds: employees.map((e) => e.id),
      mode: employeeIds && employeeIds.length ? 'custom' : 'all',
      pendingAdminApproval: true,
    };

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'HR_MANAGER',
          'PAYROLL_FINALIZED',
          'Payroll Awaiting Approval',
          `Payroll Officer calculated salaries for ${formatYearMonthEthiopic(yearMonth)} (${result.employeeCount} employee(s)). Review and approve in Payroll Approval.`,
          'payroll_run',
          run.id
        )
        .catch((err) => console.error('[notify] payroll pending admin:', err));
    }

    return result;
  }

  _isActiveEmployee(emp) {
    return emp && (emp.is_active === 1 || emp.is_active === true);
  }

  async _getMonthStatusData(yearMonth) {
    const run = await this.payrollModel.getRun(yearMonth);

    let approvedEmployees = [];
    try {
      approvedEmployees = await this._resolvePayrollEmployees(yearMonth, null);
    } catch (err) {
      if (!(err instanceof InvalidOperationError)) throw err;
    }

    approvedEmployees = approvedEmployees.filter((e) => this._isActiveEmployee(e));
    const approvedIds = approvedEmployees.map((e) => Number(e.id));
    const generatedIds = await this.payrollModel.getGeneratedEmployeeIds(yearMonth);
    const generatedSet = new Set(generatedIds);
    const missingIds = approvedIds.filter((id) => !generatedSet.has(id));
    const monthFinalized = run?.status === 'finalized';
    const generatedCount = approvedIds.filter((id) => generatedSet.has(id)).length;
    const draftCount = await this.payrollModel.countDraftDetails(yearMonth);
    const adminStatus = run?.admin_status || null;
    const adminApproved = adminStatus === 'approved' && draftCount === 0;
    const adminRejected = adminStatus === 'rejected';
    const rejectedDetailCount = await this.payrollModel.countRejectedDetails(yearMonth);

    return {
      yearMonth,
      runStatus: run?.status || null,
      monthFinalized,
      adminStatus,
      adminApproved,
      adminRejected,
      rejectionReason: run?.admin_rejection_reason || null,
      draftCount,
      approvedCount: approvedIds.length,
      generatedCount,
      pendingCount: missingIds.length,
      missingCount: missingIds.length,
      missingEmployeeIds: missingIds,
      rejectedDetailCount,
    };
  }

  async getMonthPayrollStatus(user, month, year) {
    this.assertPayrollRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    return this._getMonthStatusData(yearMonth);
  }

  async _assertAllApprovedPayrollGenerated(yearMonth) {
    const status = await this._getMonthStatusData(yearMonth);
    if (status.approvedCount === 0) {
      throw new InvalidOperationError(
        `No approved attendance for ${formatYearMonthEthiopic(yearMonth)}. HR must approve attendance first.`
      );
    }
    if (status.missingCount > 0) {
      throw new InvalidOperationError(
        `Cannot lock the month yet. ${status.missingCount} employee(s) still need payroll generated (${status.generatedCount}/${status.approvedCount} done).`
      );
    }
  }

  async generatePayslip(user, empId, month, year) {
    this.assertPayrollRole(user);
    assertRequired(empId, 'empId');
    const yearMonth = normalizeYearMonth(month, year);
    const row = await this.payrollModel.getPayslip(Number(empId), yearMonth);
    if (!row) throw new NotFoundError('Payslip not found. Generate payroll first.');
    return this._mapPayslipRow(row);
  }

  async lockPayroll(user, month, year, employeeIds = null) {
    this.assertPayrollRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    const run = await this.payrollModel.createRunIfMissing(yearMonth);

    const ids =
      employeeIds && employeeIds.length
        ? employeeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : null;

    if (ids?.length) {
      if (ids.length === 1) {
        throw new InvalidOperationError(
          'Single-employee payroll is locked automatically after you generate it. Use Lock entire month when all staff are done.'
        );
      }
      await this.payrollModel.finalizeEmployees(yearMonth, ids, user.id);
      this._notifyPayrollRecipients(ids, {
        title: 'Payroll Finalized',
        message: `Your payslip for ${formatYearMonthEthiopic(yearMonth)} has been finalized. It is available in My Payslips.`,
        runId: run.id,
      }).catch((err) => console.error('[notify] payroll lock employee:', err));
      return { mode: 'employees', employeeIds: ids, yearMonth };
    }

    await this._assertAllApprovedPayrollGenerated(yearMonth);

    const runCheck = await this.payrollModel.getRun(yearMonth);
    const draftCount = await this.payrollModel.countDraftDetails(yearMonth);
    if (draftCount > 0) {
      throw new InvalidOperationError(
        `${draftCount} calculated salary row(s) still need HR approval before locking the month.`
      );
    }
    if (runCheck?.admin_status !== 'approved') {
      throw new InvalidOperationError(
        `Admin must approve calculated payroll for ${formatYearMonthEthiopic(yearMonth)} before you can lock the entire month.`
      );
    }

    await this.payrollModel.finalizeRun(yearMonth, user.id);
    const recipientIds = await this.payrollModel.getEmployeeIdsInRun(yearMonth);

    this._notifyPayrollRecipients(recipientIds, {
      title: 'Payroll Finalized',
      message: `Payroll for ${formatYearMonthEthiopic(yearMonth)} has been finalized. Your payslip is available in My Payslips.`,
      runId: run.id,
    }).catch((err) => console.error('[notify] payroll lock month:', err));

    return { mode: 'month', yearMonth, employeeCount: recipientIds.length };
  }

  static REJECTED_EDIT_FIELDS = [
    'base_salary', 'paid_days', 'present_days', 'late_days', 'half_days',
    'leave_approved_days', 'absent_days', 'gross', 'pension_employee', 'pension_employer',
    'taxable_income', 'income_tax', 'absence_deduction', 'late_penalty', 'early_penalty',
    'overtime', 'bonus', 'deductions', 'unpaid_leave_days', 'unpaid_leave_deduction', 'net_salary',
  ];

  static REJECTED_API_TO_LINE = {
    base_salary: 'baseSalary',
    paid_days: 'paidDays',
    present_days: 'presentDays',
    late_days: 'lateDays',
    half_days: 'halfDays',
    leave_approved_days: 'leaveApprovedDays',
    absent_days: 'absentDays',
    gross: 'gross',
    pension_employee: 'pensionEmployee',
    pension_employer: 'pensionEmployer',
    taxable_income: 'taxableIncome',
    income_tax: 'incomeTax',
    absence_deduction: 'absenceDeduction',
    late_penalty: 'latePenalty',
    early_penalty: 'earlyPenalty',
    overtime: 'overtime',
    bonus: 'bonus',
    deductions: 'deductions',
    unpaid_leave_days: 'unpaidLeaveDays',
    unpaid_leave_deduction: 'unpaidLeaveDeduction',
    net_salary: 'netSalary',
  };

  _num(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return Math.round(n * 100) / 100;
  }

  _mapRejectedListRow(row) {
    return {
      payrollDetailId: Number(row.payroll_detail_id),
      employeeId: Number(row.employee_id),
      employeeName: row.name || `Employee #${row.employee_id}`,
      yearMonth: row.year_month,
      netSalary: Number(row.net_salary || 0),
      rejectedAt: row.rejected_at,
      rejectionReason:
        row.rejection_reason || row.run_rejection_reason || null,
    };
  }

  async _getRejectedDetailOrThrow(detailId) {
    const row = await this.payrollModel.getDetailById(detailId);
    if (!row) throw new NotFoundError('Rejected salary record not found');
    if (row.detail_status !== 'rejected') {
      throw new InvalidOperationError('This record is not in rejected status');
    }
    return row;
  }

  async _getEditableDetailOrThrow(detailId) {
    const row = await this.payrollModel.getDetailById(detailId);
    if (!row) throw new NotFoundError('Payroll detail not found');
    if (!['draft', 'rejected'].includes(row.detail_status)) {
      throw new InvalidOperationError(
        'Only draft or rejected payroll rows can be edited here. Finalized payslips use the appeals workflow.'
      );
    }
    return row;
  }

  _normAttStatus(s) {
    const map = {
      present: 'Present',
      absent: 'Absent',
      late: 'Late',
      half_day: 'Half Day',
      leave: 'Leave',
      leave_approved: 'Leave Approved',
    };
    return map[s] || s || '—';
  }

  _mapAttendanceRecords(records) {
    return (records || []).map((r) => ({
      id: r.id,
      date: sqlDateToEatIso(r.date),
      clockIn: r.check_in ? formatTimeEAT(r.check_in) : null,
      clockOut: r.check_out ? formatTimeEAT(r.check_out) : null,
      status: this._normAttStatus(r.status),
      notes: r.notes || '',
    }));
  }

  async listPayrollDataRoster(user, month, year) {
    this.assertPayrollRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    const monthStatus = await this._getMonthStatusData(yearMonth);

    const statusRows = await this.attendanceWorkflowModel.getStatusesForMonth(yearMonth);
    const approvalMap = new Map(statusRows.map((s) => [Number(s.employee_id), s.status]));

    const [detailRows] = await this.payrollModel.db.execute(
      `SELECT pd.employee_id, pd.status AS detail_status, pd.net_salary, pd.id AS payroll_detail_id
       FROM payroll_detail pd
       JOIN payroll_run pr ON pr.id = pd.payroll_run_id
       WHERE pr.\`year_month\` = ?`,
      [yearMonth]
    );
    const detailMap = new Map(detailRows.map((r) => [Number(r.employee_id), r]));

    const [attCountRows] = await this.payrollModel.db.execute(
      `SELECT employee_id, COUNT(*) AS cnt
       FROM attendance
       WHERE DATE_FORMAT(date, '%Y-%m') = ?
       GROUP BY employee_id`,
      [yearMonth]
    );
    const attCountMap = new Map(attCountRows.map((r) => [Number(r.employee_id), Number(r.cnt)]));

    const employees = await this.employeeModel.getActiveEmployees();

    const roster = employees
      .filter((e) => this._isActiveEmployee(e))
      .map((e) => {
        const id = Number(e.id);
        const detail = detailMap.get(id);
        return {
          employeeId: id,
          employeeName: e.name || e.username || `Employee #${id}`,
          position: e.position || null,
          salaryPolicy: e.salary_policy || null,
          attendanceApproval: approvalMap.get(id) || 'none',
          attendanceRecordCount: attCountMap.get(id) || 0,
          payrollDetailStatus: detail?.detail_status || null,
          payrollDetailId: detail?.payroll_detail_id != null ? Number(detail.payroll_detail_id) : null,
          netSalary: detail?.net_salary != null ? Number(detail.net_salary) : null,
          hasPayrollRecord: Boolean(detail),
        };
      })
      .sort((a, b) => a.employeeName.localeCompare(b.employeeName));

    return { yearMonth, monthStatus, employees: roster };
  }

  async getEmployeePayrollContext(user, empId, month, year) {
    this.assertPayrollRole(user);
    assertRequired(empId, 'empId');
    const yearMonth = normalizeYearMonth(month, year);
    const employee = await this.employeeModel.getEmployeeById(Number(empId));
    if (!employee) throw new NotFoundError('Employee not found');

    const monthStatus = await this._getMonthStatusData(yearMonth);
    const approval = await this.attendanceWorkflowModel.getStatus(Number(empId), yearMonth);
    const rawAttendance = await this.attendanceModel.getMonthlyAttendanceForEmployee(Number(empId), yearMonth);
    const rules = this.payrollConfigService
      ? await this.payrollConfigService.getRulesForEngine()
      : null;
    const closedDays = await this.attendanceModel.getClosedDaysForMonth(yearMonth);
    const expanded =
      employee.salary_policy === 'FIXED_STAFF'
        ? rawAttendance
        : await expandAttendanceForPayroll(
            this.attendanceModel.db,
            rawAttendance,
            yearMonth,
            rules,
            closedDays
          );
    const summary = aggregateAttendance(expanded, rules, yearMonth);

    const attendanceApproved = approval?.status === 'approved';
    let calculatedFromAttendance = null;
    let calculationNote = null;
    try {
      calculatedFromAttendance = await this._computeEmployeePayrollLine(employee, yearMonth);
      if (!attendanceApproved) {
        calculationNote =
          'Preview from current attendance — HR has not approved this month yet. Official payroll uses approved attendance only.';
      }
    } catch (err) {
      calculatedFromAttendance = { error: err.message };
    }

    const payrollRun = await this.payrollModel.getRun(yearMonth);
    const payslipRow = await this.payrollModel.getPayslip(Number(empId), yearMonth);
    const storedPayroll = payslipRow ? this._mapPayslipRow(payslipRow) : null;

    let payrollRecord = null;
    if (payslipRow) {
      const [metaRows] = await this.payrollModel.db.execute(
        `SELECT pd.id, pd.status, pd.created_at, pd.finalized_at, pd.rejected_at, pd.rejection_reason,
                pr.status AS run_status, pr.admin_status
         FROM payroll_detail pd
         JOIN payroll_run pr ON pr.id = pd.payroll_run_id
         WHERE pd.employee_id = ? AND pr.\`year_month\` = ? LIMIT 1`,
        [Number(empId), yearMonth]
      );
      const meta = metaRows[0];
      if (meta) {
        payrollRecord = {
          payrollDetailId: meta.id,
          detailStatus: meta.status,
          createdAt: meta.created_at,
          finalizedAt: meta.finalized_at,
          rejectedAt: meta.rejected_at,
          rejectionReason: meta.rejection_reason || null,
          runStatus: meta.run_status,
          adminStatus: meta.admin_status,
        };
      }
    }

    const [bonusRows] = await this.payrollModel.db.execute(
      `SELECT id, amount, bonus_type, description, bonus_date, bonus_status
       FROM bonuses
       WHERE employee_id = ? AND DATE_FORMAT(bonus_date, '%Y-%m') = ?
       ORDER BY bonus_date DESC`,
      [Number(empId), yearMonth]
    );

    const approvedBonusTotal = await this._fetchBonusTotal(Number(empId), yearMonth);
    const unpaidLeaveDays = await this._fetchUnpaidLeaveDays(Number(empId), yearMonth);

    const [leaveRows] = await this.payrollModel.db.execute(
      `SELECT id, leave_type, approved_leave_type, status, start_date, end_date, total_days, reason
       FROM leave_requests
       WHERE employee_id = ?
         AND (DATE_FORMAT(start_date, '%Y-%m') = ? OR DATE_FORMAT(end_date, '%Y-%m') = ?)
       ORDER BY start_date ASC`,
      [Number(empId), yearMonth, yearMonth]
    );

    let approvedByName = null;
    if (approval?.approved_by) {
      try {
        const approver = await this.employeeModel.getEmployeeById(Number(approval.approved_by));
        approvedByName = approver?.name || approver?.username || null;
      } catch {
        approvedByName = null;
      }
    }

    const detailStatus = storedPayroll?.detailStatus || null;
    const canEditPayroll = detailStatus === 'draft' || detailStatus === 'rejected';
    const canGenerate = attendanceApproved && !storedPayroll;
    const canDeletePayroll = detailStatus === 'rejected';

    return {
      yearMonth,
      monthStatus,
      payrollRun: payrollRun
        ? {
            runStatus: payrollRun.status,
            adminStatus: payrollRun.admin_status,
            adminRejectionReason: payrollRun.admin_rejection_reason || null,
            finalizedAt: payrollRun.finalized_at,
          }
        : null,
      employee: {
        id: Number(employee.id),
        name: employee.name || employee.username,
        position: employee.position,
        salaryPolicy: employee.salary_policy,
        baseSalary: Number(employee.base_salary || employee.salary || 0),
        attendanceRequired: Boolean(employee.attendance_required),
      },
      attendance: {
        approvalStatus: approval?.status || 'none',
        approvedAt: approval?.approved_at || null,
        approvedByName,
        records: this._mapAttendanceRecords(rawAttendance),
        summary: {
          paidDays: summary.paid_days,
          presentDays: summary.present_days,
          lateDays: summary.late_days,
          halfDays: summary.half_days,
          leaveApprovedDays: summary.leave_approved_days,
          absentDays: summary.absent_days,
          overtimeHours: summary.overtime_hours,
          unpaidLeaveDays,
          approvedBonusTotal,
        },
      },
      calculatedFromAttendance,
      calculationNote,
      attendanceApproved,
      storedPayroll,
      payrollRecord,
      bonuses: bonusRows.map((b) => ({
        id: b.id,
        amount: Number(b.amount),
        bonusType: b.bonus_type,
        description: b.description,
        bonusDate: sqlDateToEatIso(b.bonus_date),
        status: b.bonus_status,
      })),
      leaveRequests: leaveRows.map((l) => ({
        id: l.id,
        leaveType: l.leave_type,
        approvedLeaveType: l.approved_leave_type,
        status: l.status,
        startDate: sqlDateToEatIso(l.start_date),
        endDate: sqlDateToEatIso(l.end_date),
        totalDays: Number(l.total_days || 0),
        reason: l.reason || '',
      })),
      permissions: {
        canEditPayroll,
        canGenerate,
        canDeletePayroll,
        canRecalculate: canEditPayroll && attendanceApproved,
      },
    };
  }

  async updateEditablePayrollDetail(user, detailId, payload) {
    this.assertPayrollRole(user);
    const row = await this._getEditableDetailOrThrow(detailId);
    const before = this._lineFromDbRow(row);
    let line = this._applyOverridesToLine(before, payload || {});
    const changed = PayrollOfficerService.REJECTED_EDIT_FIELDS.some((apiKey) => {
      const camel = PayrollOfficerService.REJECTED_API_TO_LINE[apiKey];
      if (!camel || payload[apiKey] === undefined || payload[apiKey] === '') return false;
      return Number(before[camel]) !== Number(line[camel]);
    });
    if (!changed) {
      throw new ValidationError('Change at least one field before saving.');
    }
    if (payload.net_salary !== undefined && payload.net_salary !== '') {
      line.netSalary = this._num(payload.net_salary);
    } else {
      line = this._recomputeNetSalary(line);
    }
    const fields = this._lineToManualFields(line);
    const ok = await this.payrollModel.updateDetailManual(detailId, fields);
    if (!ok) throw new InvalidOperationError('Failed to update payroll detail');
    if (row.detail_status === 'rejected') {
      return this.getRejectedSalary(user, detailId);
    }
    const updated = await this.payrollModel.getDetailById(detailId);
    return { payslip: this._mapPayslipRow(updated) };
  }

  async generateEmployeePayroll(user, empId, month, year) {
    this.assertPayrollRole(user);
    return this.generatePayroll(user, month, year, [Number(empId)]);
  }

  _lineToManualFields(line) {
    return {
      base_salary: line.baseSalary,
      paid_days: line.paidDays,
      present_days: line.presentDays ?? 0,
      late_days: line.lateDays ?? 0,
      half_days: line.halfDays ?? 0,
      leave_approved_days: line.leaveApprovedDays ?? 0,
      absent_days: line.absentDays,
      gross: line.gross,
      pension_employee: line.pensionEmployee,
      pension_employer: line.pensionEmployer,
      taxable_income: line.taxableIncome,
      income_tax: line.incomeTax,
      absence_deduction: line.absenceDeduction,
      late_penalty: line.latePenalty,
      early_penalty: line.earlyPenalty ?? 0,
      overtime: line.overtime,
      bonus: line.bonus,
      deductions: line.deductions,
      unpaid_leave_days: line.unpaidLeaveDays ?? 0,
      unpaid_leave_deduction: line.unpaidLeaveDeduction ?? 0,
      net_salary: line.netSalary,
    };
  }

  _buildManualPayload(detail, payload) {
    const fields = {};
    for (const key of PayrollOfficerService.REJECTED_EDIT_FIELDS) {
      if (payload[key] === undefined || payload[key] === '') continue;
      const n = this._num(payload[key]);
      if (n === null) throw new ValidationError(`Invalid number for ${key}`);
      if (detail[key] !== undefined && Number(detail[key]) === n) continue;
      fields[key] = n;
    }
    return fields;
  }

  _lineFromDbRow(row) {
    return {
      baseSalary: Number(row.base_salary || 0),
      paidDays: Number(row.paid_days || 0),
      presentDays: Number(row.present_days || 0),
      lateDays: Number(row.late_days || 0),
      halfDays: Number(row.half_days || 0),
      leaveApprovedDays: Number(row.leave_approved_days || 0),
      absentDays: Number(row.absent_days || 0),
      gross: Number(row.gross || 0),
      pensionEmployee: Number(row.pension_employee || 0),
      pensionEmployer: Number(row.pension_employer || 0),
      taxableIncome: Number(row.taxable_income || 0),
      incomeTax: Number(row.income_tax || 0),
      absenceDeduction: Number(row.absence_deduction || 0),
      latePenalty: Number(row.late_penalty || 0),
      earlyPenalty: Number(row.early_penalty || 0),
      overtime: Number(row.overtime || 0),
      bonus: Number(row.bonus || 0),
      deductions: Number(row.deductions || 0),
      unpaidLeaveDays: Number(row.unpaid_leave_days || 0),
      unpaidLeaveDeduction: Number(row.unpaid_leave_deduction || 0),
      netSalary: Number(row.net_salary || 0),
    };
  }

  _applyOverridesToLine(line, payload = {}) {
    const out = { ...line };
    for (const apiKey of PayrollOfficerService.REJECTED_EDIT_FIELDS) {
      if (payload[apiKey] === undefined || payload[apiKey] === '') continue;
      const n = this._num(payload[apiKey]);
      if (n === null) throw new ValidationError(`Invalid number for ${apiKey}`);
      const camel = PayrollOfficerService.REJECTED_API_TO_LINE[apiKey];
      if (camel) out[camel] = n;
    }
    return out;
  }

  _recomputeNetSalary(line) {
    const pension = Number(line.pensionEmployee || 0);
    const tax = Number(line.incomeTax || 0);
    const absence = Number(line.absenceDeduction || 0);
    const late = Number(line.latePenalty || 0);
    const early = Number(line.earlyPenalty || 0);
    const unpaid = Number(line.unpaidLeaveDeduction || 0);
    const deductions = pension + tax + absence + late + early + unpaid;
    line.deductions = this._num(deductions);
    line.netSalary = this._num(
      Math.max(
        0,
        Number(line.gross || 0) +
          Number(line.bonus || 0) +
          Number(line.overtime || 0) -
          deductions
      )
    );
    return line;
  }

  async listRejectedSalaries(user, month = null, year = null) {
    this.assertPayrollRole(user);
    const yearMonth = month && year ? normalizeYearMonth(month, year) : null;
    const rows = await this.payrollModel.listRejectedDetails(yearMonth);
    return rows.map((r) => this._mapRejectedListRow(r));
  }

  async getRejectedSalary(user, detailId) {
    this.assertPayrollRole(user);
    const row = await this._getRejectedDetailOrThrow(detailId);
    const run = await this.payrollModel.getRun(row.year_month);
    return {
      record: {
        payrollDetailId: Number(row.payroll_detail_id),
        employeeId: Number(row.employee_id),
        employeeName: row.name || '',
        yearMonth: row.year_month,
        rejectedAt: row.rejected_at,
        rejectionReason: row.rejection_reason || run?.admin_rejection_reason || null,
      },
      payslip: this._mapPayslipRow(row),
    };
  }

  async updateRejectedSalary(user, detailId, payload) {
    this.assertPayrollRole(user);
    return this.updateEditablePayrollDetail(user, detailId, payload);
  }

  static RECALC_MANUAL_OVERRIDE_KEYS = [
    'base_salary',
    'gross',
    'bonus',
    'overtime',
    'pension_employee',
    'pension_employer',
    'taxable_income',
    'income_tax',
    'absence_deduction',
    'late_penalty',
    'early_penalty',
    'unpaid_leave_deduction',
  ];

  _pickRecalculateOverrides(overrides = {}) {
    const picked = {};
    for (const key of PayrollOfficerService.RECALC_MANUAL_OVERRIDE_KEYS) {
      if (overrides[key] !== undefined && overrides[key] !== '') {
        picked[key] = overrides[key];
      }
    }
    return picked;
  }

  async recalculateRejectedSalary(user, detailId, overrides = {}) {
    this.assertPayrollRole(user);
    const row = await this._getRejectedDetailOrThrow(detailId);
    const empId = Number(row.employee_id);
    const yearMonth = row.year_month;
    const employee = await this.employeeModel.getEmployeeById(empId);
    let line = await this._computeEmployeePayrollLine(employee, yearMonth);
    const manualOverrides = this._pickRecalculateOverrides(overrides);
    if (Object.keys(manualOverrides).length) {
      line = this._applyOverridesToLine(line, manualOverrides);
    }
    line = this._recomputeNetSalary(line);
    const fields = this._lineToManualFields(line);
    await this.payrollModel.updateDetailManual(detailId, fields);
    return this.getRejectedSalary(user, detailId);
  }

  async resubmitRejectedSalary(user, detailId) {
    this.assertPayrollRole(user);
    const row = await this._getRejectedDetailOrThrow(detailId);
    const yearMonth = row.year_month;
    const ok = await this.payrollModel.resubmitRejectedDetail(detailId);
    if (!ok) throw new InvalidOperationError('Failed to resubmit rejected salary');

    await this.payrollModel.markRunPendingAdminApproval(yearMonth);
    const run = await this.payrollModel.getRun(yearMonth);

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'HR_MANAGER',
          'PAYROLL_FINALIZED',
          'Payroll Awaiting Approval',
          `Payroll Officer resubmitted a corrected salary for ${row.name || `employee #${row.employee_id}`} (${formatYearMonthEthiopic(yearMonth)}). Review in Payroll Approval.`,
          'payroll_run',
          run?.id || null
        )
        .catch((err) => console.error('[notify] rejected resubmit:', err));
    }

    return { payrollDetailId: Number(detailId), yearMonth, adminStatus: 'pending' };
  }

  async resubmitRejectedSalaries(user, month, year, detailIds = null) {
    this.assertPayrollRole(user);
    const yearMonth = normalizeYearMonth(month, year);
    let rows = await this.payrollModel.listRejectedDetails(yearMonth);
    if (detailIds?.length) {
      const idSet = new Set(detailIds.map(Number));
      rows = rows.filter((r) => idSet.has(Number(r.payroll_detail_id)));
    }
    if (!rows.length) {
      throw new InvalidOperationError(`No rejected salaries to resubmit for ${formatYearMonthEthiopic(yearMonth)}.`);
    }

    const submitted = [];
    for (const row of rows) {
      const detailId = Number(row.payroll_detail_id);
      await this.payrollModel.resubmitRejectedDetail(detailId);
      submitted.push(detailId);
    }

    await this.payrollModel.markRunPendingAdminApproval(yearMonth);
    const run = await this.payrollModel.getRun(yearMonth);

    if (this.notificationService) {
      await this.notificationService
        .notifyRole(
          'HR_MANAGER',
          'PAYROLL_FINALIZED',
          'Payroll Awaiting Approval',
          `Payroll Officer resubmitted ${submitted.length} corrected salary row(s) for ${formatYearMonthEthiopic(yearMonth)}. Review in Payroll Approval.`,
          'payroll_run',
          run?.id || null
        )
        .catch((err) => console.error('[notify] rejected bulk resubmit:', err));
    }

    return { yearMonth, submittedCount: submitted.length, payrollDetailIds: submitted };
  }

  async deleteRejectedSalary(user, detailId) {
    this.assertPayrollRole(user);
    await this._getRejectedDetailOrThrow(detailId);
    const ok = await this.payrollModel.deleteRejectedDetail(detailId);
    if (!ok) throw new InvalidOperationError('Failed to delete rejected salary record');
    return { deleted: true, payrollDetailId: Number(detailId) };
  }
}

module.exports = PayrollOfficerService;
