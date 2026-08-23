import React from 'react';
import { FaPhone } from 'react-icons/fa';
import './EthiopiaPhoneInput.css';

export const PHONE_PREFIX = '+251';

export function phoneFromDb(stored) {
  const d = String(stored || '').replace(/\D/g, '');
  if (d.startsWith('251')) return d.slice(3, 12);
  return d.slice(-9);
}

export function phoneToDb(digits) {
  return digits ? `${PHONE_PREFIX}${digits}` : '';
}

const EthiopiaPhoneInput = ({
  id = 'phone',
  label = 'Phone Number',
  value = '',
  onChange,
  error = '',
  required = false,
  variant = 'default',
}) => {
  const local = phoneFromDb(value);

  const handleChange = (e) => {
    let digits = e.target.value.replace(/\D/g, '');
    if (digits.length > 9) digits = digits.slice(0, 9);
    if (digits.length > 0 && digits[0] !== '9' && digits[0] !== '7') return;
    onChange?.(digits);
  };

  const input = (
    <div className={`eth-phone-row${error ? ' has-error' : ''}`}>
      <span className="eth-phone-prefix">{PHONE_PREFIX}</span>
      <input
        id={id}
        name={id}
        type="tel"
        inputMode="numeric"
        className="eth-phone-input"

        value={local}
        onChange={handleChange}
        maxLength={9}
        required={required}
      />
    </div>
  );

  if (variant === 'pav') {
    return (
      <div className="eth-phone eth-phone--pav">
        <label htmlFor={id}>
          <FaPhone aria-hidden="true" /> {label}{required ? ' *' : ''}
        </label>
        <div className="pav-input-wrap">{input}</div>
        {error && <span className="eth-phone-error">{error}</span>}
      </div>
    );
  }

  return (
    <div className="eth-phone">
      <label htmlFor={id}>
        <FaPhone aria-hidden="true" /> {label}{required ? ' *' : ''}
      </label>
      {input}
      {error && <span className="eth-phone-error">{error}</span>}
    </div>
  );
};

export default EthiopiaPhoneInput;
