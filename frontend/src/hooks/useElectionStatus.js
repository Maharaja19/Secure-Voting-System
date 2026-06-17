import { useState, useEffect, useRef, useCallback } from 'react';
import { getElectionStatusFromDates } from '../utils/timeUtilsFrontend';

/**
 * useElectionStatus — Real-Time Election Status Hook
 *
 * Recalculates the election status every second from client-side timestamps.
 * Fires onStatusChange when the status transitions (e.g., UPCOMING → LIVE).
 * Optionally refetches server state on transitions via onRefetch.
 *
 * @param {string|Date|null} startTime
 * @param {string|Date|null} endTime
 * @param {string|Date|null} resultTime
 * @param {object}           options
 * @param {function}         options.onStatusChange   — (newStatus, prevStatus) => void
 * @param {function}         options.onRefetch        — () => void  (called on transitions)
 * @param {boolean}          options.enabled          — pause the hook if false (default: true)
 *
 * @returns {{ status: string, isTransitioning: boolean }}
 *   status: 'UNKNOWN' | 'UPCOMING' | 'LIVE' | 'ENDED' | 'RESULT_PUBLISHED'
 */
const useElectionStatus = (
    startTime,
    endTime,
    resultTime,
    { onStatusChange, onRefetch, enabled = true } = {}
) => {
    const computeStatus = useCallback(() => {
        if (!startTime || !endTime || !resultTime) return 'UNKNOWN';
        return getElectionStatusFromDates(startTime, endTime, resultTime);
    }, [startTime, endTime, resultTime]);

    const [status, setStatus] = useState(() => computeStatus());
    const [isTransitioning, setIsTransitioning] = useState(false);
    const prevStatusRef = useRef(status);
    const onStatusChangeRef = useRef(onStatusChange);
    const onRefetchRef = useRef(onRefetch);

    // Keep callback refs fresh without re-running the effect
    useEffect(() => { onStatusChangeRef.current = onStatusChange; }, [onStatusChange]);
    useEffect(() => { onRefetchRef.current = onRefetch; }, [onRefetch]);

    useEffect(() => {
        if (!enabled) return;

        const tick = () => {
            const newStatus = computeStatus();
            const prev = prevStatusRef.current;

            if (newStatus !== prev) {
                prevStatusRef.current = newStatus;

                // Mark transitioning for one render cycle so consumers can animate
                setIsTransitioning(true);
                setTimeout(() => setIsTransitioning(false), 1200);

                setStatus(newStatus);

                // Fire callbacks
                if (onStatusChangeRef.current) {
                    onStatusChangeRef.current(newStatus, prev);
                }
                // Trigger a server refetch on any transition so UI has fresh data
                if (onRefetchRef.current) {
                    onRefetchRef.current();
                }
            } else {
                setStatus(newStatus);
            }
        };

        // Run immediately, then every second
        tick();
        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, [computeStatus, enabled]);

    return { status, isTransitioning };
};

export default useElectionStatus;
