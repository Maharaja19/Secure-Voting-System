/**
 * Face Recognition Routes
 * Node.js/Express backend routes that proxy to the Python face recognition service.
 * Handles /api/face/verify, /api/face/verify-with-liveness, and /api/face/upload endpoints.
 */

const express = require('express');
const router = express.Router();
const axios = require('axios');
const Voter = require('../models/Voter'); // adjust path as needed
const authMiddleware = require('../middleware/authMiddleware'); // your JWT middleware
const faceController = require('../controllers/faceController');

// ⚠️ Use FACE_RECOGNITION_API_URL for consistency with backend config
const FACE_API_URL = process.env.FACE_RECOGNITION_API_URL || process.env.FACE_API_URL || 'http://localhost:5001';

if (process.env.NODE_ENV === 'production' && !process.env.FACE_RECOGNITION_API_URL && !process.env.FACE_API_URL) {
  console.warn('[FACE_ROUTES] Warning: FACE_RECOGNITION_API_URL not set. Using localhost:5001 (ML service on same server).');
}

// ─────────────────────────────────────────────
// POST /api/face/verify
// Called during login 2FA step after OTP passes.
// Body: { capturedImage: "data:image/jpeg;base64,..." }
// Requires: JWT token (student must be OTP-verified)
// ─────────────────────────────────────────────
router.post('/verify', authMiddleware, faceController.verifyFace);

// ─────────────────────────────────────────────
// POST /api/face/verify-with-liveness
// Enhanced verification with liveness detection using frame sequence.
// Body: { capturedFrames: ["data:image/jpeg;base64,...", ...] }
// Requires: JWT token (student must be OTP-verified)
// ─────────────────────────────────────────────
router.post('/verify-with-liveness', authMiddleware, faceController.verifyFaceWithLiveness);

// ─────────────────────────────────────────────
// POST /api/face/enroll
// Called by student to enroll their own face using camera capture.
// Body: { capturedImage: "data:image/jpeg;base64,..." }
// Requires: Student JWT token
// ─────────────────────────────────────────────
router.post('/enroll', authMiddleware, faceController.enrollFace);

// ─────────────────────────────────────────────
// POST /api/face/upload
// Called by faculty when registering a student's face.
// Body: { studentId: "...", image: "data:image/jpeg;base64,..." }
// Requires: Faculty JWT token
// ─────────────────────────────────────────────
router.post('/upload', authMiddleware, async (req, res) => {
  if (req.body.faceEncoding) {
    return faceController.uploadFaceEncoding(req, res);
  }
  try {
    const { studentId, image } = req.body;

    if (!studentId || !image) {
      return res.status(400).json({ success: false, message: 'studentId and image are required.' });
    }

    // Verify student exists
    const student = await Student.findById(studentId);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    // Call Python service to generate face encoding
    const faceApiResponse = await axios.post(
      `${FACE_API_URL}/encode-face`,
      { image },
      { timeout: 15000 }
    );

    const { encoding, message } = faceApiResponse.data;

    if (!encoding || encoding.length !== 128) {
      return res.status(400).json({
        success: false,
        message: 'Failed to generate a valid face encoding from the image.',
      });
    }

    // Save encoding to student record
    await Student.findByIdAndUpdate(studentId, {
      faceEncoding: encoding,
      faceRegistered: true,
      faceRegisteredAt: new Date(),
      faceEmbeddingAlgorithm: "dlib",
      faceEmbeddingVersion: "dlib_face_recognition_resnet_model_v1",
    });

    return res.status(200).json({
      success: true,
      message: `Face encoding registered for ${student.name}.`,
    });
  } catch (error) {
    if (error.code === 'ECONNREFUSED' || error.code === 'ECONNABORTED') {
      return res.status(503).json({
        success: false,
        message: 'Face recognition service is unavailable.',
      });
    }

    if (error.response?.data) {
      return res.status(400).json({
        success: false,
        message: error.response.data.error || 'Face encoding failed.',
      });
    }

    console.error('[Face Upload] Error:', error.message);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
});

// ─────────────────────────────────────────────
// GET /api/face/status
// Check face verification status
// Requires: JWT token
// ─────────────────────────────────────────────
router.get('/status', authMiddleware, faceController.checkFaceVerificationStatus);

// ─────────────────────────────────────────────
// POST /api/face/generate-encoding
// Generate face encoding from image (helper endpoint)
// Body: { image: "data:image/jpeg;base64,..." }
// Requires: JWT token
// ─────────────────────────────────────────────
router.post('/generate-encoding', authMiddleware, faceController.generateFaceEncoding);

module.exports = router;
