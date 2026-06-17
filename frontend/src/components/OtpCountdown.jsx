import { useState, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import api from '../services/api';

/**
 * OtpCountdown — Live OTP Expiry Timer
 *
 * Fetches OTP expiry from the server once, then counts down locally every second.
 * Shows a progress bar that turns red when < 2 minutes remain.
 * Fires onExpire when the timer reaches zero.
 *
 * Props:
 *   electionId  — Required to call the otp-status endpoint
 *   onExpire    — Callback when OTP expires (e.g., trigger logout)
 *   className   — Optional wrapper class
 */
const OtpCountdown = ({ electionId, onExpire, className = '' }) => {
    const [expiryMs, setExpiryMs] = useState(null);   // total remaining ms at mount
    const [remaining, setRemaining] = useState(null);  // current remaining ms
    const [loading, setLoading] = useState(true);
    const [expired, setExpired] = useState(false);
    const [fetchError, setFetchError] = useState(false);

    const handleExpire = useCallback(() => {
        setExpired(true);
        if (onExpire) onExpire();
    }, [onExpire]);

    // Fetch OTP expiry from backend on mount
    useEffect(() => {
        if (!electionId) return;

        const fetchOtpStatus = async () => {
            try {
                const res = await api.get(`/election/${electionId}/otp-status`);
                if (res.data.expired) {
                    setExpired(true);
                    if (onExpire) onExpire();
                } else {
                    setExpiryMs(res.data.remainingMs);
                    setRemaining(res.data.remainingMs);
                }
            } catch {
                // If endpoint fails, show a fallback static message
                setFetchError(true);
            } finally {
                setLoading(false);
            }
        };

        fetchOtpStatus();
    }, [electionId, onExpire]);

    // Count down every second once we have expiryMs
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
    const barColor = isCritical ? '#ef4444' : remaining < 5 * 60 * 1000 ? '#f59e0b' : '#22c55e';

    // ── Render: Loading ───────────────────────────────────────────────────────
    if (loading) {
        return (
            <div className={className} style={wrapStyle}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Checking OTP validity…</span>
            </div>
        );
    }

    // ── Render: Fetch failed (graceful fallback) ───────────────────────────
    if (fetchError) {
        return (
            <div className={className} style={{ ...wrapStyle, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                <ShieldCheck size={14} style={{ flexShrink: 0 }} />
                <span>🕒 Your OTP expires in 10 minutes</span>
            </div>
        );
    }

    // ── Render: Expired ───────────────────────────────────────────────────────
    if (expired) {
        return (
            <div className={className} style={{ ...wrapStyle, color: '#ef4444' }}>
                <ShieldAlert size={14} style={{ flexShrink: 0 }} />
                <span style={{ fontWeight: 700 }}>OTP Expired — Session ending…</span>
            </div>
        );
    }

    // ── Render: Live countdown ────────────────────────────────────────────────
    return (
        <div className={className} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={wrapStyle}>
                <ShieldCheck size={14} style={{ color: barColor, flexShrink: 0 }} />
                <span style={{ fontSize: '0.82rem', fontWeight: 600, color: isCritical ? '#ef4444' : 'var(--primary)' }}>
                    OTP expires in{' '}
                    <span
                        style={{
                            fontFamily: "'DM Mono', 'Courier New', monospace",
                            fontWeight: 800,
                            fontSize: '0.9rem',
                            color: barColor,
                        }}
                    >
                        {fmt(remaining)}
                    </span>
                    {isCritical && (
                        <span
                            style={{
                                marginLeft: '0.4rem',
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                padding: '1px 5px',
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
            <div
                style={{
                    height: '3px',
                    background: 'rgba(0,0,0,0.08)',
                    borderRadius: '9999px',
                    overflow: 'hidden',
                }}
            >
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

const wrapStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
};

OtpCountdown.propTypes = {
    electionId: PropTypes.string.isRequired,
    onExpire: PropTypes.func,
    className: PropTypes.string,
};

export default OtpCountdown;
