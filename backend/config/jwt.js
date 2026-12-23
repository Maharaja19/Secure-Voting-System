const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const dotenv = require("dotenv");

dotenv.config();

// ❗ Fail fast if JWT_SECRET is not defined
if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET not defined in environment variables");
}

const JWT_SECRET = process.env.JWT_SECRET;

// Voter sessions are short: they start only after OTP verification.
const TOKEN_LIFETIME = { voter: "2h", commissioner: "1d" };

/**
 * Generate a JWT. Every token carries a random `jti` so it can be revoked
 * individually (MongoDB denylist; see services/tokenRevocation.js).
 * @param {string} userId
 * @param {"voter"|"commissioner"} role
 * @param {object} [claims] extra non-secret claims (e.g. electionId, otpVerified)
 */
const generateToken = (userId, role, claims = {}) => {
    return jwt.sign(
        { ...claims, userId, role },
        JWT_SECRET,
        {
            expiresIn: TOKEN_LIFETIME[role] || "1d",
            algorithm: "HS256",
            jwtid: crypto.randomUUID()
        }
    );
};

// Verify JWT (signature, algorithm and expiry). Returns the payload or null.
const verifyToken = (token) => {
    try {
        return jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    } catch (error) {
        return null;
    }
};

module.exports = { generateToken, verifyToken, TOKEN_LIFETIME };
