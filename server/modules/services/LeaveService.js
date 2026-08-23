'use strict';

const { employeeDisplayName, SQL_NAME_E } = require('../core/employeeName');

const path = require('path');
const fs   = require('fs');
const { v4: uuidv4 } = require('uuid');
const {
  ValidationError,
  AuthorizationError,
  NotFoundError,
  InvalidOperationError,
} = require('../core/AppError');

const {
  VALID_LEAVE_TYPE_CODES,
  normalizeLeaveTypeCode,
  getPayrollCategory,
  resolvePayrollCategory,
  isPermanentLeaveType,
} = require('../core/leaveTypes');
const {
  parseAttachmentPaths,
  serializeAttachmentPaths,
  saveLeavePhotos,
} = require('../core/leaveAttachments');

/** Cached leave_requests column flags (avoids INFORMATION_SCHEMA on every list). */
let leaveColumnsCache = null;

async function getLeaveColumnSelectors(pool) {
  if (leaveColumnsCache) return leaveColumnsCache;

  const [cols] = await pool.execute(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leave_requests'`
  );
  const colNames = new Set(cols.map((c) => c.COLUMN_NAME));
  const hasSig = colNames.has('approval_signature');
  const hasLocked = colNames.has('document_locked');
  const hasApprLT = colNames.has('approved_leave_type');

  leaveColumnsCache = {
    sigSel: hasSig ? 'lr.approval_signature,' : 'NULL AS approval_signature,',
    lockedSel: hasLocked ? 'lr.document_locked,' : 'FALSE AS document_locked,',
    apprLTSel: hasApprLT ? 'lr.approved_leave_type,' : 'NULL AS approved_leave_type,',
    selfSigSel: hasSig ? 'approval_signature,' : 'NULL AS approval_signature,',
    selfLockedSel: hasLocked ? 'document_locked,' : 'FALSE AS document_locked,',
    selfApprLTSel: hasApprLT ? 'approved_leave_type,' : 'NULL AS approved_leave_type,',
  };
  return leaveColumnsCache;
}

class LeaveService {
  constructor(pool, uploadsDir) {
    this.pool       = pool;
    this.uploadsDir = uploadsDir;
  }

  // ── Role assertions ────────────────────────────────────────────────────────

  _assertEmployee(actor) {
    if (!actor) throw new AuthorizationError();
  }

  _assertHR(actor) {
    if (!actor || actor.role !== 'HR_MANAGER') {
      throw new AuthorizationError('Only HR Manager can approve or reject leave requests');
    }
  }

  _assertHRorAdmin(actor) {
    if (!actor || (actor.role !== 'HR_MANAGER' && actor.role !== 'ADMIN')) {
      throw new AuthorizationError('HR Manager or Admin role required');
    }
  }

  /** HR cannot approve/reject their own leave — another HR must decide. */
  _assertNotOwnLeave(actor, leaveEmployeeId) {
    if (actor?.role === 'HR_MANAGER' && Number(leaveEmployeeId) === Number(actor.id)) {
      throw new InvalidOperationError(
        'You cannot approve or reject your own leave request. Another HR Manager must review it.'
      );
    }
  }

  _dateRange(startDate, endDate, { allowOpenEnded = false } = {}) {
    const start = new Date(startDate);
    if (isNaN(start)) throw new ValidationError('Invalid start date');
    if (allowOpenEnded && (endDate == null || endDate === '')) {
      return { start, end: null };
    }
    const end = new Date(endDate);
    if (isNaN(end)) throw new ValidationError('Invalid end date');
    if (end < start) throw new ValidationError('End date must be on or after start date');
    return { start, end };
  }

