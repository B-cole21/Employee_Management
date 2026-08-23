import React from 'react';
import { FaBriefcase } from 'react-icons/fa';
import { JOB_POSITIONS } from '../../constants/jobPositions';
import './PositionSelect.css';

/**
 * Job title picker: predefined list + "Other" with free-text input.
 * Parent form should store position_select and position_other; use resolvePosition() on submit.
 */
const PositionSelect = ({
  id = 'position',
  positionSelect = '',
  positionOther = '',
  onChange,
  disabled = false,
  required = false,
  errorSelect = '',
  errorOther = '',
  variant = 'default',
  label = 'Position / Job Title',
  showLabel = true,
}) => {
  const isPav = variant === 'pav';
  const wrapClass = isPav ? 'pav-input-wrap' : 'position-select-wrap';
  const selectWrapClass = `${wrapClass}${isPav ? ' pav-input-wrap--select' : ''}${errorSelect ? ' pav-input-wrap--error position-select-wrap--error' : ''}`;
  const otherWrapClass = `${wrapClass}${errorOther ? ' pav-input-wrap--error position-select-wrap--error' : ''}`;

  return (
    <div className={`position-select position-select--${variant}`}>
      {showLabel && (
        <label htmlFor={`${id}-select`}>
          <FaBriefcase /> {label}{required ? ' *' : ''}
        </label>
      )}

      <div className={selectWrapClass}>
        <select
          id={`${id}-select`}
          name="position_select"
          value={positionSelect}
          onChange={onChange}
          disabled={disabled}
          required={required}
        >
          <option value="">Select position…</option>
          {JOB_POSITIONS.map((title) => (
            <option key={title} value={title}>{title}</option>
          ))}
        </select>
      </div>
      {errorSelect && (
        <span className={isPav ? 'pav-field-error' : 'error-message'}>{errorSelect}</span>
      )}

      {positionSelect === 'Other' && (
        <div className="position-select-other">
          <label htmlFor={`${id}-other`}>Specify position *</label>
          <div className={otherWrapClass}>
            <input
              id={`${id}-other`}
              name="position_other"
              type="text"
              value={positionOther}
              onChange={onChange}
              disabled={disabled}
              required={required}
              placeholder="Enter job title"
              maxLength={100}
            />
          </div>
          {errorOther && (
            <span className={isPav ? 'pav-field-error' : 'error-message'}>{errorOther}</span>
          )}
        </div>
      )}
    </div>
  );
};

export default PositionSelect;
