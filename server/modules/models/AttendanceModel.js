const { NotFoundError } = require('../core/AppError');
const { SQL_NAME_E } = require('../core/employeeName');

const TZ = 'Africa/Addis_Ababa';
function fmtDate(v) {
  if (v == null) return '';
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

class AttendanceModel {
  constructor(db) {
    this.db = db;
  }

  async createOrReplaceAttendance({ empId, date, checkIn, checkOut, status = 'present' }) {
    await this.db.execute(
      `INSERT INTO attendance (employee_id, date, check_in, check_out, status)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         check_in = VALUES(check_in),
         check_out = VALUES(check_out),
         status = VALUES(status)`,
      [empId, date, checkIn || null, checkOut || null, status]
    );
    return true;
  }

  async getAttendanceById(attendanceId) {
    const [rows] = await this.db.execute(
      `SELECT id, employee_id, date, check_in, check_out, status
       FROM attendance WHERE id = ? LIMIT 1`,
      [attendanceId]
    );
    if (!rows[0]) throw new NotFoundError('Attendance record not found');
    return rows[0];
  }

  async updateAttendance(attendanceId, payload) {
    const map = {
      check_in: payload.checkIn,
      check_out: payload.checkOut,
      status: payload.status,
    };
    const fields = [];
    const values = [];
    for (const [column, value] of Object.entries(map)) {
      if (value !== undefined) {
        fields.push(`${column} = ?`);
        values.push(value);
      }
    }
    if (!fields.length) return false;
    values.push(attendanceId);

    const [result] = await this.db.execute(
      `UPDATE attendance SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    if (!result.affectedRows) throw new NotFoundError('Attendance record not found');
    return true;
  }

  async getMonthlyAttendanceForEmployee(empId, yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT id, date, check_in, check_out, status, notes
       FROM attendance
       WHERE employee_id = ? AND DATE_FORMAT(date, '%Y-%m') = ?
       ORDER BY date ASC`,
      [empId, yearMonth]
    );
    return rows;
  }

  async deleteAttendance(attendanceId) {
    const [result] = await this.db.execute('DELETE FROM attendance WHERE id = ?', [attendanceId]);
    if (!result.affectedRows) throw new NotFoundError('Attendance record not found');
    return true;
  }

  async countMonthlyAttendanceForEmployee(empId, yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT COUNT(*) AS count
       FROM attendance
       WHERE employee_id = ? AND DATE_FORMAT(date, '%Y-%m') = ?`,
      [empId, yearMonth]
    );
    return Number(rows[0]?.count || 0);
  }

  async getClosedDaysForMonth(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT closed_date, title, notes FROM company_closed_days
       WHERE DATE_FORMAT(closed_date, '%Y-%m') = ?
       ORDER BY closed_date ASC`,
      [yearMonth]
    );
    return rows.map((r) => ({
      date: fmtDate(r.closed_date),
      title: r.title,
      notes: r.notes,
    }    ));
  }

  async addClosedDay(date, title, createdBy) {
    await this.db.execute(
      `INSERT INTO company_closed_days (closed_date, title, created_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), created_by = VALUES(created_by)`,
      [date, title || '', createdBy || null]
    );
    return true;
  }

  async removeClosedDay(date) {
    const [result] = await this.db.execute(
      `DELETE FROM company_closed_days WHERE closed_date = ?`,
      [date]
    );
    return result.affectedRows > 0;
  }

  async getMonthlyAttendanceForAllEmployees(yearMonth) {
    const [rows] = await this.db.execute(
      `SELECT a.id, a.employee_id, a.date, a.check_in, a.check_out, a.status, a.notes,
              ${SQL_NAME_E} AS name
       FROM attendance a
       JOIN employees e ON e.emp_id = a.employee_id
       WHERE DATE_FORMAT(a.date, '%Y-%m') = ?
       ORDER BY e.first_name ASC, e.last_name ASC, a.date ASC`,
      [yearMonth]
    );
    return rows;
  }
}

module.exports = AttendanceModel;
