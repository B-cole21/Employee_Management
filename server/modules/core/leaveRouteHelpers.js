'use strict';

const { AppError } = require('./AppError');

function leaveErrHandler(res, err) {
  if (err instanceof AppError) return res.status(err.statusCode).json({ success: false, message: err.message });
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ success: false, message: 'Each photo must be 5 MB or smaller' });
  }
  if (err?.code === 'LIMIT_FILE_COUNT' || err?.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ success: false, message: 'You can attach up to 6 photos' });
  }
  const msg = String(err?.message || '');
  if (msg.includes('photo') || msg.includes('Only photo')) {
    return res.status(400).json({ success: false, message: msg });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Server error' });
}

/** Wrap multer upload middleware so file-filter / limit errors reach leaveErrHandler. */
function withLeavePhotoUpload(uploadMiddleware, handler) {
  return (req, res, next) => {
    uploadMiddleware(req, res, (err) => {
      if (err) return leaveErrHandler(res, err);
      return handler(req, res, next);
    });
  };
}

function createNotifyHrOfNewLeave(notificationService) {
  return function notifyHrOfNewLeave(submitter, leaveId) {
    const isHrSubmitter = submitter?.role === 'HR_MANAGER';
    const exclude = isHrSubmitter ? [submitter.id] : [];
    const who = isHrSubmitter
      ? (submitter.username || 'An HR Manager')
      : (submitter.username || 'An employee');
    const message = isHrSubmitter
      ? `${who} submitted a leave request. Another HR Manager must approve it.`
      : `${who} submitted a leave request awaiting your review.`;
    return notificationService.notifyRole(
      'HR_MANAGER',
      'LEAVE_SUBMITTED',
      'New Leave Request',
      message,
      'leave_request',
      leaveId,
      exclude
    );
  };
}

module.exports = { leaveErrHandler, withLeavePhotoUpload, createNotifyHrOfNewLeave };
