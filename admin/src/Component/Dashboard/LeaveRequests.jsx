import React, { useState, useEffect } from 'react';
import {
  FaCheckCircle, FaTimesCircle, FaFilter, FaEye, FaCalendarAlt,
  FaUser, FaDownload, FaHistory, FaTimes, FaLock, FaFileAlt,
} from 'react-icons/fa';
import { API_BASE } from '../../api/config';
import { apiFetch } from '../../api/http';
import { getAllLeaveRequests, approveLeaveRequest, rejectLeaveRequest, getLeaveAuditTrail } from '../../api/client';
import { getStoredUserId } from '../../utils/session';
import {
  LEAVE_TYPES,
  getLeaveTypeLabel,
  getLeaveTypeColor,
  getPayrollCategoryLabel,
  normalizeLeaveTypeCode,
  formatLeavePeriod,
  formatLeaveDays,
} from '../../constants/leaveTypes';
import { parseAttachmentPaths } from '../../utils/leaveAttachments';
import { formatEthDateTime } from '../../utils/dateUtils';
import './LeaveRequests.css';

const downloadWithAuth = async (url, filename) => {
  const res = await apiFetch(url);
  if (!res.ok) { alert('Download failed'); return; }
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
};


const ACTION_ICONS = {
  uploaded:   '📤',
  viewed:     '👁️',
  approved:   '✅',
  rejected:   '❌',
  downloaded: '⬇️',
};

