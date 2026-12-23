const mongoose = require("mongoose");

/**
 * JWT denylist. Stores the token IDENTIFIER (jti) only, never the token.
 * Entries expire automatically (TTL index) when the token itself would have
 * expired, so the collection stays small.
 */
const RevokedTokenSchema = new mongoose.Schema({
    jti: { type: String, required: true, unique: true },
    userId: { type: String, default: null },
    reason: { type: String, default: "logout" },
    expiresAt: { type: Date, required: true }
}, { versionKey: false, timestamps: { createdAt: "revokedAt", updatedAt: false } });

RevokedTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("RevokedToken", RevokedTokenSchema, "revoked_tokens");
