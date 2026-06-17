/**
 * realtime.test.js — Real-Time System Unit Tests (Phase Tests)
 *
 * Tests:
 *  1. Countdown accuracy (getRemainingTime equivalent)
 *  2. Timezone consistency (UTC storage, IST display)
 *  3. Election status transitions (UPCOMING → LIVE → ENDED → RESULT_PUBLISHED)
 *  4. OTP expiry detection logic
 *  5. Face verification expiry detection logic
 */

const { getUTCNow, formatISTDate, toUTC, toIST } = require('../../utils/timeUtils');
const { getElectionStatus } = require('../../utils/electionStatus');

// ── Helper to create mock date relative to 'now' ─────────────────────────────
const now = () => new Date();
const minutesFromNow = (n) => new Date(Date.now() + n * 60_000);
const minutesAgo = (n) => new Date(Date.now() - n * 60_000);

// ── Mock Student model ────────────────────────────────────────────────────────
jest.mock('../../models/Voter', () => ({
    findById: jest.fn(),
}));

const Voter = require('../../models/Voter');

// ─────────────────────────────────────────────────────────────────────────────
// 1. Time Utilities
// ─────────────────────────────────────────────────────────────────────────────
describe('Phase 8: Time Utilities (UTC / IST)', () => {

    test('getUTCNow returns a Date object', () => {
        const result = getUTCNow();
        expect(result).toBeInstanceOf(Date);
    });



    test('toUTC converts ISO string to Date', () => {
        const iso = '2026-06-14T12:00:00.000Z';
        const result = toUTC(iso);
        expect(result).toBeInstanceOf(Date);
        expect(result.toISOString()).toBe(iso);
    });

    test('toUTC passes through Date objects unchanged', () => {
        const d = new Date('2026-06-14T12:00:00.000Z');
        expect(toUTC(d)).toBe(d);
    });

    test('formatISTDate returns a non-empty string', () => {
        const result = formatISTDate(new Date('2026-06-14T12:00:00.000Z'));
        expect(typeof result).toBe('string');
        expect(result.length).toBeGreaterThan(0);
    });

    test('toIST returns same result as formatISTDate', () => {
        const d = new Date('2026-06-14T06:30:00.000Z'); // 12:00 IST
        expect(toIST(d)).toBe(formatISTDate(d));
    });

    test('IST display is 5:30 hours ahead of UTC value', () => {
        // 06:30 UTC → 12:00 IST
        const utc = new Date('2026-06-14T06:30:00.000Z');
        const result = formatISTDate(utc, {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            year: undefined,
            month: undefined,
            day: undefined,
        });
        expect(result).toContain('12:00');
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Phase 2: Countdown accuracy
// ─────────────────────────────────────────────────────────────────────────────
describe('Phase 2: Countdown Accuracy', () => {

    const getRemainingMs = (targetDate) => {
        const diff = new Date(targetDate).getTime() - Date.now();
        return Math.max(0, diff);
    };

    test('getRemainingMs returns positive value for future date', () => {
        const future = minutesFromNow(5);
        const ms = getRemainingMs(future);
        expect(ms).toBeGreaterThan(0);
        expect(ms).toBeLessThanOrEqual(5 * 60 * 1000);
    });

    test('getRemainingMs returns 0 for past date', () => {
        const past = minutesAgo(5);
        expect(getRemainingMs(past)).toBe(0);
    });

    test('remaining time breakdown is correct', () => {
        const target = new Date(Date.now() + 2 * 60 * 60 * 1000 + 30 * 60 * 1000); // 2h 30m
        const diff = target.getTime() - Date.now();
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        expect(hours).toBe(2);
        expect(minutes).toBeGreaterThanOrEqual(29); // allow 1s tolerance
        expect(minutes).toBeLessThanOrEqual(30);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Phase 3: Election Status Transitions
// ─────────────────────────────────────────────────────────────────────────────
describe('Phase 3: Election Status Transitions', () => {

    test('UPCOMING: current time is before start', () => {
        const election = {
            startTime: minutesFromNow(30),
            endTime: minutesFromNow(90),
            resultTime: minutesFromNow(120)
        };
        expect(getElectionStatus(election)).toBe('UPCOMING');
    });

    test('ACTIVE: current time is between start and end', () => {
        const election = {
            startTime: minutesAgo(10),
            endTime: minutesFromNow(50),
            resultTime: minutesFromNow(80)
        };
        expect(getElectionStatus(election)).toBe('ACTIVE');
    });

    test('COMPLETED: current time is after end but before result', () => {
        const election = {
            startTime: minutesAgo(120),
            endTime: minutesAgo(60),
            resultTime: minutesFromNow(30)
        };
        expect(getElectionStatus(election)).toBe('COMPLETED');
    });

    test('RESULT_PUBLISHED: current time is after result time', () => {
        const election = {
            startTime: minutesAgo(240),
            endTime: minutesAgo(180),
            resultTime: minutesAgo(60)
        };
        expect(getElectionStatus(election)).toBe('RESULT_PUBLISHED');
    });

    test('status changes at boundary (UPCOMING → ACTIVE at startTime)', () => {
        const election = {
            startTime: new Date(Date.now() - 1), // just passed
            endTime: minutesFromNow(60),
            resultTime: minutesFromNow(90)
        };
        expect(getElectionStatus(election)).toBe('ACTIVE');
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Phase 5: OTP Expiry Detection
// ─────────────────────────────────────────────────────────────────────────────
describe('Phase 5: OTP Expiry Detection', () => {

    const computeOtpStatus = (otpExpiry, otpUsed) => {
        if (otpUsed || !otpExpiry) return { expired: true, remainingMs: 0 };
        const diff = new Date(otpExpiry).getTime() - Date.now();
        if (diff <= 0) return { expired: true, remainingMs: 0 };
        return { expired: false, remainingMs: diff };
    };

    test('returns expired when otpUsed is true', () => {
        const { expired } = computeOtpStatus(minutesFromNow(5), true);
        expect(expired).toBe(true);
    });

    test('returns expired when otpExpiry is null', () => {
        const { expired } = computeOtpStatus(null, false);
        expect(expired).toBe(true);
    });

    test('returns expired when otpExpiry is in the past', () => {
        const { expired } = computeOtpStatus(minutesAgo(2), false);
        expect(expired).toBe(true);
    });

    test('returns valid with positive remainingMs for future expiry', () => {
        const { expired, remainingMs } = computeOtpStatus(minutesFromNow(5), false);
        expect(expired).toBe(false);
        expect(remainingMs).toBeGreaterThan(0);
        expect(remainingMs).toBeLessThanOrEqual(5 * 60 * 1000);
    });

    test('remainingMs is accurate within 1 second', () => {
        const targetMs = 3 * 60 * 1000; // 3 minutes
        const expiry = new Date(Date.now() + targetMs);
        const { remainingMs } = computeOtpStatus(expiry, false);
        expect(Math.abs(remainingMs - targetMs)).toBeLessThan(1000);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Phase 6: Face Verification Expiry Detection
// ─────────────────────────────────────────────────────────────────────────────
describe('Phase 6: Face Verification Expiry Detection', () => {

    const computeFaceStatus = (faceVerified, faceVerificationExpiry) => {
        if (!faceVerified) return { faceVerified: false, remainingMs: 0 };
        if (!faceVerificationExpiry) return { faceVerified: true, remainingMs: null, noExpiry: true };
        const diff = new Date(faceVerificationExpiry).getTime() - Date.now();
        if (diff <= 0) return { faceVerified: false, expired: true, remainingMs: 0 };
        return { faceVerified: true, remainingMs: diff };
    };

    test('returns not verified when faceVerified is false', () => {
        const result = computeFaceStatus(false, minutesFromNow(10));
        expect(result.faceVerified).toBe(false);
    });

    test('returns noExpiry:true when faceVerified and no expiry set', () => {
        const result = computeFaceStatus(true, null);
        expect(result.faceVerified).toBe(true);
        expect(result.noExpiry).toBe(true);
    });

    test('returns expired when faceVerificationExpiry is in the past', () => {
        const result = computeFaceStatus(true, minutesAgo(5));
        expect(result.faceVerified).toBe(false);
        expect(result.expired).toBe(true);
    });

    test('returns valid session with positive remainingMs', () => {
        const result = computeFaceStatus(true, minutesFromNow(10));
        expect(result.faceVerified).toBe(true);
        expect(result.remainingMs).toBeGreaterThan(0);
    });
});
