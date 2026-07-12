const express = require("express");
const multer = require("multer");
const { uploadExcel } = require("../controllers/commissionerController");
const authMiddleware = require("../middleware/authMiddleware");
const roleCheck = require("../middleware/roleMiddleware");
const { validateExcelUpload, handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// 📤 Upload Excel (commissioner-only)
// Note: Manual validation in controller instead of express-validator due to FormData/multer compatibility
router.post(
    "/upload",
    authMiddleware,
    roleCheck(["commissioner"]),
    upload.single("file"),
    uploadExcel
);

module.exports = router;