import React, { useState, useEffect } from 'react';
import { FaPaperPlane, FaCalendarAlt, FaFileAlt, FaCheckCircle, FaTimesCircle, FaClock, FaDownload, FaImage, FaTimes } from 'react-icons/fa';
import { API_BASE } from '../../api/config';
import { apiFetch } from '../../api/http';
import { createLeaveRequest, getSelfLeaveRequests, downloadLeaveCertificate } from '../../api/client';
import {
  LEAVE_TYPES,
  LEAVE_TYPE_GROUPS,
  DEFAULT_LEAVE_TYPE,
  getLeaveTypeDescription,
  getLeaveTypeLabel,
  getLeaveTypeColor,
  isPermanentLeaveType,
  formatLeavePeriod,
  formatLeaveDays,
} from '../../constants/leaveTypes';
import {
  MAX_LEAVE_PHOTOS,
  ALLOWED_PHOTO_ACCEPT,
  validateLeavePhotos,
  appendLeavePhotosToFormData,
  parseAttachmentPaths,
} from '../../utils/leaveAttachments';
import { compareGregorianIso, formatEthDate, todayGregorianIso } from '../../utils/dateUtils';
import EthiopianDateInput from '../../components/DateInput';
import './EmployeeLeaveForm.css';

const EmployeeLeaveForm = () => {
  const [form, setForm] = useState({
    leaveType: DEFAULT_LEAVE_TYPE,
    startDate: '',
    endDate: '',
    reason: '',
    photos: [],
  });
  const [photoPreviews, setPhotoPreviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory]       = useState([]);
  const [error, setError]           = useState('');
  const [success, setSuccess]       = useState('');
  const [downloading, setDownloading] = useState(null);

  const loadHistory = async () => {
    try { setHistory(await getSelfLeaveRequests() || []); }
    catch { setHistory([]); }
  };

  useEffect(() => { loadHistory(); }, []);

  useEffect(() => {
    const urls = form.photos.map((file) => URL.createObjectURL(file));
    setPhotoPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [form.photos]);

  const handlePhotosChange = (e) => {
    const picked = Array.from(e.target.files || []);
    const merged = [...form.photos, ...picked].slice(0, MAX_LEAVE_PHOTOS);
    const check = validateLeavePhotos(merged);
    if (check.valid) setForm((p) => ({ ...p, photos: merged }));
    setError(check.error || '');
    e.target.value = '';
  };

  const removePhoto = (index) => {
    setForm((p) => ({ ...p, photos: p.photos.filter((_, i) => i !== index) }));
    setError('');
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'leaveType') {
      setForm((p) => ({
        ...p,
        leaveType: value,
        endDate: isPermanentLeaveType(value) ? '' : p.endDate,
      }));
    } else setForm((p) => ({ ...p, [name]: value }));
    setError('');
  };

  const handleCertDownload = async (req) => {
    setDownloading(req.id);
    try {
      await downloadLeaveCertificate(req.id, req.employee_name || 'employee');
    } catch (e) {
      setError(e.message || 'Failed to download certificate');
    } finally {
      setDownloading(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setSuccess('');

    if (!form.startDate) { setError('Please select a start date.'); return; }
    if (compareGregorianIso(form.startDate, todayGregorianIso()) < 0) { setError('Start date cannot be in the past.'); return; }
    const permanent = isPermanentLeaveType(form.leaveType);
    if (!permanent) {
      if (!form.endDate) { setError('Please select an end date.'); return; }
      if (compareGregorianIso(form.endDate, form.startDate) < 0) {
        setError('End date must be on or after start date.');
        return;
      }
    }
    if (!form.reason.trim()) { setError('Please provide a reason.'); return; }
    const photoCheck = validateLeavePhotos(form.photos);
    if (!photoCheck.valid) { setError(photoCheck.error); return; }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('leaveType',  form.leaveType);
      fd.append('startDate',  form.startDate);
      if (!permanent) fd.append('endDate', form.endDate);
      fd.append('reason', form.reason);
      appendLeavePhotosToFormData(fd, form.photos);

      await createLeaveRequest(fd);
      setForm({ leaveType: DEFAULT_LEAVE_TYPE, startDate: '', endDate: '', reason: '', photos: [] });
      await loadHistory();
      setSuccess('Leave request submitted successfully. Awaiting HR approval.');
    } catch (err) {
      setError(err.message || 'Failed to submit leave request.');
    } finally {
      setSubmitting(false);
    }
  };

  const statusIcon = (s) => {
    if (s === 'approved') return <FaCheckCircle style={{ color: '#16a34a' }} />;
    if (s === 'rejected') return <FaTimesCircle style={{ color: '#dc2626' }} />;
    return <FaClock style={{ color: '#d97706' }} />;
  };


  return (
    <div className="lf-container">

      {/* ── Submit form ── */}
      <div className="lf-card">
        <div className="lf-card-header">
          <FaCalendarAlt className="lf-card-icon" />
          <div>
            <h3>Submit Leave Request</h3>
            <p>Fill in the details — photos are optional (up to {MAX_LEAVE_PHOTOS})</p>
          </div>
        </div>

        {error   && <div className="lf-alert lf-alert-error">{error}</div>}
        {success && <div className="lf-alert lf-alert-success">{success}</div>}

        <form onSubmit={handleSubmit} className="lf-form">
          <div className="lf-form-grid">
            <div className="lf-field lf-field-full">
              <label>Type of leave *</label>
              <select name="leaveType" value={form.leaveType} onChange={handleChange} required>
                {LEAVE_TYPE_GROUPS.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {LEAVE_TYPES.filter((t) => t.group === group.id).map((t) => (
                      <option key={t.code} value={t.code}>{t.label}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <p className="lf-hint">{getLeaveTypeDescription(form.leaveType)}</p>
            </div>

            <div className="lf-field">
              <label>Start date *</label>
              <EthiopianDateInput
                value={form.startDate}
                onChange={(iso) => { setForm((p) => ({ ...p, startDate: iso })); setError(''); }}
                min={todayGregorianIso()}
                futureYears={10}
              />
            </div>

            {!isPermanentLeaveType(form.leaveType) ? (
              <div className="lf-field">
                <label>End date *</label>
                <EthiopianDateInput
                  value={form.endDate}
                  min={form.startDate}
                  onChange={(iso) => { setForm((p) => ({ ...p, endDate: iso })); setError(''); }}
                />
              </div>
            ) : (
              <div className="lf-field lf-field-full">
                <p className="lf-permanent-banner">
                  <strong>Permanent leave</strong> — no end date required.
                </p>
              </div>
            )}

            <div className="lf-field lf-field-full">
              <label>Reason *</label>
              <textarea name="reason" value={form.reason} onChange={handleChange}
                rows={3} placeholder="Describe the reason for your leave request…" required />
            </div>

            <div className="lf-field lf-field-full">
              <label>
                Supporting photos <span>(optional — up to {MAX_LEAVE_PHOTOS}, JPG/PNG/WebP/GIF, 5 MB each)</span>
              </label>
              <input
                type="file"
                name="photos"
                accept={ALLOWED_PHOTO_ACCEPT}
                multiple
                onChange={handlePhotosChange}
                disabled={form.photos.length >= MAX_LEAVE_PHOTOS}
              />
              {form.photos.length > 0 && (
                <p className="lf-file-selected">
                  <FaImage /> {form.photos.length} photo{form.photos.length !== 1 ? 's' : ''} selected
                </p>
              )}
              {photoPreviews.length > 0 && (
                <ul className="lf-photo-grid">
                  {photoPreviews.map((url, i) => (
                    <li key={url} className="lf-photo-thumb">
                      <img src={url} alt={`Selected ${i + 1}`} />
                      <button type="button" className="lf-photo-remove" onClick={() => removePhoto(i)} aria-label="Remove photo">
                        <FaTimes />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <button type="submit" className="lf-submit-btn" disabled={submitting}>
            <FaPaperPlane />
            {submitting ? 'Submitting…' : 'Submit Leave Request'}
          </button>
        </form>
      </div>

      {/* ── History ── */}
      <div className="lf-card">
        <div className="lf-card-header">
          <FaFileAlt className="lf-card-icon" />
          <div>
            <h3>My Leave History</h3>
            <p>{history.length} request{history.length !== 1 ? 's' : ''} total</p>
          </div>
        </div>

        {history.length === 0 ? (
          <div className="lf-empty">No leave requests yet.</div>
        ) : (
          <div className="lf-history-list">
            {history.map(req => {
              const tc = getLeaveTypeColor(req.leave_type);
              return (
                <div key={req.id} className="lf-history-item">
                  <div className="lf-history-left">
                    <span className="lf-type-badge" style={{ background: tc.bg, color: tc.color }}>
                      {getLeaveTypeLabel(req.leave_type)}
                    </span>
                    <div style={{ flex: 1 }}>
                      <p className="lf-history-dates">
                        {formatLeavePeriod(req.start_date, req.end_date, req.leave_type)}
                        <span className="lf-days"> ({formatLeaveDays(req.total_days, req.leave_type, req.end_date)})</span>
                      </p>
                      <p className="lf-history-reason">{req.reason}</p>
                      {req.rejection_reason && (
                        <p className="lf-rejection-reason">Rejected: {req.rejection_reason}</p>
                      )}
                      {/* Approval signature stamp */}
                      {req.approval_signature && (
                        <div className={`lf-sig-stamp lf-sig-${req.status}`}>
                          <span className="lf-sig-label">
                            {req.status === 'approved' ? '✅ APPROVED' : '❌ REJECTED'}
                          </span>
                          <span className="lf-sig-by">
                            by {req.approval_signature.hr_name} · {formatEthDate(req.approval_signature.timestamp)}
                          </span>
                          {req.approved_leave_type && (
                            <span className="lf-sig-type">
                              Payroll: {req.approved_leave_type === 'PAID' ? 'Paid' : req.approved_leave_type === 'SICK' ? 'Sick' : 'Unpaid'}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="lf-history-right">
                    <span className={`lf-status ${req.status}`}>
                      {statusIcon(req.status)} {req.status}
                    </span>
                    {(() => {
                      const paths = req.attachment_paths?.length
                        ? req.attachment_paths
                        : parseAttachmentPaths(req.attachment_path);
                      if (!paths.length) return null;
                      return paths.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="lf-view-link"
                          onClick={async () => {
                            const res = await apiFetch(
                              `${API_BASE}/leave-requests/${req.id}/download?index=${idx}`
                            );
                            if (!res.ok) return;
                            const blob = await res.blob();
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `leave_${req.id}_photo_${idx + 1}`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                        >
                          Photo {idx + 1}
                        </button>
                      ));
                    })()}
                    {(req.status === 'approved' || req.status === 'rejected') && (
                      <button
                        className="lf-cert-btn"
                        onClick={() => handleCertDownload(req)}
                        disabled={downloading === req.id}
                      >
                        <FaDownload />
                        {downloading === req.id ? 'Generating…' : 'Certificate'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};

export default EmployeeLeaveForm;
