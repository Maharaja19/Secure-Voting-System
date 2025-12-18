const bcrypt = require("bcryptjs");

const generateOtp = async () => {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const hashedOtp = await bcrypt.hash(otp, 10);
    return { otp, hashedOtp };
};

module.exports = generateOtp;
