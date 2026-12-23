/**
 * Face Recognition Routes
 * Node.js/Express backend routes that proxy to the Python face recognition service.
 *
 * Authorization model (Phase 1):
 *   - Voter endpoints (verify, verify-with-liveness, enroll, status) require the
 *     `voter` role and only ever act on the authenticated voter's own record.
 *   - Commissioner endpoints (upload, generate-encoding) require the
 *     `commissioner` role; upload additionally requires that the target voter
 *     belongs to an election created by the calling commissioner (checked in
 *     the controller).
 */

const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const roleCheck = require('../middleware/roleMiddleware');
const { rateLimitMiddleware } = require('../middleware/redisRateLimit');
const faceController = require('../controllers/faceController');

const voterOnly = [authMiddleware, roleCheck(['voter'])];
const commissionerOnly = [authMiddleware, roleCheck(['commissioner'])];

// Biometric matching attempts: limited per authenticated voter.
const faceVerifyLimit = rateLimitMiddleware('face');
// Commissioner enrollment/encoding: per commissioner, sized for bulk registration.
const faceAdminLimit = rateLimitMiddleware('faceAdmin');

// POST /api/face/liveness-challenge — voter obtains a random, single-use action sequence
router.post('/liveness-challenge', ...voterOnly, faceVerifyLimit, faceController.createLivenessChallenge);

// POST /api/face/verify-with-liveness — voter submits { challengeId, capturedFrames }
router.post('/verify-with-liveness', ...voterOnly, faceVerifyLimit, faceController.verifyFaceWithLiveness);

// POST /api/face/verify — single frame: refused (a single match never establishes liveness)
router.post('/verify', ...voterOnly, faceVerifyLimit, faceController.verifyFace);

// POST /api/face/enroll — voter self-enrollment (Body: { capturedImage })
router.post('/enroll', ...voterOnly, faceVerifyLimit, faceController.enrollFace);

// POST /api/face/upload — commissioner registers a voter's face
// Body: { voterId, image } or { voterId, faceEncoding: number[128] }
router.post('/upload', ...commissionerOnly, faceAdminLimit, (req, res) => {
  if (req.body && req.body.faceEncoding) {
    return faceController.uploadFaceEncoding(req, res);
  }
  return faceController.uploadFaceImage(req, res);
});

// GET /api/face/status — voter's own verification status
router.get('/status', ...voterOnly, faceController.checkFaceVerificationStatus);

// POST /api/face/generate-encoding — commissioner helper: checks that an image
// contains an encodable face. The embedding itself is never returned.
router.post('/generate-encoding', ...commissionerOnly, faceAdminLimit, faceController.generateFaceEncoding);

module.exports = router;
