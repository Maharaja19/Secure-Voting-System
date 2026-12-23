const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const generateOtp = async () => {
    // CSPRNG, uniform over 100000..999999 (Math.random is not suitable for secrets)
    const otp = crypto.randomInt(100000, 1000000).toString();
    const hashedOtp = await bcrypt.hash(otp, 10);
    return { otp, hashedOtp };
};

module.exports = generateOtp;
