import React, { useState } from 'react';
import {
  FaUserClock, FaUserPlus,
  FaUser, FaEnvelope, FaPhone, FaBuilding, FaCalendarAlt,
  FaDollarSign, FaCamera, FaSave, FaClipboardCheck,
  FaUniversity, FaVenusMars, FaBirthdayCake, FaMapMarkerAlt, FaIdCard,
} from 'react-icons/fa';
import { ETHIOPIAN_BANKS } from '../../constants/ethiopianBanks';
import { submitEmployeeProfile } from '../../api/client';
import {
  validatePendingProfileForm,
  validatePendingProfilePhotoAsync,
  filterNameInput,
  isNameField,
  PROFILE_PHOTO,
} from '../../utils/employeeValidation';
import { validateProfilePhotoFile, validateProfilePhotoDimensions } from '../../utils/profilePhotoValidation';

const PHOTO_HINT = `${PROFILE_PHOTO.FORMATS_LABEL} · max 2 MB · ${PROFILE_PHOTO.MIN_WIDTH}×${PROFILE_PHOTO.MIN_HEIGHT} to ${PROFILE_PHOTO.MAX_WIDTH}×${PROFILE_PHOTO.MAX_HEIGHT} px`;
import { resolvePosition } from '../../utils/positionField';
import PositionSelect from './PositionSelect';
import SystemRoleSelect from './SystemRoleSelect';
import EthiopiaPhoneInput, { phoneToDb } from './EthiopiaPhoneInput';
import SalaryPolicySelect from './SalaryPolicySelect';
import EthiopianDateInput from '../../components/DateInput';
import { getEmployeeDobGregorianBounds } from '../../utils/dateUtils';

const DOB_BOUNDS = getEmployeeDobGregorianBounds();
import './PendingAccountsView.css';

const emptyProfile = {
  firstName: '', lastName: '', grandfatherName: '', gender: '', date_of_birth: '', address: '',
  email: '', phone: '', position_select: '', position_other: '',
  hireDate: '', base_salary: '', salary_policy: 'ATTENDANCE_BASED',
  bank_name: '', bank_name_other: '', account_number: '', account_holder_name: '',
  role: 'EMPLOYEE',
  avatar: null,
};

