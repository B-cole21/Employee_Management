import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaArrowLeft, FaEnvelope, FaPaperPlane, FaKey } from 'react-icons/fa';
import { API_BASE } from '../../api/config';
import './ForgotPassword.css';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (!email) {
      setError('Please enter your email address');
      return;
    }
    setIsLoading(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${API_BASE}/forgot-password`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setMessage('If an account exists with this email, an OTP has been sent.');
        setStep(2);
      } else {
        setError(data?.message || 'Failed to send OTP. Please try again.');
      }
    } catch {
      setError('Network error. Please check your connection.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otp) {
      setError('Please enter the OTP');
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      setError('OTP must be a 6-digit number');
      return;
    }
    setIsLoading(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`${API_BASE}/verify-otp`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, otp }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        navigate('/reset-password', { state: { verificationToken: data.verificationToken } });
      } else {
        setError(data?.message || 'Invalid OTP. Please try again.');
      }
    } catch {
      setError('Network error. Please check your connection.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="forgot-password-page">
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

      <div className="forgot-password-center">
        <div className="forgot-password-card glass-card">
          <button
            className="back-button"
            onClick={() => navigate('/login')}
            style={{ color: 'white' }}
          >
            <FaArrowLeft /> Back to Login
          </button>

          <div className="forgot-password-header">
            <div className="header-icon">
              {step === 1 ? <FaEnvelope /> : <FaKey />}
            </div>
            <h2>{step === 1 ? 'Forgot Password?' : 'Enter OTP'}</h2>
            <p>
              {step === 1
                ? 'Enter your email address and we\'ll send you an OTP to reset your password.'
                : `An OTP has been sent to ${email}. Enter it below.`}
            </p>
          </div>

          {message && (
            <div className="success-message">
              {message}
            </div>
          )}

          {error && (
            <div className="error-message">
              <span className="error-icon">!</span>
              {error}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleSendOtp} className="forgot-password-form" noValidate>
              <div className="form-group">
                <div className="field-label">
                  <label htmlFor="email" style={{ color: 'white' }}>Email Address</label>
                </div>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  autoComplete="email"
                  placeholder="Enter your email"
                  required
                />
              </div>

              <button type="submit" className="submit-button" disabled={isLoading}>
                {isLoading ? (
                  <span className="loading-spinner">
                    <span className="spinner" />
                    Sending...
                  </span>
                ) : (
                  <>
                    <FaPaperPlane /> Send OTP
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="forgot-password-form" noValidate>
              <div className="form-group">
                <div className="field-label">
                  <label htmlFor="otp" style={{ color: 'white' }}>OTP Code</label>
                </div>
                <input
                  type="text"
                  id="otp"
                  name="otp"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={isLoading}
                  autoComplete="one-time-code"
                  placeholder="Enter 6-digit OTP"
                  inputMode="numeric"
                  maxLength={6}
                  required
                />
              </div>

              <button type="submit" className="submit-button" disabled={isLoading}>
                {isLoading ? (
                  <span className="loading-spinner">
                    <span className="spinner" />
                    Verifying...
                  </span>
                ) : (
                  <>
                    <FaKey /> Verify OTP
                  </>
                )}
              </button>

              <button
                type="button"
                className="back-to-email-btn"
                onClick={() => { setStep(1); setOtp(''); setError(''); setMessage(''); }}
                disabled={isLoading}
              >
                <FaArrowLeft /> Use a different email
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
