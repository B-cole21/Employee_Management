import React from 'react';
import {
  FaArrowLeft, FaEnvelope, FaPhone, FaUserTie, FaDollarSign, FaCalendarAlt,
  FaCircle, FaUser, FaVenusMars, FaBirthdayCake, FaMapMarkerAlt, FaIdBadge,
  FaUniversity, FaBriefcase, FaUserShield,
} from 'react-icons/fa';
import { phoneFromDb } from './EthiopiaPhoneInput';
import {
  fmt, fmtGender, fmtSalaryPolicy, fmtRole, fmtDate, fmtMoney,
} from './employeeDisplayUtils';
import { areCredentialsLockedForHr, canMgmtViewEmployeeBanking } from '../../utils/accountCredentials';
import { resolveAvatarSrcOrPlaceholder, handleAvatarImgError } from '../../utils/avatarUrl';
import './EmployeeDetails.css';

const DetailRow = ({ icon: Icon, label, value }) => (
  <div className="contact-item">
    {Icon && <Icon className="contact-icon" aria-hidden />}
    <div className="contact-content">
      <label>{label}</label>
      <p>{value}</p>
    </div>
  </div>
);

const EmployeeDetails = ({ employee, onBack, actor = 'ADMIN' }) => {
  const role = String(actor || '').toUpperCase();
  const canViewBanking = canMgmtViewEmployeeBanking();
  const credentialsHidden = areCredentialsLockedForHr(employee, role);

  if (!employee) {
    return (
      <div className="employee-details-container">
        <div className="details-header">
          <button type="button" className="back-btn" onClick={onBack}>
            <FaArrowLeft /> Back to List
          </button>
          <h2>Employee Details</h2>
        </div>
        <div className="details-content">
          <p>Employee not found.</p>
        </div>
      </div>
    );
  }

  const displayName =
    employee.name ||
    [employee.firstName, employee.lastName, employee.grandfatherName].filter(Boolean).join(' ').trim() ||
    employee.username ||
    '—';

  const getStatusColor = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'active') return '#10b981';
    if (s === 'inactive' || s === 'terminated') return '#ef4444';
    if (s === 'on_leave' || s === 'on leave' || s === 'suspended') return '#f59e0b';
    return '#6b7280';
  };

  const calculateTenure = (hireDate) => {
    if (!hireDate) return '—';
    const hire = new Date(hireDate);
    if (Number.isNaN(hire.getTime())) return '—';
    const now = new Date();
    const diffDays = Math.ceil(Math.abs(now - hire) / (1000 * 60 * 60 * 24));
    const years = Math.floor(diffDays / 365);
    const months = Math.floor((diffDays % 365) / 30);
    if (years > 0) {
      return `${years} year${years > 1 ? 's' : ''}${months > 0 ? `, ${months} month${months > 1 ? 's' : ''}` : ''}`;
    }
    return `${months} month${months > 1 ? 's' : ''}`;
  };

  const phoneDisplay = employee.phone
    ? (phoneFromDb(employee.phone) ? `+251 ${phoneFromDb(employee.phone)}` : employee.phone)
    : '—';

  const statusLabel = (employee.status || 'active').replace(/_/g, ' ');

  return (
    <div className="employee-details-container">
      <div className="details-header">
        <button type="button" className="back-btn" onClick={onBack}>
          <FaArrowLeft /> Back to List
        </button>
        {role === 'ADMIN' && (
          <span className="details-readonly-badge">View only — HR edits employee records</span>
        )}
      </div>

      <div className="details-content">
        <div className="employee-profile">
          <div className="profile-header">
            <div className="profile-avatar">
              <img
                src={resolveAvatarSrcOrPlaceholder(employee)}
                alt={displayName}
                className="avatar-image"
                onError={handleAvatarImgError}
              />
              <div
                className="status-indicator"
                style={{ backgroundColor: getStatusColor(employee.status) }}
              >
                <FaCircle />
              </div>
            </div>
            <div className="profile-info">
              <h1>{displayName}</h1>
              {employee.position && <p className="position">{employee.position}</p>}
              <p className="employee-id">Employee ID: {employee.id}</p>
              {!credentialsHidden && employee.username && (
                <p className="employee-id">Username: {fmt(employee.username)}</p>
              )}
              <span
                className="status-badge"
                style={{ backgroundColor: getStatusColor(employee.status) }}
              >
                {statusLabel}
              </span>
            </div>
          </div>

          <div className="profile-stats">
            <div className="stat-card">
              <div className="stat-icon"><FaCalendarAlt /></div>
              <div className="stat-content">
                <h4>Tenure</h4>
                <p>{calculateTenure(employee.hireDate)}</p>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon"><FaDollarSign /></div>
              <div className="stat-content">
                <h4>Annual Salary</h4>
                <p>{fmtMoney(employee.salary ?? employee.base_salary)}</p>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon"><FaBriefcase /></div>
              <div className="stat-content">
                <h4>Salary policy</h4>
                <p>{fmtSalaryPolicy(employee.salary_policy)}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="details-grid">
          <div className="details-section">
            <h3>Personal information</h3>
            <div className="contact-list">
              <DetailRow icon={FaUser} label="First name" value={fmt(employee.firstName)} />
              <DetailRow icon={FaUser} label="Last name" value={fmt(employee.lastName)} />
              <DetailRow icon={FaUser} label="Grand Father Name" value={fmt(employee.grandfatherName)} />
              <DetailRow icon={FaVenusMars} label="Gender" value={fmtGender(employee.gender)} />
              <DetailRow icon={FaBirthdayCake} label="Date of birth" value={fmtDate(employee.date_of_birth)} />
              <DetailRow icon={FaUserShield} label="System role" value={fmtRole(employee.role)} />
            </div>
          </div>

          <div className="details-section">
            <h3>Contact information</h3>
            <div className="contact-list">
              <DetailRow icon={FaEnvelope} label="Email address" value={fmt(employee.email)} />
              <DetailRow icon={FaPhone} label="Phone number" value={phoneDisplay} />
              <DetailRow icon={FaMapMarkerAlt} label="Address" value={fmt(employee.address)} />
            </div>
          </div>

          <div className="details-section">
            <h3>Employment details</h3>
            <div className="employment-list">
              <DetailRow icon={FaUserTie} label="Position / job title" value={fmt(employee.position)} />
              <DetailRow icon={FaCalendarAlt} label="Hire date" value={fmtDate(employee.hireDate)} />
              <DetailRow icon={FaDollarSign} label="Annual salary" value={fmtMoney(employee.salary ?? employee.base_salary)} />
              <DetailRow icon={FaDollarSign} label="Salary policy" value={fmtSalaryPolicy(employee.salary_policy)} />
              <DetailRow icon={FaCircle} label="Employment status" value={statusLabel} />
            </div>
          </div>

          {canViewBanking && (
            <div className="details-section">
              <h3>Banking (payroll)</h3>
              <div className="employment-list">
                <DetailRow icon={FaUniversity} label="Bank name" value={fmt(employee.bank_name)} />
                <DetailRow icon={FaIdBadge} label="Account number" value={fmt(employee.account_number)} />
                <DetailRow icon={FaUser} label="Account holder name" value={fmt(employee.account_holder_name)} />
              </div>
            </div>
          )}

          <div className="details-section">
            <h3>Account &amp; workflow</h3>
            <div className="additional-info">
              <div className="info-item">
                <label>Profile completed</label>
                <p>{employee.profile_completed ? 'Yes' : 'No'}</p>
              </div>
              <div className="info-item">
                <label>Workflow status</label>
                <p>{fmt(employee.workflow_status)}</p>
              </div>
              <div className="info-item">
                <label>Monthly salary (estimate)</label>
                <p>
                  {employee.salary != null || employee.base_salary != null
                    ? fmtMoney((employee.salary ?? employee.base_salary) / 12)
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeDetails;
