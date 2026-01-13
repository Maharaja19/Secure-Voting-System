/**
 * Utility functions for time handling in Indian Standard Time (IST)
 */

/**
 * Get current time in Indian Standard Time (IST)
 * @returns {Date} Current time in IST
 */
/**
 * Backend must always use UTC for logic
 */
const getISTNow = () => {
    // Get current UTC time
    const now = new Date();
    // Convert to IST by using the timezone offset
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const istTime = new Date(utc + (330 * 60000)); // IST is UTC+5:30 (330 minutes)
    return istTime;
};

/**
 * Format date in Indian Standard Time (IST)
 * @param {Date|string} date - Date to format
 * @param {Object} options - Formatting options
 * @returns {string} Formatted date string in IST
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
    getISTNow,
    formatISTDate
};