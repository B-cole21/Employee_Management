import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaEye, FaEyeSlash, FaLock, FaUser, FaShieldAlt, FaChartLine, FaUsers } from 'react-icons/fa';
import { storePostLoginMaintenanceNotice } from '../Maintenance/MaintenanceLoginNotice';
import { API_BASE } from '../../api/config';
import { homeForRole } from '../../constants/routes';
import { disconnectChatSocket, connectChatSocket } from '../../utils/chatSocket';
import { persistUserSession } from '../../utils/session';
import './Login.css';

const COOLDOWN_KEY = 'loginCooldownUntil';

const Login = () => {
  const [formData, setFormData] = useState({ username: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const navigate = useNavigate();
  const errorRef = useRef(null);
  const timerRef = useRef(null);

  const getCooldownEnd = () => {
    const stored = sessionStorage.getItem(COOLDOWN_KEY);
    return stored ? Number(stored) : 0;
  };

  const setCooldownEnd = (timestamp) => {
    if (timestamp > Date.now()) {
      sessionStorage.setItem(COOLDOWN_KEY, String(timestamp));
    } else {
      sessionStorage.removeItem(COOLDOWN_KEY);
    }
  };

  const updateCooldown = useCallback(() => {
    const end = getCooldownEnd();
    const rem = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    setCooldownRemaining(rem);
    if (rem <= 0) {
      sessionStorage.removeItem(COOLDOWN_KEY);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    updateCooldown();
    if (cooldownRemaining > 0 && !timerRef.current) {
      timerRef.current = setInterval(updateCooldown, 1000);
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [updateCooldown, cooldownRemaining]);

  useEffect(() => {
    document.documentElement.classList.add('login-route');
    return () => document.documentElement.classList.remove('login-route');
  }, []);

  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.focus({ preventScroll: false });
      errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [error]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.username || !formData.password) {
      setError('Please fill in all fields');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ username: formData.username, password: formData.password }),
      });
      const data = await response.json();

      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After');
        const resetAt = retryAfter ? Date.now() + Number(retryAfter) * 1000 : Date.now() + 15 * 60 * 1000;
        setCooldownEnd(resetAt);
        updateCooldown();
        setError(data?.message || 'Too many login attempts. Try again after 15 minutes.');
        return;
      }

      if (response.status === 503 && data?.code === 'MAINTENANCE_MODE') {
        const maint = data.maintenance || data;
        sessionStorage.setItem('maintenanceInfo', JSON.stringify(maint));
        if (maint?.mode === 'full_shutdown') {
          navigate('/maintenance');
          return;
        }
        setError(data.message || 'Sign-in is not available during full shutdown maintenance.');
        return;
      }
      if (response.ok && data.success) {
        sessionStorage.removeItem(COOLDOWN_KEY);
        disconnectChatSocket();
        sessionStorage.removeItem('maintenanceInfo');
        persistUserSession(data.data.user, data.data);
        storePostLoginMaintenanceNotice(data.data);
        const role = data.data.user.role || data.data.user.actor || '';
        connectChatSocket();
        navigate(homeForRole(role));
      } else {
        setError(
          data?.message ||
          (response.status === 401 ? 'Invalid username or password' :
           response.status === 400 ? 'Username and password are required' :
           response.status >= 500 ? 'Server error. Please try again later.' :
           'Login failed. Please try again.')
        );
      }
    } catch {
      setError('Network error. Please check your connection.');
    } finally {
      setIsLoading(false);
    }
  };

  const formatCountdown = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const inCooldown = cooldownRemaining > 0;

  return (
    <div className="login-page">

      {/* ── Animated gradient background with floating shapes ── */}
      <div className="login-animated-bg">
        <div className="gradient-orb orb-1" />
        <div className="gradient-orb orb-2" />
        <div className="gradient-orb orb-3" />
        <div className="floating-shape shape-1" />
        <div className="floating-shape shape-2" />
        <div className="floating-shape shape-3" />
        <div className="floating-shape shape-4" />
        <div className="grid-pattern" />
      </div>

      {/* ── Centered login card ── */}
      <div className="login-center">
        <div className="login-card glass-card">

          <div className="login-header">
            <div className="header-icon" aria-hidden="true">
              <FaShieldAlt />
            </div>
            <h2>Welcome Back</h2>
            <p>Employee Management System</p>
          </div>

          <form onSubmit={handleSubmit} className="login-form" noValidate>

            {error && !inCooldown && (
              <div className="error-message" role="alert" aria-live="assertive" tabIndex="-1" ref={errorRef}>
                <span className="error-icon">!</span>
                {error}
              </div>
            )}

            {inCooldown ? (
              <div className="login-cooldown">
                <span className="login-cooldown-icon">⏳</span>
                <p className="login-cooldown-msg">Too many login attempts.</p>
                <p className="login-cooldown-timer">{formatCountdown(cooldownRemaining)}</p>
                <p className="login-cooldown-sub">Please wait before trying again.</p>
              </div>
            ) : (
              <>
                <div className="form-group">
                  <div className="field-label">
                    <FaUser className="label-icon" />
                    <label htmlFor="username" style={{ color: 'red' }}>Username</label>
                  </div>
                  <input
                    type="text"
                    id="username"
                    name="username"
                    value={formData.username}
                    onChange={handleInputChange}
                    disabled={isLoading}
                    autoComplete="username"
                    placeholder="Enter your username"
                    required
                  />
                </div>

                <div className="form-group">
                  <div className="field-label">
                    <FaLock className="label-icon" />
                    <label htmlFor="password" style={{ color: 'white' }}>Password</label>
                  </div>
                  <div className="input-wrapper">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="password"
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      disabled={isLoading}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword(p => !p)}
                      disabled={isLoading}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                </div>

                <div className="form-options">
                  <label className="checkbox-wrapper">
                    <input type="checkbox" />
                    <span className="checkmark" />
                    Remember me
                  </label>
                  <a href="/forgot-password" className="forgot-password">Forgot password?</a>
                </div>

                <button type="submit" className="login-button" disabled={isLoading}>
                  {isLoading ? (
                    <span className="loading-spinner">
                      <span className="spinner" />
                      Signing in...
                    </span>
                  ) : 'Sign in'}
                </button>
              </>
            )}

          </form>
        </div>
      </div>

    </div>
  );
};

export default Login;
