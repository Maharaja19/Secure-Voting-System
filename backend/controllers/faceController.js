const logger = require("../utils/logger");
const Voter = require("../models/Voter");
const Election = require("../models/Election");
const axios = require("axios");
const mongoose = require("mongoose");
const { getUTCNow } = require("../utils/timeUtils");
const { sendFaceRegistrationEmail } = require("../utils/emailService");

// ⚠️ Fail-fast if ML service URL not set in production
if (process.env.NODE_ENV === 'production' && !process.env.FACE_RECOGNITION_API_URL) {
  throw new Error('FACE_RECOGNITION_API_URL environment variable must be set in production');
}

// Helper to get ML service URL with fallback
const getFaceApiUrl = () => {
  return process.env.FACE_RECOGNITION_API_URL || 'http://localhost:5001';
};

/**
 * All calls to the internal ML service go through mlPost (H3):
 *   - attaches the shared X-Internal-Token (ML_SERVICE_TOKEN);
 *   - fails closed if the token is not configured or the ML service rejects it
 *     (treated as "service unavailable", never forwarded as a user error).
 */
const mlUnavailableError = (code) => Object.assign(new Error('Face recognition service unavailable'), { code });

const mlPost = async (url, data, config = {}) => {
    const token = process.env.ML_SERVICE_TOKEN;
    if (!token || token.length < 32) {
        throw mlUnavailableError('ML_NOT_CONFIGURED');
    }
    try {
        return await axios.post(url, data, {
            ...config,
            headers: { 'Content-Type': 'application/json', ...(config.headers || {}), 'X-Internal-Token': token }
        });
    } catch (error) {
        if (error.response && (error.response.status === 401 || error.response.status === 403)) {
            throw mlUnavailableError('ML_AUTH_FAILED');
        }
        if (error.response && error.response.status === 503) {
            // e.g. liveness runtime (MediaPipe) not ready on the ML host
            throw mlUnavailableError('ML_NOT_READY');
        }
        throw error;
    }
};

const ML_UNAVAILABLE_CODES = new Set(['ECONNREFUSED', 'ECONNABORTED', 'ETIMEDOUT', 'ML_NOT_CONFIGURED', 'ML_AUTH_FAILED', 'ML_NOT_READY']);
const isMlUnavailable = (error) => Boolean(error && ML_UNAVAILABLE_CODES.has(error.code));

const DLIB_ALGORITHM = "dlib";
const DLIB_VERSION = "dlib_face_recognition_resnet_model_v1";

/**
 * Load a voter only if it belongs to an election created by this commissioner.
 * Returns null for unknown voters AND for voters of other commissioners, so the
 * response does not reveal whether a foreign voter exists.
 */
const findVoterOwnedByCommissioner = async (voterId, commissionerId) => {
    if (!mongoose.Types.ObjectId.isValid(voterId) || !mongoose.Types.ObjectId.isValid(commissionerId)) {
        return null;
    }
    const voter = await Voter.findById(voterId);
    if (!voter) return null;
    const election = await Election.findOne({ _id: voter.electionId, createdBy: commissionerId });
    return election ? voter : null;
};

const isValidEncoding = (encoding) =>
    Array.isArray(encoding) &&
    encoding.length === 128 &&
    encoding.every((n) => typeof n === 'number' && Number.isFinite(n));

/**
 * True when a stored template exists but could not be decrypted
 * (missing/wrong key, tampered ciphertext). Set by the Voter post-init hook.
 */
const biometricUnavailable = (voter) => Boolean(voter && voter.$locals && voter.$locals.faceEmbeddingUnavailable);

/**
 * H2: never forward match distance, confidence or liveness internals, and only
 * forward ML messages that are short and contain no numbers (scores) or
 * exception text. Anything else becomes the generic fallback.
 */
