const mongoose = require("mongoose");

/**
 * Failed OTP attempts per account (SHA-256 of "email|referralCode"), shared by
 * all challenges for that account. Applied identically to registered and
 * unregistered accounts so lockout behaviour does not reveal registration.
 * Documents expire automatically after the counting window.
 */
const LoginAttemptCounterSchema = new mongoose.Schema({
    accountKey: { type: String, required: true, unique: true },
    failures: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastFailureAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true }
}, { versionKey: false });

LoginAttemptCounterSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("LoginAttemptCounter", LoginAttemptCounterSchema, "login_attempt_counters");
