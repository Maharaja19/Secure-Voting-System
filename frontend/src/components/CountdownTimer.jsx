import { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { Clock, Timer, CheckCircle2 } from 'lucide-react';
import styles from '../styles/Election.module.css';
import { getRemainingTime } from '../utils/timeUtilsFrontend';

/**
 * CountdownTimer — Election-Phase-Aware Countdown
 *
 * Props:
 *   targetDate   — The datetime to count down to (string | Date)
 *   onComplete   — Callback fired when timer reaches zero
 *   label        — Override display label (optional)
 *   phase        — "before" | "during" | "after" | null
 *                  "before" → "Starts In"  (upcoming election)
 *                  "during" → "Ends In"    (live election, with urgency at < 30 min)
 *                  "after"  → "Election Closed" (static badge, no countdown)
 *                  null/undefined → use `label` prop
 */
const URGENCY_MINUTES = 30;
const CRITICAL_MINUTES = 5;

const CountdownTimer = ({ targetDate, onComplete, label, phase }) => {
    const [timeLeft, setTimeLeft] = useState(null);
    const [isComplete, setIsComplete] = useState(false);

    // Determine display label from phase
    const resolvedLabel = label ?? (
        phase === 'before' ? 'Starts In' :
        phase === 'during' ? 'Ends In' :
        'Time Remaining'
    );

    useEffect(() => {
        // "after" phase — static, no interval needed
        if (phase === 'after') {
            setIsComplete(true);
            return;
        }

        const calculateTimeLeft = () => {
            const remaining = getRemainingTime(targetDate);
            if (remaining.totalMs <= 0) {
                setIsComplete(true);
                if (onComplete) onComplete();
                return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };
            }
            return remaining;
        };

        setIsComplete(false);
        setTimeLeft(calculateTimeLeft());

        const timer = setInterval(() => {
            const newTimeLeft = calculateTimeLeft();
            setTimeLeft(newTimeLeft);

            if (newTimeLeft.totalMs <= 0) {
                setIsComplete(true);
                if (onComplete) onComplete();
                clearInterval(timer);
            }
        }, 1000);

        return () => clearInterval(timer);
    }, [targetDate, onComplete, phase]);

    // ── Closed badge (phase="after" or timer complete for during/before) ───
    if (isComplete || phase === 'after') {
        return (
            <div
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.5rem 1rem',
                    borderRadius: 'var(--radius-full, 9999px)',
                    background: 'rgba(107,114,128,0.12)',
                    border: '1px solid rgba(107,114,128,0.25)',
                    color: 'var(--text-secondary)',
                    fontWeight: 700,
                    fontSize: '0.875rem',
                }}
            >
                <CheckCircle2 size={15} />
                <span>Election Closed</span>
            </div>
        );
    }

    if (!timeLeft) return null;

    const { days, hours, minutes, seconds, totalMs } = timeLeft;
    const totalMinutesLeft = Math.floor(totalMs / 60000);
    const isUrgent   = phase === 'during' && totalMinutesLeft < URGENCY_MINUTES;
    const isCritical = phase === 'during' && totalMinutesLeft < CRITICAL_MINUTES;

    const accentColor = isCritical ? '#ef4444' : isUrgent ? '#f59e0b' : 'var(--primary, #6366f1)';
    const bgColor     = isCritical ? 'rgba(239,68,68,0.08)' : isUrgent ? 'rgba(245,158,11,0.08)' : 'transparent';

    return (
        <div
            className={styles.countdownContainer}
            style={{
                background: bgColor,
                borderRadius: 'var(--radius-md)',
                padding: (isUrgent || isCritical) ? '0.75rem 1rem' : undefined,
                animation: isCritical ? 'urgencyPulse 1s ease-in-out infinite' : undefined,
                transition: 'background 0.5s ease',
            }}
        >
            {/* Label row */}
            <div className={styles.countdownLabel} style={{ color: accentColor }}>
                {isCritical ? (
                    <Timer size={16} style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                    <Clock size={16} />
                )}
                <span style={{ fontWeight: 700 }}>{resolvedLabel}</span>
                {isUrgent && (
                    <span
                        style={{
                            fontSize: '0.65rem',
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: '4px',
                            background: accentColor,
                            color: '#fff',
                            letterSpacing: '0.05em',
                            textTransform: 'uppercase',
                            marginLeft: '0.25rem',
                        }}
                    >
                        {isCritical ? 'CRITICAL' : 'URGENT'}
                    </span>
                )}
            </div>

            {/* Digit blocks */}
            <div className={styles.countdownValues}>
                {days > 0 && (
                    <DigitBlock value={days} unit="DAYS" color={accentColor} />
                )}
                <DigitBlock value={hours.toString().padStart(2, '0')} unit="HRS" color={accentColor} />
                <DigitBlock value={minutes.toString().padStart(2, '0')} unit="MIN" color={accentColor} />
                <DigitBlock value={seconds.toString().padStart(2, '0')} unit="SEC" color={accentColor} />
            </div>
        </div>
    );
};

// ── Internal digit block ──────────────────────────────────────────────────────
const DigitBlock = ({ value, unit, color }) => (
    <div
        className={styles.countdownItem}
        style={{
            borderColor: color,
            background: `${color}10`,
        }}
    >
        <div
            className={styles.countdownNumber}
            style={{
                color,
                fontFamily: "'DM Mono', 'Courier New', monospace",
                fontWeight: 800,
            }}
        >
            {value}
        </div>
        <div
            className={styles.countdownUnit}
            style={{ color, opacity: 0.7, fontSize: '0.6rem', fontWeight: 700 }}
        >
            {unit}
        </div>
    </div>
);

DigitBlock.propTypes = {
    value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    unit: PropTypes.string.isRequired,
    color: PropTypes.string.isRequired,
};

CountdownTimer.propTypes = {
    targetDate: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]),
    onComplete: PropTypes.func,
    label: PropTypes.string,
    phase: PropTypes.oneOf(['before', 'during', 'after']),
};

export default CountdownTimer;