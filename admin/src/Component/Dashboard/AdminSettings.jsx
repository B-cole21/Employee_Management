import React, { useState, useEffect } from 'react';
import { FaClock, FaSave, FaCog, FaToggleOn, FaToggleOff } from 'react-icons/fa';
import { getAdminSettings, updateAdminSettings } from '../../api/client';
import MaintenanceSettings from './MaintenanceSettings';
import { formatEthTime } from '../../utils/dateUtils';
import { normClockTime } from '../../utils/clockWindow';
import { notifyClockSettingsUpdated } from '../../utils/clockSettingsSync';
import './AdminSettings.css';

const CLOCK_KEYS = [
  'clock_in_start',
  'clock_in_end',
  'clock_out_start',
  'clock_out_end',
  'late_threshold',
  'early_leave_threshold',
];
const CLOCK_FALLBACKS = {
  clock_in_start: '08:00',
  clock_in_end: '10:00',
  clock_out_start: '17:00',
  clock_out_end: '19:00',
  late_threshold: '09:00',
  early_leave_threshold: '17:00',
};

const normalizeSettingsMap = (map) => {
  const next = { ...map };
  for (const key of CLOCK_KEYS) {
    if (next[key] != null && next[key] !== '') {
      next[key] = normClockTime(next[key], CLOCK_FALLBACKS[key]);
    }
  }
  return next;
};

const MAINTENANCE_SETTING_KEYS = new Set([
  'maintenance_enabled',
  'maintenance_mode',
  'maintenance_message',
  'maintenance_estimated_return',
  'maintenance_support_contact',
  'maintenance_support_email',
]);

const AdminSettings = () => {
  const [settings, setSettings] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setIsLoading(true);
      const data = await getAdminSettings();
      // API returns array of { setting_key, setting_value, description }
      // Convert to flat key→value map for easy use in the form
      const map = {};
      (Array.isArray(data) ? data : []).forEach(row => {
        if (MAINTENANCE_SETTING_KEYS.has(row.setting_key)) return;
        map[row.setting_key] = row.setting_value;
      });
      setSettings(normalizeSettingsMap(map));
    } catch (error) {
      console.error('Error loading settings:', error);
      setMessage('Failed to load settings');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSettingChange = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      setMessage('');
      // API PUT expects { settings: [{ setting_key, setting_value }] }
      const normalized = normalizeSettingsMap(settings);
      const settingsArray = Object.entries(normalized)
        .filter(([setting_key]) => !MAINTENANCE_SETTING_KEYS.has(setting_key))
        .map(([setting_key, setting_value]) => ({
          setting_key,
          setting_value: String(setting_value),
        }));
      const result = await updateAdminSettings(settingsArray);
      setSettings(normalized);
      await loadSettings();
      if (result?.clockSettings) {
        notifyClockSettingsUpdated(result.clockSettings);
      } else {
        notifyClockSettingsUpdated();
      }
      setMessage('Settings saved. Employees will see the new clock windows on their next refresh.');
      setTimeout(() => setMessage(''), 5000);
    } catch (error) {
      console.error('Error saving settings:', error);
      setMessage('Failed to save settings');
    } finally {
      setIsSaving(false);
    }
  };

  const toggleTimeRestrictions = () => {
    const currentValue = settings.enable_time_restrictions === 'true';
    handleSettingChange('enable_time_restrictions', (!currentValue).toString());
  };

  if (isLoading) {
    return (
      <div className="admin-settings-container">
        <div className="loading-spinner">
          <div className="spinner"></div>
          <span>Loading settings...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-settings-container">
      <div className="settings-header">
        <h1><FaCog /> Admin Settings</h1>
       </div>

      {message && (
        <div className={`message ${message.includes('successfully') ? 'success' : 'error'}`}>
          {message}
        </div>
      )}

      <div className="settings-content">
        <MaintenanceSettings />

        <div className="settings-section">
          <h2><FaClock /> Clock In/Out Time Restrictions</h2>
          
          <div className="setting-item">
            <div className="setting-header">
              <label>Enable Time Restrictions</label>
              <button 
                className={`toggle-btn ${settings.enable_time_restrictions === 'true' ? 'active' : ''}`}
                onClick={toggleTimeRestrictions}
                type="button"
              >
                {settings.enable_time_restrictions === 'true' ? <FaToggleOn /> : <FaToggleOff />}
                {settings.enable_time_restrictions === 'true' ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            
          </div>

          <div className="time-settings-grid">
            <div className="time-setting">
              <label>Clock In Start Time</label>
              <input
                type="time"
                value={settings.clock_in_start || '08:00'}
                onChange={(e) => handleSettingChange('clock_in_start', e.target.value)}
                disabled={settings.enable_time_restrictions !== 'true'}
                className="time-input"
              />
              
            </div>

            <div className="time-setting">
              <label>Clock In End Time</label>
              <input
                type="time"
                value={settings.clock_in_end || '10:00'}
                onChange={(e) => handleSettingChange('clock_in_end', e.target.value)}
                disabled={settings.enable_time_restrictions !== 'true'}
                className="time-input"
              />
             
            </div>

            <div className="time-setting">
              <label>Clock Out Start Time</label>
              <input
                type="time"
                value={settings.clock_out_start || '17:00'}
                onChange={(e) => handleSettingChange('clock_out_start', e.target.value)}
                disabled={settings.enable_time_restrictions !== 'true'}
                className="time-input"
              />
              
            </div>

            <div className="time-setting">
              <label>Clock Out End Time</label>
              <input
                type="time"
                value={settings.clock_out_end || '19:00'}
                onChange={(e) => handleSettingChange('clock_out_end', e.target.value)}
                disabled={settings.enable_time_restrictions !== 'true'}
                className="time-input"
              />
              
            </div>
          </div>
        
        </div>

        <div className="settings-section">
          <h2>Threshold Settings</h2>
          
          <div className="time-settings-grid">
            <div className="time-setting">
              <label>Late Threshold</label>
              <input
                type="time"
                value={settings.late_threshold || '09:00'}
                onChange={(e) => handleSettingChange('late_threshold', e.target.value)}
                className="time-input"
              />
              
            </div>

            <div className="time-setting">
              <label>Early Leave Threshold</label>
              <input
                type="time"
                value={settings.early_leave_threshold || '17:00'}
                onChange={(e) => handleSettingChange('early_leave_threshold', e.target.value)}
                className="time-input"
              />
              
            </div>
          </div>
        </div>

        <div className="settings-actions">
          <button 
            className="save-btn" 
            onClick={handleSave} 
            disabled={isSaving}
          >
            <FaSave /> {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminSettings;

