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

        // Validate face encoding is array of 128 numbers
        if (!Array.isArray(faceEncoding) || faceEncoding.length !== 128) {
            return res.status(400).json({ 
                message: "Face encoding must be an array of 128 numbers" 
            });
        }

        // Validate voterId
        if (!mongoose.Types.ObjectId.isValid(voterId)) {
            return res.status(400).json({ message: "Invalid voter ID format" });
        }

        // Find the voter
        const voter = await Voter.findById(voterId);
        
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // Check if election belongs to commissioner
        const Election = require("../models/Election");
        const election = await Election.findOne({ 
            _id: voter.electionId, 
            createdBy: commissionerId 
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission" });
        }

        // Update voter with face encoding
        voter.faceEncoding = faceEncoding;
        voter.faceVerified = false; // Reset verification status
        voter.faceRegistered = true;
        voter.faceRegisteredAt = new Date();
        voter.faceEmbeddingAlgorithm = "dlib";
        voter.faceEmbeddingVersion = "dlib_face_recognition_resnet_model_v1";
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
        logger.error("Upload Face Encoding Error:", error);
        res.status(500).json({ message: "Server error while uploading face encoding" });
    }
};

/**
 * =========================
 * VERIFY FACE (Voter)
 * =========================
 * Verify voter's face against stored encoding with liveness detection
 */
