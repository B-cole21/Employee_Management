import React, { useState, useEffect, useRef } from 'react';
import {
  FaEdit, FaTimes, FaSave, FaUser, FaEnvelope, FaPhone,
  FaBriefcase, FaDollarSign, FaCalendarAlt, FaToggleOn, FaCamera, FaClipboardCheck,
} from 'react-icons/fa';
import './AddEmployee.css';
import EthiopiaPhoneInput, { phoneFromDb, phoneToDb } from './EthiopiaPhoneInput';
import SalaryPolicySelect from './SalaryPolicySelect';
import { attendanceRequiredForPolicy } from '../../utils/salaryPolicy';
import { validateEmployeeForm, filterNameInput, isNameField } from '../../utils/employeeValidation';
import { resizeProfilePhotoForUpload } from '../../utils/resizeProfilePhoto';
import { positionFromDb, resolvePosition } from '../../utils/positionField';
import PositionSelect from './PositionSelect';
import { resolveAvatarSrc } from '../../utils/avatarUrl';
import EthiopianDateInput from '../../components/DateInput';
import { getEmployeeDobGregorianBounds } from '../../utils/dateUtils';
import { canHrEditSystemRole } from '../../constants/systemRoles';
import SystemRoleSelect from './SystemRoleSelect';

const DOB_BOUNDS = getEmployeeDobGregorianBounds();