const safeClientMessage = (message, fallback) =>
    typeof message === 'string' && message.length <= 120 && /^[A-Za-z ,.'()-]+$/.test(message)
        ? message
        : fallback;

const BIOMETRIC_UNAVAILABLE_RESPONSE = {
    message: "Stored biometric template is unavailable. Please contact your Election Commissioner."
};

/**
 * =========================
 * UPLOAD FACE ENCODING (Election Commissioner)
 * =========================
 * Upload face encoding for a voter during registration
 */
const uploadFaceEncoding = async (req, res) => {
    try {
        const { voterId, faceEncoding } = req.body;
        const commissionerId = req.user.userId;

        // Validate required fields
        if (!voterId || !faceEncoding) {
            return res.status(400).json({ 
                message: "Voter ID and face encoding are required" 
            });
        }

        // Validate face encoding is array of 128 finite numbers
        if (!isValidEncoding(faceEncoding)) {
            return res.status(400).json({ 
                message: "Face encoding must be an array of 128 numbers" 
            });
        }

        // Validate voterId
        if (!mongoose.Types.ObjectId.isValid(voterId)) {
            return res.status(400).json({ message: "Invalid voter ID format" });
        }

        // Voter must belong to an election owned by this commissioner
        const voter = await findVoterOwnedByCommissioner(voterId, commissionerId);
        if (!voter) {
            return res.status(404).json({ message: "Voter not found or you don't have permission" });
        }

        // Update voter with face encoding (encrypted by the Voter pre-save hook)
        voter.faceEncoding = faceEncoding;
        voter.faceVerified = false; // Reset verification status
        voter.faceRegistered = true;
        voter.faceRegisteredAt = new Date();
        voter.faceEmbeddingAlgorithm = DLIB_ALGORITHM;
        voter.faceEmbeddingVersion = DLIB_VERSION;
        await voter.save();

        res.status(200).json({
            message: "Face encoding uploaded successfully",
            voter: {
                _id: voter._id,
                name: voter.name,
                email: voter.email,
                faceEncoded: !!voter.faceEncoding
            }
        });

    } catch (error) {
        logger.error("Upload Face Encoding Error:", error.message);
        res.status(500).json({ message: "Server error while uploading face encoding" });
    }
};

/**
 * =========================
 * UPLOAD FACE IMAGE (Election Commissioner)
 * =========================
 * Body: { voterId, image } — the image is encoded by the ML service and only the
 * (encrypted) embedding is stored. The voter must belong to one of the
 * commissioner's elections.
 */
const uploadFaceImage = async (req, res) => {
    try {
        const { voterId, image } = req.body || {};
        const commissionerId = req.user.userId;

        if (!voterId || !image) {
            return res.status(400).json({ success: false, message: 'voterId and image are required.' });
        }
        if (!mongoose.Types.ObjectId.isValid(voterId)) {
            return res.status(400).json({ success: false, message: 'Invalid voter ID format.' });
        }

        const voter = await findVoterOwnedByCommissioner(voterId, commissionerId);
        if (!voter) {
            return res.status(404).json({ success: false, message: "Voter not found or you don't have permission." });
        }

        let encoding;
        try {
            const faceApiResponse = await mlPost(
                `${getFaceApiUrl()}/encode-face`,
                { image },
                { timeout: 15000 }
            );
            encoding = faceApiResponse.data && faceApiResponse.data.encoding;
        } catch (apiError) {
            if (isMlUnavailable(apiError)) {
                return res.status(503).json({ success: false, message: 'Face recognition service is unavailable.' });
            }
            if (apiError.response?.data) {
                return res.status(400).json({
                    success: false,
                    message: safeClientMessage(apiError.response.data.error, 'Face encoding failed.'),
                });
            }
            throw apiError;
        }

        if (!isValidEncoding(encoding)) {
            return res.status(400).json({
                success: false,
                message: 'Failed to generate a valid face encoding from the image.',
            });
        }

        // Use document save (not findByIdAndUpdate) so the pre-save hook encrypts the embedding.
        voter.faceEncoding = encoding;
        voter.faceVerified = false;
        voter.faceRegistered = true;
        voter.faceRegisteredAt = new Date();
        voter.faceEmbeddingAlgorithm = DLIB_ALGORITHM;
        voter.faceEmbeddingVersion = DLIB_VERSION;
        await voter.save();

        return res.status(200).json({
            success: true,
            message: `Face encoding registered for ${voter.name}.`,
        });
    } catch (error) {
        logger.error('[Face Upload] Error:', error.message);
        return res.status(500).json({ success: false, message: 'Internal server error.' });
    }
};

/**
 * =========================
 * LIVENESS CHALLENGE-RESPONSE (Voter) — Phase 1, H1
 * =========================
 * A single face match never establishes verification. Voters must:
 *   1. POST /api/face/liveness-challenge  -> random action sequence (single use,
 *      120 s, stored hashed on the voter);
 *   2. POST /api/face/verify-with-liveness { challengeId, capturedFrames } ->
 *      the ML service checks the actions in order AND identity across frames.
 * Replays are blocked by single-use challenges and per-voter frame hashes.
 */
const LIVENESS_ACTIONS = ['turn_left', 'turn_right', 'blink'];
const LIVENESS_SEQUENCE_LENGTH = 4;
const LIVENESS_CHALLENGE_TTL_MS = 120 * 1000;
const LIVENESS_MIN_FRAMES = 12;
const LIVENESS_MAX_FRAMES = 40;
const LIVENESS_MAX_FRAME_CHARS = 300 * 1024; // base64 JPEG, ~225 KB decoded
const LIVENESS_FRAME_HASH_HISTORY = 400;
const LIVENESS_INSTRUCTIONS = {
    turn_left: 'Turn your head to your LEFT, then back to the centre',
    turn_right: 'Turn your head to your RIGHT, then back to the centre',
    blink: 'Close your eyes for a moment, then open them'
};

const sha256Hex = (value) => require('crypto').createHash('sha256').update(value).digest('hex');

const randomActionSequence = () => {
    const crypto = require('crypto');
    const sequence = [];
    while (sequence.length < LIVENESS_SEQUENCE_LENGTH) {
        const options = LIVENESS_ACTIONS.filter((a) => a !== sequence[sequence.length - 1]);
        sequence.push(options[crypto.randomInt(0, options.length)]);
    }
    return sequence;
};

const LIVENESS_FAILED_MESSAGE = "Liveness or identity could not be confirmed. Please request a new challenge and follow the instructions.";

const createLivenessChallenge = async (req, res) => {
    try {
        const voter = await Voter.findById(req.user.userId).select('_id faceRegistered');
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }
        if (!voter.faceRegistered) {
            return res.status(400).json({ message: "Face registration required before voting." });
        }
        const challengeId = require('crypto').randomBytes(32).toString('base64url');
        const sequence = randomActionSequence();
        await Voter.updateOne({ _id: voter._id }, {
            $set: {
                livenessChallengeHash: sha256Hex(challengeId),
                livenessChallengeSequence: sequence,
                livenessChallengeExpiresAt: new Date(Date.now() + LIVENESS_CHALLENGE_TTL_MS)
            }
        });
        return res.status(200).json({
            challengeId,
            sequence,
            instructions: sequence.map((a) => LIVENESS_INSTRUCTIONS[a]),
            expiresInSeconds: LIVENESS_CHALLENGE_TTL_MS / 1000,
            frames: { min: LIVENESS_MIN_FRAMES, max: LIVENESS_MAX_FRAMES }
        });
    } catch (error) {
        logger.error("Liveness Challenge Error:", error.message);
        return res.status(500).json({ message: "Server error creating liveness challenge" });
    }
};

