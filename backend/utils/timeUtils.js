/**
 * Utility functions for time handling.
 *
 * ╔════════════════════════════════════════════════════════╗
 * ║  TIMEZONE CONTRACT (Phase 8 — Timezone Audit)         ║
 * ║  - All dates stored in MongoDB as UTC (Date objects)  ║
 * ║  - Backend comparisons always use UTC via getUTCNow() ║
 * ║  - IST formatting only for email/display output       ║
 * ║  - Never store IST values; always convert before save ║
 * ╚════════════════════════════════════════════════════════╝
 */

/**
 * Returns the current UTC instant as a JavaScript Date object.
 * Use this for ALL timestamp comparisons in controllers and middleware.
 * @returns {Date} Current UTC time
 */
const getUTCNow = () => new Date();

/**
 * Explicit alias: normalise any date value to a UTC Date object.
 * Useful for model field comparisons.
 * @param {Date|string} date
 * @returns {Date}
 */
const toUTC = (date) => (date instanceof Date ? date : new Date(date));

/**
 * Format a UTC date as an IST display string.
 * @param {Date|string} date - UTC date value
 * @param {Object}      options - Intl.DateTimeFormat options (merged with defaults)
 * @returns {string} Human-readable IST string, e.g. "14 Jun 2026, 08:30 PM"
 */
const toIST = (date, options = {}) => formatISTDate(date, options);

/**
 * Format date in Indian Standard Time (IST) — for display and email only.
 * NEVER store the result of this function in the database.
 * @param {Date|string} date - UTC date to format
 * @param {Object} options - Intl.DateTimeFormat options (merged with IST defaults)
 * @returns {string} Formatted IST date string
 */
const formatISTDate = (date, options = {}) => {
    const defaultOptions = {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    };

    const mergedOptions = { ...defaultOptions, ...options };
    return new Date(date).toLocaleString('en-IN', mergedOptions);
};

module.exports = {
    getUTCNow,
    toUTC,
    toIST,
    formatISTDate
};