// ── Audit Trail Modal ─────────────────────────────────────────────────────────
const AuditModal = ({ leaveId, employeeName, onClose }) => {
  const [trail, setTrail]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');

  useEffect(() => {
    getLeaveAuditTrail(leaveId)
      .then(setTrail)
      .catch(e => setError(e.message || 'Failed to load audit trail'))
      .finally(() => setLoading(false));
  }, [leaveId]);

  return (
    <div className="lr-modal-overlay" onClick={onClose}>
      <div className="lr-modal" onClick={e => e.stopPropagation()}>
        <div className="lr-modal-header">
          <div>
            <h3>Audit Trail</h3>
            <p>{employeeName} — Leave #{leaveId}</p>
          </div>
          <button className="lr-modal-close" onClick={onClose}><FaTimes /></button>
        </div>

        {loading && <div className="lr-modal-loading">Loading…</div>}
        {error   && <div className="lr-alert lr-alert-error">{error}</div>}

        {!loading && !error && trail.length === 0 && (
          <div className="lr-modal-empty">No audit records yet.</div>
        )}

        {!loading && trail.length > 0 && (
          <div className="lr-audit-list">
            {trail.map((entry, i) => (
              <div key={i} className={`lr-audit-entry lr-audit-${entry.action}`}>
                <span className="lr-audit-icon">{ACTION_ICONS[entry.action] || '📋'}</span>
                <div className="lr-audit-body">
                  <div className="lr-audit-top">
                    <span className="lr-audit-action">{entry.action.toUpperCase()}</span>
                    <span className="lr-audit-actor">{entry.actor_name} ({entry.actor_role})</span>
                  </div>
                  {entry.notes && <p className="lr-audit-notes">{entry.notes}</p>}
                  <p className="lr-audit-time">{formatEthDateTime(entry.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ── Main Component ────────────────────────────────────────────────────────────
const LeaveRequests = ({ actor = 'HR_MANAGER' }) => {
  const currentUserId = getStoredUserId() || 0;
  const isOwnLeave = (req) => Number(req.employee_id) === currentUserId;
  const canDecideLeave = (req) =>
    req.status === 'pending'
    && actor === 'HR_MANAGER'
    && !isOwnLeave(req);

  const [requests,         setRequests]         = useState([]);
  const [filterStatus,     setFilterStatus]     = useState('pending');
  const [loading,          setLoading]          = useState(false);
  const [rejectingId,      setRejectingId]      = useState(null);
  const [rejectionReason,  setRejectionReason]  = useState('');
  const [approvingId,      setApprovingId]      = useState(null);
  const [approveLeaveType, setApproveLeaveType] = useState('');
  const [actionLoading,    setActionLoading]    = useState(null);
  const [error,            setError]            = useState('');
  const [success,          setSuccess]          = useState('');
  const [auditFor,         setAuditFor]         = useState(null); // { id, name }

  const load = async (status) => {
    setLoading(true); setError('');
    try {
      const list = await getAllLeaveRequests(status === 'all' ? undefined : status);
      setRequests(Array.isArray(list) ? list : list?.items || []);
    } catch (e) { setError(e.message || 'Failed to load'); setRequests([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(filterStatus); }, [filterStatus]);

  const showSuccess = (msg) => { setSuccess(msg); setTimeout(() => setSuccess(''), 4000); };

  const handleApproveSubmit = async (req) => {
    setActionLoading(req.id);
    try {
      const finalType = approveLeaveType || req.leave_type;
      await approveLeaveRequest(req.id, finalType);
      setApprovingId(null); setApproveLeaveType('');
      showSuccess(`Leave approved for ${req.employee_name} as ${getLeaveTypeLabel(finalType)}.`);
      await load(filterStatus);
    } catch (e) { setError(e.message || 'Failed to approve'); }
    finally { setActionLoading(null); }
  };

  const handleRejectSubmit = async () => {
    if (!rejectionReason.trim()) return;
    setActionLoading(rejectingId);
    try {
      await rejectLeaveRequest(rejectingId, rejectionReason.trim());
      setRejectingId(null); setRejectionReason('');
      showSuccess('Leave request rejected.');
      await load(filterStatus);
    } catch (e) { setError(e.message || 'Failed to reject'); }
    finally { setActionLoading(null); }
  };

  return (
    <div className="lr-container">
      {auditFor && (
        <AuditModal
          leaveId={auditFor.id}
          employeeName={auditFor.name}
          onClose={() => setAuditFor(null)}
        />
      )}

      <div className="lr-header">
        <div>
          <h2>Leave Requests</h2>
          <p>Review, finalize leave type, and approve or reject</p>
        </div>
        <div className="lr-filters">
          <div className="lr-filter">
            <FaFilter />
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
              <option value="all">All</option>
            </select>
          </div>
        </div>
      </div>

      {error   && <div className="lr-alert lr-alert-error">{error}</div>}
      {success && <div className="lr-alert lr-alert-success">{success}</div>}

      {loading ? (
        <div className="lr-loading">Loading…</div>
      ) : requests.length === 0 ? (
        <div className="lr-empty">
          <span>📭</span>
          <p>No {filterStatus !== 'all' ? filterStatus : ''} leave requests found.</p>
        </div>
      ) : (
        <div className="lr-list">
          {requests.map(req => {
            const requestedTc = getLeaveTypeColor(req.leave_type);
            const approvedPayrollTc = getLeaveTypeColor(req.approved_leave_type);
            return (
              <div key={req.id} className="lr-card">

                {/* ── Header ── */}
                <div className="lr-card-header">
                  <div className="lr-emp-info">
                    <div className="lr-emp-avatar"><FaUser /></div>
                    <div>
                      <p className="lr-emp-name">{req.employee_name}</p>
                      <p className="lr-emp-dept">ID #{req.employee_id}</p>
                    </div>
                  </div>
                  <div className="lr-card-badges">
                    <div className="lr-type-group">
                      <span className="lr-type-label">Requested</span>
                      <span className="lr-type-badge" style={{ background: requestedTc.bg, color: requestedTc.color }}>
                        {getLeaveTypeLabel(req.leave_type)}
                      </span>
                    </div>
                    {req.approved_leave_type && (
                      <div className="lr-type-group">
                        <span className="lr-type-label">Payroll</span>
                        <span className="lr-type-badge" style={{ background: approvedPayrollTc.bg, color: approvedPayrollTc.color }}>
                          {getPayrollCategoryLabel(req.approved_leave_type)}
                        </span>
                      </div>
                    )}
                    <span className={`lr-status-badge ${req.status}`}>
                      {req.document_locked && <FaLock style={{ fontSize: '0.6rem', marginRight: 3 }} />}
                      {req.status}
                    </span>
                  </div>
                </div>

                {/* ── Body ── */}
                <div className="lr-card-body">
                  <div className="lr-detail-row">
                    <FaCalendarAlt />
                    <span>{formatLeavePeriod(req.start_date, req.end_date, req.leave_type)}</span>
                    <strong>{formatLeaveDays(req.total_days, req.leave_type, req.end_date)}</strong>
                  </div>
                  {req.reason && <div className="lr-reason"><span>Reason:</span> {req.reason}</div>}
                  {req.rejection_reason && <div className="lr-rejection"><span>Rejected:</span> {req.rejection_reason}</div>}

                  {/* Photo attachments */}
                  {(() => {
                    const paths = req.attachment_paths?.length
                      ? req.attachment_paths
                      : parseAttachmentPaths(req.attachment_path);
                    if (!paths.length) {
                      return (
                        <div className="lr-no-doc">
                          <FaFileAlt /> No photos attached
                        </div>
                      );
                    }
                    return (
                      <div className="lr-doc-actions">
                        {paths.map((filePath, idx) => {
                          const ext = (filePath.split('.').pop() || 'jpg').toLowerCase();
                          const base = `leave_${req.id}_${req.employee_name}_photo${idx + 1}`;
                          const filename = `${base}.${ext}`;
                          const url = `${API_BASE}/leave-requests/${req.id}/download?index=${idx}`;
                          return (
                            <span key={idx} className="lr-photo-actions">
                              <button
                                type="button"
                                className="lr-attachment"
                                onClick={() => downloadWithAuth(url, filename)}
                              >
                                <FaEye /> Photo {idx + 1}
                              </button>
                              <button
                                type="button"
                                className="lr-attachment lr-download"
                                onClick={() => downloadWithAuth(url, filename)}
                              >
                                <FaDownload />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {/* Approval signature badge */}
                  {req.approval_signature && (
                    <div className={`lr-signature ${req.status}`}>
                      <div className="lr-sig-stamp">
                        {req.status === 'approved' ? '✅ APPROVED' : '❌ REJECTED'}
                      </div>
                      <div className="lr-sig-details">
                        <span>By: <strong>{req.approval_signature.hr_name}</strong></span>
                        <span>At: <strong>{formatEthDateTime(req.approval_signature.timestamp)}</strong></span>
                        <span className="lr-sig-id">Sig ID: {req.approval_signature.signature_id?.slice(0, 8)}…</span>
                      </div>
                    </div>
                  )}

                  {/* Audit trail button */}
                  <button
                    className="lr-audit-btn"
                    onClick={() => setAuditFor({ id: req.id, name: req.employee_name })}
                  >
                    <FaHistory /> View Audit Trail
                  </button>
                </div>

                {req.status === 'pending' && actor === 'HR_MANAGER' && isOwnLeave(req) && (
                  <div className="lr-own-notice" role="status">
                    <FaLock /> This is your leave request. Another HR Manager must approve or reject it.
                  </div>
                )}

                {/* ── HR Actions (other HR only) ── */}
                {canDecideLeave(req) && approvingId !== req.id && rejectingId !== req.id && (
                  <div className="lr-card-actions">
                    <button className="lr-btn-approve"
                      onClick={() => {
                        setApprovingId(req.id);
                        setApproveLeaveType(normalizeLeaveTypeCode(req.leave_type) || req.leave_type);
                        setRejectingId(null);
                      }}
                      disabled={actionLoading === req.id}>
                      <FaCheckCircle /> Approve
                    </button>
                    <button className="lr-btn-reject"
                      onClick={() => { setRejectingId(req.id); setRejectionReason(''); setApprovingId(null); }}
                      disabled={actionLoading === req.id}>
                      <FaTimesCircle /> Reject
                    </button>
                  </div>
                )}

                {/* Approve panel */}
                {approvingId === req.id && canDecideLeave(req) && (
                  <div className="lr-approve-form">
                    <p className="lr-approve-title">Finalize Leave Type</p>
                    <p className="lr-approve-hint">
                      Employee requested <strong>{getLeaveTypeLabel(req.leave_type)}</strong>.
                      Confirm or change the leave category before approving.
                    </p>
                    <div className="lr-type-selector">
                      {LEAVE_TYPES.map((t) => {
                        const tc = getLeaveTypeColor(t.code);
                        const selected = normalizeLeaveTypeCode(approveLeaveType) === t.code;
                        return (
                          <button
                            key={t.code}
                            type="button"
                            className={`lr-type-btn ${selected ? 'selected' : ''}`}
                            style={selected ? { background: tc.bg, color: tc.color, borderColor: tc.color } : {}}
                            onClick={() => setApproveLeaveType(t.code)}
                          >
                            <span className="lr-type-btn-name">{t.label}</span>
                            <span className="lr-type-btn-desc">{t.description}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="lr-reject-actions">
                      <button className="lr-btn-cancel" onClick={() => { setApprovingId(null); setApproveLeaveType(''); }}>Cancel</button>
                      <button className="lr-btn-approve-submit"
                        onClick={() => handleApproveSubmit(req)}
                        disabled={!approveLeaveType || actionLoading === req.id}>
                        {actionLoading === req.id ? 'Approving…' : `Approve as ${getLeaveTypeLabel(approveLeaveType)}`}
                      </button>
                    </div>
                  </div>
                )}

                {/* Reject panel */}
                {rejectingId === req.id && canDecideLeave(req) && (
                  <div className="lr-reject-form">
                    <label>Rejection reason *</label>
                    <textarea value={rejectionReason} onChange={e => setRejectionReason(e.target.value)}
                      placeholder="Provide a clear reason…" rows={3} />
                    <div className="lr-reject-actions">
                      <button className="lr-btn-cancel" onClick={() => { setRejectingId(null); setRejectionReason(''); }}>Cancel</button>
                      <button className="lr-btn-reject-submit"
                        onClick={handleRejectSubmit}
                        disabled={!rejectionReason.trim() || actionLoading === req.id}>
                        {actionLoading === req.id ? 'Rejecting…' : 'Confirm Rejection'}
                      </button>
                    </div>
                  </div>
                )}

              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LeaveRequests;
