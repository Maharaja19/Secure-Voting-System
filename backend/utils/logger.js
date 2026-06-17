/**
 * Unified logger utility
 * Level-aware logging (info, warn, error, debug)
 * Debug logging is only enabled when NODE_ENV is 'development'
 */

const isDevelopment = process.env.NODE_ENV === 'development';

const logger = {
    info: (...args) => {
        console.log('[INFO]', ...args);
    },
    warn: (...args) => {
        console.warn('[WARN]', ...args);
    },
    error: (...args) => {
        console.error('[ERROR]', ...args);
    },
    debug: (...args) => {
        if (isDevelopment) {
            console.debug('[DEBUG]', ...args);
        }
    }
};

module.exports = logger;
