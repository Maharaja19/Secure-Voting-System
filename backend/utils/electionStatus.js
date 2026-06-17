const { getUTCNow } = require("./timeUtils");

/**
 * Calculates the election status dynamically based on current UTC time.
 * 
 * @param {object} election - The election database document
 * @returns {string} One of: 'UPCOMING', 'ACTIVE', 'COMPLETED', 'RESULT_PUBLISHED'
 */
const getElectionStatus = (election) => {
    if (!election) return 'UNKNOWN';

    const now = getUTCNow();
    const startTime = new Date(election.startTime);
    const endTime = new Date(election.endTime);
    const resultTime = new Date(election.resultTime);

    if (now < startTime) {
        return 'UPCOMING';
    }
    if (now >= startTime && now < endTime) {
        return 'ACTIVE';
    }
    if (now >= endTime && now < resultTime) {
        return 'COMPLETED';
    }
    return 'RESULT_PUBLISHED';
};

module.exports = { getElectionStatus };