/**
 * Single-frame verification no longer establishes verification (H1).
 * Kept as an explicit refusal so old clients get a clear answer.
 */
const verifyFace = async (req, res) => {
    return res.status(400).json({
        verified: false,
        requiresLiveness: true,
        message: "Liveness verification is required. Request a liveness challenge and submit a frame sequence."
    });
};

const verifyFaceWithLiveness = async (req, res) => {
    try {
        const { challengeId, capturedFrames } = req.body || {};
        const voterId = req.user.userId;

        if (typeof challengeId !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(challengeId)) {
            return res.status(400).json({ verified: false, message: "A valid liveness challenge is required" });
        }
        if (!Array.isArray(capturedFrames) ||
            capturedFrames.length < LIVENESS_MIN_FRAMES || capturedFrames.length > LIVENESS_MAX_FRAMES ||
            !capturedFrames.every((f) => typeof f === 'string' && f.length > 0 && f.length <= LIVENESS_MAX_FRAME_CHARS)) {
            return res.status(400).json({
                verified: false,
                message: `Between ${LIVENESS_MIN_FRAMES} and ${LIVENESS_MAX_FRAMES} captured frames are required`
            });
        }

        // 1. Consume the challenge atomically (single use, even on failure).
        const consumed = await Voter.findOneAndUpdate(
            {
                _id: voterId,
                livenessChallengeHash: sha256Hex(challengeId),
                livenessChallengeExpiresAt: { $gt: new Date() }
            },
            { $set: { livenessChallengeHash: null, livenessChallengeExpiresAt: null, livenessChallengeSequence: [] } },
            { new: false }
        ).select('+livenessChallengeSequence +recentLivenessFrameHashes');

        if (!consumed) {
            return res.status(400).json({
                verified: false,
                message: "Liveness challenge is invalid, expired or already used. Please request a new challenge."
            });
        }
        const sequence = consumed.livenessChallengeSequence;

        // 2. Exact-replay detection: any previously submitted frame is rejected.
        const frameHashes = capturedFrames.map((f) => sha256Hex(f));
        const seen = new Set(consumed.recentLivenessFrameHashes || []);
        const replayed = frameHashes.some((h) => seen.has(h)) || new Set(frameHashes).size !== frameHashes.length;
        await Voter.updateOne({ _id: voterId }, {
            $push: { recentLivenessFrameHashes: { $each: frameHashes, $slice: -LIVENESS_FRAME_HASH_HISTORY } }
        });
        if (replayed) {
            logger.warn(`Liveness replay rejected for voter ${voterId}`);
            return res.status(400).json({ verified: false, livenessVerified: false, message: LIVENESS_FAILED_MESSAGE });
        }

        // 3. Decrypted template (never leaves the backend except to the ML service).
        const voter = await Voter.findById(voterId).select('+faceVerificationExpiry');
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }
        if (!voter.faceRegistered) {
            return res.status(400).json({ message: "Face registration required before voting." });
        }
        if (biometricUnavailable(voter)) {
            return res.status(500).json(BIOMETRIC_UNAVAILABLE_RESPONSE);
        }
        if (!isValidEncoding(voter.faceEncoding)) {
            return res.status(400).json({ message: "Face registration required before voting." });
        }

        let mlResult;
        try {
            const response = await mlPost(
                `${getFaceApiUrl()}/verify-liveness-challenge`,
                { capturedFrames, storedEncoding: voter.faceEncoding, challenge: { sequence } },
                { timeout: 30000 }
            );
            mlResult = response.data || {};
        } catch (apiError) {
            if (isMlUnavailable(apiError)) {
                return res.status(503).json({
                    message: "Face recognition service unavailable. Please try again or contact support."
                });
            }
            logger.error("Liveness ML Error:", apiError.message);
            return res.status(400).json({ verified: false, livenessVerified: false, message: LIVENESS_FAILED_MESSAGE });
        }

        const verified = mlResult.verified === true &&
            mlResult.livenessVerified === true &&
            mlResult.faceVerified === true;

        if (!verified) {
            logger.info(`Liveness verification failed for voter ${voterId} (${typeof mlResult.reason === 'string' ? mlResult.reason.slice(0, 40) : 'unknown'})`);
            return res.status(400).json({ verified: false, livenessVerified: false, message: LIVENESS_FAILED_MESSAGE });
        }

        const now = getUTCNow();
        const expiryMinutes = parseInt(process.env.FACE_VERIFICATION_EXPIRY_MINUTES || '30', 10);
        voter.faceVerified = true;
        voter.faceVerificationExpiry = new Date(now.getTime() + expiryMinutes * 60 * 1000);
        await voter.save();
        logger.info(`Liveness verification successful for voter ${voterId}`);

        return res.status(200).json({
            verified: true,
            livenessVerified: true,
            message: "Identity verified successfully",
            expiresAt: voter.faceVerificationExpiry
        });
    } catch (error) {
        logger.error("Liveness Verification Error:", error.message);
        return res.status(500).json({ message: "Server error during face verification" });
    }
};

