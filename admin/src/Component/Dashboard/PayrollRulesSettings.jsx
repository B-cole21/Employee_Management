import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaPaperPlane, FaCog, FaPlus, FaTrash, FaInfoCircle, FaTimesCircle } from 'react-icons/fa';
import { getPayrollRules, submitPayrollRules } from '../../api/client';
import { ROUTES } from '../../constants/routes';
import { clearUserSession } from '../../utils/session';
import { formatEthDateTime } from '../../utils/dateUtils';
import './PayrollRulesSettings.css';

const emptyBracket = () => ({ from: 0, rate: 0, base: 0 });

const formatRate = (value) => `${(Number(value) * 100).toFixed(1)}%`;

const validateDraft = (draft) => {
  if (!draft) return 'No rules to submit.';
  const wd = Number(draft.workingDays);
  if (!Number.isFinite(wd) || wd < 1 || wd > 31) return 'Working days must be between 1 and 31.';
  const brackets = draft.taxBrackets || [];
  if (!brackets.length) return 'At least one tax bracket is required.';
  for (let i = 0; i < brackets.length; i++) {
    const row = brackets[i];
    if (!Number.isFinite(Number(row.from)) || Number(row.from) < 0) {
      return `Tax bracket ${i + 1}: "From" must be a valid number.`;
    }
    const rate = Number(row.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      return `Tax bracket ${i + 1}: rate must be between 0 and 1.`;
    }
  }
  return null;
};

