import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { FaArrowLeft, FaLock, FaCheckCircle } from 'react-icons/fa';
import './Login.css';
import { API_BASE } from '../../api/config';
import './ResetPassword.css';

const ResetPassword = () => {
  const location = useLocation();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isValidToken, setIsValidToken] = useState(true);
  const navigate = useNavigate();
  const verificationToken = location.state?.verificationToken;

  useEffect(() => {
    document.documentElement.classList.add('login-route');
    return () => document.documentElement.classList.remove('login-route');
  }, []);

  useEffect(() => {
    if (!verificationToken) {
      setError('Invalid reset link. Please request a new password reset.');
      setIsValidToken(false);
    }
  }, [verificationToken]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password || !confirmPassword) {
      setError('Please fill in all fields');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }
    setIsLoading(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${API_BASE}/reset-password`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ verificationToken, password }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setMessage('Password has been reset successfully. You can now login with your new password.');
        setPassword('');
        setConfirmPassword('');
        setTimeout(() => {
          navigate('/login');
        }, 3000);
      } else {
        setError(data?.message || 'Failed to reset password. Please try again or request a new OTP.');
      }
    } catch {
      setError('Network error. Please check your connection.');
    } finally {
      setIsLoading(false);
    }
  };

  const background = (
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
  );

  if (!isValidToken) {
    return (
      <div className="login-page">
        {background}
        <div className="login-center">
          <div className="login-card glass-card">
            <button
              type="button"
              className="auth-back-link"
              onClick={() => navigate('/forgot-password')}
            >
              <FaArrowLeft /> Request new OTP
            </button>
            <div className="error-message" role="alert">
              <span className="error-icon">!</span>
              {error}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page">
      {background}

      <div className="login-center">
        <div className="login-card glass-card">
          <button
            type="button"
            className="auth-back-link"
            onClick={() => navigate('/login')}
          >
            <FaArrowLeft /> Back to login
          </button>

          <div className="login-header">
            <div className="header-icon" aria-hidden="true">
              <FaLock />
            </div>
            <h2>Reset Password</h2>
            <p>Enter your new password below</p>
          </div>

          {message && (
            <div className="success-message" role="status">
              <FaCheckCircle />
              {message}
            </div>
          )}

          <form onSubmit={handleSubmit} className="login-form" noValidate>
            {error && (
              <div className="error-message" role="alert">
                <span className="error-icon">!</span>
                {error}
              </div>
            )}

            <div className="form-group">
              <div className="field-label">
                <FaLock className="label-icon" />
                <label htmlFor="password">New password</label>
              </div>
              <input
                type="password"
                id="password"
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading}
                autoComplete="new-password"
                placeholder="Enter new password"
                required
              />
            </div>

            <div className="form-group">
              <div className="field-label">
                <FaLock className="label-icon" />
                <label htmlFor="confirmPassword">Confirm password</label>
              </div>
              <input
                type="password"
                id="confirmPassword"
                name="confirmPassword"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isLoading}
                autoComplete="new-password"
                placeholder="Confirm new password"
                required
              />
            </div>

            <button type="submit" className="login-button" disabled={isLoading}>
              {isLoading ? (
                <span className="loading-spinner">
                  <span className="spinner" />
                  Resetting...
                </span>
              ) : (
                'Reset password'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
