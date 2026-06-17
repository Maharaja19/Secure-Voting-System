const express = require("express");
const { voterLogin } = require("../controllers/voterAuthController");
const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");
const { validateStudentLogin, handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();

// 🔐 Voter login (domain + referral check)
router.post("/login", validateStudentLogin, handleValidationErrors, voterLogin);

const Voter = require("../models/Voter");

// 👤 Voter profile (optional)
router.get(
    "/profile",
    authMiddleware,
    roleCheck(["student"]),
    async (req, res) => {
        try {
            const voter = await Voter.findById(req.user.userId);
            if (!voter) {
                return res.status(404).json({ message: "Voter not found" });
            }
            res.json({
                studentId: voter._id,
                role: "student",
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
