import React, { useMemo } from 'react';
import './DateInput.css';

const GREGORIAN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const GcMonthPicker = ({
  year,
  month,
  onChange,
  disabled = false,
  id,
  className = '',
}) => {
  const now = new Date();

  const yearOptions = useMemo(
    () => {
      const years = [];
      for (let y = now.getFullYear() + 10; y >= now.getFullYear() - 80; y -= 1) {
        years.push(y);
      }
      return years;
    },
    []
  );

  const handleYear = (e) => {
    const y = e.target.value ? Number(e.target.value) : '';
    onChange?.({ year: y, month });
  };

  const handleMonth = (e) => {
    const m = e.target.value ? Number(e.target.value) : '';
    onChange?.({ year, month: m });
  };

  const label =
    year && month ? `${GREGORIAN_MONTHS[month - 1] || ''} ${year}` : '';

  const isFutureMonth = (y, m) => {
    if (!y) return false;
    return y > now.getFullYear() || (y === now.getFullYear() && m > now.getMonth() + 1);
  };

  return (
    <div className={`eth-date-input eth-month-picker ${className}`.trim()} id={id}>
      <div className="eth-date-input-row">
        <select
          className="eth-date-select eth-date-month"
          value={month === '' || month == null ? '' : String(month)}
          onChange={handleMonth}
          disabled={disabled}
          aria-label="Month"
        >
          <option value="">Month</option>
          {GREGORIAN_MONTHS.map((name, i) => {
            const m = i + 1;
            const future = isFutureMonth(year, m);
            return (
              <option key={m} value={m} disabled={future}>{name}</option>
            );
          })}
        </select>
        <select
          className="eth-date-select eth-date-year"
          value={year === '' || year == null ? '' : String(year)}
          onChange={handleYear}
          disabled={disabled}
          aria-label="Year"
        >
          <option value="">Year</option>
          {yearOptions.map((y) => {
            const futureOnly = y > now.getFullYear();
            return (
              <option key={y} value={y} disabled={futureOnly}>{y}</option>
            );
          })}
        </select>
      </div>
      {label && <span className="eth-date-hint">{label}</span>}
    </div>
  );
};

export default GcMonthPicker;
