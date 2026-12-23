const logger = require("../utils/logger");
const { generateToken } = require("../config/jwt");
const Voter = require("../models/Voter");
const Election = require("../models/Election");
const { sendOTPEmail } = require("../utils/emailService");
const { getElectionStatus } = require("../utils/electionStatus");
const { createLoginChallenge, verifyLoginChallenge } = require("../services/otpVerification");

// Identical for every login request (registered or not, any election state).
const GENERIC_LOGIN_MESSAGE =
    "If this email is registered for the election, a verification code has been sent to it. Enter the code to continue.";

/**
 * POST /api/voter/login  { email, referralCode }
 *
 * OTP-first: never issues a token. Always 200 with the same body shape:
 *   { message, challengeId, expiresInSeconds }
 * The OTP e-mail is sent asynchronously (after the response is prepared) so
 * neither SMTP latency nor SMTP failures reveal whether the e-mail is registered.
 */
const voterLogin = async (req, res) => {
    try {
        const { email, referralCode } = req.body || {};
        const { challengeId, expiresInSeconds, delivery } = await createLoginChallenge({ email, referralCode });

        if (delivery) {
            // Promise.resolve().then(...) also captures synchronous throws and
            // non-promise returns, so a mail-layer bug can never crash the process.
            setImmediate(() => {
                Promise.resolve()
                    .then(() => sendOTPEmail(delivery.email, delivery.otp, delivery.voterName, delivery.electionName))
                    .catch((err) => logger.error("Failed to send OTP email:", err && err.message));
            });
        }

        return res.status(200).json({
            message: GENERIC_LOGIN_MESSAGE,
            challengeId,
            expiresInSeconds
        });
    } catch (error) {
        logger.error("Voter Login Error:", error.message);
        return res.status(500).json({ message: "Server error. Please try again later." });
    }
};

/**
 * POST /api/voter/verify-otp  { challengeId, otp }
 *
 * The ONLY way to obtain a voter JWT. Applies to every voter session,
 * including already-voted and view-only voters.
 */
const verifyVoterOtp = async (req, res) => {
    try {
        const { challengeId, otp } = req.body || {};
        const result = await verifyLoginChallenge({ challengeId, otp });
        if (!result.ok) {
            return res.status(result.status).json(result.body);
        }

        const [voter, election] = await Promise.all([
            Voter.findOne({ _id: result.voterId, electionId: result.electionId }),
            Election.findById(result.electionId)
        ]);
        if (!voter || !election) {
            // Voter or election removed after the code was sent.
            return res.status(400).json({ message: "Invalid or expired verification code. Please check the code or request a new one." });
        }

        const alreadyVoted = voter.votes?.get(election._id.toString()) === true;
        const status = getElectionStatus(election);
        const viewOnly = alreadyVoted || status !== "ACTIVE";

        let message = "Verification successful.";
        if (alreadyVoted) {
            message = "You have already voted in this election";
        } else if (status !== "ACTIVE") {
            message = "Election is not currently active, but you can view results when available";
        }

        const token = generateToken(voter._id, "voter", {
            electionId: election._id.toString(),
            otpVerified: true,
            viewOnly
        });

        return res.status(200).json({
            token,
            role: "voter",
            user: {
                id: voter._id,
                name: voter.name,
                email: voter.email,
                electionId: election._id,
                electionName: election.name,
                message,
                alreadyVoted,
                allowViewOnly: viewOnly
            }
        });
    } catch (error) {
        logger.error("Verify OTP Error:", error.message);
        return res.status(500).json({ message: "Server error during verification" });
    }
};

module.exports = { voterLogin, verifyVoterOtp };
