import React, { useState, useEffect } from 'react';
import {
  FaHistory,
  FaPaperPlane,
  FaCheckCircle,
  FaTimesCircle,
  FaClock,
  FaDownload,
} from 'react-icons/fa';
import { getSelfLeaveHistory, downloadLeaveCertificate } from '../../api/client';
import ESSLeaveForm from './ESSLeaveForm';
import {
  getLeaveTypeLabel,
  getLeaveTypeColor,
  formatLeavePeriod,
  formatLeaveDays,
} from '../../constants/leaveTypes';
import { formatEthDate } from '../../utils/dateUtils';
import './ESSLeave.css';

const TABS = [
  { id: 'history',  label: 'History',         icon: <FaHistory /> },
  { id: 'submit',   label: 'Submit Request',  icon: <FaPaperPlane /> },
];

const statusIcon = (s) => {
  if (s === 'approved') return <FaCheckCircle className="essl-status-icon essl-approved" />;
  if (s === 'rejected') return <FaTimesCircle  className="essl-status-icon essl-rejected" />;
  return <FaClock className="essl-status-icon essl-pending" />;
};

const fmt = (d) => formatEthDate(d);

// ── History Tab ───────────────────────────────────────────────────────────────

const HistoryTab = () => {
  const [history,      setHistory]      = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [downloading,  setDownloading]  = useState(null);

  useEffect(() => {
    getSelfLeaveHistory()
      .then((data) => setHistory(data || []))
      .catch((e) => setError(e.message || 'Failed to load leave history'))
      .finally(() => setLoading(false));
  }, []);

  const handleDownload = async (req) => {
    setDownloading(req.id);
    try {
      await downloadLeaveCertificate(req.id, req.employee_name || 'employee');
    } catch (e) {
      alert(e.message || 'Failed to download certificate.');
    } finally {
      setDownloading(null);
    }
  };

  if (loading) return <div className="essl-loading">Loading history…</div>;
  if (error)   return <div className="essl-alert essl-alert-error">{error}</div>;

  if (history.length === 0) {
    return (
      <div className="essl-empty">
        <span className="essl-empty-icon">📭</span>
        <p>No leave requests submitted</p>
      </div>
    );
  }

  return (
    <div className="essl-history-wrapper">
      <table className="essl-history-table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Start</th>
            <th>End</th>
            <th>Days</th>
            <th>Reason</th>
            <th>Status</th>
            <th>Rejection Reason</th>
            <th>Approved At</th>
            <th>Certificate</th>
          </tr>
        </thead>
        <tbody>
          {history.map((req) => {
            const tc = getLeaveTypeColor(req.leave_type);
            const isApproved = req.status === 'approved';
            return (
              <tr key={req.id}>
                <td>
                  <span
                    className="essl-type-badge"
                    style={{ background: tc.bg, color: tc.color }}
                  >
                    {getLeaveTypeLabel(req.leave_type)}
                  </span>
                </td>
                <td>{fmt(req.start_date)}</td>
                <td>{req.end_date ? fmt(req.end_date) : '—'}</td>
                <td className="essl-days-cell">
                  {formatLeaveDays(req.total_days, req.leave_type, req.end_date)}
                </td>
                <td className="essl-reason-cell">{req.reason || '—'}</td>
                <td>
                  <span className={`essl-status-badge essl-status-${req.status}`}>
                    {statusIcon(req.status)}
                    {req.status}
                  </span>
                </td>
                <td className="essl-rejection-cell">
                  {req.rejection_reason || '—'}
                </td>
                <td>
                  {req.approved_at ? fmt(req.approved_at) : '—'}
                </td>
                <td>
                  {isApproved ? (
                    <button
                      className="essl-cert-btn"
                      onClick={() => handleDownload(req)}
                      disabled={downloading === req.id}
                      aria-label={`Download leave certificate for request ${req.id}`}
                      title="Download approval certificate"
                    >
                      {downloading === req.id
                        ? <span className="essl-cert-spinner" aria-hidden="true" />
                        : <FaDownload aria-hidden="true" />}
                      {downloading === req.id ? 'Downloading…' : 'Download'}
                    </button>
                  ) : (
                    <span className="essl-cert-na">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

// ── Main Component ────────────────────────────────────────────────────────────

const ESSLeave = () => {
  const [activeTab, setActiveTab] = useState('history');

  return (
    <div className="essl-container">
      <div className="essl-page-header">
        <h2>My Leave</h2>
        <p>View your leave history and submit new requests</p>
      </div>

      <div className="essl-tabs" role="tablist" aria-label="Leave sections">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`essl-tab-${tab.id}`}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls="essl-tabpanel"
            className={`essl-tab-btn ${activeTab === tab.id ? 'essl-tab-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <span className="essl-tab-icon" aria-hidden="true">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      <div
        id="essl-tabpanel"
        className="essl-tab-panel"
        role="tabpanel"
        aria-labelledby={`essl-tab-${activeTab}`}
      >
        {activeTab === 'history' && <HistoryTab />}
        {activeTab === 'submit'  && (
          <ESSLeaveForm onSuccess={() => setActiveTab('history')} />
        )}
      </div>
    </div>
  );
};

export default ESSLeave;
