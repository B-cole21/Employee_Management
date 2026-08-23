import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  FaPlus, FaEdit, FaTrash, FaFilter, FaSearch, FaTimes, FaSave,
  FaCheck, FaBan, FaClock, FaPaperPlane,
} from 'react-icons/fa';
import './Bonuses.css';
import {
  getAllBonuses,
  getPendingBonuses,
  createBonus,
  updateBonus,
  resubmitBonus,
  deleteBonus,
  approveBonus,
  rejectBonus,
  searchActiveEmployees,
} from '../../api/client';
import { formatEtb } from '../../utils/currency';
import { todayGregorianIso, formatEthDate } from '../../utils/dateUtils';
import EthiopianDateInput from '../../components/DateInput';

const STATUS_META = {
  PENDING: { label: 'Pending', className: 'bonuses-status-pending', icon: FaClock },
  APPROVED: { label: 'Approved', className: 'bonuses-status-approved', icon: FaCheck },
  REJECTED: { label: 'Rejected', className: 'bonuses-status-rejected', icon: FaBan },
};

function bonusStatus(bonus) {
  return String(bonus.bonusStatus || bonus.bonus_status || 'PENDING').toUpperCase();
}

function bonusDateIso(bonus) {
  const raw = bonus?.bonusDate ?? bonus?.bonus_date;
  if (!raw) return '';
  return String(raw).slice(0, 10);
}

function formatBonusDateEthiopian(bonus) {
  const iso = bonusDateIso(bonus);
  if (!iso) return '—';
  return formatEthDate(iso, { locale: 'en' });
}

const BONUS_STATUS_SORT = { PENDING: 0, REJECTED: 1, APPROVED: 2 };

function BonusStatusBadge({ bonus }) {
  const key = bonusStatus(bonus);
  const meta = STATUS_META[key] || STATUS_META.PENDING;
  const Icon = meta.icon;
  return (
    <span className={`bonuses-status-badge ${meta.className}`}>
      <Icon aria-hidden /> {meta.label}
    </span>
  );
}

