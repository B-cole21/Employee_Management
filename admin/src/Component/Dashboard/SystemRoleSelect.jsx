import React from 'react';
import { FaUserShield } from 'react-icons/fa';
import { SYSTEM_ROLES } from '../../constants/systemRoles';
import './SystemRoleSelect.css';

/**
 * Dropdown for one of the four system roles (no free-text entry).
 */
const SystemRoleSelect = ({
  id = 'role',
  name = 'role',
  value = 'EMPLOYEE',
  onChange,
  disabled = false,
  required = true,
  error = '',
  variant = 'default',
  label = 'System role',
  showLabel = true,
  showHint = true,
}) => {
  const isPav = variant === 'pav';
  const wrapClass = isPav
    ? `pav-input-wrap pav-input-wrap--select${error ? ' pav-input-wrap--error' : ''}`
    : `system-role-select-wrap${error ? ' system-role-select-wrap--error' : ''}`;

  return (
    <div className={`system-role-select system-role-select--${variant}`}>
      {showLabel && (
        <label htmlFor={id}>
          <FaUserShield /> {label}{required ? ' *' : ''}
        </label>
      )}
      <div className={wrapClass}>
        <select
          id={id}
          name={name}
          value={value || 'EMPLOYEE'}
          onChange={onChange}
          disabled={disabled}
          required={required}
          aria-label={label}
        >
          {SYSTEM_ROLES.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      {showHint && variant === 'default' && (
        <span className="field-hint system-role-select-hint">
          Choose access level: Employee, HR Manager, Payroll Officer, or Admin.
        </span>
      )}
      {error && (
        <span className={isPav ? 'pav-field-error' : 'error-message'}>{error}</span>
      )}
    </div>
  );
};

export default SystemRoleSelect;
