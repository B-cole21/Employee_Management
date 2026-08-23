const bcrypt = require('bcryptjs');
const {
  AuthorizationError,
  InvalidOperationError,
  ValidationError,
} = require('../core/AppError');
const { assertRequired } = require('../core/validators');
const { formatYearMonthEthiopic } = require('../core/dateUtils');
const {
  validateBasicAccount,
  validateEmployeeProfile,
} = require('../core/employeeValidation');
const { aggregateAttendance } = require('./EthiopianPayrollEngine');
const {
  expandAttendanceForPayroll,
  formatTimeEAT,
  sqlDateToEatIso,
} = require('./attendanceHelpers');

const normOut = (s) => (
  { present: 'Present', absent: 'Absent', late: 'Late', half_day: 'Half Day', leave: 'Leave' }[s] || 'Present'
);

const formatAttendanceRow = (r) => ({
  id: r.id,
  date: sqlDateToEatIso(r.date),
  clockIn: r.check_in ? formatTimeEAT(r.check_in) : null,
  clockOut: r.check_out ? formatTimeEAT(r.check_out) : null,
  status: normOut(r.status),
  notes: r.notes || '',
  totalHours: (r.check_in && r.check_out)
    ? Math.max(0, (new Date(r.check_out) - new Date(r.check_in)) / 3600000).toFixed(1)
    : 0,
});

class HRManagerService {
  constructor({ employeeModel, attendanceModel, attendanceWorkflowModel, leaveModel }) {
    this.employeeModel = employeeModel;
    this.attendanceModel = attendanceModel;
    this.attendanceWorkflowModel = attendanceWorkflowModel;
    this.leaveModel = leaveModel;
  }

  assertHrRole(user) {
    if (!user || (user.role !== 'HR_MANAGER' && user.role !== 'ADMIN')) {
      throw new AuthorizationError('HR Manager or Admin role required');
    }
  }

  async createEmployee(user, payload) {
    this.assertHrRole(user);
    const account = await validateBasicAccount(this.employeeModel.db, {
      username: payload.username,
      password: payload.password,
      role: payload.role || 'EMPLOYEE',
    });
    const profile = await validateEmployeeProfile(this.employeeModel.db, payload, {
      requireBanking: false,
      requireEmail: true,
    });
    const hashedPassword = await bcrypt.hash(account.password, 10);
    const attendanceRequired = profile.salary_policy !== 'FIXED_STAFF';

    return this.employeeModel.createEmployee({
      firstName: profile.firstName,
      lastName: profile.lastName,
      grandfatherName: profile.grandfatherName,
      username: account.username,
      password: hashedPassword,
      role: account.role,
      gender: profile.gender,
      date_of_birth: profile.date_of_birth,
      email: profile.email,
      phone: profile.phone,
      address: profile.address,
      position: profile.position,
      hireDate: profile.hireDate,
      base_salary: profile.base_salary,
      salary_policy: profile.salary_policy,
      status: payload.status || 'active',
      bank_name: profile.bank_name,
      account_number: profile.account_number,
      account_holder_name: profile.account_holder_name,
      attendance_required: attendanceRequired,
    });
  }

  async updateEmployee(user, empId, payload) {
    this.assertHrRole(user);
    assertRequired(empId, 'empId');
    return this.employeeModel.updateEmployee(Number(empId), payload || {}, user.role);
  }

  async recordAttendance(user, empId, date, checkIn, checkOut, status) {
    this.assertHrRole(user);
    assertRequired(empId, 'empId');
    assertRequired(date, 'date');
    assertRequired(status, 'status');

    const emp = await this.employeeModel.getEmployeeById(Number(empId));
    if (emp.salary_policy === 'FIXED_STAFF') {
      throw new InvalidOperationError('Fixed-salary employees do not require attendance records.');
    }

    await this.attendanceModel.createOrReplaceAttendance({
      empId: Number(empId),
      date,
      checkIn,
      checkOut,
      status,
    });

    return true;
  }

  async updateAttendance(user, attendanceId, updates) {
    this.assertHrRole(user);
    assertRequired(attendanceId, 'attendanceId');

    return this.attendanceModel.updateAttendance(Number(attendanceId), updates || {});
  }

