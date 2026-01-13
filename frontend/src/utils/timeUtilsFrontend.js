/**
 * Convert UTC ISO date → IST datetime-local value
 */
export const utcToISTInput = (utcDate) => {
    if (!utcDate) return '';

    const date = new Date(utcDate);
    const istOffsetMinutes = 330; // +5:30
    const istTime = new Date(date.getTime() + istOffsetMinutes * 60000);

    return istTime.toISOString().slice(0, 16);
};

/**
 * Convert IST datetime-local → UTC ISO string
 */
export const istInputToUTC = (istDateTime) => {
    if (!istDateTime) return null;

    const date = new Date(istDateTime);
    const istOffsetMinutes = 330;

    const utcTime = new Date(date.getTime() - istOffsetMinutes * 60000);
    return utcTime.toISOString();
};

/**
 * Get current IST datetime-local min value
 */
export const getISTNowInput = () => {
    const nowUTC = new Date();
    const istOffsetMinutes = 330;

    const istNow = new Date(nowUTC.getTime() + istOffsetMinutes * 60000);
    return istNow.toISOString().slice(0, 16);
};
