/**
 * FaceVerification.jsx
 * 2FA face capture component — shown after OTP is verified.
 * Uses react-webcam to capture a frame and sends it to /api/face/verify.
 *
 * Props:
 *   onSuccess: () => void  — called when face is verified, navigate to voting
 *   onFailure: () => void  — called on repeated failure (optional fallback)
 */

import { useRef, useState, useCallback, useEffect } from 'react';
import Webcam from 'react-webcam';
import axios from 'axios';

const MAX_ATTEMPTS = 3;

const STATE = {
  IDLE: 'idle',
  CAPTURING: 'capturing',
  LOADING: 'loading',
  SUCCESS: 'success',
  FAILED: 'failed',
  ERROR: 'error',
};

export default function FaceVerification({ onSuccess, onFailure }) {
  const webcamRef = useRef(null);
  const [status, setStatus] = useState(STATE.IDLE);
  const [message, setMessage] = useState('');
  const [confidence, setConfidence] = useState(null);
  const [attempts, setAttempts] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [countdown, setCountdown] = useState(null);

  // Auto-start countdown when camera is ready
  useEffect(() => {
    if (cameraReady && status === STATE.IDLE) {
      startCountdown();
    }
  }, [cameraReady]);

  const startCountdown = () => {
    setStatus(STATE.CAPTURING);
    setCountdown(3);
    let count = 3;
    const timer = setInterval(() => {
      count -= 1;
      setCountdown(count);
      if (count === 0) {
        clearInterval(timer);
        setCountdown(null);
        capture();
      }
    }, 1000);
  };

  const capture = useCallback(async () => {
    if (!webcamRef.current) return;

    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) {
      setStatus(STATE.ERROR);
      setMessage('Could not capture image. Please allow camera access and try again.');
      return;
    }

    setStatus(STATE.LOADING);
    setMessage('Verifying your face...');

    try {
      const token = localStorage.getItem('token'); // your JWT token key
      const response = await axios.post(
        '/api/face/verify',
        { capturedImage: imageSrc },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const { verified, confidence: conf, message: msg } = response.data;

      if (verified) {
        setStatus(STATE.SUCCESS);
        setConfidence(conf);
        setMessage('Identity confirmed! Redirecting...');
        setTimeout(() => onSuccess?.(), 1500);
      } else {
        handleFailedAttempt(msg || 'Face not recognised. Please try again.');
        setConfidence(conf);
      }
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        'Verification failed. Check your connection and try again.';
      handleFailedAttempt(errMsg);
    }
  }, [attempts, onSuccess]);

  const handleFailedAttempt = (msg) => {
    const newAttempts = attempts + 1;
    setAttempts(newAttempts);

    if (newAttempts >= MAX_ATTEMPTS) {
      setStatus(STATE.FAILED);
      setMessage('Too many failed attempts. Please contact your commissioner administrator.');
      onFailure?.();
    } else {
      setStatus(STATE.ERROR);
      setMessage(`${msg} (${MAX_ATTEMPTS - newAttempts} attempt${MAX_ATTEMPTS - newAttempts !== 1 ? 's' : ''} remaining)`);
    }
  };

  const handleRetry = () => {
    setStatus(STATE.IDLE);
    setMessage('');
    setConfidence(null);
    setTimeout(() => startCountdown(), 300);
  };

  const videoConstraints = {
    width: 480,
    height: 360,
    facingMode: 'user',
  };

  const isTerminal = status === STATE.SUCCESS || status === STATE.FAILED;

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        {/* Header */}
        <div style={styles.header}>
          <div style={styles.iconWrap}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
              <circle cx="12" cy="9" r="2.5"/>
            </svg>
          </div>
          <div>
            <h2 style={styles.title}>Face Verification</h2>
            <p style={styles.subtitle}>Step 3 of 3 — Biometric Authentication</p>
          </div>
        </div>

        {/* Progress bar */}
        <div style={styles.progressTrack}>
          <div style={{
            ...styles.progressFill,
            width: status === STATE.SUCCESS ? '100%' : status === STATE.LOADING ? '66%' : '33%',
          }} />
        </div>

        {/* Camera area */}
        <div style={styles.cameraWrap}>
          {!isTerminal && (
            <>
              <Webcam
                ref={webcamRef}
                audio={false}
                screenshotFormat="image/jpeg"
                videoConstraints={videoConstraints}
                onUserMedia={() => setCameraReady(true)}
                onUserMediaError={() => {
                  setStatus(STATE.ERROR);
                  setMessage('Camera access denied. Please enable camera permissions.');
                }}
                style={styles.webcam}
              />

              {/* Face guide overlay */}
              <div style={styles.overlay}>
                <div style={{
                  ...styles.faceGuide,
                  borderColor: status === STATE.LOADING
                    ? '#f59e0b'
                    : status === STATE.ERROR
                    ? '#ef4444'
                    : '#22c55e',
                  boxShadow: `0 0 0 2px ${
                    status === STATE.LOADING ? '#f59e0b40'
                    : status === STATE.ERROR ? '#ef444440'
                    : '#22c55e40'
                  }`,
                }} />

                {/* Corner accents */}
                {['tl', 'tr', 'bl', 'br'].map((pos) => (
                  <div key={pos} style={{ ...styles.corner, ...cornerPos[pos] }} />
                ))}

                {/* Countdown badge */}
                {countdown !== null && (
                  <div style={styles.countdownBadge}>{countdown}</div>
                )}
              </div>

              {/* Scanning animation */}
              {status === STATE.LOADING && (
                <div style={styles.scanLine} />
              )}
            </>
          )}

          {/* Success state */}
          {status === STATE.SUCCESS && (
            <div style={styles.resultBox('#16a34a', '#f0fdf4')}>
              <div style={styles.resultIcon}>✓</div>
              <p style={styles.resultTitle}>Identity Verified</p>
              {confidence !== null && (
                <p style={styles.resultSub}>Confidence: {(confidence * 100).toFixed(1)}%</p>
              )}
            </div>
          )}

          {/* Failed state */}
          {status === STATE.FAILED && (
            <div style={styles.resultBox('#dc2626', '#fef2f2')}>
              <div style={{ ...styles.resultIcon, color: '#dc2626' }}>✗</div>
              <p style={{ ...styles.resultTitle, color: '#dc2626' }}>Verification Failed</p>
            </div>
          )}
        </div>

        {/* Status message */}
        {message && (
          <div style={{
            ...styles.messageBox,
            background: status === STATE.SUCCESS ? '#f0fdf4'
              : status === STATE.ERROR || status === STATE.FAILED ? '#fef2f2'
              : '#fffbeb',
            borderColor: status === STATE.SUCCESS ? '#22c55e'
              : status === STATE.ERROR || status === STATE.FAILED ? '#ef4444'
              : '#f59e0b',
            color: status === STATE.SUCCESS ? '#16a34a'
              : status === STATE.ERROR || status === STATE.FAILED ? '#dc2626'
              : '#92400e',
          }}>
            <span style={styles.messageIcon}>
              {status === STATE.SUCCESS ? '✓' : status === STATE.LOADING ? '⏳' : '⚠'}
            </span>
            {message}
          </div>
        )}

        {/* Instructions */}
        {(status === STATE.IDLE || status === STATE.CAPTURING) && cameraReady && (
          <ul style={styles.tips}>
            <li>Centre your face within the oval guide</li>
            <li>Ensure good lighting — avoid backlighting</li>
            <li>Remove glasses or hats if recognition fails</li>
          </ul>
        )}

        {/* Actions */}
        <div style={styles.actions}>
          {(status === STATE.ERROR) && attempts < MAX_ATTEMPTS && (
            <button style={styles.btnPrimary} onClick={handleRetry}>
              Try Again
            </button>
          )}
          {status === STATE.IDLE && cameraReady && (
            <button style={styles.btnPrimary} onClick={startCountdown}>
              Start Verification
            </button>
          )}
          {status === STATE.LOADING && (
            <button style={{ ...styles.btnPrimary, opacity: 0.6, cursor: 'not-allowed' }} disabled>
              <span style={styles.spinner} /> Verifying...
            </button>
          )}
        </div>

        {/* Attempt dots */}
        {attempts > 0 && !isTerminal && (
          <div style={styles.attemptDots}>
            {Array.from({ length: MAX_ATTEMPTS }).map((_, i) => (
              <div key={i} style={{
                ...styles.dot,
                background: i < attempts ? '#ef4444' : '#e5e7eb',
              }} />
            ))}
          </div>
        )}

        <p style={styles.footer}>
          🔒 Biometric data is processed securely and never stored as an image
        </p>
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
    fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
    padding: '24px',
  },
  card: {
    background: '#ffffff',
    borderRadius: '20px',
    padding: '36px',
    width: '100%',
    maxWidth: '520px',
    boxShadow: '0 25px 60px rgba(0,0,0,0.4)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    marginBottom: '20px',
  },
  iconWrap: {
    width: '52px',
    height: '52px',
    borderRadius: '14px',
    background: 'linear-gradient(135deg, #1e40af, #3b82f6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: '#fff',
    flexShrink: 0,
  },
  title: {
    margin: 0,
    fontSize: '22px',
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: '-0.3px',
  },
  subtitle: {
    margin: '2px 0 0',
    fontSize: '13px',
    color: '#64748b',
  },
  progressTrack: {
    height: '4px',
    background: '#e2e8f0',
    borderRadius: '99px',
    marginBottom: '24px',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    background: 'linear-gradient(90deg, #1e40af, #3b82f6)',
    borderRadius: '99px',
    transition: 'width 0.6s ease',
  },
  cameraWrap: {
    position: 'relative',
    borderRadius: '16px',
    overflow: 'hidden',
    background: '#0f172a',
    aspectRatio: '4/3',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '16px',
  },
  webcam: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block',
  },
  overlay: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  faceGuide: {
    width: '180px',
    height: '220px',
    borderRadius: '50%',
    border: '2.5px solid',
    transition: 'border-color 0.3s, box-shadow 0.3s',
  },
  corner: {
    position: 'absolute',
    width: '20px',
    height: '20px',
    border: '3px solid #3b82f6',
  },
  countdownBadge: {
    position: 'absolute',
    bottom: '16px',
    background: 'rgba(0,0,0,0.7)',
    color: '#fff',
    borderRadius: '50%',
    width: '44px',
    height: '44px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '22px',
    fontWeight: '800',
  },
  scanLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: '2px',
    background: 'linear-gradient(90deg, transparent, #3b82f6, transparent)',
    animation: 'scan 1.5s ease-in-out infinite',
    top: '30%',
  },
  resultBox: (borderColor, bg) => ({
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '32px',
    width: '100%',
    background: bg,
  }),
  resultIcon: {
    fontSize: '52px',
    color: '#16a34a',
    lineHeight: 1,
  },
  resultTitle: {
    margin: 0,
    fontSize: '20px',
    fontWeight: '700',
    color: '#0f172a',
  },
  resultSub: {
    margin: 0,
    fontSize: '14px',
    color: '#64748b',
  },
  messageBox: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    padding: '12px 16px',
    borderRadius: '10px',
    border: '1px solid',
    fontSize: '14px',
    lineHeight: '1.5',
    marginBottom: '12px',
  },
  messageIcon: {
    flexShrink: 0,
    fontSize: '16px',
  },
  tips: {
    margin: '0 0 16px',
    paddingLeft: '20px',
    fontSize: '13px',
    color: '#64748b',
    lineHeight: '1.8',
  },
  actions: {
    display: 'flex',
    gap: '12px',
    marginBottom: '12px',
  },
  btnPrimary: {
    flex: 1,
    padding: '13px',
    borderRadius: '10px',
    border: 'none',
    background: 'linear-gradient(135deg, #1e40af, #3b82f6)',
    color: '#fff',
    fontWeight: '600',
    fontSize: '15px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    transition: 'opacity 0.2s',
  },
  spinner: {
    width: '16px',
    height: '16px',
    border: '2px solid rgba(255,255,255,0.3)',
    borderTopColor: '#fff',
    borderRadius: '50%',
    animation: 'spin 0.7s linear infinite',
    display: 'inline-block',
  },
  attemptDots: {
    display: 'flex',
    gap: '6px',
    justifyContent: 'center',
    marginBottom: '12px',
  },
  dot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    transition: 'background 0.3s',
  },
  footer: {
    margin: 0,
    textAlign: 'center',
    fontSize: '12px',
    color: '#94a3b8',
  },
};

const cornerPos = {
  tl: { top: '18px', left: '18px', borderRight: 'none', borderBottom: 'none' },
  tr: { top: '18px', right: '18px', borderLeft: 'none', borderBottom: 'none' },
  bl: { bottom: '18px', left: '18px', borderRight: 'none', borderTop: 'none' },
  br: { bottom: '18px', right: '18px', borderLeft: 'none', borderTop: 'none' },
};