const logger = require("../utils/logger");
const Voter = require("../models/Voter");
const axios = require("axios");
const mongoose = require("mongoose");
const { getUTCNow } = require("../utils/timeUtils");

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
 * UPLOAD FACE ENCODING (Faculty)
 * =========================
 * Upload face encoding for a student during registration
 */
const uploadFaceEncoding = async (req, res) => {
    try {
        const { studentId, faceEncoding } = req.body;
        const facultyId = req.user.userId;

        // Validate required fields
        if (!studentId || !faceEncoding) {
            return res.status(400).json({ 
                message: "Student ID and face encoding are required" 
            });
        }

        // Validate face encoding is array of 128 numbers
        if (!Array.isArray(faceEncoding) || faceEncoding.length !== 128) {
            return res.status(400).json({ 
                message: "Face encoding must be an array of 128 numbers" 
            });
        }

        // Validate studentId
        if (!mongoose.Types.ObjectId.isValid(studentId)) {
            return res.status(400).json({ message: "Invalid student ID format" });
        }

        // Find the student
        const student = await Voter.findById(studentId);
        
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Check if election belongs to faculty
        const Election = require("../models/Election");
        const election = await Election.findOne({ 
            _id: student.electionId, 
            createdBy: facultyId 
        });

        if (!election) {
            return res.status(404).json({ message: "Election not found or you don't have permission" });
        }

        // Update student with face encoding
        student.faceEncoding = faceEncoding;
        student.faceVerified = false; // Reset verification status
        student.faceRegistered = true;
        student.faceRegisteredAt = new Date();
        student.faceEmbeddingAlgorithm = "dlib";
        student.faceEmbeddingVersion = "dlib_face_recognition_resnet_model_v1";
        await student.save();

        res.status(200).json({
            message: "Face encoding uploaded successfully",
            student: {
                _id: student._id,
                name: student.name,
                email: student.email,
                faceEncoded: !!student.faceEncoding
            }
        });

    } catch (error) {
        logger.error("Upload Face Encoding Error:", error);
        res.status(500).json({ message: "Server error while uploading face encoding" });
    }
};

/**
 * =========================
 * VERIFY FACE (Student)
 * =========================
 * Verify student's face against stored encoding with liveness detection
 */
