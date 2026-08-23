import { useState, useRef, useEffect, useCallback } from 'react';
import { FaCheckCircle, FaTimesCircle, FaSpinner, FaStop } from 'react-icons/fa';
import { MdFaceRetouchingNatural } from 'react-icons/md';
import {
  verifyFace,
  clockInSelf,
  clockOutSelf,
  getSelfTodayAttendance,
  getAttendanceSettings,
} from '../../api/client';
import { formatEthClockTime, formatClockWindowPlain } from '../../utils/dateUtils';
import { getClockWindowUiState, normalizeClockSettings } from '../../utils/clockWindow';
import { CLOCK_SETTINGS_UPDATED } from '../../utils/clockSettingsSync';
import './FaceClockWidget.css';

const MODEL_URL = '/models';

/** Face liveness / verification timing (increase if users timeout too often). */
const LIVENESS_TIMEOUT_MS = 90000;
const CENTER_HOLD_MS = 2500;
const FACE_STABLE_MS = 600;
const CAMERA_WARMUP_MS = 2000;
const POST_TURN_CAPTURE_MS = 800;
const CAPTURE_FRAMES = 3;
// Pixels the nose must shift from center (raw webcam coords, not mirrored CSS)
const MOVE_THRESHOLD = 10;

let faceapiModule = null;
const getFaceApi = async () => {
  if (!faceapiModule) faceapiModule = await import('face-api.js');
  return faceapiModule;
};

// Pre-load models once globally (face-api loaded only when this widget is used)
let modelsReady = false;
const ensureModels = async () => {
  if (modelsReady) return;
  const faceapi = await getFaceApi();
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  ]);
  modelsReady = true;
};

// ─────────────────────────────────────────────────────────────────────────────

