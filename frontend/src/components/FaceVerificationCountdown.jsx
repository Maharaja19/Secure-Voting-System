import { useState, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import { ScanFace, AlertTriangle } from 'lucide-react';
import api from '../services/api';

/**
 * FaceVerificationCountdown — Live Face Verification Session Timer
 *
 * Fetches face verification expiry from the server once, then counts down
 * locally every second. Turns red when < 2 minutes remain.
 * Fires onExpire when session expires so the parent can reset verification state.
 *
 * Props:
 *   electionId  — Required to call the face-status endpoint
 *   onExpire    — Callback when session expires (trigger re-verification prompt)
 *   className   — Optional wrapper class
 */
const FaceVerificationCountdown = ({ electionId, onExpire, className = '' }) => {
    const [expiryMs, setExpiryMs] = useState(null);
    const [remaining, setRemaining] = useState(null);
    const [loading, setLoading] = useState(true);
    const [expired, setExpired] = useState(false);
    const [fetchError, setFetchError] = useState(false);
    const [faceVerified, setFaceVerified] = useState(false);

    const handleExpire = useCallback(() => {
        setExpired(true);
        if (onExpire) onExpire();
    }, [onExpire]);

    // Fetch face status on mount
    useEffect(() => {
        if (!electionId) return;

        const fetchFaceStatus = async () => {
            try {
                const res = await api.get(`/election/${electionId}/face-status`);
                setFaceVerified(res.data.faceVerified);

                if (!res.data.faceVerified) {
                    // Not verified — don't show countdown
                    setLoading(false);
                    return;
                }

                if (res.data.remainingMs <= 0) {
                    setExpired(true);
                    if (onExpire) onExpire();
                } else {
                    setExpiryMs(res.data.remainingMs);
                    setRemaining(res.data.remainingMs);
                }
            } catch {
                setFetchError(true);
            } finally {
                setLoading(false);
            }
        };

        fetchFaceStatus();
    }, [electionId, onExpire]);

    // Count down every second
    useEffect(() => {
        if (remaining === null || expired) return;

        if (remaining <= 0) {
            handleExpire();
            return;
        }

        const timer = setInterval(() => {
            setRemaining(prev => {
                if (prev <= 1000) {
                    clearInterval(timer);
                    handleExpire();
                    return 0;
                }
                return prev - 1000;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [remaining, expired, handleExpire]);

    // ── Helpers ──────────────────────────────────────────────────────────────
    const fmt = (ms) => {
        if (ms === null) return '--:--';
        const totalSec = Math.max(0, Math.floor(ms / 1000));
        const m = Math.floor(totalSec / 60).toString().padStart(2, '0');
        const s = (totalSec % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    };

    const isCritical = remaining !== null && remaining < 2 * 60 * 1000;
    const progressPct = expiryMs ? Math.max(0, (remaining / expiryMs) * 100) : 0;
    const barColor = isCritical ? '#ef4444' : remaining < 5 * 60 * 1000 ? '#f59e0b' : '#3b82f6';

    // Don't render if loading, error, or face not verified
    if (loading || fetchError || !faceVerified) return null;

    // ── Expired state ─────────────────────────────────────────────────────────
    if (expired) {
        return (
            <div
                className={className}
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.4rem 0.75rem',
                    borderRadius: 'var(--radius-full, 9999px)',
                    background: 'rgba(239,68,68,0.1)',
                    border: '1px solid rgba(239,68,68,0.3)',
                    color: '#ef4444',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                }}
            >
                <AlertTriangle size={13} />
                <span>Face Session Expired — Re-verify required</span>
            </div>
        );
    }

    // ── Live countdown ────────────────────────────────────────────────────────
    return (
        <div className={className} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.35rem 0.75rem',
                    borderRadius: 'var(--radius-full, 9999px)',
                    background: isCritical ? 'rgba(239,68,68,0.08)' : 'rgba(59,130,246,0.08)',
                    border: `1px solid ${isCritical ? 'rgba(239,68,68,0.25)' : 'rgba(59,130,246,0.2)'}`,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    color: isCritical ? '#ef4444' : '#3b82f6',
                    transition: 'all 0.5s ease',
                    animation: isCritical ? 'urgencyPulse 1s ease-in-out infinite' : undefined,
                }}
            >
                <ScanFace size={13} style={{ flexShrink: 0 }} />
                <span>
                    Face session:{' '}
                    <span
                        style={{
                            fontFamily: "'DM Mono', 'Courier New', monospace",
                            fontWeight: 800,
                            fontSize: '0.85rem',
                            color: barColor,
                        }}
                    >
                        {fmt(remaining)}
                    </span>
                    {isCritical && (
                        <span
                            style={{
                                marginLeft: '0.35rem',
                                fontSize: '0.6rem',
                                fontWeight: 800,
                                padding: '1px 4px',
                                borderRadius: '3px',
                                background: '#ef4444',
                                color: '#fff',
                                letterSpacing: '0.05em',
                                textTransform: 'uppercase',
                                verticalAlign: 'middle',
                            }}
                        >
                            EXPIRING
                        </span>
                    )}
                </span>
            </div>

            {/* Progress bar */}
            <div style={{ height: '2px', background: 'rgba(0,0,0,0.07)', borderRadius: '9999px', overflow: 'hidden' }}>
                <div
                    style={{
                        height: '100%',
                        width: `${progressPct}%`,
                        background: barColor,
                        borderRadius: '9999px',
                        transition: 'width 1s linear, background 0.5s ease',
                    }}
                />
            </div>
        </div>
    );
};

FaceVerificationCountdown.propTypes = {
    electionId: PropTypes.string.isRequired,
    onExpire: PropTypes.func,
    className: PropTypes.string,
};

export default FaceVerificationCountdown;
