const express = require("express");
const { voterLogin, verifyVoterOtp } = require("../controllers/voterAuthController");
const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");
const { validateVoterLogin, handleValidationErrors } = require("../middleware/validationMiddleware");

const { rateLimitMiddleware } = require("../middleware/redisRateLimit");

const router = express.Router();

// Per client IP (generous, campus NAT) and per account (email + election code).
const voterLoginIpLimit = rateLimitMiddleware("voterLoginIp", {
    keyGenerator: (req) => `ip:${req.ip}`
});
const voterLoginAccountLimit = rateLimitMiddleware("voterLoginAccount", {
    keyGenerator: (req) => {
        const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
        const code = typeof req.body?.referralCode === "string" ? req.body.referralCode.trim() : "";
        return email ? `acct:${email}:${code}` : null;
    }
});

// Unauthenticated OTP verification: per-IP throttle (guesses are hard-capped
// by the per-account DB counter in services/otpVerification.js).
const voterOtpIpLimit = rateLimitMiddleware("voterOtpIp", {
    keyGenerator: (req) => `ip:${req.ip}`
});

// 🔐 Step 1: request a login code (never issues a token; generic response)
router.post("/login", voterLoginIpLimit, voterLoginAccountLimit, validateVoterLogin, handleValidationErrors, voterLogin);

// 🔐 Step 2: verify the code -> the only way to obtain a voter JWT
router.post("/verify-otp", voterOtpIpLimit, verifyVoterOtp);

const Voter = require("../models/Voter");

// 👤 Voter profile (optional)
router.get(
    "/profile",
    authMiddleware,
    roleCheck(["voter"]),
    async (req, res) => {
        try {
            const voter = await Voter.findById(req.user.userId);
            if (!voter) {
                return res.status(404).json({ message: "Voter not found" });
            }
            res.json({
                voterId: voter._id,
                role: "voter",
                name: voter.name,
                email: voter.email,
                rollNo: voter.rollNo,
                phone: voter.phone,
                faceRegistered: voter.faceRegistered,
                faceRegisteredAt: voter.faceRegisteredAt,
                faceEmbeddingAlgorithm: voter.faceEmbeddingAlgorithm,
                faceEmbeddingVersion: voter.faceEmbeddingVersion
            });
        } catch (error) {
            console.error("Fetch Voter Profile Error:", error);
            res.status(500).json({ message: "Server error fetching profile" });
        }
    }
);

module.exports = router;