const verifyFace = async (req, res) => {
    try {
        const { capturedImage, requireLiveness } = req.body;
        const voterId = req.user.userId;

        if (!capturedImage) {
            return res.status(400).json({ 
                message: "Captured image is required" 
            });
        }

        // Get voter with face encoding
        const voter = await Voter.findById(voterId).select('+faceEncoding');
        
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // Check if face is registered
        if (!voter.faceRegistered) {
            return res.status(400).json({ 
                message: "Face registration required before voting." 
            });
        }

        // Check if voter has face encoding
        if (!voter.faceEncoding || voter.faceEncoding.length === 0) {
            return res.status(400).json({ 
                message: "Face registration required before voting." 
            });
        }

        // Call Python Face Recognition API with liveness detection
        const faceApiUrl = getFaceApiUrl();
        const livenessRequired = requireLiveness !== false; // Default to true
        
        try {
            const response = await axios.post(
                `${faceApiUrl}/verify-face`,
                {
                    capturedImage,
                    storedEncoding: voter.faceEncoding,
                    requireLiveness: livenessRequired
                },
                {
                    timeout: 15000, // 15 second timeout for liveness detection
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            const { verified, confidence, distance, message, processingTimeMs, livenessVerified, livenessDetails } = response.data;

            if (verified) {
                // Update voter as face verified
                const now = getUTCNow();
                const expiryMinutes = parseInt(process.env.FACE_VERIFICATION_EXPIRY_MINUTES || '30');
                
                voter.faceVerified = true;
                voter.faceVerificationExpiry = new Date(now.getTime() + expiryMinutes * 60 * 1000);
                await voter.save();

                // Log successful verification
                logger.info(`Face verification successful for voter ${voterId} - ` +
                          `Confidence: ${confidence}, Distance: ${distance}, ` +
                          `Liveness: ${livenessVerified}, Processing Time: ${processingTimeMs}ms`);

                res.status(200).json({
                    verified: true,
                    livenessVerified: livenessVerified,
                    message: "Face verified successfully",
                    confidence,
                    expiresAt: voter.faceVerificationExpiry,
                    livenessDetails: livenessDetails
                });
            } else {
                // Verification failed
                logger.debug(`Face verification failed for voter ${voterId}: ${message}`);
                
                res.status(400).json({
                    verified: false,
                    livenessVerified: livenessVerified || false,
                    message: message || "Face does not match or liveness check failed",
                    confidence,
                    distance,
                    livenessDetails: livenessDetails
                });
            }

        } catch (apiError) {
            logger.error("Face Recognition API Error:", apiError.message);
            
            // Handle API errors gracefully
            if (apiError.code === 'ECONNREFUSED') {
                return res.status(503).json({ 
                    message: "Face recognition service unavailable. Please try again or contact support." 
                });
            }
            
            if (apiError.response?.data?.message) {
                return res.status(400).json({
                    verified: false,
                    livenessVerified: false,
                    message: apiError.response.data.message
                });
            }

            throw apiError; // Re-throw for general error handling
        }

    } catch (error) {
        logger.error("Face Verification Error:", error);
        res.status(500).json({ 
            message: "Server error during face verification",
            error: error.message 
        });
    }
};

/**
 * =========================
 * VERIFY FACE WITH ENHANCED LIVENESS (Voter)
 * =========================
 * Verify voter's face with enhanced liveness detection using frame sequence
 */
const verifyFaceWithLiveness = async (req, res) => {
    try {
        const { capturedFrames } = req.body;
        const voterId = req.user.userId;

        if (!capturedFrames || !Array.isArray(capturedFrames) || capturedFrames.length < 5) {
            return res.status(400).json({ 
                message: "At least 5 captured frames are required for enhanced verification" 
            });
        }

        // Get voter with face encoding
        const voter = await Voter.findById(voterId).select('+faceEncoding');
        
        if (!voter) {
            return res.status(404).json({ message: "Voter not found" });
        }

        // Check if face is registered
        if (!voter.faceRegistered) {
            return res.status(400).json({ 
                message: "Face registration required before voting." 
            });
        }

        // Check if voter has face encoding
        if (!voter.faceEncoding || voter.faceEncoding.length === 0) {
            return res.status(400).json({ 
                message: "Face registration required before voting." 
            });
        }

        // Call Python Face Recognition API with enhanced liveness detection
        const faceApiUrl = getFaceApiUrl();
        
        try {
            const response = await axios.post(
                `${faceApiUrl}/verify-face-with-liveness`,
                {
                    capturedFrames,
                    storedEncoding: voter.faceEncoding
                },
                {
                    timeout: 20000, // 20 second timeout for enhanced verification
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            const { verified, faceVerified, livenessVerified, confidence, distance, message, processingTimeMs, livenessDetails } = response.data;

            if (verified) {
                // Update voter as face verified
                const now = getUTCNow();
                const expiryMinutes = parseInt(process.env.FACE_VERIFICATION_EXPIRY_MINUTES || '30');
                
                voter.faceVerified = true;
                voter.faceVerificationExpiry = new Date(now.getTime() + expiryMinutes * 60 * 1000);
                await voter.save();

                // Log successful verification
                logger.info(`Enhanced face verification successful for voter ${voterId} - ` +
                          `Face: ${faceVerified}, Liveness: ${livenessVerified}, ` +
                          `Confidence: ${confidence}, Processing Time: ${processingTimeMs}ms`);

                res.status(200).json({
                    verified: true,
                    faceVerified: faceVerified,
                    livenessVerified: livenessVerified,
                    message: "Identity verified successfully",
                    confidence,
                    expiresAt: voter.faceVerificationExpiry,
                    livenessDetails: livenessDetails
                });
            } else {
                // Verification failed
                logger.debug(`Enhanced face verification failed for voter ${voterId}: ${message}`);
                
                res.status(400).json({
                    verified: false,
                    faceVerified: faceVerified || false,
                    livenessVerified: livenessVerified || false,
                    message: message || "Verification failed",
                    confidence,
                    distance,
                    livenessDetails: livenessDetails
                });
            }

        } catch (apiError) {
            logger.error("Enhanced Face Recognition API Error:", apiError.message);
            
            // Handle API errors gracefully
            if (apiError.code === 'ECONNREFUSED') {
                return res.status(503).json({ 
                    message: "Face recognition service unavailable. Please try again or contact support." 
                });
            }
            
            if (apiError.response?.data?.message) {
                return res.status(400).json({
                    verified: false,
                    faceVerified: false,
                    livenessVerified: false,
                    message: apiError.response.data.message
                });
            }

            throw apiError; // Re-throw for general error handling
        }

    } catch (error) {
        logger.error("Enhanced Face Verification Error:", error);
        res.status(500).json({ 
            message: "Server error during enhanced face verification",
            error: error.message 
        });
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
        
        const response = await axios.post(
            `${faceApiUrl}/encode-face`,
            { image },
            {
                timeout: 10000,
                headers: {
                    'Content-Type': 'application/json'
                }
            }
        );

        res.status(200).json(response.data);

    } catch (error) {
        logger.error("Generate Face Encoding Error:", error);
        
        if (error.code === 'ECONNREFUSED') {
            return res.status(503).json({ 
                message: "Face recognition service unavailable" 
            });
        }

        if (error.response?.data?.error) {
            return res.status(400).json({ 
                message: error.response.data.error 
            });
        }

        res.status(500).json({ 
            message: "Server error generating face encoding",
            error: error.message 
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
            const response = await axios.post(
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

            if (!encoding || !Array.isArray(encoding) || encoding.length !== 128) {
                return res.status(400).json({ 
                    message: "Could not generate a valid face encoding. Please capture clearly and try again." 
                });
            }

            // Save the face encoding and details to voter document
            voter.faceEncoding = encoding;
            voter.faceRegistered = true;
            voter.faceRegisteredAt = new Date();
            voter.faceEmbeddingAlgorithm = "dlib";
            voter.faceEmbeddingVersion = "dlib_face_recognition_resnet_model_v1";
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
            
            if (apiError.code === 'ECONNREFUSED') {
                return res.status(503).json({ 
                    message: "Face recognition service unavailable. Please try again or contact support." 
                });
            }
            
            if (apiError.response?.data?.error) {
                return res.status(400).json({
                    message: apiError.response.data.error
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
    uploadFaceEncoding,
    verifyFace,
    verifyFaceWithLiveness,
    checkFaceVerificationStatus,
    generateFaceEncoding,
    enrollFace
};
