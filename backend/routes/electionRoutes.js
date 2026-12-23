const express = require("express");
const {
    createElection,
    getVotes,
    vote,
    batchVote,
    getElectionStatus,
    getResults,
    getPublishedResults,
    getElectionById,
    updateElectionTimeline,
    updateElectionPosts,
    updateElection,
    generateReport,
    getLiveStats,
    getDetailedAnalytics,
    getElectionStatusWithVotingStatus,
    getOtpStatus,
    getFaceStatus
} = require("../controllers/electionController");

const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");
const timeMiddleware = require("../middleware/timeMiddleware");
const otpMiddleware = require("../middleware/otpMiddleware");
const { validateElectionCreation, validateVote, handleValidationErrors } = require("../middleware/validationMiddleware");
const { rateLimitMiddleware } = require("../middleware/redisRateLimit");

// Throttle OTP-bearing requests per voter. One shared bucket for every route that
// verifies an OTP, so the limit cannot be multiplied by switching routes.
const otpVerifyLimit = rateLimitMiddleware("otpVerify");

const router = express.Router();

// Create election
router.post(
    "/create",
    authMiddleware,
    roleCheck(["commissioner"]),
    validateElectionCreation,
    handleValidationErrors,
    createElection
);

// View elections created by commissioner (MUST come before /:electionId route)
router.get(
    "/votes",
    authMiddleware,
    roleCheck(["commissioner"]),
    getVotes
);

// Cast vote
router.post(
    "/vote",
    authMiddleware,
    roleCheck(["voter"]),
    otpVerifyLimit,
    timeMiddleware,
    otpMiddleware,
    validateVote,
    handleValidationErrors,
    vote
);

// Batch vote for multiple posts
router.post(
    "/batch-vote",
    authMiddleware,
    roleCheck(["voter"]),
    otpVerifyLimit,
    timeMiddleware,
    otpMiddleware,
    batchVote
);

// (POST /verify-otp moved to /api/voter/verify-otp: OTP is verified before any
// voter token exists.)

// Check election status
router.get(
    "/:electionId/status",
    authMiddleware,
    roleCheck(["voter", "commissioner"]),
    getElectionStatus
);

// Check election status with voting status for voters
router.get(
    "/:electionId/status-with-voting",
    authMiddleware,
    roleCheck(["voter"]),
    getElectionStatusWithVotingStatus
);

// View results (after resultTime) - accessible to both commissioner and voters
router.get(
    "/:electionId/results",
    authMiddleware,
    roleCheck(["commissioner", "voter"]),
    getResults
);

// View published results (public access after resultTime)
router.get(
    "/:electionId/published-results",
    getPublishedResults
);

// Update election timeline
router.put(
    "/:electionId/timeline",
    authMiddleware,
    roleCheck(["commissioner"]),
    updateElectionTimeline
);

// Update election posts and candidates
router.put(
    "/:electionId/posts",
    authMiddleware,
    roleCheck(["commissioner"]),
    updateElectionPosts
);

// Update entire election
router.put(
    "/:electionId",
    authMiddleware,
    roleCheck(["commissioner"]),
    updateElection
);

// Generate election report (PDF)
router.get(
    "/:electionId/report",
    authMiddleware,
    roleCheck(["commissioner"]),
    generateReport
);

// Get live statistics
router.get(
    "/:electionId/live-stats",
    authMiddleware,
    getLiveStats
);

// Phase 5: Get OTP expiry status (voter only)
router.get(
    "/:electionId/otp-status",
    authMiddleware,
    roleCheck(["voter"]),
    getOtpStatus
);

// Phase 6: Get face verification session status (voter only)
router.get(
    "/:electionId/face-status",
    authMiddleware,
    roleCheck(["voter"]),
    getFaceStatus
);

// Get detailed analytics (for commissioner/admin)
router.get(
    "/:electionId/detailed-analytics",
    authMiddleware,
    roleCheck(["commissioner"]),
    getDetailedAnalytics
);

// Get election by ID (public route for election details page - MUST be last)
router.get("/:electionId", getElectionById);

module.exports = router;