  yearMonthFromAttendanceDate(dateVal) {
    if (!dateVal) return null;
    const d = typeof dateVal === 'string' ? new Date(dateVal) : dateVal;
    if (Number.isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  async deleteAttendance(user, attendanceId) {
    this.assertHrRole(user);
    assertRequired(attendanceId, 'attendanceId');

    const current = await this.attendanceModel.getAttendanceById(Number(attendanceId));
    const emp = await this.employeeModel.getEmployeeById(current.employee_id);
    const yearMonth = this.yearMonthFromAttendanceDate(current.date);

    await this.attendanceModel.deleteAttendance(Number(attendanceId));

    if (yearMonth && emp.salary_policy !== 'FIXED_STAFF') {
      const remaining = await this.attendanceModel.countMonthlyAttendanceForEmployee(
        current.employee_id,
        yearMonth
      );
      if (remaining === 0) {
        await this.attendanceWorkflowModel.clearStatus(current.employee_id, yearMonth);
      }
    }

    return true;
  }

  async getAttendanceWorkflow(user, month, year) {
    this.assertHrRole(user);
    const yearMonth = `${year}-${String(month).padStart(2, '0')}`;
    const employees = await this.employeeModel.getActiveEmployees();
    const statuses = await this.attendanceWorkflowModel.getStatusesForMonth(yearMonth);
    const statusMap = Object.fromEntries(statuses.map((s) => [s.employee_id, s.status]));
    const closedDays = await this.attendanceModel.getClosedDaysForMonth(yearMonth);

    const rows = [];
    for (const emp of employees) {
      const isFixedSalary = emp.salary_policy === 'FIXED_STAFF';
      const rawRecords = isFixedSalary
        ? []
        : await this.attendanceModel.getMonthlyAttendanceForEmployee(emp.id, yearMonth);
      if (!isFixedSalary && rawRecords.length === 0 && statusMap[emp.id]) {
        await this.attendanceWorkflowModel.clearStatus(emp.id, yearMonth);
        delete statusMap[emp.id];
      }
      const records = isFixedSalary
        ? []
        : await expandAttendanceForPayroll(
            this.attendanceModel.db,
            rawRecords,
            yearMonth,
            null,
            closedDays
          );
      const summary = aggregateAttendance(records, null, yearMonth);
      rows.push({
        employeeId: emp.id,
        name: emp.name,
        salaryPolicy: emp.salary_policy,
        requiresAttendance: !isFixedSalary,
        approvalStatus: statusMap[emp.id] || 'draft',
        recordCount: records.length,
        presentDays: isFixedSalary ? null : summary.present_days,
        absentDays: isFixedSalary ? null : summary.absent_days,
        lateDays: isFixedSalary ? null : summary.late_days,
      });
    }

    return { yearMonth, employees: rows };
  }

  async getAttendanceReviewAll(user, month, year) {
    this.assertHrRole(user);
    const yearMonth = `${year}-${String(month).padStart(2, '0')}`;
    const employees = await this.employeeModel.getActiveEmployees();
    const statuses = await this.attendanceWorkflowModel.getStatusesForMonth(yearMonth);
    const statusMap = Object.fromEntries(statuses.map((s) => [s.employee_id, s.status]));
    const closedDays = await this.attendanceModel.getClosedDaysForMonth(yearMonth);

    const employeeRows = [];
    let pendingCount = 0;
    let approvedCount = 0;
    let draftCount = 0;

    for (const emp of employees) {
      const isFixedSalary = emp.salary_policy === 'FIXED_STAFF';
      const rawRecords = isFixedSalary
        ? []
        : await this.attendanceModel.getMonthlyAttendanceForEmployee(emp.id, yearMonth);
      if (!isFixedSalary && rawRecords.length === 0 && statusMap[emp.id]) {
        await this.attendanceWorkflowModel.clearStatus(emp.id, yearMonth);
        delete statusMap[emp.id];
      }
      const records = isFixedSalary
        ? []
        : await expandAttendanceForPayroll(
            this.attendanceModel.db,
            rawRecords,
            yearMonth,
            null,
            closedDays
          );
      const summary = aggregateAttendance(records, null, yearMonth);
      const approvalStatus = statusMap[emp.id] || 'draft';
      if (approvalStatus === 'pending') pendingCount += 1;
      else if (approvalStatus === 'approved') approvedCount += 1;
      else draftCount += 1;

      employeeRows.push({
        employeeId: emp.id,
        name: emp.name,
        salaryPolicy: emp.salary_policy,
        requiresAttendance: !isFixedSalary,
        approvalStatus,
        canEdit: !isFixedSalary && approvalStatus !== 'approved',
        recordCount: records.length,
        records: records.map(formatAttendanceRow),
        summary: isFixedSalary
          ? null
          : {
              paidDays: summary.paid_days,
              absentDays: summary.absent_days,
              lateDays: summary.late_days,
              overtimeHours: summary.overtime_hours,
            },
      });
    }

    return {
      yearMonth,
      employees: employeeRows,
      totals: {
        totalEmployees: employees.length,
        pendingCount,
        approvedCount,
        draftCount,
      },
    };
  }

  async getAttendanceReview(user, month, year, employeeId) {
    this.assertHrRole(user);
    assertRequired(employeeId, 'employeeId');
    const yearMonth = `${year}-${String(month).padStart(2, '0')}`;
    const emp = await this.employeeModel.getEmployeeById(Number(employeeId));
    const monthlyStatus = await this.attendanceWorkflowModel.getStatus(emp.id, yearMonth);
    const closedDays = await this.attendanceModel.getClosedDaysForMonth(yearMonth);
    const records = await expandAttendanceForPayroll(
      this.attendanceModel.db,
      await this.attendanceModel.getMonthlyAttendanceForEmployee(emp.id, yearMonth),
      yearMonth,
      null,
      closedDays
    );
    const summary = aggregateAttendance(records, null, yearMonth);

    return {
      yearMonth,
      employee: { id: emp.id, name: emp.name },
      approvalStatus: monthlyStatus?.status || 'draft',
      canEdit: !monthlyStatus || monthlyStatus.status !== 'approved',
      records: records.map(formatAttendanceRow),
      summary: {
        paidDays: summary.paid_days,
        absentDays: summary.absent_days,
        lateDays: summary.late_days,
        overtimeHours: summary.overtime_hours,
      },
    };
  }

  async submitAttendance(user, month, year, employeeIds = null) {
    this.assertHrRole(user);
    const yearMonth = `${year}-${String(month).padStart(2, '0')}`;

    let employees = employeeIds && employeeIds.length
      ? await this.employeeModel.getEmployeesByIds(employeeIds.map(Number))
      : await this.employeeModel.getAttendanceEligibleEmployees();
    employees = employees.filter((e) => e.salary_policy !== 'FIXED_STAFF');

    if (!employees.length) {
      throw new ValidationError('No attendance-based employees found for submission');
    }

    for (const emp of employees) {
      await this.attendanceWorkflowModel.setSubmitted(emp.id, yearMonth);
    }
    return {
      yearMonth,
      status: 'submitted',
      employeeIds: employees.map((e) => e.id),
      mode: employeeIds && employeeIds.length ? 'custom' : 'all',
    };
  }

  async approveAttendance(user, month, year, employeeIds = null) {
    this.assertHrRole(user);
    const yearMonth = `${year}-${String(month).padStart(2, '0')}`;

    const employees = employeeIds && employeeIds.length
      ? await this.employeeModel.getEmployeesByIds(employeeIds.map(Number))
      : await this.employeeModel.getActiveEmployees();

    if (!employees.length) {
      throw new ValidationError('No employees found for approval');
    }

    for (const emp of employees) {
      const isFixedSalary = emp.salary_policy === 'FIXED_STAFF';
      if (!isFixedSalary) {
        const monthlyStatus = await this.attendanceWorkflowModel.getStatus(emp.id, yearMonth);
        if (!monthlyStatus || monthlyStatus.status !== 'pending') {
          throw new InvalidOperationError(
            `Employee ${emp.name || emp.id} must be submitted for ${formatYearMonthEthiopic(yearMonth)} before approval`
          );
        }
      }
      await this.attendanceWorkflowModel.setApproved(emp.id, yearMonth, user.id);
    }

    return {
      yearMonth,
      status: 'approved',
      locked: true,
      employeeIds: employees.map((e) => e.id),
      mode: employeeIds && employeeIds.length ? 'custom' : 'all',
    };
  }

  async approveLeave(user, leaveId) {
    this.assertHrRole(user);
    assertRequired(leaveId, 'leaveId');
    const leave = await this.leaveModel.getLeaveById(Number(leaveId));
    if (Number(leave.employee_id) === Number(user.id)) {
      const { InvalidOperationError } = require('../core/AppError');
      throw new InvalidOperationError(
        'You cannot approve your own leave request. Another HR Manager must review it.'
      );
    }
    return this.leaveModel.approveLeave(Number(leaveId), user.id);
  }

  async rejectLeave(user, leaveId, reason = null) {
    this.assertHrRole(user);
    assertRequired(leaveId, 'leaveId');
    const leave = await this.leaveModel.getLeaveById(Number(leaveId));
    if (Number(leave.employee_id) === Number(user.id)) {
      const { InvalidOperationError } = require('../core/AppError');
      throw new InvalidOperationError(
        'You cannot reject your own leave request. Another HR Manager must review it.'
      );
    }
    return this.leaveModel.rejectLeave(Number(leaveId), user.id, reason);
  }

  async getClosedDays(user, yearMonth) {
    this.assertHrRole(user);
    if (!yearMonth || !/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth)) return [];
    return this.attendanceModel.getClosedDaysForMonth(yearMonth);
  }

  async addClosedDay(user, date, title) {
    this.assertHrRole(user);
    assertRequired(date, 'date');
    return this.attendanceModel.addClosedDay(date, title, user.id);
  }

  async removeClosedDay(user, date) {
    this.assertHrRole(user);
    assertRequired(date, 'date');
    const ok = await this.attendanceModel.removeClosedDay(date);
    if (!ok) {
      const { NotFoundError } = require('../core/AppError');
      throw new NotFoundError('Closed day not found');
    }
    return true;
  }
}

module.exports = HRManagerService;
