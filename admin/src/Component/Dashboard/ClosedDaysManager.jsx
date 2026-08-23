import React, { useCallback, useEffect, useState } from 'react';
import { FaCalendarDay, FaPlus, FaTimes } from 'react-icons/fa';
import { getClosedDays, addClosedDay, removeClosedDay } from '../../api/attendance';
import './ClosedDaysManager.css';

const now = new Date();
const defaultYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

const ClosedDaysManager = () => {
  const [yearMonth, setYearMonth] = useState(defaultYm);
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newDate, setNewDate] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [msg, setMsg] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    try {
      const data = await getClosedDays(yearMonth);
      setDays(data);
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
    } finally {
      setLoading(false);
    }
  }, [yearMonth]);

  useEffect(() => { load(); }, [load]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newDate) return;
    setMsg(null);
    try {
      await addClosedDay(newDate, newTitle);
      setNewDate('');
      setNewTitle('');
      await load();
      setMsg({ type: 'success', text: 'Closed day added.' });
      setTimeout(() => setMsg(null), 3000);
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
    }
  };

  const handleRemove = async (date) => {
    if (!window.confirm(`Remove ${date} as a closed day?`)) return;
    setMsg(null);
    try {
      await removeClosedDay(date);
      await load();
      setMsg({ type: 'success', text: 'Closed day removed.' });
      setTimeout(() => setMsg(null), 3000);
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
    }
  };

  return (
    <div className="cdm-container">
      <div className="cdm-header">
        <h3><FaCalendarDay /> Company Closed Days</h3>
      </div>

      {msg && <div className={`cdm-toast cdm-toast--${msg.type}`}>{msg.text}</div>}

      <form className="cdm-add-form" onSubmit={handleAdd}>
        <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)}
          required aria-label="Date" />
        <input type="text" placeholder="Title (e.g. Ethiopian Christmas)" value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)} aria-label="Title" />
        <button type="submit" className="cdm-btn cdm-btn--add" disabled={!newDate}>
          <FaPlus /> Add
        </button>
      </form>

      <div className="cdm-list">
        {loading ? (
          <p className="cdm-loading">Loading…</p>
        ) : days.length === 0 ? (
          <p className="cdm-empty">No closed days for this month.</p>
        ) : (
          <table className="cdm-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date}>
                  <td>{d.date}</td>
                  <td>{d.title || '—'}</td>
                  <td>
                    <button type="button" className="cdm-icon-btn" onClick={() => handleRemove(d.date)}
                      aria-label={`Remove ${d.date}`}>
                      <FaTimes />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default ClosedDaysManager;
