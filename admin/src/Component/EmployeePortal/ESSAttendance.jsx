import React, { useState, useEffect, useCallback } from 'react';
import {
  getSelfAttendance,
  getSelfTodayAttendance,
  getSelfProfile,
  getAttendanceSettings,
} from '../../api/client';
import { CLOCK_SETTINGS_UPDATED } from '../../utils/clockSettingsSync';
import FaceClockWidget from '../ViewProfile/FaceClockWidget';
import GcMonthPicker from '../../components/GcMonthPicker';
import {
  formatEthDateWithWeekday,
  formatEthClockTime,
} from '../../utils/dateUtils';
import './ESSAttendance.css';

const formatDate = (dateStr) => formatEthDateWithWeekday(dateStr);

const STATUS_STYLES = {
  Present:  { color: '#15803d', background: '#dcfce7', label: 'Present' },
  Absent:   { color: '#b91c1c', background: '#fee2e2', label: 'Absent' },
  Late:     { color: '#c2410c', background: '#ffedd5', label: 'Late' },
  Leave:    { color: '#1d4ed8', background: '#dbeafe', label: 'Leave' },
  'Half Day': { color: '#a16207', background: '#fef9c3', label: 'Half Day' },
};

const getStatusStyle = (status) =>
  STATUS_STYLES[status] || { color: '#374151', background: '#f3f4f6', label: status || '—' };

