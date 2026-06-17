const Voter = require("../models/Voter");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { getUTCNow } = require("../utils/timeUtils");
const logger = require("../utils/logger");

const otpMiddleware = async (req, res, next) => {
    try {
        const { otp, electionId } = req.body;
        const studentId = req.user?.userId;

        logger.debug("OTP Middleware - Request received:", {
            hasOtp: !!otp,
            otpType: typeof otp,
            otpValue: otp,
            electionId,
            studentId
        });

        // 1️⃣ Validate input
        if (!otp || !electionId) {
            return res.status(400).json({ message: "OTP and electionId are required" });
        }

        if (!studentId) {
            return res.status(401).json({ message: "User not authenticated" });
        }

        // 2️⃣ Fetch correct student (CRITICAL FIX)
        // Need to select +otp because otp field has select: false in schema
        let student;
        try {
            // Ensure studentId is a valid ObjectId
            if (!mongoose.Types.ObjectId.isValid(studentId)) {
                return res.status(400).json({ message: "Invalid voter ID format" });
            }
            if (!mongoose.Types.ObjectId.isValid(electionId)) {
                return res.status(400).json({ message: "Invalid election ID format" });
            }

            // First, try to find student with both _id and electionId
            student = await Voter.findOne({
                _id: new mongoose.Types.ObjectId(studentId),
                electionId: new mongoose.Types.ObjectId(electionId)
            }).select('+otp +otpExpiry');

            // If not found, try just by _id (debugging purposes)
            if (!student) {
                logger.debug("Student not found with both _id and electionId, trying with just _id");
                student = await Voter.findById(new mongoose.Types.ObjectId(studentId)).select('+otp');
                if (student && student.electionId.toString() !== electionId) {
                    logger.debug("Student found but electionId mismatch");
                    logger.debug("Expected:", electionId);
                    logger.debug("Actual:", student.electionId.toString());
                }
            }
        } catch (queryError) {
            logger.error("Database query error:", queryError);
            logger.error("Query error stack:", queryError.stack);
            return res.status(500).json({ 
                message: "Database error while fetching voter",
                details: process.env.NODE_ENV === 'development' ? queryError.message : undefined
            });
        }

        logger.debug("OTP Middleware - Student found:", {
            studentId: student?._id,
            hasOtp: !!student?.otp,
            otpType: typeof student?.otp,
            otpLength: student?.otp?.length,
            studentExists: !!student
        });

        if (!student) {
            return res.status(404).json({ message: "Voter not found for this election" });
        }

        // 3️⃣ Check OTP already used
        if (student.otpUsed) {
            return res.status(403).json({ message: "OTP already used" });
        }

        // 3.5️⃣ Check OTP expiry
        if (student.otpExpiry && getUTCNow() > student.otpExpiry) {
            return res.status(403).json({ message: "OTP has expired. Please request a new one by logging in again." });
        }

        // 4️⃣ Compare OTP - ensure student.otp exists
        if (!student.otp) {
            return res.status(400).json({ message: "OTP not found for this voter" });
        }

        // Ensure OTP is a string (in case it comes as number)
        const otpString = String(otp).trim();
        
        // Validate OTP format (6 digits)
        if (!/^\d{6}$/.test(otpString)) {
            logger.debug("OTP format validation failed:", {
                receivedOtp: otp,
                processedOtp: otpString,
                formatValid: /^\d{6}$/.test(otpString)
            });
            return res.status(400).json({ message: "Invalid OTP format. OTP must be 6 digits" });
        }

        logger.debug("OTP Validation - Comparing:", {
            receivedOtp: otpString,
            storedOtp: student.otp.substring(0, 20) + '...', // Log first 20 chars for security
            otpLength: otpString.length,
            storedOtpType: typeof student.otp
        });

        // Compare OTP using bcrypt
        let isValid = false;
        try {
            isValid = await bcrypt.compare(otpString, student.otp);
            logger.debug("OTP Comparison result:", isValid);
        } catch (compareError) {
            logger.error("Bcrypt compare error:", compareError);
            return res.status(500).json({ message: "Error validating OTP" });
        }

        if (!isValid) {
            return res.status(412).json({ message: "Invalid OTP" });
        }

        // 5️⃣ Attach student for next middleware/controller
        req.student = student;

        next();
    } catch (error) {
        logger.error("OTP Middleware Error:", error);
        logger.error("Error details:", {
            message: error.message,
            stack: error.stack,
            studentId: req.user?.userId,
            electionId: req.body?.electionId,
            otpReceived: req.body?.otp,
            otpType: typeof req.body?.otp,
            userIdType: typeof req.user?.userId,
            electionIdType: typeof req.body?.electionId
        });
        
        // Additional debugging
        logger.error("Request body:", req.body);
        logger.error("Request user:", req.user);
        
        res.status(500).json({ 
            message: "Server error during OTP validation",
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

module.exports = otpMiddleware;
