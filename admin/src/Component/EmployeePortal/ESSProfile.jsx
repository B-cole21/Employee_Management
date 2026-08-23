import React, { useState, useEffect } from 'react';
import {
  FaEnvelope,
  FaPhone,
  FaUserTie,
  FaCalendarAlt,
  FaCircle,
  FaIdBadge,
  FaUniversity,
  FaVenusMars,
  FaBirthdayCake,
  FaMapMarkerAlt,
  FaDollarSign,
  FaUser,
  FaIdCard,
} from 'react-icons/fa';
import { getSelfProfile } from '../../api/client';
import { phoneFromDb } from '../Dashboard/EthiopiaPhoneInput';
import {
  fmt,
  fmtGender,
  fmtDate,
  fmtRole,
  fmtSalaryPolicy,
} from '../Dashboard/employeeDisplayUtils';
import { resolveAvatarSrc } from '../../utils/avatarUrl';
import './ESSProfile.css';

const ESSProfile = ({ onGoBankChange }) => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await getSelfProfile();
        if (!cancelled) setProfile(data);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to load profile.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const formatPhone = (stored) => {
    const local = phoneFromDb(stored);
    if (!local) return '—';
    return `+251 ${local}`;
  };

  const formatSalary = (amount) => {
    if (amount == null || Number.isNaN(Number(amount))) return '—';
    return `${Number(amount).toLocaleString()} ETB`;
  };

  const getStatusColor = (status) => {
    switch ((status || '').toLowerCase()) {
      case 'active':     return '#10b981';
      case 'inactive':   return '#ef4444';
      case 'terminated': return '#ef4444';
      case 'on_leave':
      case 'on leave':   return '#f59e0b';
      default:           return '#6b7280';
    }
  };

  const capitalise = (str) =>
    str ? str.charAt(0).toUpperCase() + str.slice(1).toLowerCase() : '—';

  if (loading) {
    return (
      <div className="ess-profile-loading" aria-live="polite" aria-busy="true">
        <div className="ess-profile-spinner" role="status">
          <span className="sr-only">Loading profile…</span>
        </div>
        <p>Loading your profile…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="ess-profile-error" role="alert">
        <p>⚠ {error}</p>
      </div>
    );
  }

  if (!profile) return null;

  const avatarSrc = resolveAvatarSrc(profile);
  const initial = profile.name ? profile.name.charAt(0).toUpperCase() : '?';
  const hireDate = profile.hire_date || profile.hireDate;

  const Field = ({ icon: Icon, label, value }) => (
    <li className="ess-profile-field-item">
      <div className="ess-profile-field-icon-wrap">
        <Icon className="ess-profile-field-icon" aria-hidden="true" />
      </div>
      <div className="ess-profile-field-content">
        <span className="ess-profile-field-label">{label}</span>
        <span className="ess-profile-field-value">{value}</span>
      </div>
    </li>
  );

  return (
    <div className="ess-profile-container">
      <div className="ess-profile-page-header">
        <h2 className="ess-profile-page-title">My Profile</h2>
        
      </div>

      <div className="ess-profile-card">
        <div className="ess-profile-hero">
          <div className="ess-profile-avatar-wrap">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={`${profile.name} avatar`}
                className="ess-profile-avatar-img"
              />
            ) : (
              <div className="ess-profile-avatar-placeholder" aria-label="Default avatar">
                {initial}
              </div>
            )}
            <span
              className="ess-profile-status-dot"
              style={{ backgroundColor: getStatusColor(profile.status) }}
              title={capitalise(profile.status)}
              aria-label={`Status: ${capitalise(profile.status)}`}
            >
              <FaCircle />
            </span>
          </div>

          <div className="ess-profile-hero-info">
            <h1 className="ess-profile-name">{profile.name || profile.username || '—'}</h1>
            <p className="ess-profile-position-label">
              {fmt(profile.position)} · {fmtRole(profile.role)}
            </p>
            <span
              className="ess-profile-status-badge"
              style={{ backgroundColor: getStatusColor(profile.status) }}
            >
              {capitalise(profile.status)}
            </span>
          </div>
        </div>

        <div className="ess-profile-stats-row">
          <div className="ess-profile-stat">
            <FaIdCard aria-hidden="true" />
            <div>
              <span className="ess-profile-stat-label">Employee ID</span>
              <strong>#{profile.id}</strong>
            </div>
          </div>
          <div className="ess-profile-stat">
            <FaDollarSign aria-hidden="true" />
            <div>
              <span className="ess-profile-stat-label">Base salary</span>
              <strong>{formatSalary(profile.salary ?? profile.base_salary)}</strong>
            </div>
          </div>
          <div className="ess-profile-stat">
            <FaCalendarAlt aria-hidden="true" />
            <div>
              <span className="ess-profile-stat-label">Hire date</span>
              <strong>{fmtDate(hireDate)}</strong>
            </div>
          </div>
        </div>

        <div className="ess-profile-details-grid">
          <section className="ess-profile-section" aria-labelledby="personal-heading">
            <h3 id="personal-heading" className="ess-profile-section-title">Personal Information</h3>
            <ul className="ess-profile-field-list">
              <Field icon={FaUser} label="First name" value={fmt(profile.firstName)} />
              <Field icon={FaUser} label="Last name" value={fmt(profile.lastName)} />
              <Field icon={FaUser} label="Grand Father Name" value={fmt(profile.grandfatherName)} />
              <Field icon={FaVenusMars} label="Gender" value={fmtGender(profile.gender)} />
              <Field icon={FaBirthdayCake} label="Date of birth" value={fmtDate(profile.date_of_birth)} />
              <Field icon={FaMapMarkerAlt} label="Address" value={fmt(profile.address)} />
            </ul>
          </section>

          <section className="ess-profile-section" aria-labelledby="account-heading">
            <h3 id="account-heading" className="ess-profile-section-title">Account</h3>
            <ul className="ess-profile-field-list">
              <Field icon={FaIdBadge} label="Username" value={fmt(profile.username)} />
              <Field icon={FaUserTie} label="System role" value={fmtRole(profile.role)} />
            </ul>
          </section>

          <section className="ess-profile-section" aria-labelledby="banking-heading">
            <h3 id="banking-heading" className="ess-profile-section-title">Bank Detail</h3>
            <ul className="ess-profile-field-list">
              <Field icon={FaUniversity} label="Bank name" value={fmt(profile.bank_name)} />
              <Field icon={FaIdBadge} label="Account number" value={fmt(profile.account_number)} />
              <Field icon={FaUserTie} label="Account holder name" value={fmt(profile.account_holder_name)} />
            </ul>
            {onGoBankChange && (
              <button type="button" className="ess-profile-bank-btn" onClick={onGoBankChange}>
                Request bank detail change
              </button>
            )}
          </section>

          <section className="ess-profile-section" aria-labelledby="contact-heading">
            <h3 id="contact-heading" className="ess-profile-section-title">Contact Information</h3>
            <ul className="ess-profile-field-list">
              <Field icon={FaEnvelope} label="Email address" value={fmt(profile.email)} />
              <Field icon={FaPhone} label="Phone number" value={formatPhone(profile.phone)} />
            </ul>
          </section>

          <section className="ess-profile-section" aria-labelledby="employment-heading">
            <h3 id="employment-heading" className="ess-profile-section-title">Employment Details</h3>
            <ul className="ess-profile-field-list">
              <Field icon={FaUserTie} label="Position / job title" value={fmt(profile.position)} />
              <Field icon={FaCalendarAlt} label="Hire date" value={fmtDate(hireDate)} />
              <Field icon={FaDollarSign} label="Base salary" value={formatSalary(profile.salary ?? profile.base_salary)} />
              <Field icon={FaDollarSign} label="Salary policy" value={fmtSalaryPolicy(profile.salary_policy)} />
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};

export default ESSProfile;