const ESSAttendance = () => {
  const initialDate = new Date();
  const [gcYear, setGcYear] = useState(initialDate.getFullYear());
  const [gcMonth, setGcMonth] = useState(initialDate.getMonth() + 1);
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [todayAtt, setTodayAtt]     = useState(null);
  const [attLoading, setAttLoading] = useState(false);
  const [hasAvatar, setHasAvatar]   = useState(false);
  const [clockSettings, setClockSettings] = useState(null);

  const mapTodayAtt = (att) => att ? {
    clockIn: att.clockIn,
    clockOut: att.clockOut,
    canClockIn: att.canClockIn ?? !att.clockIn,
    canClockOut: att.canClockOut ?? (!!att.clockIn && !att.clockOut),
    isSaturdayBreak: att.isSaturdayBreak ?? false,
    onApprovedLeave: att.onApprovedLeave ?? false,
    leaveMessage: att.leaveMessage ?? null,
    status: att.status ?? null,
    clockSettings: att.clockSettings || null,
  } : null;

  const fetchFreshClockSettings = useCallback(async (attFallback) => {
    try {
      return await getAttendanceSettings();
    } catch {
      return attFallback?.clockSettings || null;
    }
  }, []);

  const applyTodayPayload = useCallback(async (att, profile, settingsOverride) => {
    const settings = settingsOverride ?? (await fetchFreshClockSettings(att));
    const merged = att
      ? { ...att, ...(settings ? { clockSettings: settings } : {}) }
      : null;
    setTodayAtt(mapTodayAtt(merged));
    const resolved = settings || merged?.clockSettings || att?.clockSettings;
    if (resolved) setClockSettings(resolved);
    if (profile !== undefined) {
      setHasAvatar(!!(profile?.hasAvatar || profile?.avatarUrl || profile?.avatar));
    }
  }, [fetchFreshClockSettings]);

  const refreshToday = useCallback(async ({ includeProfile = false } = {}) => {
    const tasks = [
      getSelfTodayAttendance(),
      getAttendanceSettings(),
      includeProfile ? getSelfProfile() : Promise.resolve(undefined),
    ];
    const [attRes, settingsRes, profileRes] = await Promise.allSettled(tasks);
    const att = attRes.status === 'fulfilled' ? attRes.value : null;
    const settings = settingsRes.status === 'fulfilled' ? settingsRes.value : null;
    const profile = profileRes.status === 'fulfilled' ? profileRes.value : undefined;
    await applyTodayPayload(att, profile, settings);
  }, [applyTodayPayload]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setAttLoading(true);
      try {
        const [attRes, settingsRes, profileRes] = await Promise.allSettled([
          getSelfTodayAttendance(),
          getAttendanceSettings(),
          getSelfProfile(),
        ]);
        if (!cancelled) {
          await applyTodayPayload(
            attRes.status === 'fulfilled' ? attRes.value : null,
            profileRes.status === 'fulfilled' ? profileRes.value : undefined,
            settingsRes.status === 'fulfilled' ? settingsRes.value : null
          );
        }
      } catch {
        /* non-fatal */
      } finally {
        if (!cancelled) setAttLoading(false);
      }
    };
    load();

    const pollId = setInterval(() => {
      if (!cancelled) refreshToday();
    }, 10000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshToday();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const onSettingsUpdated = () => {
      if (!cancelled) refreshToday();
    };
    window.addEventListener(CLOCK_SETTINGS_UPDATED, onSettingsUpdated);

    return () => {
      cancelled = true;
      clearInterval(pollId);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener(CLOCK_SETTINGS_UPDATED, onSettingsUpdated);
    };
  }, [applyTodayPayload, refreshToday]);

  const fetchAttendance = useCallback(async (gcY, gcM) => {
    if (!gcY || !gcM) return;
    setLoading(true);
    setError(null);
    try {
      const ym = `${String(gcY)}-${String(gcM).padStart(2, '0')}`;
      const data = await getSelfAttendance({ month: ym });
      setRecords(data.records || []);
      setSummary(data.summary || null);
    } catch (err) {
      setError(err.message || 'Failed to load attendance records.');
      setRecords([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAttendance(gcYear, gcMonth);
  }, [gcYear, gcMonth, fetchAttendance]);

  const handleEthMonthChange = ({ year, month }) => {
    if (year !== '' && year != null) setGcYear(year);
    if (month !== '' && month != null) setGcMonth(month);
  };

  const handleAttUpdated = useCallback(async () => {
    await refreshToday();
    fetchAttendance(gcYear, gcMonth);
  }, [refreshToday, fetchAttendance, gcYear, gcMonth]);

  const GC_MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const periodLabel = gcYear && gcMonth ? `${GC_MONTHS[gcMonth - 1]} ${gcYear}` : '';

  return (
    <div className="ess-attendance">
      <div className="ess-attendance__header">
        <div className="ess-attendance__title-group">
          <h2 className="ess-attendance__title">📅 My Attendance</h2>
          <p className="ess-attendance__subtitle">
            View your attendance
          </p>
        </div>

        <div className="ess-attendance__month-picker">
          <label className="ess-attendance__month-label" htmlFor="ess-eth-month-picker">
            Select month
          </label>
          <GcMonthPicker
            id="ess-eth-month-picker"
            year={gcYear}
            month={gcMonth}
            onChange={handleEthMonthChange}
            className="ess-attendance__eth-month-picker"
          />
        </div>
      </div>

      <div className="ess-attendance__clock-card">
        <div className="ess-attendance__clock-header">
          <span className="ess-attendance__clock-title">⏱ Today's Clock</span>
          {todayAtt?.onApprovedLeave && (
            <span className="ess-attendance__clock-status ess-attendance__clock-status--leave">
              On <strong>approved leave</strong> — clock-in/out disabled
            </span>
          )}
          {todayAtt?.isSaturdayBreak && !todayAtt?.onApprovedLeave && (
            <span className="ess-attendance__clock-status ess-attendance__clock-status--break">
              Saturday weekly rest — marked <strong>Present</strong> (no clock-in required)
            </span>
          )}
          {!todayAtt?.isSaturdayBreak && !todayAtt?.onApprovedLeave && todayAtt?.clockIn && !todayAtt?.clockOut && (
            <span className="ess-attendance__clock-status">
              In at <strong>{formatEthClockTime(todayAtt.clockIn)}</strong>
            </span>
          )}
          {!todayAtt?.onApprovedLeave && todayAtt?.clockOut && (
            <span className="ess-attendance__clock-status ess-attendance__clock-status--half">
              {todayAtt.clockIn
                ? <>Out at <strong>{formatEthClockTime(todayAtt.clockOut)}</strong></>
                : <>Half day · <strong>{formatEthClockTime(todayAtt.clockOut)}</strong></>}
            </span>
          )}
        </div>

        <FaceClockWidget
          todayAtt={todayAtt}
          clockSettings={clockSettings}
          hasAvatar={hasAvatar}
          onAttUpdated={handleAttUpdated}
          attLoading={attLoading}
        />
      </div>

      {loading && (
        <div className="ess-attendance__loading" aria-live="polite">
          <div className="ess-attendance__spinner" aria-hidden="true" />
          <span>Loading attendance for {periodLabel}…</span>
        </div>
      )}

      {!loading && error && (
        <div className="ess-attendance__error" role="alert">
          <span className="ess-attendance__error-icon">⚠️</span>
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && (
        <>
          {records.length === 0 ? (
            <div className="ess-attendance__empty">
              <div className="ess-attendance__empty-icon">📭</div>
              <p className="ess-attendance__empty-text">
                No attendance records for {periodLabel}.
              </p>
           
            </div>
          ) : (
            <>
              <div className="ess-attendance__table-wrapper">
                <table
                  className="ess-attendance__table"
                  aria-label={`Attendance records for ${periodLabel}`}
                >
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Clock-In</th>
                      <th>Clock-Out</th>
                      <th>Status</th>
                      <th>Total Hours</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((rec, idx) => {
                      const statusStyle = getStatusStyle(rec.status);
                      return (
                        <tr key={rec.date || idx} className="ess-attendance__row">
                          <td className="ess-attendance__cell ess-attendance__cell--date">
                            {formatDate(rec.date)}
                          </td>
                          <td className="ess-attendance__cell ess-attendance__cell--time">
                            {formatEthClockTime(rec.clockIn)}
                          </td>
                          <td className="ess-attendance__cell ess-attendance__cell--time">
                            {formatEthClockTime(rec.clockOut)}
                          </td>
                          <td className="ess-attendance__cell">
                            <span
                              className="ess-attendance__status-badge"
                              style={{
                                color: statusStyle.color,
                                background: statusStyle.background,
                              }}
                            >
                              {statusStyle.label}
                            </span>
                          </td>
                          <td className="ess-attendance__cell ess-attendance__cell--hours">
                            {rec.totalHours != null ? `${rec.totalHours}h` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {summary && (
                <div className="ess-attendance__summary" aria-label="Monthly attendance summary">
                  <h3 className="ess-attendance__summary-title">
                    Summary — {periodLabel}
                  </h3>
                  <div className="ess-attendance__summary-cards">
                    <div className="ess-attendance__stat-card ess-attendance__stat-card--present">
                      <span className="ess-attendance__stat-value">{summary.present ?? 0}</span>
                      <span className="ess-attendance__stat-label">Present</span>
                    </div>
                    <div className="ess-attendance__stat-card ess-attendance__stat-card--absent">
                      <span className="ess-attendance__stat-value">{summary.absent ?? 0}</span>
                      <span className="ess-attendance__stat-label">Absent</span>
                    </div>
                    <div className="ess-attendance__stat-card ess-attendance__stat-card--late">
                      <span className="ess-attendance__stat-value">{summary.late ?? 0}</span>
                      <span className="ess-attendance__stat-label">Late</span>
                    </div>
                    <div className="ess-attendance__stat-card ess-attendance__stat-card--leave">
                      <span className="ess-attendance__stat-value">{summary.leave ?? 0}</span>
                      <span className="ess-attendance__stat-label">Leave</span>
                    </div>
                    <div className="ess-attendance__stat-card ess-attendance__stat-card--halfday">
                      <span className="ess-attendance__stat-value">{summary.halfDay ?? 0}</span>
                      <span className="ess-attendance__stat-label">Half Day</span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};

export default ESSAttendance;