/**
 * =========================
 * CHECK FACE VERIFICATION STATUS
 * =========================
 * Check if voter is face verified and session is still valid
 */
const checkFaceVerificationStatus = async (req, res) => {
    try {
        const voterId = req.user.userId;

        const voter = await Voter.findById(voterId).select('+faceVerificationExpiry');
        
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // Check if face is encoded
        if (!voter.faceEncoding || voter.faceEncoding.length === 0) {
            return res.status(200).json({
                hasFaceEncoding: false,
                faceVerified: false,
                requiresVerification: false,
                message: "Face encoding not registered"
            });
        }

        // Check if already verified
        if (!voter.faceVerified) {
            return res.status(200).json({
                hasFaceEncoding: true,
                faceVerified: false,
                requiresVerification: true,
                message: "Face verification required"
            });
        }

        // Check if verification session has expired
        const now = getUTCNow();
        if (voter.faceVerificationExpiry && voter.faceVerificationExpiry < now) {
            // Session expired, reset verification
            voter.faceVerified = false;
            voter.faceVerificationExpiry = null;
            await voter.save();

            return res.status(200).json({
                hasFaceEncoding: true,
                faceVerified: false,
                requiresVerification: true,
                sessionExpired: true,
                message: "Face verification session expired. Please verify again."
            });
        }

        // Still valid
        const timeRemaining = voter.faceVerificationExpiry 
            ? Math.floor((voter.faceVerificationExpiry - now) / 60000) // minutes
            : 0;

        res.status(200).json({
            hasFaceEncoding: true,
            faceVerified: true,
            requiresVerification: false,
            sessionValid: true,
            expiresAt: voter.faceVerificationExpiry,
            timeRemainingMinutes: timeRemaining,
            message: "Face verification active"
        });

    } catch (error) {
        logger.error("Check Face Status Error:", error);
        res.status(500).json({ message: "Server error checking face verification status" });
    }
};