const FaceClockWidget = ({ todayAtt, clockSettings, hasAvatar, onAttUpdated, attLoading }) => {
  // phases: idle | loading | liveness | capturing | verifying | clocking | done | error
  const [phase,    setPhase]    = useState('idle');
  const [action,   setAction]   = useState(null);
  const [message,  setMessage]  = useState('');
  const [liveClockSettings, setLiveClockSettings] = useState(null);
  const [step, setStep] = useState('center'); // center | left | right | done
  const [challengeDir, setChallengeDir] = useState(null); // null until step 2 is chosen
  const [progress, setProgress] = useState(0); // 0 = center, 1 = head turn, 2 = complete
  const [hint,     setHint]     = useState('');
  const [timedOut, setTimedOut] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [windowTick, setWindowTick] = useState(0);

  const videoRef    = useRef(null);
  const canvasRef   = useRef(null);
  const streamRef   = useRef(null);
  const rafRef      = useRef(null);
  const timeoutRef  = useRef(null);
  const countdownRef = useRef(null);
  const stepRef     = useRef('center');   // mirror of step for use inside rAF loop
  const baseXRef    = useRef(null);       // nose X at center baseline
  const actionRef   = useRef(null);       // 'in' | 'out' — stable through async face flow

  // ── Stop camera ────────────────────────────────────────────────────────────
  const stopCamera = useCallback(() => {
    if (rafRef.current)    { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    if (timeoutRef.current){ clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    if (countdownRef.current){ clearInterval(countdownRef.current); countdownRef.current = null; }
    setSecondsLeft(0);
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
    if (videoRef.current)  videoRef.current.srcObject = null;
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  // ── Attach stream after liveness phase renders ─────────────────────────────
  useEffect(() => {
    if (phase === 'liveness' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [phase]);

  // Pre-load models silently on mount
  useEffect(() => { ensureModels().catch(() => {}); }, []);

  const loadClockSettings = useCallback(async () => {
    try {
      const s = await getAttendanceSettings();
      setLiveClockSettings(s);
      return s;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    loadClockSettings();
  }, [loadClockSettings]);

  useEffect(() => {
    const onSettingsEvent = (e) => {
      if (e.detail) {
        setLiveClockSettings(normalizeClockSettings(e.detail));
      } else {
        loadClockSettings();
      }
    };
    window.addEventListener(CLOCK_SETTINGS_UPDATED, onSettingsEvent);
    return () => window.removeEventListener(CLOCK_SETTINGS_UPDATED, onSettingsEvent);
  }, [loadClockSettings]);

  const effectiveClockSettings = normalizeClockSettings(
    liveClockSettings || todayAtt?.clockSettings || clockSettings
  );
  const isSaturdayBreak = todayAtt?.isSaturdayBreak ?? false;
  const onApprovedLeave = todayAtt?.onApprovedLeave ?? false;
  const blockClock = isSaturdayBreak || onApprovedLeave;
  const isDoneToday = !!todayAtt?.clockOut;

  const windowUi = getClockWindowUiState(
    effectiveClockSettings,
    todayAtt,
    new Date(windowTick || Date.now())
  );
  const canClockIn = !blockClock && windowUi.canClockIn;
  const canClockOut = !blockClock && windowUi.canClockOut;
  const restrictionsOn = windowUi.restrictionsOn;

  const showClockInButton = !blockClock && !isDoneToday && windowUi.showClockInButton;
  const showClockOutButton = !blockClock && !isDoneToday && windowUi.showClockOutButton;

  // Re-evaluate allowed windows every 15s so buttons appear when the window opens (EAT)
  useEffect(() => {
    const tickId = setInterval(() => setWindowTick(Date.now()), 15000);
    return () => clearInterval(tickId);
  }, []);

  // Re-check allowed windows + sync with server while idle
  useEffect(() => {
    if (phase !== 'idle') return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setWindowTick((t) => t + 1);
        loadClockSettings();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const id = setInterval(() => {
      setWindowTick((t) => t + 1);
      loadClockSettings();
      if (onAttUpdated) onAttUpdated();
    }, 10000);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [phase, onAttUpdated, loadClockSettings]);

  const AllowedTimesLabel = () => (
    <div className="fcw-allowed-times" aria-label="Allowed attendance times">
      <p className="fcw-allowed-title">
        {restrictionsOn ? 'Allowed times (EAT)' : 'Clock hours (restrictions off)'}
      </p>
      <div className="fcw-allowed-grid">
        <div className="fcw-allowed-item fcw-allowed-item--in" title="Allowed check-in window (EAT)">
          <span className="fcw-allowed-label">Clock In</span>
          <strong>
            {formatClockWindowPlain(
              effectiveClockSettings.clock_in_start,
              effectiveClockSettings.clock_in_end
            )}
          </strong>
        </div>
        <div className="fcw-allowed-item fcw-allowed-item--out" title="Allowed check-out window (EAT)">
          <span className="fcw-allowed-label">Clock Out</span>
          <strong>
            {formatClockWindowPlain(
              effectiveClockSettings.clock_out_start,
              effectiveClockSettings.clock_out_end
            )}
          </strong>
        </div>
      </div>
      {(todayAtt?.clockIn || todayAtt?.clockOut) && (
        <p className="fcw-today-record">
          Today:{' '}
          {todayAtt.clockIn && <strong>{formatEthClockTime(todayAtt.clockIn)}</strong>}
          {todayAtt.clockIn && todayAtt.clockOut && ' – '}
          {todayAtt.clockOut && <strong>{formatEthClockTime(todayAtt.clockOut)}</strong>}
        </p>
      )}
    </div>
  );

  const WindowStatusHint = () => {
    if (!restrictionsOn || blockClock || isDoneToday || !windowUi.statusMessage) return null;
    const s = windowUi.settings;
    const inWin = formatClockWindowPlain(s.clock_in_start, s.clock_in_end);
    const outWin = formatClockWindowPlain(s.clock_out_start, s.clock_out_end);

    let text = '';
    switch (windowUi.statusMessage) {
      case 'waiting-clock-in':
        text = `Clock-in opens at ${formatEthClockTime(s.clock_in_start)} (${inWin}).`;
        break;
      case 'between-windows':
        text = `Clock-in window closed. Please contact HR if you missed the clock-in window. Clock-out opens at ${formatEthClockTime(s.clock_out_start)} (${outWin}).`;
        break;
      case 'windows-ended':
        text = "Today's allowed clock windows have ended. Please contact HR if you missed the clock-in window.";
        break;
      case 'waiting-clock-out':
        text = `You are clocked in. Clock-out opens at ${formatEthClockTime(s.clock_out_start)} (${outWin}).`;
        break;
      case 'clock-out-ended':
        text = 'Clock-out window has ended for today.';
        break;
      default:
        return null;
    }

    return (
      <p className={`fcw-window-hint fcw-window-hint--${windowUi.statusVariant}`} role="status">
        {text}
      </p>
    );
  };

  const ClockActions = ({ withFace }) => (
    <div className="fcw-actions">
      {showClockInButton && (
        <button
          type="button"
          className="fcw-btn fcw-btn-in"
          onClick={() => (withFace ? startFlow('in') : clockInSelf().then(onAttUpdated))}
          disabled={attLoading}
        >
          {withFace && <MdFaceRetouchingNatural aria-hidden />}
          Clock In
        </button>
      )}
      {showClockOutButton && (
        <button
          type="button"
          className="fcw-btn fcw-btn-out"
          onClick={() => (withFace ? startFlow('out') : clockOutSelf().then(onAttUpdated))}
          disabled={attLoading}
        >
          {withFace && <MdFaceRetouchingNatural aria-hidden />}
          Clock Out
        </button>
      )}
      <WindowStatusHint />
    </div>
  );

  // ── Start flow ─────────────────────────────────────────────────────────────
  const startFlow = async (act) => {
    if (act === 'in' && !canClockIn) return;
    if (act === 'out' && !canClockOut) return;
    actionRef.current = act;
    setAction(act);
    setMessage(''); setHint(''); setTimedOut(false);
    setStep('center');
    setProgress(0);
    setChallengeDir(null);
    stepRef.current = 'center';
    baseXRef.current = null;
    setPhase('loading');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setPhase('error'); setMessage('Camera not supported in this browser.'); return;
      }
      setMessage(modelsReady ? 'Starting camera…' : 'Loading models (first time only)…');
      await ensureModels();

      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setPhase('liveness');

      setTimedOut(false);
      setSecondsLeft(Math.ceil(LIVENESS_TIMEOUT_MS / 1000));
      countdownRef.current = setInterval(() => {
        setSecondsLeft((s) => {
          if (s <= 1) {
            if (countdownRef.current) {
              clearInterval(countdownRef.current);
              countdownRef.current = null;
            }
            return 0;
          }
          return s - 1;
        });
      }, 1000);

      timeoutRef.current = setTimeout(() => setTimedOut(true), LIVENESS_TIMEOUT_MS);

      setTimeout(() => { startHeadTracking().catch(() => {}); }, CAMERA_WARMUP_MS);
    } catch {
      setPhase('error'); setMessage('Unable to access camera. Please check permissions.');
    }
  };

  // ── Head movement tracking loop ────────────────────────────────────────────
  const startHeadTracking = async () => {
    const faceapi = await getFaceApi();
    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.35 });
    let centerTimer = null;
    let faceStableSince = null;

    const loop = async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) {
        rafRef.current = requestAnimationFrame(loop); return;
      }

      try {
        const result = await faceapi
          .detectSingleFace(videoRef.current, opts)
          .withFaceLandmarks();

        if (result) {
          const noseTip = result.landmarks.positions[30];
          const noseX   = noseTip.x;
          const current = stepRef.current;

          if (current === 'center') {
            setHint('Look straight at the camera — hold still');
            if (baseXRef.current === null) {
              baseXRef.current = noseX;
            }
            if (!faceStableSince) faceStableSince = Date.now();
            const stableMs = Date.now() - faceStableSince;
            if (!centerTimer && stableMs >= FACE_STABLE_MS) {
              centerTimer = setTimeout(() => {
                const dir = Math.random() < 0.5 ? 'left' : 'right';
                stepRef.current = dir;
                setStep(dir);
                setChallengeDir(dir);
                setProgress(1);
                setHint(
                  dir === 'left'
                    ? '↩ Turn your head slightly to the LEFT'
                    : '↪ Turn your head slightly to the RIGHT'
                );
              }, CENTER_HOLD_MS);
            }

          } else if (current === 'left') {
            setHint('↩ Turn your head slightly to the LEFT');
            if (baseXRef.current !== null && noseX < baseXRef.current - MOVE_THRESHOLD) {
              stepRef.current = 'done';
              setStep('done');
              setProgress(2);
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
              if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
              }
              setTimeout(() => captureAndVerify(), POST_TURN_CAPTURE_MS);
              return;
            }

          } else if (current === 'right') {
            setHint('↪ Turn your head slightly to the RIGHT');
            if (baseXRef.current !== null && noseX > baseXRef.current + MOVE_THRESHOLD) {
              stepRef.current = 'done';
              setStep('done');
              setProgress(2);
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
              if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
              }
              setTimeout(() => captureAndVerify(), POST_TURN_CAPTURE_MS);
              return;
            }
          }
        } else {
          faceStableSince = null;
          if (centerTimer) {
            clearTimeout(centerTimer);
            centerTimer = null;
          }
          if (stepRef.current === 'center') {
            baseXRef.current = null;
          }
          setHint('No face detected — move closer and face the camera');
        }
      } catch { /* ignore per-frame errors */ }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
  };

  // ── Capture best frame and verify ─────────────────────────────────────────
  const captureAndVerify = async () => {
    const video  = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const srcW = video.videoWidth || 640;
    const srcH = video.videoHeight || 480;
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    canvas.width = Math.round(srcW * scale);
    canvas.height = Math.round(srcH * scale);
    const ctx = canvas.getContext('2d');

    let bestImage = null;
    let bestScore = -1;
    const faceapi = await getFaceApi();
    const opts = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });

    for (let i = 0; i < CAPTURE_FRAMES; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 200));
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = canvas.toDataURL('image/jpeg', 0.8);
      try {
        const img = new Image();
        img.src = frame;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        const det = await faceapi.detectSingleFace(img, opts);
        if (det && det.score > bestScore) {
          bestScore = det.score;
          bestImage = frame;
        }
      } catch { /* skip frame */ }
    }

    stopCamera();

    if (!bestImage) {
      setPhase('error');
      setMessage('No face detected in the captured image. Please try again with better lighting.');
      return;
    }

    setPhase('verifying');
    setMessage('Verifying your identity…');

    try {
      const result = await verifyFace(bestImage);
      if (result.fallback) { await clientSideFallback(bestImage); return; }
      if (!result.verified) {
        setPhase('error');
        setMessage(result.message || 'Face not recognized. Please try again.');
        return;
      }
      await doClockAction();
    } catch (err) {
      setPhase('error'); setMessage(err.message || 'Verification failed. Please try again.');
    }
  };

  // ── Client-side fallback ───────────────────────────────────────────────────
  const clientSideFallback = async (faceImage) => {
    try {
      setMessage('Running local face verification…');
      const faceapi = await getFaceApi();
      const opts     = new faceapi.TinyFaceDetectorOptions();
      const username = JSON.parse(sessionStorage.getItem('userData') || '{}').username;

      const avatarRes = await fetch(
        `${import.meta.env.VITE_API_BASE || '/api'}/employee/avatar/${encodeURIComponent(username)}?format=json`,
        { credentials: 'include', headers: { Accept: 'application/json' } }
      );
      if (!avatarRes.ok) {
        setPhase('error');
        setMessage('Could not load your enrolled photo. Please contact HR.');
        return;
      }
      const avatarJson = await avatarRes.json();
      const enrolledSrc = avatarJson?.data?.avatar || avatarJson?.data?.avatarUrl;
      if (!enrolledSrc) { setPhase('error'); setMessage('No face photo enrolled. Please contact HR.'); return; }

      const storedImg = new Image();
      storedImg.src = enrolledSrc;
      await new Promise((res, rej) => { storedImg.onload = res; storedImg.onerror = rej; });
      const storedResult = await faceapi.detectSingleFace(storedImg, opts).withFaceLandmarks().withFaceDescriptor();
      if (!storedResult) { setPhase('error'); setMessage('No face in stored photo. Please re-enroll.'); return; }

      const liveImg = new Image(); liveImg.src = faceImage;
      await new Promise((res, rej) => { liveImg.onload = res; liveImg.onerror = rej; });
      const liveResult = await faceapi.detectSingleFace(liveImg, opts).withFaceLandmarks().withFaceDescriptor();
      if (!liveResult) { setPhase('error'); setMessage('No face detected. Make sure your face is visible.'); return; }

      const distance = faceapi.euclideanDistance(storedResult.descriptor, liveResult.descriptor);
      if (distance > 0.55) { setPhase('error'); setMessage('Face not recognized. Please try again.'); return; }

      await doClockAction();
    } catch (err) {
      setPhase('error'); setMessage(err.message || 'Face verification failed.');
    }
  };

  // ── Clock action ───────────────────────────────────────────────────────────
  const doClockAction = async () => {
    const act = actionRef.current;
    if (act !== 'in' && act !== 'out') {
      setPhase('error');
      setMessage('Session expired. Please close and tap Clock In or Clock Out again.');
      return;
    }
    setPhase('clocking');
    setMessage(act === 'in' ? 'Clocking in…' : 'Clocking out…');
    try {
      if (act === 'in') await clockInSelf();
      else await clockOutSelf();
      let timeLabel = '';
      try {
        await loadClockSettings();
        const att = await getSelfTodayAttendance();
        const t = act === 'in' ? att?.clockIn : att?.clockOut;
        if (t) timeLabel = ` · ${formatEthClockTime(t)} (EAT)`;
      } catch { /* optional */ }
      setPhase('done');
      setMessage(
        act === 'in'
          ? `✓ Clocked in successfully!${timeLabel}`
          : `✓ Clocked out successfully!${timeLabel}`
      );
      if (onAttUpdated) onAttUpdated();
    } catch (err) {
      setPhase('error'); setMessage(err.message || 'Clock action failed.');
    }
  };

  const reset = () => {
    stopCamera();
    actionRef.current = null;
    setPhase('idle'); setMessage(''); setAction(null);
    setStep('center');
    setProgress(0);
    setChallengeDir(null);
    setHint('');
    setTimedOut(false);
    stepRef.current = 'center';
    baseXRef.current = null;
  };

  const BlockedMessage = () => {
    if (onApprovedLeave) {
      return (
        <span className="fcw-window-closed">
          {todayAtt?.leaveMessage || 'You are on approved leave today. Clock-in and clock-out are disabled.'}
        </span>
      );
    }
    if (isSaturdayBreak) {
      return (
        <span className="fcw-window-closed">
          Saturday is your weekly rest day — you are marked Present (no clock-in required).
        </span>
      );
    }
    return null;
  };

  // ── No avatar enrolled ─────────────────────────────────────────────────────
  if (!hasAvatar) {
    return (
      <div className="fcw-fallback">
        {!blockClock && !isDoneToday && (
          <div className="fcw-idle-panel">
            <AllowedTimesLabel />
            <ClockActions withFace={false} />
          </div>
        )}
        {blockClock && <BlockedMessage />}
        {isDoneToday && !blockClock && <span className="fcw-done-badge">✓ Done for today</span>}
      </div>
    );
  }

  if (blockClock) {
    return (
      <div className="fcw-root">
        <BlockedMessage />
      </div>
    );
  }

  if (isDoneToday) {
    return (
      <div className="fcw-root fcw-root--done">
        <div className="fcw-done-banner">
          <span className="fcw-done-badge">✓ Done for today</span>
        </div>
        <AllowedTimesLabel />
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="fcw-root">

      {/* Idle */}
      {phase === 'idle' && (
        <div className="fcw-idle-panel">
          <AllowedTimesLabel />
          <ClockActions withFace />
        </div>
      )}

      {/* Loading */}
      {phase === 'loading' && (
        <div className="fcw-processing">
          <FaSpinner className="fcw-spinner" />
          <p>{message || 'Preparing…'}</p>
        </div>
      )}

      {/* Liveness — head movement */}
      {phase === 'liveness' && (
        <div className="fcw-camera-wrap">
          <div className="fcw-video-container">
            <video ref={videoRef} autoPlay muted playsInline className="fcw-video" />
            <div className="fcw-face-guide" />
          </div>

          {!timedOut ? (
            <div className="fcw-liveness-prompt">
              <p className={`fcw-action-badge ${action === 'in' ? 'in' : 'out'}`}>
                {action === 'in' ? 'Clock IN' : 'Clock OUT'}
              </p>
              <p className="fcw-liveness-title">Liveness Check</p>
              <p className="fcw-hint">{hint || 'Detecting face…'}</p>
              {secondsLeft > 0 && (
                <p className="fcw-time-remaining" aria-live="polite">
                  {secondsLeft}s remaining to complete verification
                </p>
              )}

              {/* Step progress: 1 = straight, 2 = random left or right */}
              <div className="fcw-steps">
                <div className={`fcw-step ${progress >= 1 ? 'done' : step === 'center' ? 'active' : ''}`}>
                  <span>1</span> Straight
                </div>
                <div className="fcw-step-line" />
                <div
                  className={`fcw-step fcw-step-challenge ${
                    progress >= 2 ? 'done' : step === 'left' || step === 'right' ? 'active' : ''
                  }`}
                >
                  <span>2</span>
                  {challengeDir === 'left'
                    ? 'Left'
                    : challengeDir === 'right'
                      ? 'Right'
                      : '…'}
                </div>
              </div>
              {!challengeDir && step === 'center' && (
                <p className="fcw-challenge-note">Step 2 direction will appear after you look straight.</p>
              )}
            </div>
          ) : (
            <div className="fcw-timeout-msg">
              <p>⚠ Verification timed out ({Math.round(LIVENESS_TIMEOUT_MS / 1000)}s)</p>
              <ul>
                <li>Move closer to the camera</li>
                <li>Ensure your face is fully visible</li>
                <li>Improve lighting — face a light source</li>
                <li>Look straight for a few seconds, then turn your head when prompted</li>
                <li>When prompted, turn your head clearly in the shown direction</li>
              </ul>
              <button className="fcw-btn fcw-btn-retry" onClick={reset}>Try Again</button>
            </div>
          )}

          {!timedOut && (
            <button className="fcw-btn fcw-btn-cancel" onClick={reset}>
              <FaStop /> Cancel
            </button>
          )}
        </div>
      )}

      {/* Processing */}
      {(phase === 'capturing' || phase === 'verifying' || phase === 'clocking') && (
        <div className="fcw-processing">
          <FaSpinner className="fcw-spinner" />
          <p>{message || 'Processing…'}</p>
        </div>
      )}

      {/* Success */}
      {phase === 'done' && (
        <div className="fcw-result success">
          <FaCheckCircle />
          <p>{message}</p>
        </div>
      )}

      {/* Error */}
      {phase === 'error' && (
        <div className="fcw-result error">
          <FaTimesCircle />
          <p>{message}</p>
          <button className="fcw-btn fcw-btn-retry" onClick={reset}>Try Again</button>
        </div>
      )}

      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

export default FaceClockWidget;
