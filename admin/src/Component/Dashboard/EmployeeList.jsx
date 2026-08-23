import React, { useState, useEffect } from 'react';
import { FaEdit, FaEye, FaSearch, FaSort, FaUserSlash, FaUserCheck, FaUserTimes } from 'react-icons/fa';
import { getEmployees, deactivateEmployee, reactivateEmployee, terminateEmployee } from '../../api/client';
import { resolveAvatarSrcOrPlaceholder, handleAvatarImgError } from '../../utils/avatarUrl';
import { formatEthDate } from '../../utils/dateUtils';
import './EmployeeList.css';

const EmployeeList = ({ onEditEmployee, onViewEmployee, onViewChange, actor = 'ADMIN' }) => {
  const [employees, setEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');
  const [actionLoading, setActionLoading] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');

  const loadEmployees = () => {
    setLoading(true);
    setFetchError('');
    getEmployees()
      .then(setEmployees)
      .catch((err) => {
        console.error(err);
        setFetchError(err.message || 'Failed to load employees. Is the server running?');
        setEmployees([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadEmployees();
  }, []);

  const handleDeactivate = async (emp) => {
    if (!window.confirm(`Deactivate ${emp.name}? They will lose access but all data is preserved.`)) return;
    setActionLoading(emp.id);
    try {
      await deactivateEmployee(emp.id);
      setEmployees(prev => prev.map(e => e.id === emp.id ? { ...e, status: 'inactive', is_active: false } : e));
    } catch (e) {
      alert(e.message || 'Failed to deactivate');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReactivate = async (emp) => {
    if (!window.confirm(`Reactivate ${emp.name}?`)) return;
    setActionLoading(emp.id);
    try {
      await reactivateEmployee(emp.id);
      setEmployees(prev => prev.map(e => e.id === emp.id ? { ...e, status: 'active', is_active: true } : e));
    } catch (e) {
      alert(e.message || 'Failed to reactivate');
    } finally {
      setActionLoading(null);
    }
  };

  const handleTerminate = async (emp) => {
    if (!window.confirm(`Terminate ${emp.name}? This is permanent — they will be removed from all lists. All history is preserved.`)) return;
    setActionLoading(emp.id);
    try {
      await terminateEmployee(emp.id);
      setEmployees(prev => prev.filter(e => e.id !== emp.id));
    } catch (e) {
      alert(e.message || 'Failed to terminate');
    } finally {
      setActionLoading(null);
    }
  };

  const filteredEmployees = employees
    .filter(emp => {
      const name = (emp.name || '').toLowerCase();
      const email = (emp.email || '').toLowerCase();
      const username = (emp.username || '').toLowerCase();
      const position = (emp.position || '').toLowerCase();
      const q = searchTerm.toLowerCase();
      return name.includes(q) || email.includes(q) || username.includes(q) || position.includes(q);
    })
    .sort((a, b) => {
      let av = a[sortBy] || '', bv = b[sortBy] || '';
      if (sortBy === 'salary') { av = Number(av) || 0; bv = Number(bv) || 0; }
      return sortOrder === 'asc' ? (av > bv ? 1 : -1) : (av < bv ? 1 : -1);
    });

  const handleSort = (field) => {
    if (sortBy === field) setSortOrder(o => o === 'asc' ? 'desc' : 'asc');
    else { setSortBy(field); setSortOrder('asc'); }
  };

  const getWorkflowLabel = (emp) => {
    const ws = emp.workflow_status, pc = emp.profile_completed;
    if (ws === 'PENDING' && !pc) return { label: 'Awaiting Profile', color: '#d97706', bg: '#fffbeb' };
    if (ws === 'PENDING' && pc)  return { label: 'Awaiting Credentials', color: '#7c3aed', bg: '#f5f3ff' };
    if (ws === 'REJECTED')       return { label: 'Rejected', color: '#dc2626', bg: '#fef2f2' };
    return null;
  };

  const role = String(actor || '').toUpperCase();
  const canEditEmployees = role === 'HR_MANAGER';

  return (
    <div className="employee-list-container">
      <div className="list-header">
        <div className="header-left">
          <h2>👥 Employee Directory</h2>
          <p>
            {role === 'ADMIN'
              ? 'View employee records (read-only). HR manages profile updates.'
              : role === 'PAYROLL_OFFICER'
                ? 'View employee information for payroll processing'
                : 'Manage and view all employees'}
          </p>
        </div>
        <div className="header-stats">
          <div className="stat-card"><span className="stat-number">{employees.length}</span><span className="stat-label">Total</span></div>
          <div className="stat-card"><span className="stat-number">{filteredEmployees.length}</span><span className="stat-label">Filtered</span></div>
        </div>
      </div>

      <div className="filters-section">
        <div className="search-box">
          <FaSearch className="search-icon" />
          <input type="text" placeholder="Search by name or email…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="search-input" />
        </div>
        <div className="filter-controls">
          <div className="sort-controls">
            <FaSort className="sort-icon" />
            <select value={`${sortBy}-${sortOrder}`} onChange={e => { const [f,o] = e.target.value.split('-'); setSortBy(f); setSortOrder(o); }} className="sort-select">
              <option value="name-asc">Name (A-Z)</option>
              <option value="name-desc">Name (Z-A)</option>
              <option value="salary-asc">Salary (Low-High)</option>
              <option value="salary-desc">Salary (High-Low)</option>
            </select>
          </div>
        </div>
      </div>

      {fetchError && (
        <div className="employee-list-error" role="alert">
          <p>{fetchError}</p>
          <button type="button" onClick={loadEmployees}>Retry</button>
        </div>
      )}

      <div className="table-container">
        {loading ? (
          <p className="list-loading">Loading employees…</p>
        ) : (
        <table className="employee-table">
          <thead>
            <tr>
              <th onClick={() => handleSort('name')} className="sortable-header"><div className="header-content"> Employee <FaSort className="sort-indicator" /></div></th>
              <th onClick={() => handleSort('salary')} className="sortable-header"><div className="header-content"> Salary <FaSort className="sort-indicator" /></div></th>
              <th> Hire Date</th>
              <th> Status</th>
              <th> Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredEmployees.length === 0 ? (
              <tr><td colSpan="5" className="no-results"><div className="no-results-content"><div className="no-results-icon">🔍</div><h3>No employees found</h3></div></td></tr>
            ) : filteredEmployees.map(emp => {
              const wf = getWorkflowLabel(emp);
              const isInactive = emp.status === 'inactive' || emp.is_active === false;
              return (
                <tr key={emp.id} className={`employee-row ${isInactive ? 'row-inactive' : ''}`}>
                  <td className="employee-info">
                    <div className="employee-avatar">
                      <img
                        src={resolveAvatarSrcOrPlaceholder(emp)}
                        alt={emp.name || emp.username}
                        onError={handleAvatarImgError}
                      />
                    </div>
                    <div className="employee-details">
                      <div className="employee-name">{emp.name || <em style={{color:'#94a3b8'}}>@{emp.username}</em>}</div>
                      {emp.position && <div className="employee-position">{emp.position}</div>}
                      <div className="employee-email">{emp.email || emp.username}</div>
                      {wf && (
                        <span className="workflow-badge" style={{ background: wf.bg, color: wf.color, border: `1px solid ${wf.color}44` }}>
                          {wf.label}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="salary-cell">{emp.salary ? `${Number(emp.salary).toLocaleString()} ETB` : '—'}</td>
                  <td className="date-cell">{emp.hireDate ? formatEthDate(emp.hireDate) : '—'}</td>
                  <td>
                    <span className="status-badge" style={{ background: isInactive ? '#fee2e2' : '#dcfce7', color: isInactive ? '#dc2626' : '#16a34a' }}>
                      {isInactive ? 'Inactive' : 'Active'}
                    </span>
                  </td>
                  <td className="actions-cell">
                    <div className="action-buttons">
                      <button onClick={() => onViewEmployee(emp)} className="action-btn view-btn" title="View Details"><FaEye /></button>
                      {canEditEmployees && (
                        <button onClick={() => onEditEmployee(emp)} className="action-btn edit-btn" title="Edit Employee"><FaEdit /></button>
                      )}
                      {canEditEmployees && (
                        isInactive
                          ? <>
                              <button onClick={() => handleReactivate(emp)} className="action-btn reactivate-btn" title="Reactivate" disabled={actionLoading === emp.id}><FaUserCheck /></button>
                              <button onClick={() => handleTerminate(emp)} className="action-btn terminate-btn" title="Terminate (permanent)" disabled={actionLoading === emp.id}><FaUserTimes /></button>
                            </>
                          : <button onClick={() => handleDeactivate(emp)} className="action-btn deactivate-btn" title="Deactivate" disabled={actionLoading === emp.id}><FaUserSlash /></button>
                      )}
                      {role === 'ADMIN'
                        && emp.workflow_status === 'PENDING'
                        && emp.profile_completed
                        && String(emp.username || '').startsWith('__pending_')
                        && onViewChange && (
                        <button type="button" className="action-btn action-btn--text view-btn" onClick={() => onViewChange('assign-credentials')} title="Assign credentials">Assign</button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        )}
      </div>

      <div className="results-summary">
        <p>Showing <strong>{filteredEmployees.length}</strong> of <strong>{employees.length}</strong> employees</p>
      </div>
    </div>
  );
};

export default EmployeeList;