/**
 * =========================
 * GENERATE FACE ENCODING FROM IMAGE
 * =========================
 * Helper function to generate encoding from uploaded photo
 */
const generateFaceEncoding = async (req, res) => {
    try {
        const { image } = req.body;

        if (!image) {
            return res.status(400).json({ 
                message: "Image is required" 
            });
        }

        // Call Python Face Recognition API to generate encoding
        const faceApiUrl = getFaceApiUrl();
        
        const response = await mlPost(
            `${faceApiUrl}/encode-face`,
            { image },
            {
                timeout: 10000,
                headers: {
                    'Content-Type': 'application/json'
                }
            }
        );

        // Never return the biometric embedding to the client.
        const encoding = response.data && response.data.encoding;
        if (!isValidEncoding(encoding)) {
            return res.status(400).json({ message: "No encodable face detected in the image" });
        }
        res.status(200).json({
            success: true,
            faceDetected: true,
            encodingLength: encoding.length,
            message: "Face detected and encodable"
        });

    } catch (error) {
        logger.error("Generate Face Encoding Error:", error.message);
        
        if (isMlUnavailable(error)) {
            return res.status(503).json({ 
                message: "Face recognition service unavailable" 
            });
        }

        if (error.response?.data?.error) {
            return res.status(400).json({ 
                message: safeClientMessage(error.response.data.error, 'Face encoding failed')
            });
        }

        res.status(500).json({ 
            message: "Server error generating face encoding"
        });
    }
};

/**
 * =========================
 * SELF-ENROLL FACE (Voter)
 * =========================
 * Enroll voter's own face encoding using camera base64
 */
const enrollFace = async (req, res) => {
    try {
        const { capturedImage } = req.body;
        const voterId = req.user.userId;

        if (!capturedImage) {
            return res.status(400).json({ 
                message: "Captured image is required" 
            });
        }

        // Find the voter
        const voter = await Voter.findById(voterId);
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // Throw an error if voter tries to double-register their face
        if (voter.faceRegistered) {
            return res.status(400).json({ 
                message: "Face has already been registered for this voter" 
            });
        }

        // Call Python Face Recognition API to generate encoding from capture
        const faceApiUrl = getFaceApiUrl();
        
        try {
            const response = await mlPost(
                `${faceApiUrl}/encode-face`,
                { image: capturedImage },
                {
                    timeout: 15000,
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            const { encoding } = response.data;

            if (!isValidEncoding(encoding)) {
                return res.status(400).json({ 
                    message: "Could not generate a valid face encoding. Please capture clearly and try again." 
                });
            }

            // Save the face encoding and details to voter document
            voter.faceEncoding = encoding;
            voter.faceRegistered = true;
            voter.faceRegisteredAt = new Date();
            voter.faceEmbeddingAlgorithm = DLIB_ALGORITHM;
            voter.faceEmbeddingVersion = DLIB_VERSION;
            voter.photoUploaded = false; // Do NOT store the raw image
            
            await voter.save();

            // Trigger Face Registration Successful email asynchronously
            try {
                const electionDetails = await Election.findById(voter.electionId);
                sendFaceRegistrationEmail(voter.email, voter.name, electionDetails).catch(err => {
                    logger.error("Failed sending face registration email asynchronously:", err);
                });
            } catch (emailErr) {
                logger.error("Error looking up election for face registration email:", emailErr);
            }

            res.status(200).json({
                message: "Face registered successfully",
                faceRegistered: true,
                faceRegisteredAt: voter.faceRegisteredAt,
                voter: {
                    _id: voter._id,
                    name: voter.name,
                    email: voter.email,
                    faceRegistered: voter.faceRegistered,
                    faceRegisteredAt: voter.faceRegisteredAt
                }
            });

        } catch (apiError) {
            logger.error("Face Recognition API Error (enroll):", apiError.message);
            
            if (isMlUnavailable(apiError)) {
                return res.status(503).json({ 
                    message: "Face recognition service unavailable. Please try again or contact support." 
                });
            }
            
            if (apiError.response?.data?.error) {
                return res.status(400).json({
                    message: safeClientMessage(apiError.response.data.error, 'Face encoding failed')
                });
            }

            return res.status(500).json({
                message: "Failed to process face encoding from image"
            });
        }

    } catch (error) {
        logger.error("Self Enroll Face Error:", error);
        res.status(500).json({ message: "Server error during face self-enrollment" });
    }
};

module.exports = {
    createLivenessChallenge,
    uploadFaceEncoding,
    uploadFaceImage,
    verifyFace,
    verifyFaceWithLiveness,
    checkFaceVerificationStatus,
    generateFaceEncoding,
    enrollFace
};
