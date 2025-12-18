const express = require("express");
const { studentLogin } = require("../controllers/studentController");
const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");
const { validateStudentLogin, handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();

// 🔐 Student login (domain + referral check)
router.post("/login", validateStudentLogin, handleValidationErrors, studentLogin);

// 👤 Student profile (optional)
router.get(
    "/profile",
    authMiddleware,
    roleCheck(["student"]),
    (req, res) => {
        res.json({
            studentId: req.user.userId,
            role: req.user.role
        });
    }
);

module.exports = router;