const PayrollRulesSettings = () => {
  const navigate = useNavigate();
  const [view, setView] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState(null);

  const loadRules = () =>
    getPayrollRules()
      .then((data) => {
        setView(data);
        setDraft(data?.draft || data?.active || null);
      })
      .catch((e) => setMsg({ type: 'error', text: e.message || 'Failed to load rules' }));

  useEffect(() => {
    loadRules().finally(() => setLoading(false));
  }, []);

  const setField = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));

  const setBracket = (index, key, value) => {
    setDraft((prev) => {
      const taxBrackets = [...(prev.taxBrackets || [])];
      taxBrackets[index] = { ...taxBrackets[index], [key]: Number(value) };
      return { ...prev, taxBrackets };
    });
  };

  const addBracket = () => {
    setDraft((prev) => ({
      ...prev,
      taxBrackets: [...(prev.taxBrackets || []), emptyBracket()],
    }));
  };

  const removeBracket = (index) => {
    setDraft((prev) => ({
      ...prev,
      taxBrackets: (prev.taxBrackets || []).filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const validationError = validateDraft(draft);
    if (validationError) {
      setMsg({ type: 'error', text: validationError });
      return;
    }
    setSubmitting(true);
    setMsg(null);
    try {
      const data = await submitPayrollRules(draft);
      setView(data);
      setDraft(data?.draft || data?.active || null);
      setMsg({
        type: 'success',
        text: 'Submitted for HR approval. Live payroll still uses the currently approved rules until HR approves.',
      });
    } catch (err) {
      if (err.code === 'SESSION_EXPIRED' || err.status === 401) {
        setMsg({ type: 'error', text: err.message || 'Session expired.' });
        await clearUserSession();
        navigate(ROUTES.LOGIN, { replace: true, state: { from: 'payroll-rules' } });
        return;
      }
      if (err.code === 'MAINTENANCE_READ_ONLY') {
        setMsg({
          type: 'error',
          text: err.message || 'The system is in read-only maintenance. Saving changes is disabled.',
        });
        return;
      }
      setMsg({ type: 'error', text: err.message || 'Failed to submit rules' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="prs-container"><p className="prs-loading">Loading payroll rules…</p></div>;
  }

  if (!draft || !view?.active) {
    return <div className="prs-container"><p className="prs-loading">Could not load payroll rules.</p></div>;
  }

  const active = view.active;
  const isPending = view.pendingStatus === 'pending';
  const isRejected = view.pendingStatus === 'rejected';
  const lastRejection = view.lastRejection;

  return (
    <div className="prs-container">
      <div className="prs-header">
        <h2><FaCog /> Payroll Business Rules</h2>
        <p>Configure tax, pension, and penalties. Changes require HR approval before they apply to salary calculations.</p>
      </div>

      {msg && <div className={`prs-toast prs-toast--${msg.type}`}>{msg.text}</div>}

      {isPending && (
        <div className="prs-pending-banner">
          <FaInfoCircle />
          <div>
            <strong>Awaiting HR approval</strong>
            <p>
              Your proposed rules are pending review. Payroll calculations still use the approved rules below
              {view.submittedAt ? ` (submitted ${formatEthDateTime(view.submittedAt)})` : ''}.
            </p>
          </div>
        </div>
      )}

      {isRejected && lastRejection?.reason && (
        <div className="prs-rejected-banner">
          <FaTimesCircle />
          <div>
            <strong>Rejected by HR</strong>
            <p className="prs-rejection-reason">{lastRejection.reason}</p>
            {lastRejection.rejectedAt && (
              <p className="prs-rejection-meta">
                Rejected {formatEthDateTime(lastRejection.rejectedAt)}
              </p>
            )}
            <p className="prs-rejection-hint">
              Update the proposed rules below and submit again for HR approval.
            </p>
          </div>
        </div>
      )}

      <div className="prs-body">
        <section className="prs-section prs-section--active">
          <h3>Currently approved (live)</h3>
          <div className="prs-active-summary">
            <span>{active.workingDays} working days</span>
            <span>Pension {formatRate(active.pensionEmployeeRate)} / {formatRate(active.pensionEmployerRate)}</span>
            <span>Late {formatRate(active.latePenaltyRate)} · Half-day {formatRate(active.halfDayPenaltyRate)}</span>
            <span>{(active.taxBrackets || []).length} tax brackets</span>
          </div>
        </section>

        <section className="prs-section">
          <h3>Proposed rules (edit & submit)</h3>
          <div className="prs-grid">
            <label>
              Working days / month
              <input type="number" min="1" max="31" value={draft.workingDays}
                onChange={(e) => setField('workingDays', Number(e.target.value))} />
            </label>
            <label>
              Hours per day
              <input type="number" min="1" max="24" step="0.5" value={draft.hoursPerDay}
                onChange={(e) => setField('hoursPerDay', Number(e.target.value))} />
            </label>
          </div>
        </section>

        <section className="prs-section">
          <h3>Pension</h3>
          <div className="prs-grid">
            <label>
              Employee rate (decimal, e.g. 0.07 = 7%)
              <input type="number" min="0" max="1" step="0.01" value={draft.pensionEmployeeRate}
                onChange={(e) => setField('pensionEmployeeRate', Number(e.target.value))} />
            </label>
            <label>
              Employer rate (decimal)
              <input type="number" min="0" max="1" step="0.01" value={draft.pensionEmployerRate}
                onChange={(e) => setField('pensionEmployerRate', Number(e.target.value))} />
            </label>
          </div>
        </section>

        <section className="prs-section">
          <h3>Penalties</h3>
          
          <div className="prs-grid">
            <label>
              Late penalty rate (per late day)
              <input type="number" min="0" max="2" step="0.05" value={draft.latePenaltyRate}
                onChange={(e) => setField('latePenaltyRate', Number(e.target.value))} />
            </label>
            <label>
              Half-day / early leave penalty rate
              <input type="number" min="0" max="2" step="0.05" value={draft.halfDayPenaltyRate}
                onChange={(e) => setField('halfDayPenaltyRate', Number(e.target.value))} />
            </label>
          </div>
        </section>

        <section className="prs-section">
          <div className="prs-section-head">
            <h3>Tax</h3>
            <button type="button" className="prs-btn prs-btn--small" onClick={addBracket}>
              <FaPlus /> Add bracket
            </button>
          </div>
          
          <div className="prs-table-wrap">
            <table className="prs-table">
              <thead>
                <tr>
                  <th>From (ETB)</th>
                  <th>Rate (decimal)</th>
                  <th>Base tax (ETB)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(draft.taxBrackets || []).map((row, i) => (
                  <tr key={i}>
                    <td>
                      <input type="number" min="0" value={row.from}
                        onChange={(e) => setBracket(i, 'from', e.target.value)} />
                    </td>
                    <td>
                      <input type="number" min="0" max="1" step="0.01" value={row.rate}
                        onChange={(e) => setBracket(i, 'rate', e.target.value)} />
                    </td>
                    <td>
                      <input type="number" min="0" step="0.01" value={row.base}
                        onChange={(e) => setBracket(i, 'base', e.target.value)} />
                    </td>
                    <td>
                      <button type="button" className="prs-icon-btn" onClick={() => removeBracket(i)}
                        disabled={(draft.taxBrackets || []).length <= 1} aria-label="Remove bracket">
                        <FaTrash />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <form
          className="prs-actions"
          onSubmit={handleSubmit}
          noValidate
        >
          <button type="submit" className="prs-btn prs-btn--primary" disabled={submitting}>
            <FaPaperPlane /> {submitting ? 'Submitting…' : (isPending || isRejected) ? 'Resubmit for HR approval' : 'Submit for HR approval'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default PayrollRulesSettings;
