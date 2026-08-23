import React, { useEffect, useState } from 'react';
import DateInput from './DateInput';
import {
  gregorianDateTimeToIso,
  isoToEthiopianDateTimeParts,
  formatEthDateTime,
} from '../utils/dateUtils';
import './DateTimeInput.css';

const DateTimeInput = ({
  value = '',
  onChange,
  disabled = false,
  required = false,
  id,
  className = '',
}) => {
  const [dateIso, setDateIso] = useState('');
  const [time, setTime] = useState('');

  useEffect(() => {
    const parts = isoToEthiopianDateTimeParts(value);
    setDateIso(parts.dateIso || '');
    setTime(parts.time || '');
  }, [value]);

  const emitFromParts = (nextDateIso, nextTime) => {
    if (!nextDateIso || !nextTime) {
      onChange?.('');
      return;
    }
    const iso = gregorianDateTimeToIso(nextDateIso, nextTime);
    onChange?.(iso || '');
  };

  const handleDateChange = (iso) => {
    setDateIso(iso);
    emitFromParts(iso, time);
  };

  const handleTimeChange = (e) => {
    const nextTime = e.target.value;
    setTime(nextTime);
    emitFromParts(dateIso, nextTime);
  };

  const preview = value ? formatEthDateTime(value) : null;

  return (
    <div className={`eth-datetime-input ${className}`.trim()}>
      <DateInput
        id={id}
        value={dateIso}
        onChange={handleDateChange}
        disabled={disabled}
        required={required}
      />
      <div className="eth-datetime-time-row">
        <label className="eth-datetime-time-label" htmlFor={id ? `${id}-time` : undefined}>
          Time (EAT, 12-hour)
        </label>
        <input
          id={id ? `${id}-time` : undefined}
          type="time"
          className="eth-datetime-time"
          value={time}
          onChange={handleTimeChange}
          disabled={disabled}
          required={required}
        />
      </div>
      {preview && <span className="eth-datetime-preview">Shown to users: {preview}</span>}
    </div>
  );
};

export default DateTimeInput;
