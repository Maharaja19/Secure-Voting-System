/**
 * timeUtilsFrontend.js — Frontend Time Utilities
 *
 * ╔════════════════════════════════════════════════════════════╗
 * ║  TIMEZONE CONTRACT (Phase 8 — Timezone Audit)             ║
 * ║  - Backend stores ALL dates as UTC (ISO 8601 strings)     ║
 * ║  - Frontend receives UTC strings from API responses       ║
 * ║  - Display-only: use formatISTDateTime / toISTDisplay     ║
 * ║  - Forms: use utcToISTInput / istInputToUTC               ║
 * ║  - NEVER call new Date().toLocaleString() directly        ║
 * ║    — always use formatISTDateTime(date, options) instead  ║
 * ╚════════════════════════════════════════════════════════════╝
 */

const IST_OFFSET_MINUTES = 330;
const IST_OFFSET_MS = IST_OFFSET_MINUTES * 60000;

const pad = (value) => String(value).padStart(2, '0');

export const normalizeDate = (dateValue) => {
    if (!dateValue) return null;

    if (dateValue instanceof Date) {
        return dateValue;
    }

    if (typeof dateValue === 'object' && dateValue.$date) {
        return new Date(dateValue.$date);
    }

    return new Date(dateValue);
};

export const getCurrentUTCNow = () => new Date();

/**
 * Convert UTC ISO date → IST datetime-local value.
 */
export const utcToISTInput = (utcDate) => {
    const date = normalizeDate(utcDate);
    if (!date || Number.isNaN(date.getTime())) return '';

    const istDate = new Date(date.getTime() + IST_OFFSET_MS);
    return [
        istDate.getUTCFullYear(),
        pad(istDate.getUTCMonth() + 1),
        pad(istDate.getUTCDate())
    ].join('-') + `T${pad(istDate.getUTCHours())}:${pad(istDate.getUTCMinutes())}`;
};

/**
 * Convert IST datetime-local → UTC ISO string.
 * The value is interpreted as an IST wall-clock time regardless of browser locale.
 */
export const istInputToUTC = (istDateTime) => {
    if (!istDateTime) return null;

    const [datePart, timePart] = String(istDateTime).split('T');
    if (!datePart || !timePart) return null;

    const [year, month, day] = datePart.split('-').map(Number);
    const [hour, minute, second = '0'] = timePart.split(':');

    const utcTime = Date.UTC(year, month - 1, day, Number(hour), Number(minute), Number(second)) - IST_OFFSET_MS;
    return new Date(utcTime).toISOString();
};

/**
 * Get current IST datetime-local min value.
 */
export const getISTNowInput = () => {
    const istNow = new Date(Date.now() + IST_OFFSET_MS);
    return [
        istNow.getUTCFullYear(),
        pad(istNow.getUTCMonth() + 1),
        pad(istNow.getUTCDate())
    ].join('-') + `T${pad(istNow.getUTCHours())}:${pad(istNow.getUTCMinutes())}`;
};

export const formatISTDateTime = (dateValue, options = {}) => {
    const date = normalizeDate(dateValue);
    if (!date || Number.isNaN(date.getTime())) return '';

    const { includeSeconds = false, ...formatOptions } = options;
    const resolvedOptions = {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        ...formatOptions
    };

    if (includeSeconds) {
        resolvedOptions.second = '2-digit';
    }

    return new Intl.DateTimeFormat('en-IN', resolvedOptions).format(date);
};

export const getElectionStatusFromDates = (startTime, endTime, resultTime, now = getCurrentUTCNow()) => {
    const currentTime = normalizeDate(now);
    const start = normalizeDate(startTime);
    const end = normalizeDate(endTime);
    const result = normalizeDate(resultTime);

    if (!currentTime || !start || !end || !result) {
        return 'UNKNOWN';
    }

    if (currentTime < start) return 'UPCOMING';
    if (currentTime >= start && currentTime < end) return 'ACTIVE';
    if (currentTime >= end && currentTime < result) return 'COMPLETED';
    return 'RESULT_PUBLISHED';
};

export const getRemainingTime = (targetDate, now = getCurrentUTCNow()) => {
    const target = normalizeDate(targetDate);
    const current = normalizeDate(now);

    if (!target || !current) {
        return { totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
    }

    const difference = target.getTime() - current.getTime();

    if (difference <= 0) {
        return { totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
    }

    const days = Math.floor(difference / (1000 * 60 * 60 * 24));
    const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((difference % (1000 * 60)) / 1000);

    return { totalMs: difference, days, hours, minutes, seconds };
};

/**
 * Phase 8 alias — explicit display-only IST formatter.
 * Prefer this name in new code over bare formatISTDateTime.
 * @param {Date|string} dateValue - UTC date from API
 * @param {Object}      options   - Intl.DateTimeFormat override options
 * @returns {string} IST display string
 */
export const toISTDisplay = (dateValue, options = {}) => formatISTDateTime(dateValue, options);
