const express = require("express");
const {
    createElection,
    getVotes,
    vote,
    batchVote,
    getElectionStatus,
    getResults,
    getElectionById,
    updateElectionTimeline,
    generateReport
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
    "/status/:electionId",
    authMiddleware,
    roleCheck(["student"]),
    getElectionStatus
);

// View results (after resultTime)
router.get(
    "/:electionId/results",
    authMiddleware,
    roleCheck(["faculty"]),
    getResults
);

// Update election timeline
router.put(
    "/:electionId/timeline",
    authMiddleware,
    roleCheck(["faculty"]),
    updateElectionTimeline
);

// Generate election report (PDF)
router.get(
    "/:electionId/report",
    authMiddleware,
    roleCheck(["faculty"]),
    generateReport
);

// Get election by ID (public route for election details page - MUST be last)
router.get("/:electionId", getElectionById);

module.exports = router;