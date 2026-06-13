const { generateToken } = require("../config/jwt");
const Faculty = require("../models/Faculty");
const Student = require("../models/Student");
const Election = require("../models/Election");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { sendOTPEmail, sendRegistrationEmail } = require("../utils/emailService");
const { sendOTPSMS } = require("../utils/smsService");
const { logAuditEvent } = require("../services/auditService");

// Utils
const parseExcel = require("../utils/excelParser");
const generateOtp = require("../utils/otpGenerator");

/**
 * =========================
 * FACULTY LOGIN
 * =========================
 * Email + Password → JWT
 */
const facultyLogin = async (req, res) => {
    const { email, password } = req.body;

    try {
        const faculty = await Faculty.findOne({ email }).select("+password");

        if (!faculty) {
            return res.status(404).json({ message: "Faculty not found" });
        }

        // Google OAuth users don't have passwords
        if (faculty.authMethod === "google") {
            return res.status(401).json({ message: "This account uses Google OAuth for authentication. Please use the Google login option." });
        }

        // Local users must provide password
        if (!password) {
            return res.status(401).json({ message: "Password is required for local accounts" });
        }

        const isMatch = await bcrypt.compare(password, faculty.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid credentials" });
        }

        const token = generateToken(faculty._id, "faculty");
        
        // Log the login event for audit trail
        logAuditEvent(faculty._id, "faculty", "faculty_login", null, null, req);

        res.status(200).json({
            token,
            role: "faculty",
            user: {
                id: faculty._id,
                name: faculty.name,
                email: faculty.email
            }
        });
    } catch (error) {
        console.error("Faculty Login Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

/**
 * =========================
 * UPLOAD STUDENT EXCEL
 * =========================
 * Faculty uploads Excel
 * Columns: Name | Email | RollNo
 */
const uploadExcel = async (req, res) => {
    try {
        const { electionId, notifyMethod } = req.body; // notifyMethod can be 'email', 'sms', or 'both'

        // Validate electionId
        if (!electionId) {
            return res.status(400).json({ 
                message: "Election ID is required",
                hint: "Please select an election from the dropdown"
            });
        }

        // Validate MongoDB ObjectId format
        if (!mongoose.Types.ObjectId.isValid(electionId)) {
            return res.status(400).json({ 
                message: "Invalid election ID format",
                hint: "Please select a valid election from the dropdown"
            });
        }

        // Validate notifyMethod
        const validNotifyMethods = ['email', 'sms', 'both'];
        const method = notifyMethod || 'email'; // Default to email
        if (!validNotifyMethods.includes(method)) {
            return res.status(400).json({ 
                message: "Invalid notification method",
                hint: "Notification method must be 'email', 'sms', or 'both'"
            });
        }

        // Check if election exists
        const election = await Election.findById(electionId);
        if (!election) {
            return res.status(404).json({ 
                message: "Election not found",
                hint: "The selected election does not exist. Please refresh and try again."
            });
        }

        // Validate file
        if (!req.file) {
            return res.status(400).json({ 
                message: "Excel file is required",
                hint: "Please select an Excel file (.xlsx or .xls) to upload"
            });
        }

        // Validate file type
        const allowedMimes = [
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
            'application/vnd.ms-excel' // .xls
        ];
        if (!allowedMimes.includes(req.file.mimetype)) {
            return res.status(400).json({ 
                message: "Invalid file type",
                hint: "Please upload a valid Excel file (.xlsx or .xls format)"
            });
        }

        // Parse Excel
        const studentsData = parseExcel(req.file.buffer);

        let savedCount = 0;
        let emailErrors = 0;
        let smsErrors = 0;
        let skippedCount = 0;

        for (const row of studentsData) {
            // Handle case-insensitive column names
            const Name = row.Name || row.name || row.NAME;
            const Email = row.Email || row.email || row.EMAIL;
            const RollNo = row.RollNo || row.rollNo || row.ROLLNO || row.RollNumber || row.rollNumber || row.ROLLNUMBER;
            const Phone = row.Phone || row.phone || row.PHONE; // Required phone column
            const Image = row.Image || row.image || row.IMAGE || row.Photo || row.photo; // Required image filename

            // Validate ALL required fields are present
            if (!Name || !Email || !RollNo || !Phone || !Image) {
                skippedCount++;
                console.log(`Skipping row - Missing required field(s): Name=${Name}, Email=${Email}, RollNo=${RollNo}, Phone=${Phone}, Image=${Image}`);
                continue;
            }

            // Domain check
            const domain = Email.split("@")[1];
            if (domain !== election.allowedDomain) continue;

            // Prevent duplicate student for same election
            const exists = await Student.findOne({
                email: Email,
                electionId
            });
            if (exists) continue;

            // Generate OTP for this election (will be used at login)
            const { otp, hashedOtp } = await generateOtp();

            // Create student record with OTP expiry placeholder (will be updated at login)
            const student = await Student.create({
                name: Name,
                email: Email,
                rollNumber: RollNo,
                phone: Phone || null,
                photoUrl: Image || null,
                photoUploaded: !!Image, // true if image provided
                otp: hashedOtp,
                otpExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), // Placeholder, will be set at login
                otpUsed: false,
                electionId
            });

            // Prepare election details for notification
            const electionDetails = {
                name: election.name,
                startTime: election.startTime,
                endTime: election.endTime,
                resultTime: election.resultTime,
                allowedDomain: election.allowedDomain,
                posts: election.posts
            };

            // Send registration email with REFERRAL CODE (not OTP)
            if (method === 'email' || method === 'both') {
                try {
                    await sendRegistrationEmail(Email, election.referralCode, Name, electionDetails);
                } catch (emailError) {
                    console.error("Failed to send registration email to", Email, ":", emailError.message);
                    emailErrors++;
                }
            }

            // Send SMS notifications with referral code
            if (method === 'sms' || method === 'both') {
                if (Phone) {
                    try {
                        await sendOTPSMS(Phone, election.referralCode, Name, electionDetails);
                    } catch (smsError) {
                        console.error("Failed to send SMS to", Phone, ":", smsError.message);
                        smsErrors++;
                    }
                } else {
                    smsErrors++;
                }
            }

            savedCount++;
        }

        const response = {
            message: "Students uploaded successfully",
            studentsAdded: savedCount,
            totalRows: studentsData.length,
            skippedRows: skippedCount
        };

        // Add warning messages if there were errors
        const errorMessages = [];
        if (emailErrors > 0) {
            errorMessages.push(`${emailErrors} email(s)`);
        }
        if (smsErrors > 0) {
            errorMessages.push(`${smsErrors} SMS(es)`);
        }

        if (errorMessages.length > 0) {
            response.warning = `Successfully added ${savedCount} students, but failed to send notifications to ${errorMessages.join(' and ')}. Please check configuration.`;
        }

        if (savedCount === 0 && studentsData.length > 0) {
            response.warning = "No students were added. Please check that your Excel file has ALL required columns: Name, Email, RollNo, Phone, and Image (case-insensitive), and that email domains match the election's allowed domain.";
        }

        // Log the Excel upload event for audit trail
        logAuditEvent(req.user.userId, "faculty", "excel_upload", electionId, "Election", req);

        res.status(200).json(response);

    } catch (error) {
        console.error("Upload Excel Error:", error);
        res.status(500).json({ message: "Server error during Excel upload" });
    }
};

module.exports = {
    facultyLogin,
    uploadExcel
};