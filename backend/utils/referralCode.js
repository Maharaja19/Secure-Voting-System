const crypto = require("crypto");

const generateReferralCode = (domainPrefix = "ELECTION") => {
    const year = new Date().getFullYear();

    // Generate 4 random bytes → 8 hex chars
    const randomSuffix = crypto
        .randomBytes(4)
        .toString("hex")
        .toUpperCase();

    return `${domainPrefix}-${year}-${randomSuffix}`;
};

module.exports = generateReferralCode;
