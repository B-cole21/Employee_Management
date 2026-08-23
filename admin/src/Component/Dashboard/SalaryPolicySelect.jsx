import React from 'react';
import { FaClock, FaMoneyBillWave } from 'react-icons/fa';
import {
  SALARY_POLICY_OPTIONS,
  getSalaryPolicyHint,
} from '../../utils/salaryPolicy';
import './SalaryPolicySelect.css';

const POLICY_ICONS = {
  ATTENDANCE_BASED: FaClock,
  FIXED_STAFF: FaMoneyBillWave,
};

/**
 * Salary policy: ATTENDANCE_BASED | FIXED_STAFF.
 * variant="cards" — two selectable cards (default for Add/Edit employee).
 * variant="select" — native dropdown (compact layouts).
 */
const SalaryPolicySelect = ({
  id = 'salary_policy',
  name = 'salary_policy',
  value,
  onChange,
  disabled = false,
  required = false,
  className = '',
  variant = 'cards',
  hintClassName = 'form-policy-hint',
}) => {
  const selected = value || 'ATTENDANCE_BASED';
  const hint = variant === 'cards' ? null : getSalaryPolicyHint(selected);

  if (variant === 'select') {
    return (
      <div className={`salary-policy-select salary-policy-select--dropdown ${className}`.trim()}>
        <select
          id={id}
          name={name}
          value={selected}
          onChange={onChange}
          disabled={disabled}
          required={required}
          aria-describedby={hint ? `${id}-hint` : undefined}
        >
          {SALARY_POLICY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label} ({opt.code})
            </option>
          ))}
        </select>
        {hint ? (
          <p id={`${id}-hint`} className={hintClassName}>
            {hint}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={`salary-policy-select salary-policy-select--cards ${className}`.trim()}
      role="radiogroup"
      aria-labelledby={`${id}-label`}
      aria-required={required}
    >
      <div className="salary-policy-cards">
        {SALARY_POLICY_OPTIONS.map((opt) => {
          const Icon = POLICY_ICONS[opt.value] || FaClock;
          const isActive = selected === opt.value;
          return (
            <label
              key={opt.value}
              className={`salary-policy-card${isActive ? ' salary-policy-card--active' : ''}${disabled ? ' salary-policy-card--disabled' : ''}`}
            >
              <input
                type="radio"
                id={`${id}-${opt.value}`}
                name={name}
                value={opt.value}
                checked={isActive}
                onChange={onChange}
                disabled={disabled}
                required={required}
                className="salary-policy-card-input"
              />
              <span className="salary-policy-card-indicator" aria-hidden="true" />
              <span className="salary-policy-card-body">
                <span className="salary-policy-card-top">
                  <span className="salary-policy-card-icon-wrap">
                    <Icon className="salary-policy-card-icon" aria-hidden="true" />
                  </span>
                  <span className="salary-policy-card-titles">
                    <span className="salary-policy-card-label">{opt.label}</span>
                    <span className="salary-policy-card-code">{opt.code}</span>
                  </span>
                </span>
                <span className="salary-policy-card-hint">{opt.hint}</span>
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
};

export default SalaryPolicySelect;
