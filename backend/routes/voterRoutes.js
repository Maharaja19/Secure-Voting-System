const express = require("express");
const {
    getVoters,
    addVoter,
    updateVoter,
    deleteVoter,
    deleteVoters
} = require("../controllers/voterController");

const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");

const router = express.Router();

// Get all voters for an election
router.get(
    "/:electionId",
    authMiddleware,
    roleCheck(["faculty"]),
    getVoters
);

// Add a new voter
router.post(
    "/",
    authMiddleware,
    roleCheck(["faculty"]),
    addVoter
);

// Update a voter
router.put(
    "/:voterId",
    authMiddleware,
    roleCheck(["faculty"]),
    updateVoter
);

// Delete a voter
router.delete(
    "/:voterId",
    authMiddleware,
    roleCheck(["faculty"]),
    deleteVoter
);

// Delete multiple voters
router.delete(
    "/",
    authMiddleware,
    roleCheck(["faculty"]),
    deleteVoters
);

module.exports = router;