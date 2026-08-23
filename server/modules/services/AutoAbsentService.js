'use strict';

const TIME_ZONE = 'Africa/Addis_Ababa';

function localTodayEAT(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function eatHourNow(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: TIME_ZONE,
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    })
      .formatToParts(d)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, Number(p.value)])
  );
  return parts.hour || 0;
}

class AutoAbsentService {
  constructor(pool) {
    this.pool = pool;
    this.processedDates = new Set();
    this.interval = null;
  }

  start() {
    // On startup, check yesterday (in case server was down)
    this._catchUpMissedDays();

    // Check every 60 seconds if it's past clock-out window
    this.interval = setInterval(() => this._checkToday(), 60_000);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  async _catchUpMissedDays() {
    try {
      const now = new Date();
      const today = localTodayEAT(now);
      const yesterdayDate = new Date(now);
      yesterdayDate.setDate(yesterdayDate.getDate() - 1);
      const yesterday = localTodayEAT(yesterdayDate);

      for (const dateStr of [yesterday, today]) {
        if (this.processedDates.has(dateStr)) continue;

        const hour = dateStr === today ? eatHourNow() : 24;
        if (hour < 19 && dateStr === today) continue;

        this.processedDates.add(dateStr);
        await this._markAbsentForDate(dateStr);
      }
    } catch (err) {
      console.error('[AutoAbsentService] catchUp:', err);
    }
  }

  async _checkToday() {
    try {
      if (eatHourNow() < 19) return;

      const today = localTodayEAT();
      if (this.processedDates.has(today)) return;

      this.processedDates.add(today);
      await this._markAbsentForDate(today);
    } catch (err) {
      console.error('[AutoAbsentService] checkToday:', err);
    }
  }

  async _markAbsentForDate(dateStr) {
    // Skip employees on approved leave
    await this.pool.execute(
      `INSERT INTO attendance (employee_id, date, status, notes)
       SELECT e.emp_id, ?, 'absent', 'Auto-marked absent (no clock-in/out)'
       FROM employees e
        WHERE e.status = 'active'
          AND e.salary_policy = 'ATTENDANCE_BASED'
          AND e.emp_id NOT IN (
           SELECT a.employee_id FROM attendance a WHERE a.date = ?
         )
         AND e.emp_id NOT IN (
           SELECT lr.employee_id FROM leave_requests lr
           WHERE lr.status = 'approved'
             AND lr.start_date <= ? AND (lr.end_date IS NULL OR lr.end_date >= ?)
         )
       ON DUPLICATE KEY UPDATE status = VALUES(status), notes = VALUES(notes)`,
      [dateStr, dateStr, dateStr, dateStr]
    );
  }
}

module.exports = AutoAbsentService;
