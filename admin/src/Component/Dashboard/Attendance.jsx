import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { FaClock, FaCheckCircle, FaTimesCircle, FaCalendarAlt, FaFilter, FaSearch, FaEdit, FaTrash, FaPlus, FaSave, FaTimes, FaThumbsUp, FaPaperPlane, FaLock, FaUser } from 'react-icons/fa';
import './Attendance.css';
import {
  getAttendance,
  createAttendance,
  updateAttendance,
  deleteAttendance,
  approveAttendanceMonth,
  submitAttendanceMonth,
  getAttendanceWorkflow,
  getEmployees,
  getSelfProfile,
  searchActiveEmployees,
} from '../../api/client';
import { isAttendanceBasedPolicy, getSalaryPolicyFromSession } from '../../utils/salaryPolicy';
import { resolveAvatarSrcOrPlaceholder, handleAvatarImgError } from '../../utils/avatarUrl';
import { todayGregorianIso, formatEthDate, getInitialEthiopianPayrollPeriod } from '../../utils/dateUtils';
import LiveClock from '../../components/LiveClock';
import EthiopianDateInput from '../../components/DateInput';
import GcMonthPicker from '../../components/GcMonthPicker';

const Attendance = ({ actor = 'ADMIN' }) => {
  const [employees, setEmployees] = useState([]);
  const [attendanceData, setAttendanceData] = useState([]);
  const [selectedDate, setSelectedDate] = useState(todayGregorianIso());
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [editingAttendance, setEditingAttendance] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newAttendance, setNewAttendance] = useState({
    employeeId: '',
    date: todayGregorianIso(),
    clockIn: '',
    clockOut: '',
    status: 'Present',
    notes: ''
  });

  const [empSearchQuery, setEmpSearchQuery] = useState('');
  const [empSearchResults, setEmpSearchResults] = useState([]);
  const [empSearchLoading, setEmpSearchLoading] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const empSearchTimer = useRef(null);

  const handleEmpSearchChange = (value) => {
    setEmpSearchQuery(value);
    setSelectedEmployee(null);
    setNewAttendance((prev) => ({ ...prev, employeeId: '' }));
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
    setNewAttendance((prev) => ({ ...prev, employeeId: emp.id }));
  };

  const init = getInitialEthiopianPayrollPeriod();
  const [approvalMonth, setApprovalMonth] = useState(init);
  const [showApprovalSection, setShowApprovalSection] = useState(false);
  const [selectedApprovalEmployees, setSelectedApprovalEmployees] = useState([]);
  // Per-employee workflow state: { [empId]: 'idle'|'submitting'|'approving'|'done' }
  const [empWorkflowStatus, setEmpWorkflowStatus] = useState({});
  const [approvalSearch, setApprovalSearch] = useState('');
  const [checkedEmps, setCheckedEmps] = useState(new Set());
  const [monthWorkflow, setMonthWorkflow] = useState({});
  const [workflowLoading, setWorkflowLoading] = useState(false);
  const [reviewEditRow, setReviewEditRow] = useState(null);

  const isReadOnly = actor === 'PAYROLL_OFFICER' || actor === 'ADMIN';
  const canApprove = actor === 'HR_MANAGER';
  const [hrCanManageAttendance, setHrCanManageAttendance] = useState(actor !== 'HR_MANAGER');

  useEffect(() => {
    if (actor !== 'HR_MANAGER') {
      setHrCanManageAttendance(true);
      return;
    }
    const sessionPolicy = getSalaryPolicyFromSession();
    if (sessionPolicy) {
      setHrCanManageAttendance(!isAttendanceBasedPolicy(sessionPolicy));
    }
    getSelfProfile()
      .then((p) => setHrCanManageAttendance(!isAttendanceBasedPolicy(p?.salary_policy)))
      .catch(() => setHrCanManageAttendance(false));
  }, [actor]);

  const canMutateAttendance = !isReadOnly && hrCanManageAttendance;

  const attendanceEligibleEmployees = useMemo(
    () => employees.filter((emp) => isAttendanceBasedPolicy(emp.salary_policy)),
    [employees]
  );

  // Load attendance data from API
  useEffect(() => {
    (async () => {
      try {
        const list = await getAttendance(selectedDate);
        setAttendanceData(list);
      } catch (e) {
        console.error(e);
        setAttendanceData([]);
      }
    })();
  }, [selectedDate]);

  // Load employees for dropdowns
  useEffect(() => {
    getEmployees().then(setEmployees).catch(console.error);
  }, []);

  const loadMonthWorkflow = useCallback(async () => {
    if (!canApprove) return;
    const { year, month } = approvalMonth;
    setWorkflowLoading(true);
    try {
      const data = await getAttendanceWorkflow(month, year);
      const map = {};
      (data?.employees || []).forEach((row) => {
        map[row.employeeId] = row;
      });
      setMonthWorkflow(map);
    } catch (e) {
      console.error(e);
      setMonthWorkflow({});
    } finally {
      setWorkflowLoading(false);
    }
  }, [approvalMonth, canApprove]);

  useEffect(() => {
    if (showApprovalSection && canApprove) {
      loadMonthWorkflow();
    }
  }, [showApprovalSection, canApprove, loadMonthWorkflow]);

  const getEmpApprovalStatus = (empId) => {
    const busy = empWorkflowStatus[empId];
    if (busy === 'submitting' || busy === 'approving') return busy;
    return monthWorkflow[empId]?.approvalStatus || 'draft';
  };

  const statusLabel = (status) => {
    switch (status) {
      case 'submitting': return 'Submitting…';
      case 'approving': return 'Approving…';
      case 'pending': return 'Submitted';
      case 'approved': return 'Approved';
      case 'error': return 'Error';
      default: return 'Draft';
    }
  };

  const saveReviewEdit = async () => {
    if (!reviewEditRow?.id) return;
    try {
      await updateAttendance(reviewEditRow.id, {
        date: reviewEditRow.date,
        clockIn: reviewEditRow.clockIn || null,
        clockOut: reviewEditRow.clockOut || null,
        status: reviewEditRow.status,
        notes: reviewEditRow.notes,
      });
      setReviewEditRow(null);
      await loadMonthWorkflow();
    } catch (e) {
      alert(e.message || 'Failed to save');
    }
  };

  // Submit one or more employees
  const filterAttendanceOnlyIds = useCallback(
    (empIds) => {
      const ids = Array.isArray(empIds) ? empIds : [empIds];
      return ids.filter((id) => {
        const emp = employees.find((e) => e.id === id);
        return emp && isAttendanceBasedPolicy(emp.salary_policy);
      });
    },
    [employees]
  );

  const handleSubmit = useCallback(async (empIds) => {
    const ids = filterAttendanceOnlyIds(empIds);
    if (!ids.length) {
      alert('Only attendance-based employees can be submitted. Fixed-salary staff do not need attendance submission.');
      return;
    }
    ids.forEach(id => setEmpWorkflowStatus(p => ({ ...p, [id]: 'submitting' })));
    try {
      const { year, month } = approvalMonth;
      await submitAttendanceMonth(month, year, ids);
      ids.forEach(id => setEmpWorkflowStatus(p => ({ ...p, [id]: 'idle' })));
      await loadMonthWorkflow();
    } catch (e) {
      ids.forEach(id => setEmpWorkflowStatus(p => ({ ...p, [id]: 'error' })));
      alert(e.message || 'Failed to submit');
    }
  }, [approvalMonth, loadMonthWorkflow, filterAttendanceOnlyIds]);

  const handleApprove = useCallback(async (empIds) => {
    const ids = Array.isArray(empIds) ? empIds : [empIds];
    const toApprove = ids.filter((id) => {
      const emp = employees.find((e) => e.id === id);
      if (!emp || getEmpApprovalStatus(id) === 'approved') return false;
      if (!isAttendanceBasedPolicy(emp.salary_policy)) return true;
      return getEmpApprovalStatus(id) === 'pending';
    });
    if (!toApprove.length) {
      alert(
        'Nothing to approve. Attendance-based staff must be submitted first. Fixed-salary staff can be approved directly.'
      );
      return;
    }
    toApprove.forEach(id => setEmpWorkflowStatus(p => ({ ...p, [id]: 'approving' })));
    try {
      const { year, month } = approvalMonth;
      await approveAttendanceMonth(month, year, toApprove);
      toApprove.forEach(id => setEmpWorkflowStatus(p => ({ ...p, [id]: 'idle' })));
      await loadMonthWorkflow();
    } catch (e) {
      toApprove.forEach(id => setEmpWorkflowStatus(p => ({ ...p, [id]: 'error' })));
      alert(e.message || 'Failed to approve');
    }
  }, [approvalMonth, loadMonthWorkflow, employees, empWorkflowStatus, monthWorkflow]);

  const toggleCheck = (id) => {
    setCheckedEmps(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = (filtered) => {
    const allIds = filtered.map(e => e.id);
    const allChecked = allIds.every(id => checkedEmps.has(id));
    setCheckedEmps(allChecked ? new Set() : new Set(allIds));
  };

  // Removed mock time generator; data now comes from API

  const handleClockIn = (employeeId) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const timeString = hh + ':' + mm;
    setAttendanceData(prev => prev.map(att =>
      att.employeeId === employeeId
        ? { ...att, clockIn: timeString, status: 'Present' }
        : att
    ));
    const found = attendanceData.find(att => att.employeeId === employeeId);
    if (found) {
      updateAttendance(found.id, { clockIn: timeString, status: 'Present' })
        .catch(e => { console.error(e); });
    }
  };

  const handleClockOut = (employeeId) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const timeString = hh + ':' + mm;
    setAttendanceData(prev => prev.map(att =>
      att.employeeId === employeeId
        ? { ...att, clockOut: timeString, totalHours: calculateHours(att.clockIn, timeString) }
        : att
    ));
    const found = attendanceData.find(att => att.employeeId === employeeId);
    if (found) {
      updateAttendance(found.id, { clockOut: timeString })
        .catch(e => { console.error(e); });
    }
  };

  // Admin Control Functions
  const handleEditAttendance = (attendance) => {
    setEditingAttendance({ ...attendance });
  };

  const handleSaveEdit = async () => {
    if (!editingAttendance) return;
    try {
      await updateAttendance(editingAttendance.id, {
        clockIn: editingAttendance.clockIn || null,
        clockOut: editingAttendance.clockOut || null,
        status: editingAttendance.status,
        notes: editingAttendance.notes
      });
      setAttendanceData(prev => prev.map(a =>
        a.id === editingAttendance.id
          ? { ...a, clockIn: editingAttendance.clockIn || null, clockOut: editingAttendance.clockOut || null, status: editingAttendance.status, notes: editingAttendance.notes }
          : a
      ));
      setEditingAttendance(null);
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to save changes');
    }
  };

  const handleCancelEdit = () => {
    setEditingAttendance(null);
  };

  const handleDeleteAttendance = async (attendanceId) => {
    if (!window.confirm('Are you sure you want to delete this attendance record?')) return;
    try {
      await deleteAttendance(attendanceId);
      const list = await getAttendance(selectedDate);
      setAttendanceData(list);
      if (showApprovalSection && canApprove) {
        await loadMonthWorkflow();
      }
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to delete attendance');
    }
  };

  const handleAddAttendance = async () => {
    if (!newAttendance.employeeId || !newAttendance.date) {
      alert('Please select an employee and date before adding attendance.');
      return;
    }
    const selected = employees.find((e) => String(e.id) === String(newAttendance.employeeId));
    if (!selected || !isAttendanceBasedPolicy(selected.salary_policy)) {
      alert('Fixed-salary employees do not require attendance. Select an attendance-based employee.');
      return;
    }
    try {
      await createAttendance({
        employeeId: parseInt(newAttendance.employeeId),
        date: newAttendance.date,
        clockIn: newAttendance.clockIn || null,
        clockOut: newAttendance.clockOut || null,
        status: newAttendance.status,
        notes: newAttendance.notes
      });
      const list = await getAttendance(selectedDate);
      setAttendanceData(list);
      setNewAttendance({
        employeeId: '',
        date: todayGregorianIso(),
        clockIn: '',
        clockOut: '',
        status: 'Present',
        notes: ''
      });
      setEmpSearchQuery('');
      setEmpSearchResults([]);
      setSelectedEmployee(null);
      setShowAddModal(false);
    } catch (e) {
      console.error(e);
      alert(e.message || 'Failed to add attendance');
    }
  };

  const handleBulkAction = (action) => {
    const selectedRecords = filteredAttendance.filter(att => att.selected);
    
    switch (action) {
      case 'markPresent':
        setAttendanceData(prev => prev.map(att => 
          selectedRecords.some(selected => selected.id === att.id)
            ? { ...att, status: 'Present' }
            : att
        ));
        break;
      case 'markAbsent':
        setAttendanceData(prev => prev.map(att => 
          selectedRecords.some(selected => selected.id === att.id)
            ? { ...att, status: 'Absent', clockIn: null, clockOut: null, totalHours: 0 }
            : att
        ));
        break;
      case 'delete':
        if (window.confirm(`Are you sure you want to delete ${selectedRecords.length} attendance records?`)) {
          setAttendanceData(prev => prev.filter(att => 
            !selectedRecords.some(selected => selected.id === att.id)
          ));
        }
        break;
      default:
        break;
    }
  };

  const calculateHours = (clockIn, clockOut) => {
    if (!clockIn || !clockOut) return 0;
    
    const [inHour, inMin] = clockIn.split(':').map(Number);
    const [outHour, outMin] = clockOut.split(':').map(Number);
    
    const totalInMinutes = inHour * 60 + inMin;
    const totalOutMinutes = outHour * 60 + outMin;
    
    return ((totalOutMinutes - totalInMinutes) / 60).toFixed(1);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Present': return '#10b981';
      case 'Absent': return '#ef4444';
      case 'Late': return '#f59e0b';
      case 'Half Day': return '#8b5cf6';
      default: return '#6b7280';
    }
  };

  const getAttendanceStats = () => {
    const total = attendanceData.length;
    const present = attendanceData.filter(att => att.status === 'Present').length;
    const absent = attendanceData.filter(att => att.status === 'Absent').length;
    const late = attendanceData.filter(att => att.late).length;
    const onTime = attendanceData.filter(att => att.status === 'Present' && !att.late).length;

    return { total, present, absent, late, onTime };
  };

  const filteredAttendance = attendanceData.filter(att => {
    const matchesSearch = att.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' || att.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const stats = getAttendanceStats();

  return (
    <div className="attendance-container">
      {/* Header */}
      <div className="attendance-header">
        <div className="header-left">
          <h2>⏰ Attendance Management</h2>
          <p>Track employee attendance and working hours</p>
        </div>
        <LiveClock variant="pill" className="current-time" showDate={false} />
      </div>

      {actor === 'HR_MANAGER' && !hrCanManageAttendance && (
        <div className="attendance-policy-notice" role="status">
          You are on an <strong>attendance-based</strong> salary policy — use <strong>My Self-Service → My Attendance</strong> to clock in/out with face verification. Manual attendance entry is not available for your account.
        </div>
      )}

      {/* Attendance Summary Banner */}
      <div className="attendance-summary-banner">
        <div className="summary-banner-icon">
          <FaCalendarAlt aria-hidden="true" />
        </div>
        <div className="summary-banner-content">
          <h3>Daily Attendance Summary</h3>
          
        </div>
      </div>

      {/* Statistics Cards — Dashboard Overview style */}
      <div className="stats-grid">
        <div className="stat-card present">
          <div className="stat-content">
            <span className="stat-number">{stats.present}</span>
            <span className="stat-label">Present Today</span>
          </div>
        </div>
        <div className="stat-card absent">
          <div className="stat-content">
            <span className="stat-number">{stats.absent}</span>
            <span className="stat-label">Absent Today</span>
          </div>
        </div>
        <div className="stat-card late">
          <div className="stat-content">
            <span className="stat-number">{stats.late}</span>
            <span className="stat-label">Late Arrivals</span>
          </div>
        </div>
        <div className="stat-card ontime">
          <div className="stat-content">
            <span className="stat-number">{stats.onTime}</span>
            <span className="stat-label">On Time</span>
          </div>
        </div>
      </div>

             {/* Admin Controls */}
       {canMutateAttendance && (
         <div className="admin-controls">
           <div className="control-buttons">
             <button 
               className="admin-btn add-btn"
               onClick={() => setShowAddModal(true)}
             >
               <FaPlus />
               Add  Record
             </button>
             <button 
               className="admin-btn bulk-btn"
               onClick={() => handleBulkAction('markPresent')}
             >
               <FaCheckCircle />
               Mark  Present
             </button>
             <button 
               className="admin-btn bulk-btn"
               onClick={() => handleBulkAction('markAbsent')}
             >
               <FaTimesCircle />
               Mark  Absent
             </button>
             <button 
               className="admin-btn delete-btn"
               onClick={() => handleBulkAction('delete')}
             >
               <FaTrash />
               Delete Selected
             </button>
           </div>
         </div>
       )}

      {/* Attendance Workflow Panel (HR Manager only) */}
      {canApprove && (
        <div className="approval-section">
          <button
            type="button"
            className="approval-toggle"
            onClick={() => setShowApprovalSection(!showApprovalSection)}
          >
            <FaThumbsUp className="approval-toggle-icon" />
            {showApprovalSection ? 'Hide' : 'Show'} Attendance
          </button>

          {showApprovalSection && (() => {
            const filteredEmps = employees.filter((e) =>
              e.name.toLowerCase().includes(approvalSearch.toLowerCase())
            );
            const checkedList = [...checkedEmps];
            const checkedAttendanceOnly = filterAttendanceOnlyIds(checkedList);

            return (
              <div className="approval-panel">
                {/* Month picker + bulk actions */}
                <div className="approval-controls">
                  <label>
                    <span>Month:</span>
                    <GcMonthPicker
                      year={approvalMonth.year}
                      month={approvalMonth.month}
                      onChange={val => {
                        setApprovalMonth(val);
                        setEmpWorkflowStatus({});
                        setCheckedEmps(new Set());
                        setMonthWorkflow({});
                      }}
                    />
                  </label>
                  <div className="approval-bulk-btns">
                    <button
                      className="apw-btn submit"
                      disabled={checkedAttendanceOnly.length === 0}
                      onClick={() => handleSubmit(checkedAttendanceOnly)}
                      title="Submit checked attendance-based employees only"
                    >
                      <FaPaperPlane /> Submit ({checkedAttendanceOnly.length})
                    </button>
                    <button
                      className="apw-btn approve"
                      disabled={checkedList.length === 0}
                      onClick={() => handleApprove(checkedList)}
                      title="Approve checked employees"
                    >
                      <FaLock /> Approve checked ({checkedList.length})
                    </button>
                    <button
                      className="apw-btn all-submit"
                      onClick={() => handleSubmit(attendanceEligibleEmployees.map((e) => e.id))}
                      title="Submit all attendance-based employees"
                    >
                      <FaPaperPlane /> Submit All
                    </button>
                  </div>
                </div>
                {workflowLoading && (
                  <p className="apw-loading-hint">Loading workflow status…</p>
                )}
              

                {/* Search */}
                <div className="apw-search">
                  <FaSearch className="apw-search-icon" />
                  <input
                    type="text"
                    placeholder="Search employee…"
                    value={approvalSearch}
                    onChange={e => setApprovalSearch(e.target.value)}
                    className="apw-search-input"
                  />
                </div>

                {/* Per-employee table */}
                <div className="apw-table-wrap">
                  <table className="apw-table">
                    <thead>
                      <tr>
                        <th>
                          <input
                            type="checkbox"
                            checked={filteredEmps.length > 0 && filteredEmps.every(e => checkedEmps.has(e.id))}
                            onChange={() => toggleAll(filteredEmps)}
                          />
                        </th>
                        <th>Employee</th><th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEmps.map(emp => {
                        const ws = getEmpApprovalStatus(emp.id);
                        const busy = ws === 'submitting' || ws === 'approving';
                        const wf = monthWorkflow[emp.id];
                        const isFixedSalary = !isAttendanceBasedPolicy(emp.salary_policy);
                        return (
                          <tr key={emp.id} className={`apw-row ${ws}${isFixedSalary ? ' apw-row--fixed' : ''}`}>
                            <td>
                              <input
                                type="checkbox"
                                checked={checkedEmps.has(emp.id)}
                                onChange={() => toggleCheck(emp.id)}
                              />
                            </td>
                            <td className="apw-emp-cell">
                              <FaUser className="apw-emp-icon" />
                              <div>
                                <div className="apw-emp-name">{emp.name}</div>
                                <div className="apw-emp-id">ID: {emp.id}</div>
                              </div>
                            </td><td>
                              {isFixedSalary && ws !== 'approved' && ws !== 'pending' ? (
                                <span className="apw-status-badge apw-status-fixed">—</span>
                              ) : (
                                <span className={`apw-status-badge apw-status-${ws}`}>
                                  {statusLabel(ws)}
                                </span>
                              )}
                            </td>
                            <td>
                              <div className="apw-row-actions">
                                {!isFixedSalary && ws !== 'approved' && ws !== 'pending' && (
                                  <button
                                    className="apw-btn submit sm"
                                    disabled={busy}
                                    onClick={() => handleSubmit([emp.id])}
                                    title={`Submit ${emp.name}`}
                                  >
                                    <FaPaperPlane />
                                  </button>
                                )}
                                {(ws === 'pending' || (isFixedSalary && ws !== 'approved')) && (
                                  <button
                                    className="apw-btn approve sm"
                                    disabled={busy}
                                    onClick={() => handleApprove([emp.id])}
                                    title={`Approve ${emp.name}`}
                                  >
                                    <FaLock />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

       {/* Filters and Search */}
       <div className="filters-section">
         <div className="search-box">
           <FaSearch className="search-icon" />
           <input
             type="text"
             placeholder="Search employees..."
             value={searchTerm}
             onChange={(e) => setSearchTerm(e.target.value)}
             className="search-input"
           />
         </div>
         
         <div className="filter-controls">
           <div className="filter-group">
             <FaFilter className="filter-icon" />
             <select
               value={filterStatus}
               onChange={(e) => setFilterStatus(e.target.value)}
               className="filter-select"
             >
               <option value="all"> All Status</option>
               <option value="Present">✅ Present</option>
               <option value="Absent">❌ Absent</option>
               <option value="Late">⏰ Late</option>
             </select>
           </div>
           
           <div className="date-picker">
             <FaCalendarAlt className="calendar-icon" />
             <EthiopianDateInput
               value={selectedDate}
               onChange={setSelectedDate}
               className="date-input"
             />
           </div>
         </div>
       </div>

      {/* Attendance Table */}
      <div className="table-container">
        <table className="attendance-table">
          <thead>
            <tr>
              {canMutateAttendance && (
                <th className="col-check">
                  <input
                    type="checkbox"
                    onChange={(e) => {
                      setAttendanceData(prev => prev.map(att => ({ ...att, selected: e.target.checked })));
                    }}
                  />
                </th>
              )}
              <th className="col-employee">Employee</th>
              <th className="col-date"> Date</th>
              <th className="col-time"> Clock In</th>
              <th className="col-time">  Clock Out</th>
              <th className="col-hours">  Hours   </th>
              <th className="col-status"> Status</th>
              <th className="col-notes"> Notes</th>
              {canMutateAttendance && <th className="col-actions">  Actions</th>}
            </tr>
          </thead>
          <tbody>
                         {filteredAttendance.length === 0 ? (
               <tr>
                 <td colSpan={canMutateAttendance ? 9 : 7} className="no-results">
                   <div className="no-results-content">
                     <div className="no-results-icon"></div>
                     <h3>No attendance records found</h3>
                     <p>Try adjusting your search or filter criteria</p>
                   </div>
                 </td>
               </tr>
             ) : (
               filteredAttendance.map((attendance) => (
                 <tr
                   key={attendance.id}
                   className={`attendance-row${editingAttendance?.id === attendance.id ? ' editing-row' : ''}`}
                 >
                   {canMutateAttendance && (
                     <td>
                       <input 
                         type="checkbox" 
                         checked={attendance.selected || false}
                         onChange={(e) => {
                           setAttendanceData(prev => prev.map(att => 
                             att.id === attendance.id 
                               ? { ...att, selected: e.target.checked }
                               : att
                           ));
                         }}
                       />
                     </td>
                   )}
                    <td className="employee-info">
                      <div className="employee-info-content">
                        <div className="employee-avatar">
                          <img
                            src={resolveAvatarSrcOrPlaceholder(attendance)}
                            alt={attendance.name}
                            onError={handleAvatarImgError}
                          />
                        </div>
                        <div className="employee-details">
                          <div className="employee-name">{attendance.name}</div>
                          <div className="employee-id">ID: {attendance.employeeId}</div>
                        </div>
                      </div>
                    </td>
                    <td className="date-cell">
                      {formatEthDate(attendance.date)}
                    </td>
                    <td className="time-cell">
                      {attendance.clockIn ? (
                        <span className={`time ${attendance.late ? 'late' : 'on-time'}`}>
                          {attendance.clockIn}
                          {attendance.late && <span className="late-indicator">⏰</span>}
                        </span>
                      ) : (
                        <span className="not-clocked">Not clocked in</span>
                      )}
                    </td>
                    <td className="time-cell">
                      {attendance.clockOut ? (
                        <span className={`time ${attendance.earlyLeave ? 'early-leave' : 'normal'}`}>
                          {attendance.clockOut}
                          {attendance.earlyLeave && <span className="early-indicator">🚪</span>}
                        </span>
                      ) : (
                        <span className="not-clocked">Not clocked out</span>
                      )}
                    </td>
                    <td className="hours-cell">
                      {attendance.totalHours > 0 ? (
                        <span className="hours">{attendance.totalHours}h</span>
                      ) : (
                        <span className="no-hours">-</span>
                      )}
                    </td>
                    <td className="status-cell">
                      <span 
                        className="status-badge"
                        style={{ backgroundColor: getStatusColor(attendance.status) }}
                      >
                        {attendance.status}
                        {attendance.late && ' (Late)'}
                        {attendance.earlyLeave && ' (Early)'}
                      </span>
                    </td>
                    <td className="notes-cell">
                      <span className="notes-text">{attendance.notes || '-'}</span>
                    </td>
                    {canMutateAttendance && (
                      <td className="actions-cell">
                        <div className="action-buttons">
                          <button
                            onClick={() => handleEditAttendance(attendance)}
                            className="action-btn edit-btn"
                            title="Edit Record"
                          >
                            <FaEdit />
                          </button>
                          <button
                            onClick={() => handleDeleteAttendance(attendance.id)}
                            className="action-btn delete-btn"
                            title="Delete Record"
                          >
                            <FaTrash />
                          </button>
                          {!attendance.clockIn && (
                            <button
                              onClick={() => handleClockIn(attendance.employeeId)}
                              className="action-btn clock-in-btn"
                              title="Clock In"
                            >
                              <FaCheckCircle />
                            </button>
                          )}
                          {attendance.clockIn && !attendance.clockOut && (
                            <button
                              onClick={() => handleClockOut(attendance.employeeId)}
                              className="action-btn clock-out-btn"
                              title="Clock Out"
                            >
                              <FaTimesCircle />
                            </button>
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

      {/* Summary */}
      <div className="attendance-summary">
        <div className="summary-stats">
          <div className="summary-item">
            <span className="summary-label">Average Working Hours:</span>
            <span className="summary-value">
              {(filteredAttendance.reduce((sum, att) => sum + parseFloat(att.totalHours || 0), 0) / 
                filteredAttendance.filter(att => att.totalHours > 0).length || 0).toFixed(1)}h
            </span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Attendance Rate:</span>
            <span className="summary-value">
              {((filteredAttendance.filter(att => att.status === 'Present').length / 
                filteredAttendance.length) * 100 || 0).toFixed(1)}%
            </span>
          </div>
          <div className="summary-item">
            <span className="summary-label">On-Time Rate:</span>
            <span className="summary-value">
              {((filteredAttendance.filter(att => att.status === 'Present' && !att.late).length / 
                filteredAttendance.filter(att => att.status === 'Present').length) * 100 || 0).toFixed(1)}%
            </span>
          </div>
                 </div>
        </div>

        {/* Review Edit Modal */}
        {reviewEditRow && (
          <div className="modal-overlay" onClick={() => setReviewEditRow(null)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Edit Attendance Record</h3>
                <button className="modal-close" onClick={() => setReviewEditRow(null)}>
                  <FaTimes />
                </button>
              </div>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label>Date</label>
                    <input
                      type="text"
                      value={formatEthDate(reviewEditRow.date) || ''}
                      className="form-input"
                      disabled
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Clock In</label>
                    <input
                      type="time"
                      value={reviewEditRow.clockIn || ''}
                      onChange={(e) => setReviewEditRow({ ...reviewEditRow, clockIn: e.target.value })}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label>Clock Out</label>
                    <input
                      type="time"
                      value={reviewEditRow.clockOut || ''}
                      onChange={(e) => setReviewEditRow({ ...reviewEditRow, clockOut: e.target.value })}
                      className="form-input"
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select
                    value={reviewEditRow.status}
                    onChange={(e) => setReviewEditRow({ ...reviewEditRow, status: e.target.value })}
                    className="form-input"
                  >
                    <option value="Present">Present</option>
                    <option value="Absent">Absent</option>
                    <option value="Late">Late</option>
                    <option value="Half Day">Half Day</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Notes</label>
                  <textarea
                    value={reviewEditRow.notes || ''}
                    onChange={(e) => setReviewEditRow({ ...reviewEditRow, notes: e.target.value })}
                    placeholder="Add notes..."
                    className="form-textarea"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button className="btn-cancel" onClick={() => setReviewEditRow(null)}>
                  Cancel
                </button>
                <button className="btn-save" onClick={saveReviewEdit}>
                  <FaSave /> Save Changes
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Add Attendance Modal (not for read-only roles like payroll officer) */}
        {canMutateAttendance && showAddModal && (
          <div className="modal-overlay">
            <div className="modal-content">
              <div className="modal-header">
                <h3>➕ Add Attendance Record</h3>
                <button 
                  className="modal-close"
                  onClick={() => {
                    setShowAddModal(false);
                    setEmpSearchQuery('');
                    setEmpSearchResults([]);
                    setSelectedEmployee(null);
                  }}
                >
                  <FaTimes />
                </button>
              </div>
              <div className="modal-body">
                <div className="form-group">
                  <label>👤 Employee</label>
                  <p className="add-attendance-hint">
                    Search by employee name or ID.
                  </p>
                  <div style={{ position: 'relative' }}>
                    <div className="att-emp-search-wrap">
                      <FaSearch className="att-emp-search-icon" aria-hidden />
                      <input
                        type="text"
                        className="form-input att-emp-search-input"
                        placeholder="Type ID or name…"
                        value={empSearchQuery}
                        onChange={(e) => handleEmpSearchChange(e.target.value)}
                        autoComplete="off"
                      />
                      {empSearchLoading && <span className="att-emp-search-spinner"></span>}
                      {selectedEmployee && (
                        <button
                          type="button"
                          className="att-emp-clear-btn"
                          title="Clear selection"
                          onClick={() => {
                            setSelectedEmployee(null);
                            setEmpSearchQuery('');
                            setEmpSearchResults([]);
                            setNewAttendance((prev) => ({ ...prev, employeeId: '' }));
                          }}
                        >
                          <FaTimes />
                        </button>
                      )}
                    </div>
                    {empSearchResults.length > 0 && (
                      <ul className="att-emp-dropdown">
                        {empSearchResults.map((emp) => (
                          <li key={emp.id} className="att-emp-dropdown-item"
                            onMouseDown={() => handleSelectEmployee(emp)}>
                            <span className="att-emp-dropdown-id" style={{ fontWeight: 'bold', color: '#000' }}>ID: {emp.id}</span>
                            <span className="att-emp-dropdown-name">{emp.name}</span>
                            {emp.position && <span className="att-emp-dropdown-pos">{emp.position}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                    {empSearchQuery.trim().length >= 1 && !empSearchLoading && empSearchResults.length === 0 && !selectedEmployee && (
                      <p className="att-emp-no-results">No active employees found</p>
                    )}
                  </div>
                </div>
               <div className="form-group">
                 <label>📅 Date</label>
                 <EthiopianDateInput
                   value={newAttendance.date}
                   onChange={(iso) => setNewAttendance({ ...newAttendance, date: iso })}
                   className="form-input"
                 />
               </div>
               <div className="form-row">
                 <div className="form-group">
                   <label>⏰ Clock In</label>
                   <input
                     type="time"
                     value={newAttendance.clockIn}
                     onChange={(e) => setNewAttendance({...newAttendance, clockIn: e.target.value})}
                     className="form-input"
                   />
                 </div>
                 <div className="form-group">
                   <label>🚪 Clock Out</label>
                   <input
                     type="time"
                     value={newAttendance.clockOut}
                     onChange={(e) => setNewAttendance({...newAttendance, clockOut: e.target.value})}
                     className="form-input"
                   />
                 </div>
               </div>
               <div className="form-group">
                 <label>📊 Status</label>
                 <select
                   value={newAttendance.status}
                   onChange={(e) => setNewAttendance({...newAttendance, status: e.target.value})}
                   className="form-input"
                 >
                   <option value="Present">Present</option>
                   <option value="Absent">Absent</option>
                   <option value="Late">Late</option>
                   <option value="Half Day">Half Day</option>
                 </select>
               </div>
               <div className="form-group">
                 <label>📝 Notes</label>
                 <textarea
                   value={newAttendance.notes}
                   onChange={(e) => setNewAttendance({...newAttendance, notes: e.target.value})}
                   placeholder="Add any notes about this attendance record..."
                   className="form-textarea"
                   rows="3"
                 />
               </div>
             </div>
             <div className="modal-footer">
              <button 
                className="btn-cancel"
                onClick={() => {
                  setShowAddModal(false);
                  setEmpSearchQuery('');
                  setEmpSearchResults([]);
                  setSelectedEmployee(null);
                }}
              >
                Cancel
              </button>
               <button 
                 className="btn-save"
                 onClick={handleAddAttendance}
               >
                 Add Record
               </button>
             </div>
           </div>
          </div>
        )}

        {/* Edit Attendance Modal */}
        {editingAttendance && (
          <div className="modal-overlay" onClick={() => setEditingAttendance(null)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Edit Attendance Record</h3>
                <button className="modal-close" onClick={() => setEditingAttendance(null)}>
                  <FaTimes />
                </button>
              </div>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label>Clock In</label>
                    <input
                      type="time"
                      value={editingAttendance.clockIn || ''}
                      onChange={(e) => {
                        const newClockIn = e.target.value;
                        const autoStatus = !newClockIn ? 'Absent' : newClockIn > '09:00' ? 'Late' : 'Present';
                        setEditingAttendance({ ...editingAttendance, clockIn: newClockIn, status: autoStatus });
                      }}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label>Clock Out</label>
                    <input
                      type="time"
                      value={editingAttendance.clockOut || ''}
                      onChange={(e) => setEditingAttendance({ ...editingAttendance, clockOut: e.target.value })}
                      className="form-input"
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select
                    value={editingAttendance.status}
                    onChange={(e) => setEditingAttendance({ ...editingAttendance, status: e.target.value })}
                    className="form-input"
                  >
                    <option value="Present">Present</option>
                    <option value="Absent">Absent</option>
                    <option value="Late">Late</option>
                    <option value="Half Day">Half Day</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Notes</label>
                  <textarea
                    value={editingAttendance.notes || ''}
                    onChange={(e) => setEditingAttendance({ ...editingAttendance, notes: e.target.value })}
                    placeholder="Add notes..."
                    className="form-textarea"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button className="btn-cancel" onClick={() => setEditingAttendance(null)}>
                  Cancel
                </button>
                <button className="btn-save" onClick={handleSaveEdit}>
                  <FaSave /> Save Changes
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };


export default Attendance;
