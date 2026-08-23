import React, { useEffect, useMemo, useState } from 'react';
import {
  parseGregorianIso,
  toGregorianIso,
  formatEthDate,
} from '../utils/dateUtils';
import './DateInput.css';

const GREGORIAN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DateInput = ({
  value = '',
  onChange,
  required = false,
  disabled = false,
  id,
  name,
  min,
  max,
  futureYears = 0,
  className = '',
}) => {
  const [gy, setGy] = useState('');
  const [gm, setGm] = useState('');
  const [gd, setGd] = useState('');

  useEffect(() => {
    if (!value) {
      setGy('');
      setGm('');
      setGd('');
      return;
    }
    const parts = parseGregorianIso(value);
    if (parts) {
      setGy(parts.year);
      setGm(parts.month);
      setGd(parts.day);
    }
  }, [value]);

  const emitChange = (y, m, d) => {
    if (!y || !m || !d) {
      onChange?.('');
      return;
    }
    const iso = toGregorianIso(y, m, d);
    if (min && iso < min) return;
    if (max && iso > max) return;
    onChange?.(iso);
  };

  const handleYear = (e) => {
    const y = e.target.value ? Number(e.target.value) : '';
    setGy(y);
    let d = gd;
    if (y && gm) {
      const cap = new Date(Number(y), Number(gm), 0).getDate();
      if (d > cap) d = cap;
      setGd(d);
    }
    emitChange(y, gm, d);
  };

  const handleMonth = (e) => {
    const m = e.target.value ? Number(e.target.value) : '';
    setGm(m);
    let d = gd;
    if (gy && m) {
      const cap = new Date(Number(gy), Number(m), 0).getDate();
      if (d > cap) d = cap;
      setGd(d);
    }
    emitChange(gy, m, d);
  };

  const handleDay = (e) => {
    const d = e.target.value ? Number(e.target.value) : '';
    setGd(d);
    emitChange(gy, gm, d);
  };

  const maxDays = gy && gm ? new Date(Number(gy), Number(gm), 0).getDate() : 31;

  const dayOptions = useMemo(() => {
    const days = [];
    for (let i = 1; i <= maxDays; i += 1) days.push(i);
    return days;
  }, [maxDays]);

  const hint =
    value && parseGregorianIso(value)
      ? formatEthDate(value)
      : '';

  return (
    <div className={`eth-date-input ${className}`.trim()} data-name={name}>
      <div className="eth-date-input-row">
        <select
          id={id ? `${id}-day` : undefined}
          className="eth-date-select eth-date-day"
          value={gd === '' ? '' : String(gd)}
          onChange={handleDay}
          required={required}
          disabled={disabled}
          aria-label="Day"
        >
          <option value="">Day</option>
          {dayOptions.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select
          className="eth-date-select eth-date-month"
          value={gm === '' ? '' : String(gm)}
          onChange={handleMonth}
          required={required}
          disabled={disabled}
          aria-label="Month"
        >
          <option value="">Month</option>
          {GREGORIAN_MONTHS.map((name, i) => (
            <option key={i + 1} value={i + 1}>{name}</option>
          ))}
        </select>
        <select
          className="eth-date-select eth-date-year"
          value={gy === '' ? '' : String(gy)}
          onChange={handleYear}
          required={required}
          disabled={disabled}
          aria-label="Year"
        >
          <option value="">Year</option>
          {(futureYears > 0
            ? Array.from({ length: futureYears + 1 }, (_, i) => new Date().getFullYear() + i)
            : Array.from({ length: 81 }, (_, i) => new Date().getFullYear() - i)
          ).map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>
      <span className="eth-date-hint">{hint}</span>
    </div>
  );
};

export default DateInput;
