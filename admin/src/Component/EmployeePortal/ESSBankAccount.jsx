import React, { useCallback, useEffect, useState } from 'react';
import { FaUniversity, FaIdCard, FaPaperPlane, FaCheckCircle, FaExclamationCircle } from 'react-icons/fa';
import { getSelfBankChange, submitBankChangeRequest } from '../../api/client';
import { ETHIOPIAN_BANKS } from '../../constants/ethiopianBanks';
import { validateBanking } from '../../utils/employeeValidation';
import { formatEthDateTime } from '../../utils/dateUtils';
import './ESSBankAccount.css';

const emptyForm = () => ({
  bank_name: '',
  bank_name_other: '',
  account_number: '',
  account_holder_name: '',
  note: '',
});

const ESSBankAccount = () => {
  const [ctx, setCtx] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState(null);

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 6000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getSelfBankChange();
      setCtx(data);
      const cur = data?.current || {};
      const bankInList = ETHIOPIAN_BANKS.includes(cur.bankName);
      setForm({
        bank_name: bankInList ? cur.bankName : cur.bankName ? 'Other' : '',
        bank_name_other: bankInList ? '' : cur.bankName || '',
        account_number: cur.accountNumber || '',
        account_holder_name: cur.accountHolderName || '',
        note: '',
      });
    } catch (e) {
      showMsg('error', e.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onChange = (e) => {
    const { name, value } = e.target;
    let next = value;
    if (name === 'account_number') next = value.replace(/\D/g, '');
    setForm((prev) => ({ ...prev, [name]: next }));
    setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const fieldErrors = {};
    validateBanking(form, fieldErrors);
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        bank_name: form.bank_name,
        bank_name_other: form.bank_name === 'Other' ? form.bank_name_other : undefined,
        account_number: form.account_number.replace(/\s/g, ''),
        account_holder_name: form.account_holder_name.trim(),
        note: form.note.trim() || undefined,
      };
      await submitBankChangeRequest(payload);
      showMsg('success', 'Request submitted. HR will review and update your bank details.');
      await load();
    } catch (err) {
      showMsg('error', err.message || 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="ess-bank-loading">Loading bank details…</div>;
  }

  const pending = ctx?.pendingRequest;
  const canRequest = ctx?.canRequest;

  return (
    <div className="ess-bank-page">
      <header className="ess-bank-header">
        <h2>Salary bank account</h2>
        
      </header>

      {msg && (
        <div className={`ess-bank-msg ess-bank-msg--${msg.type}`} role="alert">
          {msg.type === 'success' ? <FaCheckCircle /> : <FaExclamationCircle />}
          {msg.text}
        </div>
      )}

      <section className="ess-bank-card">
        <h3>Current details </h3>
        <dl className="ess-bank-dl">
          <div>
            <dt>Bank</dt>
            <dd>{ctx?.current?.bankName || '—'}</dd>
          </div>
          <div>
            <dt>Account number</dt>
            <dd>{ctx?.current?.accountNumber || '—'}</dd>
          </div>
          <div>
            <dt>Account holder</dt>
            <dd>{ctx?.current?.accountHolderName || '—'}</dd>
          </div>
        </dl>
      </section>

      {pending && (
        <section className="ess-bank-card ess-bank-card--pending">
          <h3>Pending HR review</h3>
          <p>Submitted {pending.createdAt ? formatEthDateTime(pending.createdAt) : ''}</p>
          <dl className="ess-bank-dl">
            <div>
              <dt>New bank</dt>
              <dd>{pending.requestedBankName}</dd>
            </div>
            <div>
              <dt>New account</dt>
              <dd>{pending.requestedAccountNumber}</dd>
            </div>
            <div>
              <dt>New holder</dt>
              <dd>{pending.requestedAccountHolderName}</dd>
            </div>
          </dl>
          {pending.note && <p className="ess-bank-note">Note: {pending.note}</p>}
        </section>
      )}

      {canRequest && (
        <section className="ess-bank-card">
          <h3>Request a change</h3>
          <form className="ess-bank-form" onSubmit={handleSubmit} noValidate>
            <div className="ess-bank-field">
              <label htmlFor="ess-bank-name">
                <FaUniversity /> Bank *
              </label>
              <select
                id="ess-bank-name"
                name="bank_name"
                value={form.bank_name}
                onChange={onChange}
                required
              >
                <option value="">Select bank…</option>
                {ETHIOPIAN_BANKS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              {errors.bank_name && <span className="ess-bank-err">{errors.bank_name}</span>}
            </div>
            {form.bank_name === 'Other' && (
              <div className="ess-bank-field">
                <label htmlFor="ess-bank-other">Bank name *</label>
                <input
                  id="ess-bank-other"
                  name="bank_name_other"
                  value={form.bank_name_other}
                  onChange={onChange}
                  required
                />
                {errors.bank_name_other && (
                  <span className="ess-bank-err">{errors.bank_name_other}</span>
                )}
              </div>
            )}
            <div className="ess-bank-field">
              <label htmlFor="ess-acct">
                <FaIdCard /> Account number *
              </label>
              <input
                id="ess-acct"
                name="account_number"
                inputMode="numeric"
                value={form.account_number}
                onChange={onChange}
                maxLength={20}
                required
              />
              {errors.account_number && (
                <span className="ess-bank-err">{errors.account_number}</span>
              )}
            </div>
            <div className="ess-bank-field">
              <label htmlFor="ess-holder">Account holder name *</label>
              <input
                id="ess-holder"
                name="account_holder_name"
                value={form.account_holder_name}
                onChange={onChange}
                required
              />
              {errors.account_holder_name && (
                <span className="ess-bank-err">{errors.account_holder_name}</span>
              )}
            </div>
            <div className="ess-bank-field">
              <label htmlFor="ess-note">Note to HR (optional)</label>
              <textarea
                id="ess-note"
                name="note"
                rows={3}
                value={form.note}
                onChange={onChange}
                placeholder="Reason for change, e.g. new account opened…"
              />
            </div>
            <button type="submit" className="ess-bank-submit" disabled={submitting}>
              <FaPaperPlane /> {submitting ? 'Submitting…' : 'Submit'}
            </button>
          </form>
        </section>
      )}

      {!ctx?.bankLocked && (
        <p className="ess-bank-hint">
          Your account is not fully active yet. Update bank details on your registration profile
          instead.
        </p>
      )}

      {ctx?.history?.length > 0 && (
        <section className="ess-bank-card">
          <h3>Previous requests</h3>
          <ul className="ess-bank-history">
            {ctx.history.map((h) => (
              <li key={h.id}>
                <strong>{h.status}</strong> — {h.requestedBankName} / {h.requestedAccountNumber}
                <span>{h.createdAt ? formatEthDateTime(h.createdAt) : ''}</span>
                {h.rejectionReason && (
                  <em>Rejected: {h.rejectionReason}</em>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default ESSBankAccount;