const EditEmployee = ({ employee, onEdit, onCancel, actor = 'ADMIN' }) => {
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    grandfatherName: '',
    gender: '',
    date_of_birth: '',
    email: '',
    phone: '',
    address: '',
    position_select: '',
    position_other: '',
    salary_policy: 'ATTENDANCE_BASED',
    salary: '',
    hireDate: '',
    status: 'active',
    role: 'EMPLOYEE',
  });
  const [avatarFile, setAvatarFile]       = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [errors, setErrors]               = useState({});
  const [saving, setSaving]               = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (employee) {
      const nameParts = (employee.name || `${employee.firstName || ''} ${employee.lastName || ''}`).trim().split(' ');
      setFormData({
        firstName: employee.firstName || nameParts[0] || '',
        lastName:  employee.lastName  || nameParts.slice(1).join(' ') || '',
        grandfatherName: employee.grandfatherName || '',
        gender: employee.gender || '',
        date_of_birth: employee.date_of_birth
          ? String(employee.date_of_birth).slice(0, 10)
          : '',
        email:     employee.email     || '',
        phone:     phoneFromDb(employee.phone),
        address:   employee.address   || '',
        ...positionFromDb(employee.position),
        salary_policy: employee.salary_policy || 'ATTENDANCE_BASED',
        salary:     employee.salary ?? employee.base_salary ?? '',
        hireDate:   employee.hireDate   ? String(employee.hireDate).slice(0, 10) : '',
        status:     (employee.status || 'active').toLowerCase(),
        role:       (employee.role || 'EMPLOYEE').toUpperCase(),
      });
      // Show existing avatar as preview
      const preview = resolveAvatarSrc(employee);
      if (preview) setAvatarPreview(preview);
    }
  }, [employee]);

  const validateForm = () => {
    const { valid, errors } = validateEmployeeForm(formData);
    setErrors(errors);
    return valid;
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/jpg', 'image/webp'].includes(file.type)) {
      setErrors(prev => ({ ...prev, avatar: 'Only JPG, PNG or WebP images allowed' }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrors(prev => ({ ...prev, avatar: 'Image must be under 5MB' }));
      return;
    }
    setAvatarFile(file);
    setErrors(prev => ({ ...prev, avatar: '' }));
    const reader = new FileReader();
    reader.onload = (ev) => setAvatarPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      let photoToUpload = avatarFile;
      if (photoToUpload) {
        try {
          photoToUpload = await resizeProfilePhotoForUpload(photoToUpload);
        } catch {
          setErrors((prev) => ({
            ...prev,
            avatar: 'Could not process photo. Try another JPEG, PNG, or WebP file.',
          }));
          return;
        }
      }

      const fd = new FormData();
      fd.append('firstName', formData.firstName);
      fd.append('lastName', formData.lastName);
      if (formData.grandfatherName.trim()) {
        fd.append('grandfatherName', formData.grandfatherName.trim());
      }
      fd.append('email', formData.email.trim());
      fd.append('phone', phoneToDb(formData.phone));
      fd.append('position', resolvePosition(formData.position_select, formData.position_other));
      fd.append('gender', formData.gender || '');
      fd.append('date_of_birth', formData.date_of_birth || '');
      fd.append('address', formData.address.trim());
      fd.append('salary_policy', formData.salary_policy);
      fd.append('salary', parseFloat(formData.salary));
      fd.append('hireDate', formData.hireDate);
      fd.append('status', formData.status);
      if (canHrEditSystemRole(actor)) {
        fd.append('role', formData.role);
      }
      fd.append('attendance_required', attendanceRequiredForPolicy(formData.salary_policy) ? 'true' : 'false');
      if (photoToUpload) fd.append('avatar', photoToUpload);

      await onEdit({ id: employee.id, formData: fd });
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const next = isNameField(name) ? filterNameInput(value) : value;
    setFormData((prev) => {
      const updated = { ...prev, [name]: next };
      if (name === 'position_select' && next !== 'Other') {
        updated.position_other = '';
      }
      return updated;
    });

    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  if (!employee) {
    return (
      <div className="add-employee-container">
        <div className="form-header">
          <div className="header-content">
            <FaEdit className="header-icon" />
            <h2>Edit Employee</h2>
            <p>Employee not found</p>
          </div>
          <button className="close-btn" onClick={onCancel}>
            <FaTimes />
          </button>
        </div>
        <div className="employee-form">
          <p>Employee data not available.</p>
          <button className="btn-secondary" onClick={onCancel}>
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="add-employee-container">
      <div className="form-header">
        <div className="header-content">
          <FaEdit className="header-icon" />
          <h2>Edit Employee</h2>
          <p>Update employee information for {employee.firstName} {employee.lastName}</p>
        </div>
        <button className="close-btn" onClick={onCancel}>
          <FaTimes />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="employee-form">
        <div className="form-grid">
          <div className="form-section">
            <h3><FaUser /> Personal Information</h3>

            {/* Avatar upload */}
            <div className="form-row">
              <div className="form-group" style={{ alignItems: 'center' }}>
                <label><FaCamera /> Profile Photo</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 8 }}>
                  <div
                    style={{
                      width: 80, height: 80, borderRadius: '50%',
                      overflow: 'hidden', border: '3px solid #e2e8f0',
                      background: '#f1f5f9', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '2rem', color: '#94a3b8',
                    }}
                  >
                    {avatarPreview
                      ? <img src={avatarPreview} alt="avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <FaUser />}
                  </div>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/jpg,image/webp"
                      style={{ display: 'none' }}
                      onChange={handleAvatarChange}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ fontSize: '0.85rem', padding: '6px 14px' }}
                      onClick={() => fileInputRef.current.click()}
                    >
                      <FaCamera /> Change Photo
                    </button>
                    {avatarFile && (
                      <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: '#10b981' }}>
                        ✓ {avatarFile.name}
                      </p>
                    )}
                    {errors.avatar && (
                      <span className="error-message">{errors.avatar}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="firstName"><FaUser /> First Name *</label>
                <input
                  type="text"
                  id="firstName"
                  name="firstName"
                  value={formData.firstName}
                  onChange={handleChange}
                  className={errors.firstName ? 'error' : ''}
                  placeholder="Enter first name"
                />
                {errors.firstName && <span className="error-message">{errors.firstName}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="lastName"><FaUser /> Last Name *</label>
                <input
                  type="text"
                  id="lastName"
                  name="lastName"
                  value={formData.lastName}
                  onChange={handleChange}
                  className={errors.lastName ? 'error' : ''}
                  placeholder="Enter last name"
                />
                {errors.lastName && <span className="error-message">{errors.lastName}</span>}
              </div>
              <div className="form-group">
                <label htmlFor="grandfatherName"><FaUser /> Grand Father Name</label>
                <input
                  type="text"
                  id="grandfatherName"
                  name="grandfatherName"
                  value={formData.grandfatherName}
                  onChange={handleChange}
                  className={errors.grandfatherName ? 'error' : ''}
                  placeholder="Enter grandfather name"
                />
                {errors.grandfatherName && <span className="error-message">{errors.grandfatherName}</span>}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="email"><FaEnvelope /> Email Address *</label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className={errors.email ? 'error' : ''}
                    placeholder="Enter email address"
                  />
                  {errors.email && <span className="error-message">{errors.email}</span>}
              </div>

              <div className="form-group">
                <EthiopiaPhoneInput
                  id="phone"
                  value={formData.phone}
                  onChange={(phone) => {
                    setFormData((prev) => ({ ...prev, phone }));
                    if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
                  }}
                  error={errors.phone}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="gender">Gender</label>
                <select
                  id="gender"
                  name="gender"
                  value={formData.gender}
                  onChange={handleChange}
                  className={errors.gender ? 'error' : ''}
                >
                  <option value="">— Select —</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
                {errors.gender && <span className="error-message">{errors.gender}</span>}
              </div>
              <div className="form-group">
                <label htmlFor="date_of_birth">Date of birth</label>
                <EthiopianDateInput
                  id="date_of_birth"
                  value={formData.date_of_birth}
                  onChange={(iso) => setFormData((p) => ({ ...p, date_of_birth: iso }))}
                  min={DOB_BOUNDS.min}
                  max={DOB_BOUNDS.max}
                  className={errors.date_of_birth ? 'error' : ''}
                />
                {errors.date_of_birth && <span className="error-message">{errors.date_of_birth}</span>}
              </div>
            </div>
            <div className="form-row">
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="address">Address</label>
                <textarea
                  id="address"
                  name="address"
                  rows={2}
                  value={formData.address}
                  onChange={handleChange}
                  className={errors.address ? 'error' : ''}
                />
                {errors.address && <span className="error-message">{errors.address}</span>}
              </div>
            </div>

          </div>

          <div className="form-section">
            <h3><FaBriefcase /> Employment Details</h3>
            <div className="form-row">
              <div className="form-group">
                <PositionSelect
                  id="position"
                  positionSelect={formData.position_select}
                  positionOther={formData.position_other}
                  onChange={handleChange}
                  required
                  errorSelect={errors.position_select}
                  errorOther={errors.position_other}
                />
              </div>
            </div>
            <div className="form-row form-row--full">
              <div className="form-group form-group--policy">
                <label id="salary_policy-label">
                  <FaClipboardCheck /> Salary policy *
                </label>
                <SalaryPolicySelect
                  id="salary_policy"
                  name="salary_policy"
                  value={formData.salary_policy}
                  onChange={handleChange}
                  required
                  variant="cards"
                />
                {errors.salary_policy && <span className="error-message">{errors.salary_policy}</span>}
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="salary"><FaDollarSign /> Annual Salary *</label>
                <input
                  type="number"
                  id="salary"
                  name="salary"
                  value={formData.salary}
                  onChange={handleChange}
                  className={errors.salary ? 'error' : ''}
                  placeholder="Enter annual salary"
                  min="0"
                  step="1000"
                />
                {errors.salary && <span className="error-message">{errors.salary}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="hireDate"><FaCalendarAlt /> Hire date *</label>
                <EthiopianDateInput
                  id="hireDate"
                  value={formData.hireDate}
                  onChange={(iso) => setFormData((p) => ({ ...p, hireDate: iso }))}
                  className={errors.hireDate ? 'error' : ''}
                />
                {errors.hireDate && <span className="error-message">{errors.hireDate}</span>}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="status"><FaToggleOn /> Employment Status</label>
                <select
                  id="status"
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="on_leave">On leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="terminated">Terminated</option>
                </select>
              </div>
              {canHrEditSystemRole(actor) && (
                <div className="form-group">
                  <SystemRoleSelect
                    id="role"
                    name="role"
                    value={formData.role}
                    onChange={handleChange}
                    error={errors.role}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

          <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            <FaSave /> {saving ? 'Saving…' : 'Update Employee'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default EditEmployee;
