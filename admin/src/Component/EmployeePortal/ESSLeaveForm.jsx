import React, { useEffect, useState } from 'react';
import { FaPaperPlane, FaCalendarAlt, FaImage, FaTimes } from 'react-icons/fa';
import { submitLeaveRequest } from '../../api/client';
import {
  LEAVE_TYPES,
  LEAVE_TYPE_GROUPS,
  DEFAULT_LEAVE_TYPE,
  getLeaveTypeDescription,
  isPermanentLeaveType,
} from '../../constants/leaveTypes';
import {
  MAX_LEAVE_PHOTOS,
  ALLOWED_PHOTO_ACCEPT,
  validateLeavePhotos,
  appendLeavePhotosToFormData,
} from '../../utils/leaveAttachments';
import { compareGregorianIso, todayGregorianIso } from '../../utils/dateUtils';
import EthiopianDateInput from '../../components/DateInput';
import './ESSLeaveForm.css';

const Toast = ({ message, onClose }) => (
  <div className="esslf-toast" role="alert">
    <span className="esslf-toast-icon">✅</span>
    <span>{message}</span>
    <button className="esslf-toast-close" onClick={onClose} aria-label="Dismiss">×</button>
  </div>
);

const ESSLeaveForm = ({ onSuccess }) => {
  const [form, setForm] = useState({
    leaveType: DEFAULT_LEAVE_TYPE,
    startDate: '',
    endDate: '',
    reason: '',
    photos: [],
  });

  const [photoPreviews, setPhotoPreviews] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    const urls = form.photos.map((file) => URL.createObjectURL(file));
    setPhotoPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [form.photos]);

  const handlePhotosChange = (e) => {
    const picked = Array.from(e.target.files || []);
    const merged = [...form.photos, ...picked].slice(0, MAX_LEAVE_PHOTOS);
    const check = validateLeavePhotos(merged);
    setForm((prev) => ({ ...prev, photos: check.valid ? merged : prev.photos }));
    setErrors((prev) => ({ ...prev, photos: check.error || '' }));
    setApiError('');
    e.target.value = '';
  };

  const removePhoto = (index) => {
    setForm((prev) => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index),
    }));
    setErrors((prev) => ({ ...prev, photos: '' }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === 'leaveType') {
      setForm((prev) => ({
        ...prev,
        leaveType: value,
        endDate: isPermanentLeaveType(value) ? '' : prev.endDate,
      }));
      setErrors((prev) => ({ ...prev, leaveType: '', endDate: '' }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }

    setApiError('');
  };

  const validate = () => {
    const errs = {};

    if (!form.leaveType) {
      errs.leaveType = 'Please select a leave type.';
    }

    if (!form.startDate) {
      errs.startDate = 'Start date is required.';
    } else if (compareGregorianIso(form.startDate, todayGregorianIso()) < 0) {
      errs.startDate = 'Start date cannot be in the past.';
    }

    const permanent = isPermanentLeaveType(form.leaveType);
    if (!permanent) {
      if (!form.endDate) {
        errs.endDate = 'End date is required.';
      } else if (form.startDate && compareGregorianIso(form.endDate, form.startDate) < 0) {
        errs.endDate = 'End date must be on or after the start date.';
      }
    }

    if (!form.reason.trim()) {
      errs.reason = 'Reason is required.';
    }

    const photoCheck = validateLeavePhotos(form.photos);
    if (!photoCheck.valid) {
      errs.photos = photoCheck.error;
    }

    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');

    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('leaveType', form.leaveType);
      fd.append('startDate', form.startDate);
      if (!isPermanentLeaveType(form.leaveType)) {
        fd.append('endDate', form.endDate);
      }
      fd.append('reason', form.reason.trim());
      appendLeavePhotosToFormData(fd, form.photos);

      await submitLeaveRequest(fd);

      setForm({ leaveType: DEFAULT_LEAVE_TYPE, startDate: '', endDate: '', reason: '', photos: [] });
      setErrors({});

      setToast('Leave request submitted successfully. Awaiting HR approval.');
      if (typeof onSuccess === 'function') {
        setTimeout(() => {
          setToast('');
          onSuccess();
        }, 1800);
      }
    } catch (err) {
      setApiError(err.message || 'Failed to submit leave request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const hint = getLeaveTypeDescription(form.leaveType);
  const permanent = isPermanentLeaveType(form.leaveType);

  return (
    <div className="esslf-container">
      {toast && <Toast message={toast} onClose={() => setToast('')} />}

      <div className="esslf-card">
        <div className="esslf-card-header">
          <FaCalendarAlt className="esslf-card-icon" />
          <div>
            <h3>Submit Leave Request</h3>
            <p>Choose the type that best describes your time off, then add dates and a clear reason.</p>
          </div>
        </div>

        {apiError && (
          <div className="esslf-alert esslf-alert-error" role="alert">
            {apiError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="esslf-form" noValidate>
          <div className="esslf-form-grid">
            <div className="esslf-field esslf-field-full">
              <label htmlFor="esslf-leaveType">Type of leave *</label>
              <select
                id="esslf-leaveType"
                name="leaveType"
                value={form.leaveType}
                onChange={handleChange}
                className={errors.leaveType ? 'esslf-input-error' : ''}
              >
                {LEAVE_TYPE_GROUPS.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {LEAVE_TYPES.filter((t) => t.group === group.id).map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {errors.leaveType && (
                <span className="esslf-field-error">{errors.leaveType}</span>
              )}
              {hint && <span className="esslf-hint">{hint}</span>}
            </div>

            <div className="esslf-field">
              <label htmlFor="esslf-startDate">Start date *</label>
              <EthiopianDateInput
                id="esslf-startDate"
                value={form.startDate}
                onChange={(iso) => {
                  setForm((p) => ({ ...p, startDate: iso }));
                  setErrors((prev) => ({ ...prev, startDate: '' }));
                }}
                min={todayGregorianIso()}
                futureYears={10}
                className={errors.startDate ? 'esslf-input-error' : ''}
              />
              {errors.startDate && (
                <span className="esslf-field-error">{errors.startDate}</span>
              )}
            </div>

            {!permanent ? (
              <div className="esslf-field">
                <label htmlFor="esslf-endDate">End date *</label>
                <EthiopianDateInput
                  id="esslf-endDate"
                  value={form.endDate}
                  min={form.startDate || undefined}
                  onChange={(iso) => {
                    setForm((p) => ({ ...p, endDate: iso }));
                    setErrors((prev) => ({ ...prev, endDate: '' }));
                  }}
                  className={errors.endDate ? 'esslf-input-error' : ''}
                />
                {errors.endDate && (
                  <span className="esslf-field-error">{errors.endDate}</span>
                )}
              </div>
            ) : (
              <div className="esslf-field esslf-field-permanent-note">
                <p className="esslf-permanent-banner">
                  <strong>Permanent leave</strong> — no end date. Your leave continues from the start date until HR records a change.
                </p>
              </div>
            )}

            <div className="esslf-field esslf-field-full">
              <label htmlFor="esslf-reason">Reason *</label>
              <textarea
                id="esslf-reason"
                name="reason"
                value={form.reason}
                onChange={handleChange}
                rows={4}
                placeholder="Explain why you need this leave (who, what, and any dates or documents HR should know)…"
                className={errors.reason ? 'esslf-input-error' : ''}
              />
              {errors.reason && (
                <span className="esslf-field-error">{errors.reason}</span>
              )}
            </div>

            <div className="esslf-field esslf-field-full">
              <label htmlFor="esslf-photos">
                Supporting photos{' '}
                <span className="esslf-label-hint">
                  (optional — up to {MAX_LEAVE_PHOTOS} photos, JPG/PNG/WebP, max 5 MB each)
                </span>
              </label>
              <div className="esslf-file-wrapper">
                <label
                  className={`esslf-file-label${form.photos.length >= MAX_LEAVE_PHOTOS ? ' disabled' : ''}`}
                  htmlFor="esslf-photos"
                >
                  <FaImage />
                  {form.photos.length
                    ? `${form.photos.length} photo${form.photos.length !== 1 ? 's' : ''} selected`
                    : 'Add photos…'}
                </label>
                <input
                  id="esslf-photos"
                  type="file"
                  name="photos"
                  accept={ALLOWED_PHOTO_ACCEPT}
                  multiple
                  onChange={handlePhotosChange}
                  className="esslf-file-input"
                  disabled={form.photos.length >= MAX_LEAVE_PHOTOS}
                />
              </div>
              {errors.photos && (
                <span className="esslf-field-error">{errors.photos}</span>
              )}
              {photoPreviews.length > 0 && (
                <ul className="esslf-photo-grid">
                  {photoPreviews.map((url, i) => (
                    <li key={url} className="esslf-photo-thumb">
                      <img src={url} alt={`Selected ${i + 1}`} />
                      <button
                        type="button"
                        className="esslf-photo-remove"
                        onClick={() => removePhoto(i)}
                        aria-label="Remove photo"
                      >
                        <FaTimes />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <button type="submit" className="esslf-submit-btn" disabled={submitting}>
            <FaPaperPlane />
            {submitting ? 'Submitting…' : 'Submit Leave Request'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default ESSLeaveForm;