  async _assertNoLeaveOverlap(employeeId, startDate, endDate, leaveTypeCode) {
    const permanent = isPermanentLeaveType(leaveTypeCode);
    const rangeEnd = permanent ? '9999-12-31' : endDate;

    const [existing] = await this.pool.execute(
      `SELECT id, leave_type FROM leave_requests
       WHERE employee_id = ? AND status = 'pending'
       LIMIT 1`,
      [employeeId]
    );

    if (existing.length > 0) {
      throw new InvalidOperationError(
        'You already have a pending leave request. Wait for HR to review it before submitting a new one.'
      );
    }

    const [overlaps] = await this.pool.execute(
      `SELECT id, leave_type FROM leave_requests
       WHERE employee_id = ?
         AND status = 'approved'
         AND (
           leave_type = 'PERMANENT'
           OR (? <= COALESCE(end_date, '9999-12-31') AND start_date <= ?)
         )
       LIMIT 1`,
      [employeeId, rangeEnd, startDate]
    );

    if (overlaps.length > 0) {
      const other = overlaps[0];
      if (other.leave_type === 'PERMANENT' || permanent) {
        throw new InvalidOperationError(
          'You already have a permanent or overlapping leave request. Contact HR if you need to change it.'
        );
      }
      throw new InvalidOperationError('You already have a leave request overlapping these dates');
    }
  }

  // ── Audit trail ────────────────────────────────────────────────────────────