const Bonuses = ({ actor = 'ADMIN' }) => {
  const isHrApprover = actor === 'HR_MANAGER';
  const currentUserId = Number(sessionStorage.getItem('userId') || 0);
  const bonusEmployeeId = (bonus) => Number(bonus.employee_id ?? bonus.employeeId);
  const isSelfRequest = (bonus) =>
    actor === 'PAYROLL_OFFICER' && bonusEmployeeId(bonus) === currentUserId;
  const canManageBonus = (bonus) =>
    actor === 'PAYROLL_OFFICER' && bonusStatus(bonus) === 'PENDING';
  const canFixRejectedBonus = (bonus) =>
    actor === 'PAYROLL_OFFICER' && bonusStatus(bonus) === 'REJECTED';

  const [bonuses, setBonuses] = useState([]);
  const [pendingBonuses, setPendingBonuses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBonus, setEditingBonus] = useState(null);
  const [rejectingBonus, setRejectingBonus] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [formData, setFormData] = useState({
    employeeId: '',
    amount: '',
    bonusType: 'other',
    description: '',
    bonusDate: todayGregorianIso(),
  });

  // Employee search state for the add modal
  const [empSearchQuery, setEmpSearchQuery] = useState('');
  const [empSearchResults, setEmpSearchResults] = useState([]);
  const [empSearchLoading, setEmpSearchLoading] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const empSearchTimer = useRef(null);

  const loadBonuses = useCallback(async () => {
    setLoading(true);
    try {
      const status = filterStatus !== 'all' ? filterStatus : undefined;
      const list = await getAllBonuses(undefined, status);
      setBonuses(list || []);
    } catch (e) {
      console.error(e);
      setBonuses([]);
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  const loadPending = useCallback(async () => {
    if (!isHrApprover) return;
    try {
      const list = await getPendingBonuses();
      setPendingBonuses(list || []);
    } catch (e) {
      console.error(e);
      setPendingBonuses([]);
    }
  }, [isHrApprover]);

  const refreshAll = async () => {
    await Promise.all([loadBonuses(), loadPending()]);
  };

  // Debounced employee search for the add modal (active employees only)
  const handleEmpSearchChange = (value) => {
    setEmpSearchQuery(value);
    setSelectedEmployee(null);
    setFormData((prev) => ({ ...prev, employeeId: '' }));
    clearTimeout(empSearchTimer.current);
    if (!value.trim()) {
      setEmpSearchResults([]);
      return;
    }
    empSearchTimer.current = setTimeout(async () => {
      setEmpSearchLoading(true);
      try {
        const results = await searchActiveEmployees(value.trim());
        setEmpSearchResults(results || []);
      } catch (e) {
        console.error(e);
        setEmpSearchResults([]);
      } finally {
        setEmpSearchLoading(false);
      }
    }, 300);
  };

  const handleSelectEmployee = (emp) => {
    setSelectedEmployee(emp);
    setEmpSearchQuery(`${emp.name} (ID: ${emp.id})`);
    setEmpSearchResults([]);
    setFormData((prev) => ({ ...prev, employeeId: emp.id }));
  };

  const resetAddModal = () => {
    setFormData({ employeeId: '', amount: '', bonusType: 'other', description: '', bonusDate: todayGregorianIso() });
    setEmpSearchQuery('');
    setEmpSearchResults([]);
    setSelectedEmployee(null);
    setShowAddModal(false);
  };

  useEffect(() => {
    loadBonuses();
  }, [loadBonuses]);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const handleAdd = async () => {
    if (!formData.employeeId || !formData.amount || !formData.bonusDate) {
      alert('Please fill in all required fields');
      return;
    }
    if (!String(formData.description || '').trim()) {
      alert('Bonus reason is required');
      return;
    }
    try {
      await createBonus({
        employeeId: parseInt(formData.employeeId, 10),
        amount: parseFloat(formData.amount),
        bonusType: formData.bonusType,
        description: formData.description.trim(),
        bonusDate: formData.bonusDate,
      });
      setShowAddModal(false);
      await refreshAll();
      alert('Bonus submitted for HR approval');
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to submit bonus');
    }
  };

  const handleEdit = async () => {
    if (!editingBonus || !editingBonus.amount || !editingBonus.bonusDate) {
      alert('Please fill in all required fields');
      return;
    }
    if (!String(editingBonus.description || '').trim()) {
      alert('Bonus reason is required');
      return;
    }
    const payload = {
      amount: parseFloat(editingBonus.amount),
      bonusType: editingBonus.bonusType,
      description: editingBonus.description.trim(),
      bonusDate: editingBonus.bonusDate,
    };
    const isResubmit = bonusStatus(editingBonus) === 'REJECTED';
    try {
      if (isResubmit) {
        await resubmitBonus(editingBonus.id, payload);
        alert('Bonus corrected and resubmitted for HR approval');
      } else {
        await updateBonus(editingBonus.id, payload);
        alert('Pending bonus request updated');
      }
      setEditingBonus(null);
      await refreshAll();
    } catch (e) {
      console.error(e);
      alert(e.message || (isResubmit ? 'Failed to resubmit bonus' : 'Failed to update bonus'));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this pending bonus request?')) return;
    try {
      await deleteBonus(id);
      await refreshAll();
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to delete bonus');
    }
  };

  const handleApprove = async (id) => {
    if (!window.confirm('Approve this bonus? It will be included in payroll.')) return;
    try {
      await approveBonus(id);
      await refreshAll();
      alert('Bonus approved');
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to approve bonus');
    }
  };

  const handleReject = async () => {
    if (!rejectingBonus) return;
    const reason = rejectionReason.trim();
    if (!reason) {
      alert('Rejection reason is required');
      return;
    }
    try {
      await rejectBonus(rejectingBonus.id, reason);
      setRejectingBonus(null);
      setRejectionReason('');
      await refreshAll();
      alert('Bonus rejected');
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to reject bonus');
    }
  };

  const filteredBonuses = bonuses.filter((bonus) => {
    const matchesSearch =
      bonus.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      bonus.description?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const displayBonuses = useMemo(() => {
    return [...filteredBonuses].sort((a, b) => {
      const orderA = BONUS_STATUS_SORT[bonusStatus(a)] ?? 9;
      const orderB = BONUS_STATUS_SORT[bonusStatus(b)] ?? 9;
      if (orderA !== orderB) return orderA - orderB;
      return bonusDateIso(b).localeCompare(bonusDateIso(a));
    });
  }, [filteredBonuses]);

  const openEditBonus = (bonus) => {
    setEditingBonus({
      ...bonus,
      bonusDate: bonusDateIso(bonus) || todayGregorianIso(),
    });
  };

  const approvedTotal = filteredBonuses
    .filter((b) => bonusStatus(b) === 'APPROVED')
    .reduce((sum, b) => sum + Number(b.amount || 0), 0);

  const pendingCount = isHrApprover
    ? pendingBonuses.length
    : filteredBonuses.filter((b) => bonusStatus(b) === 'PENDING').length;

  const rejectedCount =
    actor === 'PAYROLL_OFFICER'
      ? bonuses.filter((b) => bonusStatus(b) === 'REJECTED').length
      : 0;

  const getBonusTypeClass = (type) => `bonuses-type-badge ${type?.toLowerCase() || 'other'}`;

  const colSpan =
    isHrApprover ? 8 : actor === 'PAYROLL_OFFICER' ? 8 : 7;

  return (
    <div className="bonuses-container">
      <div className="bonuses-header">
        <div className="header-left">
          <h2>Employee Bonuses</h2>
          
        </div>
        {actor === 'PAYROLL_OFFICER' && (
          <button className="bonuses-add-btn" type="button" onClick={() => setShowAddModal(true)}>
            <FaPlus /> Request Bonus
          </button>
        )}
      </div>

     

      {actor === 'PAYROLL_OFFICER' && rejectedCount > 0 && (
        <div className="bonuses-rejected-banner" role="status">
          <FaBan aria-hidden />
          <span>
            <strong>{rejectedCount}</strong> rejected request{rejectedCount === 1 ? '' : 's'} need correction.
            Open <strong>Edit &amp; resubmit</strong> on each row to fix details and return it to HR.
          </span>
        </div>
      )}

      {isHrApprover && pendingBonuses.length > 0 && (
        <section className="bonuses-pending-section" aria-labelledby="pending-bonuses-heading">
          <div className="bonuses-pending-section-header">
            <h3 id="pending-bonuses-heading">
              <FaClock aria-hidden /> Pending approval
            </h3>
            <span className="bonuses-pending-count">{pendingBonuses.length}</span>
          </div>
          <ul className="bonuses-pending-list">
            {pendingBonuses.map((bonus) => (
              <li key={`pending-${bonus.id}`} className="bonuses-pending-card">
                <div className="bonuses-pending-card-top">
                  <div className="bonuses-pending-card-identity">
                    <div className="bonuses-pending-avatar" aria-hidden></div>
                    <div>
                      <p className="bonuses-pending-employee">
                        {bonus.employeeName}
                        {Number(bonus.employeeId) === Number(bonus.addedBy) && (
                          <span className="bonuses-self-tag">Self-request</span>
                        )}
                      </p>
                      <p className="bonuses-pending-meta">
                        Requested by <strong>{bonus.addedByUsername || '—'}</strong>
                        <span className="bonuses-pending-meta-sep">·</span>
                        {formatBonusDateEthiopian(bonus)}
                      </p>
                    </div>
                  </div>
                  <div className="bonuses-pending-amount-block">
                    <span className="bonuses-pending-amount-label">Amount</span>
                    <span className="bonuses-pending-amount">{formatEtb(bonus.amount, 2)}</span>
                  </div>
                </div>
                <p className="bonuses-pending-reason">
                  <span className="bonuses-pending-reason-label">Reason</span>
                  {bonus.description || '—'}
                </p>
                <div className="bonuses-pending-card-actions">
                  <button
                    type="button"
                    className="bonuses-pending-btn bonuses-pending-btn--approve"
                    onClick={() => handleApprove(bonus.id)}
                  >
                    <FaCheck aria-hidden /> Approve
                  </button>
                  <button
                    type="button"
                    className="bonuses-pending-btn bonuses-pending-btn--reject"
                    onClick={() => {
                      setRejectingBonus(bonus);
                      setRejectionReason('');
                    }}
                  >
                    <FaBan aria-hidden /> Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}



      {actor === 'PAYROLL_OFFICER' && (
      <div className="bonuses-filters-section">
        <div className="bonuses-search-box">
          <FaSearch className="search-icon" />
          <input
            type="text"
            placeholder="Search employees or descriptions..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bonuses-search-input"
          />
        </div>
        <div className="bonuses-filter-controls">
          <div className="bonuses-filter-group">
            <FaFilter className="filter-icon" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="bonuses-filter-select"
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        </div>
      </div>
      )}

      {actor === 'PAYROLL_OFFICER' && (
      <div className="bonuses-table-container">
        <table className="bonuses-table">
          <thead>
            <tr>
              <th className="bonuses-th-employee"> Employee</th>
              <th className="bonuses-th-status"> Status</th>
              <th className="bonuses-th-amount"> Amount</th>
              <th className="bonuses-th-type"> Type</th>
              <th className="bonuses-th-date"> Date</th>
              <th className="bonuses-th-reason"> Reason</th>
              <th className="bonuses-th-requested"> Requested by</th>
              {actor === 'PAYROLL_OFFICER' && <th className="bonuses-th-actions"> Actions</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={colSpan} className="bonuses-loading">
                  Loading bonuses...
                </td>
              </tr>
            ) : filteredBonuses.length === 0 ? (
              <tr>
                <td colSpan={colSpan} className="bonuses-no-results">
                  <div className="bonuses-no-results-content">
                    <div className="bonuses-no-results-icon"></div>
                    <h3>No bonuses found</h3>
                  </div>
                </td>
              </tr>
            ) : (
              displayBonuses.map((bonus) => (
                <tr key={bonus.id}>
                  <td className="bonuses-td-employee">
                    <div className="bonuses-employee-info">
                      <div className="bonuses-employee-avatar"></div>
                      <div className="bonuses-employee-details">
                        <div className="bonuses-employee-name">
                          {bonus.employeeName}
                          {isSelfRequest(bonus) && (
                            <span className="bonuses-self-tag"> (you)</span>
                          )}
                        </div>
                        <div className="bonuses-employee-id">ID: {bonus.employeeId}</div>
                      </div>
                    </div>
                  </td>
                  <td className="bonuses-td-status">
                    <BonusStatusBadge bonus={bonus} />
                  </td>
                  <td className="bonuses-td-amount">
                    <span className="bonuses-amount">{formatEtb(bonus.amount, 2)}</span>
                  </td>
                  <td className="bonuses-td-type">
                    <span className={getBonusTypeClass(bonus.bonusType)}>
                      {bonus.bonusType}
                    </span>
                  </td>
                  <td className="bonuses-td-date">
                    <time className="bonuses-date" dateTime={bonusDateIso(bonus)}>
                      {formatBonusDateEthiopian(bonus)}
                    </time>
                  </td>
                  <td className="bonuses-td-reason">
                    <span className="bonuses-description">{bonus.description || '—'}</span>
                    {bonusStatus(bonus) === 'REJECTED' && bonus.rejectionReason && (
                      <div className="bonuses-rejection-inline" title={bonus.rejectionReason}>
                        <strong>HR rejection:</strong> {bonus.rejectionReason}
                      </div>
                    )}
                  </td>
                  <td className="bonuses-td-requested">{bonus.addedByUsername || '—'}</td>
                  {actor === 'PAYROLL_OFFICER' && (
                    <td className="bonuses-td-actions">
                      <div className="bonuses-actions-cell">
                        {canManageBonus(bonus) ? (
                          <>
                            <button
                              type="button"
                              className="bonuses-action-btn bonuses-edit-btn"
                              title="Edit"
                              onClick={() => openEditBonus(bonus)}
                            >
                              <FaEdit />
                            </button>
                            <button
                              type="button"
                              className="bonuses-action-btn bonuses-delete-btn"
                              title="Delete"
                              onClick={() => handleDelete(bonus.id)}
                            >
                              <FaTrash />
                            </button>
                          </>
                        ) : canFixRejectedBonus(bonus) ? (
                          <button
                            type="button"
                            className="bonuses-action-btn bonuses-resubmit-btn"
                            title="Edit and resubmit for HR approval"
                            onClick={() => openEditBonus(bonus)}
                          >
                            <FaPaperPlane aria-hidden />
                            <span>Resubmit</span>
                          </button>
                        ) : (
                          <span className="bonuses-locked-label">—</span>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      )}

      {actor === 'PAYROLL_OFFICER' && showAddModal && (
        <div className="bonuses-modal-overlay" onClick={resetAddModal}>
          <div className="bonuses-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="bonuses-modal-header">
              <h3>Request Bonus</h3>
              <button type="button" className="bonuses-modal-close" onClick={resetAddModal}>
                <FaTimes />
              </button>
            </div>
            <div className="bonuses-modal-body">
  

              {/* Employee search — active accounts only */}
              <div className="bonuses-form-group" style={{ position: 'relative' }}>
                <label> Employee <span style={{ fontWeight: 400, fontSize: '0.82em', color: '#888' }}></span></label>
                <div className="bonuses-emp-search-wrap">
                  <FaSearch className="bonuses-emp-search-icon" aria-hidden />
                  <input
                    type="text"
                    className="bonuses-form-input bonuses-emp-search-input"
                    placeholder="Type ID or name…"
                    value={empSearchQuery}
                    onChange={(e) => handleEmpSearchChange(e.target.value)}
                    autoComplete="off"
                  />
                  {empSearchLoading && <span className="bonuses-emp-search-spinner"></span>}
                  {selectedEmployee && (
                    <button
                      type="button"
                      className="bonuses-emp-clear-btn"
                      title="Clear selection"
                      onClick={() => {
                        setSelectedEmployee(null);
                        setEmpSearchQuery('');
                        setEmpSearchResults([]);
                        setFormData((prev) => ({ ...prev, employeeId: '' }));
                      }}
                    >
                      <FaTimes />
                    </button>
                  )}
                </div>
                {empSearchResults.length > 0 && (
                  <ul className="bonuses-emp-dropdown">
                    {empSearchResults.map((emp) => (
                      <li
                        key={emp.id}
                        className="bonuses-emp-dropdown-item"
                        onMouseDown={() => handleSelectEmployee(emp)}
                      >
                        <span className="bonuses-emp-dropdown-id" style={{ fontWeight: 'bold', color: '#000' }}>ID: {emp.id}</span>
                        <span className="bonuses-emp-dropdown-name">{emp.name}</span>
                        {emp.position && <span className="bonuses-emp-dropdown-pos">{emp.position}</span>}
                        {emp.id === currentUserId && <span className="bonuses-self-tag">you</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {empSearchQuery.trim().length >= 1 && !empSearchLoading && empSearchResults.length === 0 && !selectedEmployee && (
                  <p className="bonuses-emp-no-results">No active employees found</p>
                )}
              </div>

              <div className="bonuses-form-row">
                <div className="bonuses-form-group">
                  <label> Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="bonuses-form-input"
                    placeholder="0.00"
                  />
                </div>
                <div className="bonuses-form-group">
                  <label> Type</label>
                  <select
                    value={formData.bonusType}
                    onChange={(e) => setFormData({ ...formData, bonusType: e.target.value })}
                    className="bonuses-form-input"
                  >
                    <option value="performance">Performance</option>
                    <option value="annual">Annual</option>
                    <option value="project">Project</option>
                    <option value="holiday">Holiday</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="bonuses-form-group">
                <label> Bonus date *</label>
                <EthiopianDateInput
                  value={formData.bonusDate}
                  onChange={(iso) => setFormData({ ...formData, bonusDate: iso })}
                  className="bonuses-form-input"
                />
              </div>
              <div className="bonuses-form-group">
                <label> Reason *</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="bonuses-form-textarea"
                  rows="3"
                  placeholder="Why is this bonus being requested?"
                  required
                />
              </div>
            </div>
            <div className="bonuses-modal-footer">
              <button type="button" className="bonuses-btn-cancel" onClick={resetAddModal}>
                Cancel
              </button>
              <button type="button" className="bonuses-btn-save" onClick={handleAdd}>
                <FaPlus /> Submit for approval
              </button>
            </div>
          </div>
        </div>
      )}

      {actor === 'PAYROLL_OFFICER' && editingBonus && (
        <div className="bonuses-modal-overlay" onClick={() => setEditingBonus(null)}>
          <div className="bonuses-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="bonuses-modal-header">
              <h3>
                {bonusStatus(editingBonus) === 'REJECTED'
                  ? '✏️ Fix & resubmit rejected request'
                  : '✏️ Edit pending request'}
              </h3>
              <button type="button" className="bonuses-modal-close" onClick={() => setEditingBonus(null)}>
                <FaTimes />
              </button>
            </div>
            <div className="bonuses-modal-body">
              {bonusStatus(editingBonus) === 'REJECTED' && editingBonus.rejectionReason && (
                <div className="bonuses-rejected-modal-reason" role="note">
                  <strong>HR rejection reason:</strong> {editingBonus.rejectionReason}
                </div>
              )}
              {bonusStatus(editingBonus) === 'REJECTED' && (
                <p className="bonuses-modal-hint">
                  Update the details below, then resubmit. HR will review it again as a new pending request.
                </p>
              )}
              <div className="bonuses-form-row">
                <div className="bonuses-form-group">
                  <label>💰 Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={editingBonus.amount}
                    onChange={(e) => setEditingBonus({ ...editingBonus, amount: e.target.value })}
                    className="bonuses-form-input"
                  />
                </div>
                <div className="bonuses-form-group">
                  <label>📄 Type</label>
                  <select
                    value={editingBonus.bonusType}
                    onChange={(e) => setEditingBonus({ ...editingBonus, bonusType: e.target.value })}
                    className="bonuses-form-input"
                  >
                    <option value="performance">Performance</option>
                    <option value="annual">Annual</option>
                    <option value="project">Project</option>
                    <option value="holiday">Holiday</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="bonuses-form-group">
                <label>📅 Bonus date *</label>
                <EthiopianDateInput
                  value={editingBonus.bonusDate}
                  onChange={(iso) => setEditingBonus({ ...editingBonus, bonusDate: iso })}
                  className="bonuses-form-input"
                />
              </div>
              <div className="bonuses-form-group">
                <label>📝 Reason *</label>
                <textarea
                  value={editingBonus.description || ''}
                  onChange={(e) => setEditingBonus({ ...editingBonus, description: e.target.value })}
                  className="bonuses-form-textarea"
                  rows="3"
                />
              </div>
            </div>
            <div className="bonuses-modal-footer">
              <button type="button" className="bonuses-btn-cancel" onClick={() => setEditingBonus(null)}>
                Cancel
              </button>
              <button type="button" className="bonuses-btn-save" onClick={handleEdit}>
                {bonusStatus(editingBonus) === 'REJECTED' ? (
                  <>
                    <FaPaperPlane /> Resubmit for approval
                  </>
                ) : (
                  <>
                    <FaSave /> Update request
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {isHrApprover && rejectingBonus && (
        <div className="bonuses-modal-overlay" onClick={() => setRejectingBonus(null)}>
          <div className="bonuses-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="bonuses-modal-header">
              <h3>Reject bonus request</h3>
              <button type="button" className="bonuses-modal-close" onClick={() => setRejectingBonus(null)}>
                <FaTimes />
              </button>
            </div>
            <div className="bonuses-modal-body">
              <p>
                Rejecting {formatEtb(rejectingBonus.amount, 2)} for {rejectingBonus.employeeName}.
              </p>
              <div className="bonuses-form-group">
                <label>Rejection reason *</label>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="bonuses-form-textarea"
                  rows="3"
                  placeholder="Explain why this bonus was rejected"
                />
              </div>
            </div>
            <div className="bonuses-modal-footer">
              <button type="button" className="bonuses-btn-cancel" onClick={() => setRejectingBonus(null)}>
                Cancel
              </button>
              <button type="button" className="bonuses-btn-save bonuses-reject-btn" onClick={handleReject}>
                <FaBan /> Reject bonus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Bonuses;
