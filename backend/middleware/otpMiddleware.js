const mongoose = require("mongoose");
const logger = require("../utils/logger");
const Voter = require("../models/Voter");

/**
 * Election-bound voter session check for /vote and /batch-vote.
 *
 * OTP-first (Phase 1, C1): the OTP is verified BEFORE a voter token exists
 * (POST /api/voter/verify-otp), and authMiddleware only accepts voter tokens
 * that carry otpVerified=true. This middleware therefore no longer re-checks an
 * OTP from the request body; it enforces that the session belongs to the
 * election in the request:
 *   - body.electionId must equal the electionId bound into the token;
 *   - the voter must belong to that election (no fallback lookup);
 * and attaches the election-scoped voter (incl. faceVerificationExpiry).
 * A mismatch is rejected with 403 and processing stops.
 */
const otpMiddleware = async (req, res, next) => {
    try {
        const { electionId } = req.body || {};
        const voterId = req.user?.userId;

        if (!electionId) {
            return res.status(400).json({ message: "electionId is required" });
        }
        if (!voterId || !mongoose.Types.ObjectId.isValid(voterId)) {
            return res.status(401).json({ message: "User not authenticated" });
        }
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ message: "Invalid election ID format" });
        }
        if (!req.user.electionId || String(req.user.electionId) !== String(electionId)) {
            return res.status(403).json({ message: "Voter not authorized for this election" });
        }

        const voter = await Voter.findOne({
            _id: new mongoose.Types.ObjectId(voterId),
            electionId: new mongoose.Types.ObjectId(electionId)
        }).select("+faceVerificationExpiry");

        if (!voter) {
            return res.status(403).json({ message: "Voter not authorized for this election" });
        }

        req.voter = voter;
        return next();
    } catch (error) {
        logger.error("Voter session middleware error:", error.message);
        return res.status(500).json({ message: "Server error during voter validation" });
    }
};

module.exports = otpMiddleware;