  async _audit(leaveId, action, actor, notes = null, ip = null) {
    try {
      await this.pool.execute(
        `INSERT INTO leave_document_audit
           (leave_id, action, actor_id, actor_name, actor_role, ip_address, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [leaveId, action, actor.id, actor.username || actor.name || '', actor.role, ip || null, notes]
      );
    } catch { /* audit failure should not break main flow */ }
  }

  // ── Generate approval signature ────────────────────────────────────────────

  _generateSignature(actor, status, leaveType) {
    return JSON.stringify({
      hr_id:        actor.id,
      hr_username:  actor.username,
      hr_name:      actor.name || actor.username,
      status,
      approved_leave_type: leaveType,
      timestamp:    new Date().toISOString(),
      signature_id: uuidv4(),
    });
  }

  // ── Step 1: Employee submits leave request ─────────────────────────────────

  async createLeaveRequest(actor, data, files = []) {
    this._assertEmployee(actor);

    const { leaveType, startDate, endDate, reason } = data;

    const normalizedType = normalizeLeaveTypeCode(leaveType);
    if (!normalizedType) {
      throw new ValidationError('Please select a valid leave type');
    }
    if (!startDate) throw new ValidationError('startDate is required');
    if (!reason || !reason.trim()) throw new ValidationError('reason is required');

    const permanent = isPermanentLeaveType(normalizedType);
    if (!permanent && !endDate) {
      throw new ValidationError('endDate is required for this leave type');
    }
    if (permanent && endDate) {
      throw new ValidationError('Permanent leave does not use an end date');
    }

    this._dateRange(startDate, endDate, { allowOpenEnded: permanent });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (new Date(startDate) < today) {
      throw new ValidationError('Start date cannot be in the past');
    }

    const fileList = Array.isArray(files) ? files : [];
    const photoPaths = fileList.length ? saveLeavePhotos(fileList, this.uploadsDir) : [];
    const attachmentPath = serializeAttachmentPaths(photoPaths);

    await this._assertNoLeaveOverlap(actor.id, startDate, endDate, normalizedType);

    const [result] = await this.pool.execute(
      `INSERT INTO leave_requests
         (employee_id, leave_type, start_date, end_date, reason, attachment_path, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [actor.id, normalizedType, startDate, permanent ? null : endDate, reason.trim(), attachmentPath]
    );

    if (photoPaths.length) {
      await this._audit(
        result.insertId,
        'uploaded',
        actor,
        `${photoPaths.length} photo(s): ${photoPaths.join(', ')}`
      );
    }

    return { id: result.insertId };
  }

  // ── Employee views own requests ────────────────────────────────────────────

  async getSelfLeaveRequests(actor) {
    this._assertEmployee(actor);

    const { selfApprLTSel, selfSigSel, selfLockedSel } = await getLeaveColumnSelectors(this.pool);

    const [rows] = await this.pool.execute(
      `SELECT id, leave_type, ${selfApprLTSel} start_date, end_date, total_days,
              reason, attachment_path, status, rejection_reason,
              ${selfSigSel} ${selfLockedSel} created_at
       FROM leave_requests
       WHERE employee_id = ?
       ORDER BY created_at DESC
       LIMIT 100`,
      [actor.id]
    );
    return rows.map(r => this._formatRow(r));
  }

  // ── HR/Admin views all requests ────────────────────────────────────────────

  async getAllLeaveRequests(actor, status, pagination = {}, filters = {}) {
    this._assertHR(actor);

    const { sigSel, lockedSel, apprLTSel } = await getLeaveColumnSelectors(this.pool);
    const { paginate, page, limit, offset } = pagination;

    const clauses = [];
    const params = [];
    if (status && status !== 'all') {
      clauses.push('lr.status = ?');
      params.push(status);
    }
    const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';

    const baseFrom = `
      FROM leave_requests lr
      JOIN employees e ON e.emp_id = lr.employee_id${where}`;

    if (paginate) {
      const [[countRow]] = await this.pool.execute(
        `SELECT COUNT(*) AS total ${baseFrom}`,
        params
      );
      const total = Number(countRow.total || 0);
      const [rows] = await this.pool.execute(
        `SELECT lr.id, lr.employee_id, lr.leave_type, ${apprLTSel}
                lr.start_date, lr.end_date, lr.total_days, lr.reason,
                lr.attachment_path, lr.status, lr.approved_by, lr.approved_at,
                lr.rejection_reason, ${sigSel} ${lockedSel}
                lr.created_at, ${SQL_NAME_E} AS employee_name, e.position AS employee_position
         ${baseFrom}
         ORDER BY lr.created_at DESC
         LIMIT ${limit} OFFSET ${offset}`,
        params
      );
      if (rows.length > 0) {
        await this._audit(rows[0].id, 'viewed', actor, `Viewed list page (${rows.length} records)`);
      }
      const { paginationMeta } = require('../core/pagination');
      return {
        items: rows.map((r) => this._formatRow(r)),
        ...paginationMeta(total, page, limit),
      };
    }

    const [rows] = await this.pool.execute(
      `SELECT lr.id, lr.employee_id, lr.leave_type, ${apprLTSel}
              lr.start_date, lr.end_date, lr.total_days, lr.reason,
              lr.attachment_path, lr.status, lr.approved_by, lr.approved_at,
              lr.rejection_reason, ${sigSel} ${lockedSel}
              lr.created_at, ${SQL_NAME_E} AS employee_name, e.position AS employee_position
       ${baseFrom}
       ORDER BY lr.created_at DESC
       LIMIT 500`,
      params
    );

    if (rows.length > 0) {
      await this._audit(rows[0].id, 'viewed', actor, `Viewed list (${rows.length} records)`);
    }

    return rows.map((r) => this._formatRow(r));
  }

  // ── HR approves leave — generates approval signature ──────────────────────

  async approveLeave(actor, leaveId, approvedLeaveType, ip) {
    this._assertHR(actor);

    const [rows] = await this.pool.execute(
      'SELECT * FROM leave_requests WHERE id = ? LIMIT 1',
      [Number(leaveId)]
    );
    if (!rows[0]) throw new NotFoundError('Leave request not found');
    const leave = rows[0];

    if (leave.status !== 'pending') {
      throw new InvalidOperationError('Only pending leave requests can be approved');
    }
    if (leave.document_locked) {
      throw new InvalidOperationError('This document is locked and cannot be modified');
    }
    this._assertNotOwnLeave(actor, leave.employee_id);

    const descriptiveCode =
      normalizeLeaveTypeCode(approvedLeaveType)
      || normalizeLeaveTypeCode(leave.leave_type)
      || 'ANNUAL';

    const [hrRows] = await this.pool.execute(
      'SELECT first_name, last_name, grandfather_name, username FROM employees WHERE emp_id = ? LIMIT 1',
      [actor.id]
    );
    const hrName = employeeDisplayName(hrRows[0]) || actor.username;
    const actorWithName = { ...actor, name: hrName };

    const signature = this._generateSignature(actorWithName, 'APPROVED', descriptiveCode);

    const [cols] = await this.pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leave_requests'`
    );
    const colNames = new Set(cols.map(c => c.COLUMN_NAME));

    let updateSql = `UPDATE leave_requests SET status = 'approved', approved_by = ?, approved_at = NOW(), rejection_reason = NULL`;
    const updateParams = [actor.id];

    if (colNames.has('approval_signature')) { updateSql += ', approval_signature = ?'; updateParams.push(signature); }
    if (colNames.has('document_locked'))    { updateSql += ', document_locked = TRUE'; }
    if (colNames.has('approved_leave_type')) { updateSql += ', approved_leave_type = ?'; updateParams.push(descriptiveCode); }

    updateSql += ' WHERE id = ?';
    updateParams.push(Number(leaveId));

    await this.pool.execute(updateSql, updateParams);

    await this._audit(
      Number(leaveId), 'approved', actorWithName,
      `Approved as ${descriptiveCode}`, ip
    );

    await this._markAttendanceAsLeave(leave.employee_id, leave.start_date, leave.end_date);
  }

  // ── HR rejects leave ──────────────────────────────────────────────────────

  async rejectLeave(actor, leaveId, rejectionReason, ip) {
    this._assertHR(actor);

    if (!rejectionReason || !rejectionReason.trim()) {
      throw new ValidationError('Rejection reason is required');
    }

    const [rows] = await this.pool.execute(
      'SELECT * FROM leave_requests WHERE id = ? LIMIT 1',
      [Number(leaveId)]
    );
    if (!rows[0]) throw new NotFoundError('Leave request not found');
    const leave = rows[0];

    if (leave.status !== 'pending') {
      throw new InvalidOperationError('Only pending leave requests can be rejected');
    }
    this._assertNotOwnLeave(actor, leave.employee_id);

    const [hrRows] = await this.pool.execute(
      'SELECT first_name, last_name, grandfather_name, username FROM employees WHERE emp_id = ? LIMIT 1',
      [actor.id]
    );
    const hrName = employeeDisplayName(hrRows[0]) || actor.username;
    const actorWithName = { ...actor, name: hrName };

    const signature = this._generateSignature(actorWithName, 'REJECTED', null);

    const [cols] = await this.pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'leave_requests'`
    );
    const colNames = new Set(cols.map(c => c.COLUMN_NAME));

    const reason = rejectionReason.trim();
    let updateSql = `UPDATE leave_requests SET status = 'rejected', approved_by = ?, approved_at = NOW(), rejection_reason = ?`;
    const updateParams = [actor.id, reason];

    if (colNames.has('approval_signature')) { updateSql += ', approval_signature = ?'; updateParams.push(signature); }

    updateSql += ' WHERE id = ?';
    updateParams.push(Number(leaveId));

    await this.pool.execute(updateSql, updateParams);

    await this._audit(
      Number(leaveId), 'rejected', actorWithName,
      `Rejected: ${reason}`, ip
    );
  }

  // ── Get document with signature for download ───────────────────────────────

  async _getLeaveRowForAttachments(actor, leaveId) {
    const [rows] = await this.pool.execute(
      `SELECT lr.id, lr.employee_id, lr.attachment_path, lr.status,
              IFNULL(lr.approval_signature, NULL) AS approval_signature,
              IFNULL(lr.document_locked, FALSE) AS document_locked,
              lr.approved_at, ${SQL_NAME_E} AS employee_name
       FROM leave_requests lr
       JOIN employees e ON e.emp_id = lr.employee_id
       WHERE lr.id = ? LIMIT 1`,
      [Number(leaveId)]
    );
    if (!rows[0]) throw new NotFoundError('Leave request not found');
    const row = rows[0];
    const isOwner = Number(row.employee_id) === Number(actor.id);
    const isHrAdmin = actor.role === 'HR_MANAGER' || actor.role === 'ADMIN';
    if (!isOwner && !isHrAdmin) {
      throw new AuthorizationError('You cannot access this leave request');
    }
    return row;
  }

  async getDocumentInfo(actor, leaveId) {
    this._assertHR(actor);
    const row = await this._getLeaveRowForAttachments(actor, leaveId);
    const paths = parseAttachmentPaths(row.attachment_path);
    if (!paths.length) throw new NotFoundError('No photos attached to this leave request');

    await this._audit(Number(leaveId), 'downloaded', actor);

    let sig = null;
    try { sig = row.approval_signature ? JSON.parse(row.approval_signature) : null; } catch {}

    const attachments = paths.map((filePath, index) => ({
      index,
      filePath,
      fileName: path.basename(filePath),
      url: `/api/leave-requests/${leaveId}/download?index=${index}`,
    }));

    return {
      leaveId: row.id,
      filePath: paths[0],
      attachments,
      status: row.status,
      locked: !!row.document_locked,
      employeeName: row.employee_name,
      approvedAt: row.approved_at,
      signature: sig,
    };
  }

  async getAttachmentFile(actor, leaveId, index = 0) {
    const row = await this._getLeaveRowForAttachments(actor, leaveId);
    const paths = parseAttachmentPaths(row.attachment_path);
    if (!paths.length) throw new NotFoundError('No photos attached');
    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= paths.length) {
      throw new NotFoundError('Photo not found');
    }
    const filePath = paths[idx];
    const absPath = path.join(this.uploadsDir, path.basename(filePath));
    if (!fs.existsSync(absPath)) throw new NotFoundError('File not found on server');
    if (actor.role === 'HR_MANAGER' || actor.role === 'ADMIN') {
      await this._audit(Number(leaveId), 'downloaded', actor, `Photo ${idx + 1}`);
    }
    return { filePath, absPath, fileName: path.basename(filePath) };
  }

  // ── Get audit trail for a leave request ───────────────────────────────────

  async getAuditTrail(actor, leaveId) {
    this._assertHR(actor);
    const [rows] = await this.pool.execute(
      `SELECT action, actor_name, actor_role, notes, created_at
       FROM leave_document_audit
       WHERE leave_id = ?
       ORDER BY created_at ASC`,
      [Number(leaveId)]
    );
    return rows;
  }

  // ── Mark attendance as leave_approved ─────────────────────────────────────

  async _markAttendanceAsLeave(employeeId, startDate, endDate) {
    const start   = new Date(startDate);
    const end     = new Date(endDate);
    const current = new Date(start);
    while (current <= end) {
      const dateStr = current.toISOString().slice(0, 10);
      const day = current.getDay();
      if (day !== 0 && day !== 6) {
        await this.pool.execute(
          `INSERT INTO attendance (employee_id, date, status, notes)
           VALUES (?, ?, 'leave_approved', 'Approved leave')
           ON DUPLICATE KEY UPDATE status = 'leave_approved', notes = 'Approved leave'`,
          [employeeId, dateStr]
        );
      }
      current.setDate(current.getDate() + 1);
    }
  }

  // ── Payroll: get approved leave days ──────────────────────────────────────

  async getApprovedLeaveDaysForPayroll(employeeId, yearMonth) {
    const [year, month] = yearMonth.split('-').map(Number);
    const startOfMonth  = `${yearMonth}-01`;
    const endOfMonth    = new Date(year, month, 0).toISOString().slice(0, 10);

    const [rows] = await this.pool.execute(
      `SELECT leave_type, approved_leave_type,
              COALESCE(approved_leave_type, leave_type) AS effective_type,
              total_days, start_date, end_date
       FROM leave_requests
       WHERE employee_id = ? AND status = 'approved'
         AND start_date <= ?
         AND (end_date IS NULL OR end_date >= ?)`,
      [employeeId, endOfMonth, startOfMonth]
    );

    let paidLeaveDays = 0, unpaidLeaveDays = 0;
    for (const row of rows) {
      const leaveStart = new Date(Math.max(new Date(row.start_date), new Date(startOfMonth)));
      const leaveEnd = row.end_date
        ? new Date(Math.min(new Date(row.end_date), new Date(endOfMonth)))
        : new Date(endOfMonth);
      const days = Math.ceil((leaveEnd - leaveStart) / 86400000) + 1;
      if (days <= 0) continue;
      const payrollCat = resolvePayrollCategory(row.effective_type, row.leave_type);
      if (payrollCat === 'PAID' || payrollCat === 'SICK') paidLeaveDays += days;
      else if (payrollCat === 'UNPAID') unpaidLeaveDays += days;
    }
    return { paidLeaveDays, unpaidLeaveDays };
  }

  // ── Format row helper ──────────────────────────────────────────────────────

  _formatRow(r) {
    let sig = null;
    try { sig = r.approval_signature ? JSON.parse(r.approval_signature) : null; } catch {}
    const attachment_paths = parseAttachmentPaths(r.attachment_path);
    return {
      ...r,
      attachment_paths,
      attachment_path: attachment_paths[0] || r.attachment_path || null,
      approval_signature: sig,
      document_locked: !!r.document_locked,
    };
  }
}

module.exports = LeaveService;
