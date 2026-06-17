import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Clock, Calendar } from 'lucide-react';
import { formatISTDateTime, getCurrentUTCNow } from '../utils/timeUtilsFrontend';

/**
 * RealTimeClock — Global Live Clock Component (IST)
 *
 * Variants:
 *   "compact"  — inline clock with icon (original style)
 *   "full"     — card-style block showing Date, Time, and IST timezone badge
 *   "badge"    — minimal pill badge showing HH:MM:SS IST
 */
const RealTimeClock = ({
    label = 'IST',
    className = '',
    showSeconds = true,
    variant = 'compact',
}) => {
    const [now, setNow] = useState(getCurrentUTCNow());

    useEffect(() => {
        const timer = setInterval(() => {
            setNow(new Date());
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    const timeStr = formatISTDateTime(now, {
        hour: '2-digit',
        minute: '2-digit',
        second: showSeconds ? '2-digit' : undefined,
        hour12: true,
        year: undefined,
        month: undefined,
        day: undefined,
    });

    const dateStr = formatISTDateTime(now, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: undefined,
        minute: undefined,
        hour12: undefined,
    });

    // ── Compact variant (inline, original style) ────────────────────────────
    if (variant === 'compact') {
        return (
            <div
                className={className}
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontWeight: 600,
                    fontSize: '0.875rem',
                    color: 'var(--text-secondary)',
                }}
            >
                <Clock size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                <span>{label}: {timeStr}</span>
                <span
                    style={{
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        padding: '1px 5px',
                        borderRadius: '3px',
                        background: 'var(--primary-light, rgba(99,102,241,0.12))',
                        color: 'var(--primary)',
                        letterSpacing: '0.05em',
                    }}
                >
                    IST
                </span>
            </div>
        );
    }

    // ── Badge variant (tiny pill) ───────────────────────────────────────────
    if (variant === 'badge') {
        return (
            <span
                className={className}
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.25rem 0.6rem',
                    borderRadius: 'var(--radius-full, 9999px)',
                    background: 'var(--primary-light, rgba(99,102,241,0.12))',
                    color: 'var(--primary)',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    fontFamily: "'DM Mono', 'Courier New', monospace",
                    letterSpacing: '0.03em',
                    border: '1px solid rgba(99,102,241,0.2)',
                }}
            >
                <Clock size={12} />
                {timeStr} IST
            </span>
        );
    }

    // ── Full variant (card-style, for dashboards) ───────────────────────────
    return (
        <div
            className={className}
            style={{
                display: 'inline-flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: '0.1rem',
            }}
        >
            {/* Date row */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    color: 'var(--text-secondary)',
                    letterSpacing: '0.01em',
                }}
            >
                <Calendar size={12} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                <span>{dateStr}</span>
            </div>

            {/* Time + IST badge row */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                }}
            >
                <Clock size={13} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                <span
                    style={{
                        fontSize: '1rem',
                        fontWeight: 800,
                        color: 'var(--text-main)',
                        fontFamily: "'DM Mono', 'Courier New', monospace",
                        letterSpacing: '0.04em',
                    }}
                >
                    {timeStr}
                </span>
                <span
                    style={{
                        fontSize: '0.6rem',
                        fontWeight: 800,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: 'linear-gradient(135deg, var(--primary, #6366f1), var(--accent, #8b5cf6))',
                        color: '#fff',
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                    }}
                >
                    IST
                </span>
            </div>
        </div>
    );
};

RealTimeClock.propTypes = {
    label: PropTypes.string,
    className: PropTypes.string,
    showSeconds: PropTypes.bool,
    variant: PropTypes.oneOf(['compact', 'full', 'badge']),
};

export default RealTimeClock;