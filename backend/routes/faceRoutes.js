const express = require("express");
const {
    uploadFaceEncoding,
    verifyFace,
    checkFaceVerificationStatus,
    generateFaceEncoding
} = require("../controllers/faceController");

const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");

const router = express.Router();

/**
 * Faculty Routes - For managing student face encodings
 */

// Upload face encoding for a student (during registration)
router.post(
    "/upload",
    authMiddleware,
    roleCheck(["faculty"]),
    uploadFaceEncoding
);

// Generate face encoding from image (helper endpoint)
router.post(
    "/generate-encoding",
    authMiddleware,
    roleCheck(["faculty"]),
    generateFaceEncoding
);

/**
 * Student Routes - For face verification
 */

// Verify student's face
router.post(
    "/verify",
    authMiddleware,
    roleCheck(["student"]),
    verifyFace
);

// Check face verification status
router.get(
    "/status",
    authMiddleware,
    roleCheck(["student"]),
    checkFaceVerificationStatus
);

module.exports = router;
