const Student = require("../models/Student");
const axios = require("axios");
const mongoose = require("mongoose");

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
        const student = await Student.findById(studentId);
        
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
        console.error("Upload Face Encoding Error:", error);
        res.status(500).json({ message: "Server error while uploading face encoding" });
    }
};

/**
 * =========================
 * VERIFY FACE (Student)
 * =========================
 * Verify student's face against stored encoding
 */
const verifyFace = async (req, res) => {
    try {
        const { capturedImage } = req.body;
        const studentId = req.user.userId;

        if (!capturedImage) {
            return res.status(400).json({ 
                message: "Captured image is required" 
            });
        }

        // Get student with face encoding
        const student = await Student.findById(studentId).select('+faceEncoding');
        
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Check if student has face encoding
        if (!student.faceEncoding || student.faceEncoding.length === 0) {
            return res.status(400).json({ 
                message: "Face encoding not found. Please contact administrator." 
            });
        }

        // Call Python Face Recognition API
        const faceApiUrl = process.env.FACE_RECOGNITION_API_URL || 'http://localhost:5001';
        
        try {
            const response = await axios.post(
                `${faceApiUrl}/verify-face`,
                {
                    capturedImage,
                    storedEncoding: student.faceEncoding
                },
                {
                    timeout: 10000, // 10 second timeout
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            const { verified, confidence, distance, message, processingTimeMs } = response.data;

            if (verified) {
                // Update student as face verified
                const now = new Date();
                const expiryMinutes = parseInt(process.env.FACE_VERIFICATION_EXPIRY_MINUTES || '30');
                
                student.faceVerified = true;
                student.faceVerificationExpiry = new Date(now.getTime() + expiryMinutes * 60 * 1000);
                await student.save();

                // Log successful verification
                console.log(`Face verification successful for student ${studentId} - ` +
                          `Confidence: ${confidence}, Distance: ${distance}, ` +
                          `Processing Time: ${processingTimeMs}ms`);

                res.status(200).json({
                    verified: true,
                    message: "Face verified successfully",
                    confidence,
                    expiresAt: student.faceVerificationExpiry
                });
            } else {
                // Verification failed
                console.log(`Face verification failed for student ${studentId}: ${message}`);
                
                res.status(400).json({
                    verified: false,
                    message: message || "Face does not match",
                    confidence,
                    distance
                });
            }

        } catch (apiError) {
            console.error("Face Recognition API Error:", apiError.message);
            
            // Handle API errors gracefully
            if (apiError.code === 'ECONNREFUSED') {
                return res.status(503).json({ 
                    message: "Face recognition service unavailable. Please try again or contact support." 
                });
            }
            
            if (apiError.response?.data?.message) {
                return res.status(400).json({
                    verified: false,
                    message: apiError.response.data.message
                });
            }

            throw apiError; // Re-throw for general error handling
        }

    } catch (error) {
        console.error("Face Verification Error:", error);
        res.status(500).json({ 
            message: "Server error during face verification",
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

        const student = await Student.findById(studentId);
        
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
        const now = new Date();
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
        console.error("Check Face Status Error:", error);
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
        const faceApiUrl = process.env.FACE_RECOGNITION_API_URL || 'http://localhost:5001';
        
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
        console.error("Generate Face Encoding Error:", error);
        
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

module.exports = {
    uploadFaceEncoding,
    verifyFace,
    checkFaceVerificationStatus,
    generateFaceEncoding
};
