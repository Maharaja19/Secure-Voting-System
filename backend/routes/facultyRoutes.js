const express = require("express");
const multer = require("multer");
const { facultyLogin, uploadExcel } = require("../controllers/facultyController");
const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");
const { validateFacultyLogin, validateExcelUpload, handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// 🔐 Faculty login
router.post("/login", validateFacultyLogin, handleValidationErrors, facultyLogin);

// 📤 Upload Excel (faculty-only)
// Note: Manual validation in controller instead of express-validator due to FormData/multer compatibility
router.post(
    "/upload",
    authMiddleware,
    roleCheck(["faculty"]),
    upload.single("file"),
    uploadExcel
);

module.exports = router;