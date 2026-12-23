const mongoose = require("mongoose");

/**
 * Voter login challenge (OTP-first authentication).
 *
 * One document is created for EVERY login request, whether or not the e-mail
 * is registered, so responses and stored state are indistinguishable:
 *   - challengeHash  SHA-256 of the opaque challengeId given to the client
 *                    (the id itself is never stored);
 *   - accountKey     SHA-256 of "email|referralCode" (attempt counting key);
 *   - voterId/electionId are null for non-eligible requests (decoys);
 *   - otpHash        bcrypt hash of the e-mailed OTP (or of a random value
 *                    nobody knows, for decoys).
 * Documents expire automatically (TTL on expiresAt).
 */
const LoginChallengeSchema = new mongoose.Schema({
    challengeHash: { type: String, required: true, unique: true },
    accountKey: { type: String, required: true },
    voterId: { type: mongoose.Schema.Types.ObjectId, ref: "Voter", default: null },
    electionId: { type: mongoose.Schema.Types.ObjectId, ref: "Election", default: null },
    otpHash: { type: String, required: true },
    consumedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true }
}, { versionKey: false });

LoginChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("LoginChallenge", LoginChallengeSchema, "login_challenges");