const verifyFace = async (req, res) => {
    try {
        const { capturedImage, requireLiveness } = req.body;
        const studentId = req.user.userId;

        if (!capturedImage) {
            return res.status(400).json({ 
                message: "Captured image is required" 
            });
        }

        // Get student with face encoding
        const student = await Voter.findById(studentId).select('+faceEncoding');
        
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Check if face is registered
        if (!student.faceRegistered) {
            return res.status(400).json({ 
                message: "Face registration required before voting." 
            });
        }

        // Check if student has face encoding
        if (!student.faceEncoding || student.faceEncoding.length === 0) {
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
                    storedEncoding: student.faceEncoding,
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
                // Update student as face verified
                const now = getUTCNow();
                const expiryMinutes = parseInt(process.env.FACE_VERIFICATION_EXPIRY_MINUTES || '30');
                
                student.faceVerified = true;
                student.faceVerificationExpiry = new Date(now.getTime() + expiryMinutes * 60 * 1000);
                await student.save();

                // Log successful verification
                logger.info(`Face verification successful for student ${studentId} - ` +
                          `Confidence: ${confidence}, Distance: ${distance}, ` +
                          `Liveness: ${livenessVerified}, Processing Time: ${processingTimeMs}ms`);

                res.status(200).json({
                    verified: true,
                    livenessVerified: livenessVerified,
                    message: "Face verified successfully",
                    confidence,
                    expiresAt: student.faceVerificationExpiry,
                    livenessDetails: livenessDetails
                });
            } else {
                // Verification failed
                logger.debug(`Face verification failed for student ${studentId}: ${message}`);
                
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
 * VERIFY FACE WITH ENHANCED LIVENESS (Student)
 * =========================
 * Verify student's face with enhanced liveness detection using frame sequence
 */
const verifyFaceWithLiveness = async (req, res) => {
    try {
        const { capturedFrames } = req.body;
        const studentId = req.user.userId;

        if (!capturedFrames || !Array.isArray(capturedFrames) || capturedFrames.length < 5) {
            return res.status(400).json({ 
                message: "At least 5 captured frames are required for enhanced verification" 
            });
        }

        // Get student with face encoding
        const student = await Voter.findById(studentId).select('+faceEncoding');
        
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Check if face is registered
        if (!student.faceRegistered) {
            return res.status(400).json({ 
                message: "Face registration required before voting." 
            });
        }

        // Check if student has face encoding
        if (!student.faceEncoding || student.faceEncoding.length === 0) {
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
                    storedEncoding: student.faceEncoding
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
                // Update student as face verified
                const now = getUTCNow();
                const expiryMinutes = parseInt(process.env.FACE_VERIFICATION_EXPIRY_MINUTES || '30');
                
                student.faceVerified = true;
                student.faceVerificationExpiry = new Date(now.getTime() + expiryMinutes * 60 * 1000);
                await student.save();

                // Log successful verification
                logger.info(`Enhanced face verification successful for student ${studentId} - ` +
                          `Face: ${faceVerified}, Liveness: ${livenessVerified}, ` +
                          `Confidence: ${confidence}, Processing Time: ${processingTimeMs}ms`);

                res.status(200).json({
                    verified: true,
                    faceVerified: faceVerified,
                    livenessVerified: livenessVerified,
                    message: "Identity verified successfully",
                    confidence,
                    expiresAt: student.faceVerificationExpiry,
                    livenessDetails: livenessDetails
                });
            } else {
                // Verification failed
                logger.debug(`Enhanced face verification failed for student ${studentId}: ${message}`);
                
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
 * Check if student is face verified and session is still valid
 */
const checkFaceVerificationStatus = async (req, res) => {
    try {
        const studentId = req.user.userId;

        const student = await Voter.findById(studentId).select('+faceVerificationExpiry');
        
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Check if face is encoded
        if (!student.faceEncoding || student.faceEncoding.length === 0) {
            return res.status(200).json({
                hasFaceEncoding: false,
                faceVerified: false,
                requiresVerification: false,
                message: "Face encoding not registered"
            });
        }

        // Check if already verified
        if (!student.faceVerified) {
            return res.status(200).json({
                hasFaceEncoding: true,
                faceVerified: false,
                requiresVerification: true,
                message: "Face verification required"
            });
        }

        // Check if verification session has expired
        const now = getUTCNow();
        if (student.faceVerificationExpiry && student.faceVerificationExpiry < now) {
            // Session expired, reset verification
            student.faceVerified = false;
            student.faceVerificationExpiry = null;
            await student.save();

            return res.status(200).json({
                hasFaceEncoding: true,
                faceVerified: false,
                requiresVerification: true,
                sessionExpired: true,
                message: "Face verification session expired. Please verify again."
            });
        }

        // Still valid
        const timeRemaining = student.faceVerificationExpiry 
            ? Math.floor((student.faceVerificationExpiry - now) / 60000) // minutes
            : 0;

        res.status(200).json({
            hasFaceEncoding: true,
            faceVerified: true,
            requiresVerification: false,
            sessionValid: true,
            expiresAt: student.faceVerificationExpiry,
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
 * SELF-ENROLL FACE (Student)
 * =========================
 * Enroll student's own face encoding using camera base64
 */
const enrollFace = async (req, res) => {
    try {
        const { capturedImage } = req.body;
        const studentId = req.user.userId;

        if (!capturedImage) {
            return res.status(400).json({ 
                message: "Captured image is required" 
            });
        }

        // Find the student
        const student = await Voter.findById(studentId);
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Throw an error if student tries to double-register their face
        if (student.faceRegistered) {
            return res.status(400).json({ 
                message: "Face has already been registered for this student" 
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

            // Save the face encoding and details to student document
            student.faceEncoding = encoding;
            student.faceRegistered = true;
            student.faceRegisteredAt = new Date();
            student.faceEmbeddingAlgorithm = "dlib";
            student.faceEmbeddingVersion = "dlib_face_recognition_resnet_model_v1";
            student.photoUploaded = false; // Do NOT store the raw image
            
            await student.save();

            res.status(200).json({
                message: "Face registered successfully",
                faceRegistered: true,
                faceRegisteredAt: student.faceRegisteredAt,
                student: {
                    _id: student._id,
                    name: student.name,
                    email: student.email,
                    faceRegistered: student.faceRegistered,
                    faceRegisteredAt: student.faceRegisteredAt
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
