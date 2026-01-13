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
    getElectionStatusWithVotingStatus
} = require("../controllers/electionController");

const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");
const timeMiddleware = require("../middleware/timeMiddleware");
const otpMiddleware = require("../middleware/otpMiddleware");
const { validateElectionCreation, validateVote, handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();

// Create election
router.post(
    "/create",
    authMiddleware,
    roleCheck(["faculty"]),
    validateElectionCreation,
    handleValidationErrors,
    createElection
);

// View elections created by faculty (MUST come before /:electionId route)
router.get(
    "/votes",
    authMiddleware,
    roleCheck(["faculty"]),
    getVotes
);

// Cast vote
router.post(
    "/vote",
    authMiddleware,
    roleCheck(["student"]),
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
    roleCheck(["student"]),
    timeMiddleware,
    otpMiddleware,
    batchVote
);

// Check election status
router.get(
    "/:electionId/status",
    authMiddleware,
    roleCheck(["student", "faculty"]),
    getElectionStatus
);

// Check election status with voting status for students
router.get(
    "/:electionId/status-with-voting",
    authMiddleware,
    roleCheck(["student"]),
    getElectionStatusWithVotingStatus
);

// View results (after resultTime) - accessible to both faculty and students
router.get(
    "/:electionId/results",
    authMiddleware,
    roleCheck(["faculty", "student"]),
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
    roleCheck(["faculty"]),
    updateElectionTimeline
);

// Update election posts and candidates
router.put(
    "/:electionId/posts",
    authMiddleware,
    roleCheck(["faculty"]),
    updateElectionPosts
);

// Update entire election
router.put(
    "/:electionId",
    authMiddleware,
    roleCheck(["faculty"]),
    updateElection
);

// Generate election report (PDF)
router.get(
    "/:electionId/report",
    authMiddleware,
    roleCheck(["faculty"]),
    generateReport
);

// Get live statistics
router.get(
    "/:electionId/live-stats",
    authMiddleware,
    getLiveStats
);

// Get detailed analytics (for faculty/admin)
router.get(
    "/:electionId/detailed-analytics",
    authMiddleware,
    roleCheck(["faculty"]),
    getDetailedAnalytics
);

// Get election by ID (public route for election details page - MUST be last)
router.get("/:electionId", getElectionById);

module.exports = router;