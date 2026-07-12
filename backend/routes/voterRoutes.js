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
    roleCheck(["commissioner"]),
    getVoters
);

// Add a new voter
router.post(
    "/",
    authMiddleware,
    roleCheck(["commissioner"]),
    addVoter
);

// Update a voter
router.put(
    "/:voterId",
    authMiddleware,
    roleCheck(["commissioner"]),
    updateVoter
);

// Delete a voter
router.delete(
    "/:voterId",
    authMiddleware,
    roleCheck(["commissioner"]),
    deleteVoter
);

// Delete multiple voters
router.delete(
    "/",
    authMiddleware,
    roleCheck(["commissioner"]),
    deleteVoters
);

module.exports = router;