const PendingAccountsView = () => {
  const [profileForm, setProfileForm] = useState(emptyProfile);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const validateFormBeforeSubmit = async (form, { requireAvatar }) => {
    const { valid, errors } = validatePendingProfileForm(form, {
      requireAllFields: true,
      requireAvatar,
    });
    if (!valid) return { valid: false, errors };

    const photoCheck = await validatePendingProfilePhotoAsync(form, { requireAvatar });
    if (!photoCheck.valid) {
      return { valid: false, errors: { ...errors, ...photoCheck.errors } };
    }
    return { valid: true, errors: {} };
  };

  const validateAvatarSelection = async (file) => {
    if (!file) {
      setFieldErrors((prev) => ({ ...prev, avatar: 'Profile photo is required' }));
      return;
    }
    const syncErr = validateProfilePhotoFile(file);
    if (syncErr) {
      setFieldErrors((prev) => ({ ...prev, avatar: syncErr }));
      return;
    }
    const dimErr = await validateProfilePhotoDimensions(file);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (dimErr) next.avatar = dimErr;
      else delete next.avatar;
      return next;
    });
  };

  const buildProfileFormData = (form) => {
    const fd = new FormData();
    fd.append('firstName', form.firstName.trim());
    fd.append('lastName', form.lastName.trim());
    fd.append('grandfatherName', form.grandfatherName.trim());
    fd.append('gender', form.gender);
    fd.append('date_of_birth', form.date_of_birth);
    fd.append('address', form.address.trim());
    fd.append('email', form.email);
    fd.append('phone', phoneToDb(form.phone));
    fd.append('position', resolvePosition(form.position_select, form.position_other));
    fd.append('hireDate', form.hireDate);
    fd.append('base_salary', form.base_salary);
    fd.append('salary_policy', form.salary_policy);
    fd.append('role', form.role || 'EMPLOYEE');
    fd.append('account_holder_name', form.account_holder_name.trim());
    fd.append('bank_name', form.bank_name);
    if (form.bank_name === 'Other') {
      fd.append('bank_name_other', form.bank_name_other.trim());
    }
    fd.append('account_number', form.account_number.replace(/\s/g, ''));
    if (form.avatar) fd.append('avatar', form.avatar);
    return fd;
  };

  const handleChange = (e) => {
    const { name, value, files } = e.target;
    if (name === 'avatar') {
      const file = files[0] || null;
      setProfileForm((prev) => ({ ...prev, avatar: file }));
      if (file) validateAvatarSelection(file);
      else setFieldErrors((prev) => ({ ...prev, avatar: 'Profile photo is required' }));
      return;
    }
    {
      let next = isNameField(name) ? filterNameInput(value) : name === 'account_number' ? value.replace(/\D/g, '') : value;
      setProfileForm((prev) => {
        const updated = { ...prev, [name]: next };
        if (name === 'position_select' && next !== 'Other') updated.position_other = '';
        if (name === 'firstName' || name === 'grandfatherName' || name === 'lastName') {
          const fn = name === 'firstName' ? next : prev.firstName;
          const gn = name === 'grandfatherName' ? next : prev.grandfatherName;
          const ln = name === 'lastName' ? next : prev.lastName;
          updated.account_holder_name = [fn, ln, gn].filter(Boolean).join(' ');
        }
        return updated;
      });
    }
    setFormError('');
    if (fieldErrors[name]) setFieldErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const { valid, errors } = await validateFormBeforeSubmit(profileForm, { requireAvatar: true });
    if (!valid) {
      setFieldErrors(errors);
      setFormError('Please fix the highlighted fields.');
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await submitEmployeeProfile(buildProfileFormData(profileForm));
      setProfileForm(emptyProfile);
      setSuccessMsg('Employee profile submitted. Admin will assign username and password to activate the account.');
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err) {
      setFormError(err.message || 'Failed to submit profile');
    } finally {
      setSubmitting(false);
    }
  };

  const fieldError = (name) => fieldErrors[name] || '';

  return (
    <div className="pav-container">
      <div className="pav-card">
        <div className="pav-header">
          <div className="pav-header-icon-wrap">
            <FaUserClock className="pav-icon" />
          </div>
          <div>
            <h2>Employee Registration</h2>
          </div>
        </div>

        {formError && <div className="pav-alert pav-alert-error">{formError}</div>}
        {successMsg && <div className="pav-alert pav-alert-success">{successMsg}</div>}

        <div className="pav-section pav-section-new">
          <h3 className="pav-section-title">
            <FaUserPlus />
            Register New Employee
          </h3>
          <form className="pav-profile-form" onSubmit={handleSubmit} noValidate>
            <div className="pav-form-head">
              <div className="pav-form-head-icon">
                <FaUserPlus />
              </div>
              <div>
                <h3>New Employee</h3>
              </div>
            </div>

            <div className="pav-form-grid" style={{ marginBottom: 16 }}>
              <div className="pav-field">
                <SystemRoleSelect
                  id="role-new"
                  name="role"
                  value={profileForm.role}
                  onChange={handleChange}
                  variant="pav"
                  showHint={false}
                  error={fieldError('role')}
                />
              </div>
            </div>

            <div className="pav-form-section">
              <h4 className="pav-section-heading"><FaUser /> Personal & Contact</h4>
              <div className="pav-form-grid">
                <div className="pav-field">
                  <label htmlFor="firstName-new"><FaUser /> First Name *</label>
                  <div className={`pav-input-wrap${fieldError('firstName') ? ' pav-input-wrap--error' : ''}`}>
                    <input id="firstName-new" name="firstName" value={profileForm.firstName} onChange={handleChange} required placeholder="John" />
                  </div>
                  {fieldError('firstName') && <span className="pav-field-error">{fieldError('firstName')}</span>}
                </div>
                <div className="pav-field">
                  <label htmlFor="lastName-new"><FaUser /> Last Name *</label>
                  <div className={`pav-input-wrap${fieldError('lastName') ? ' pav-input-wrap--error' : ''}`}>
                    <input id="lastName-new" name="lastName" value={profileForm.lastName} onChange={handleChange} required placeholder="Doe" />
                  </div>
                  {fieldError('lastName') && <span className="pav-field-error">{fieldError('lastName')}</span>}
                </div>
                <div className="pav-field">
                  <label htmlFor="grandfatherName-new"><FaUser /> Grand Father Name</label>
                  <div className={`pav-input-wrap${fieldError('grandfatherName') ? ' pav-input-wrap--error' : ''}`}>
                    <input id="grandfatherName-new" name="grandfatherName" value={profileForm.grandfatherName} onChange={handleChange} placeholder="Father's name" />
                  </div>
                  {fieldError('grandfatherName') && <span className="pav-field-error">{fieldError('grandfatherName')}</span>}
                </div>
                <div className="pav-field">
                  <label htmlFor="gender-new"><FaVenusMars /> Gender *</label>
                  <div className={`pav-input-wrap pav-input-wrap--select${fieldError('gender') ? ' pav-input-wrap--error' : ''}`}>
                    <select id="gender-new" name="gender" value={profileForm.gender} onChange={handleChange} required>
                      <option value="">— Select —</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                  {fieldError('gender') && <span className="pav-field-error">{fieldError('gender')}</span>}
                </div>
                <div className="pav-field">
                  <label htmlFor="dob-new"><FaBirthdayCake /> Date of birth *</label>
                  <div className={`pav-input-wrap${fieldError('date_of_birth') ? ' pav-input-wrap--error' : ''}`}>
                    <EthiopianDateInput
                      id="dob-new"
                      value={profileForm.date_of_birth}
                      onChange={(iso) => handleChange({ target: { name: 'date_of_birth', value: iso } })}
                      min={DOB_BOUNDS.min}
                      max={DOB_BOUNDS.max}
                    />
                  </div>
                  {fieldError('date_of_birth') && <span className="pav-field-error">{fieldError('date_of_birth')}</span>}
                </div>
                <div className="pav-field">
                  <label htmlFor="email-new"><FaEnvelope /> Email *</label>
                  <div className={`pav-input-wrap${fieldError('email') ? ' pav-input-wrap--error' : ''}`}>
                    <input id="email-new" name="email" type="email" value={profileForm.email} onChange={handleChange} required placeholder="john@example.com" />
                  </div>
                  {fieldError('email') && <span className="pav-field-error">{fieldError('email')}</span>}
                </div>
                <div className="pav-field">
                  <EthiopiaPhoneInput
                    id="phone-new"
                    variant="pav"
                    label="Phone *"
                    value={profileForm.phone}
                    onChange={(phone) => {
                      setProfileForm((prev) => ({ ...prev, phone }));
                      if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: '' }));
                      setFormError('');
                    }}
                    error={fieldError('phone')}
                    required
                  />
                </div>
                <div className="pav-field pav-field-full">
                  <label htmlFor="address-new"><FaMapMarkerAlt /> Address *</label>
                  <div className={`pav-input-wrap${fieldError('address') ? ' pav-input-wrap--error' : ''}`}>
                    <textarea id="address-new" name="address" rows={2} value={profileForm.address} onChange={handleChange} required placeholder="City, sub-city, house number…" />
                  </div>
                  {fieldError('address') && <span className="pav-field-error">{fieldError('address')}</span>}
                </div>
              </div>
            </div>

            <div className="pav-form-section">
              <h4 className="pav-section-heading"><FaBuilding /> Employment</h4>
              <div className="pav-form-grid">
                <div className="pav-field pav-field-full">
                  <PositionSelect
                    id="position-new"
                    variant="pav"
                    positionSelect={profileForm.position_select}
                    positionOther={profileForm.position_other}
                    onChange={handleChange}
                    required
                    showLabel
                    errorSelect={fieldError('position_select')}
                    errorOther={fieldError('position_other')}
                  />
                </div>
                <div className="pav-field">
                  <label htmlFor="hire-new"><FaCalendarAlt /> Hire Date *</label>
                  <div className={`pav-input-wrap${fieldError('hireDate') ? ' pav-input-wrap--error' : ''}`}>
                    <EthiopianDateInput
                      id="hire-new"
                      value={profileForm.hireDate}
                      onChange={(iso) => handleChange({ target: { name: 'hireDate', value: iso } })}
                    />
                  </div>
                  {fieldError('hireDate') && <span className="pav-field-error">{fieldError('hireDate')}</span>}
                </div>
              </div>
            </div>

            <div className="pav-form-section">
              <h4 className="pav-section-heading"><FaUniversity /> Bank Account</h4>
              <div className="pav-form-grid">
                <div className="pav-field">
                  <label htmlFor="bank-new"><FaUniversity /> Bank *</label>
                  <div className={`pav-input-wrap pav-input-wrap--select${fieldError('bank_name') ? ' pav-input-wrap--error' : ''}`}>
                    <select id="bank-new" name="bank_name" value={profileForm.bank_name} onChange={handleChange} required>
                      <option value="">Select bank…</option>
                      {ETHIOPIAN_BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </div>
                  {fieldError('bank_name') && <span className="pav-field-error">{fieldError('bank_name')}</span>}
                </div>
                {profileForm.bank_name === 'Other' && (
                  <div className="pav-field">
                    <label htmlFor="bank-other-new">Bank name *</label>
                    <div className="pav-input-wrap">
                      <input id="bank-other-new" name="bank_name_other" value={profileForm.bank_name_other} onChange={handleChange} required placeholder="Enter bank name" />
                    </div>
                  </div>
                )}
                <div className="pav-field">
                  <label htmlFor="acct-new">Account number *</label>
                  <div className={`pav-input-wrap${fieldError('account_number') ? ' pav-input-wrap--error' : ''}`}>
                    <input id="acct-new" name="account_number" inputMode="numeric" value={profileForm.account_number} onChange={handleChange} required placeholder="e.g. 1000123456789" maxLength={20} />
                  </div>
                  {fieldError('account_number') && <span className="pav-field-error">{fieldError('account_number')}</span>}
                </div>

                <div className="pav-field">
                  <label htmlFor="holder-new"><FaIdCard /> Account holder name *</label>
                  <div className={`pav-input-wrap${fieldError('account_holder_name') ? ' pav-input-wrap--error' : ''}`}>
                    <input id="holder-new" name="account_holder_name" value={profileForm.account_holder_name} onChange={handleChange} required placeholder="Name as on bank account" />
                  </div>
                  {fieldError('account_holder_name') && <span className="pav-field-error">{fieldError('account_holder_name')}</span>}
                </div>
              </div>
            </div>

            <div className="pav-form-section">
              <h4 className="pav-section-heading"><FaDollarSign /> Compensation</h4>
              <div className="pav-form-grid">
                <div className="pav-field">
                  <label htmlFor="salary-new"><FaDollarSign /> Base Salary (ETB) *</label>
                  <div className="pav-input-wrap">
                    <input id="salary-new" name="base_salary" type="number" min="0" step="0.01" value={profileForm.base_salary} onChange={handleChange} required placeholder="8500" />
                  </div>
                  {fieldError('base_salary') && <span className="pav-field-error">{fieldError('base_salary')}</span>}
                </div>
                <div className="pav-field pav-field-full">
                  <label id="policy-label-new"><FaClipboardCheck /> Salary policy *</label>
                  <SalaryPolicySelect
                    id="policy-new"
                    name="salary_policy"
                    value={profileForm.salary_policy}
                    onChange={handleChange}
                    required
                    variant="cards"
                  />
                  {fieldError('salary_policy') && <span className="pav-field-error">{fieldError('salary_policy')}</span>}
                </div>
                <div className="pav-field pav-field-full">
                  <label htmlFor="avatar-new">
                    <FaCamera /> Profile Photo *
                  </label>
                  <p className="pav-photo-hint">{PHOTO_HINT}</p>
                  <div className={`pav-file-wrap${fieldError('avatar') ? ' pav-file-wrap--error' : ''}`}>
                    <FaCamera className="pav-file-icon" />
                    <input
                      id="avatar-new"
                      name="avatar"
                      type="file"
                      accept={PROFILE_PHOTO.ACCEPT_ATTR}
                      onChange={handleChange}
                      required
                    />
                    {profileForm.avatar && <span className="pav-file-name">{profileForm.avatar.name}</span>}
                  </div>
                  {fieldError('avatar') && <span className="pav-field-error">{fieldError('avatar')}</span>}
                </div>
              </div>
            </div>

            <div className="pav-form-actions">
              <button type="submit" className="pav-btn-submit" disabled={submitting}>
                <FaSave />
                {submitting ? 'Saving…' : 'Register'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default PendingAccountsView;
