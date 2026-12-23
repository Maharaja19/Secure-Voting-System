const { generateToken } = require("../config/jwt");
const ElectionCommissioner = require("../models/ElectionCommissioner");
const Voter = require("../models/Voter");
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
 * COMMISSIONER LOGIN
 * =========================
 * Email + Password → JWT
 */
const commissionerLogin = async (req, res) => {
    const { email, password } = req.body;

    try {
        const commissioner = await ElectionCommissioner.findOne({ email }).select("+password");

        if (!commissioner) {
            return res.status(404).json({ message: "Election Commissioner not found" });
        }

        // Google OAuth users don't have passwords
        if (commissioner.authMethod === "google") {
            return res.status(401).json({ message: "This account uses Google OAuth for authentication. Please use the Google login option." });
        }

        // Local users must provide password
        if (!password) {
            return res.status(401).json({ message: "Password is required for local accounts" });
        }

        const isMatch = await bcrypt.compare(password, commissioner.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid credentials" });
        }

        const token = generateToken(commissioner._id, "commissioner");
        
        // Log the login event for audit trail
        logAuditEvent(commissioner._id, "commissioner", "commissioner_login", null, null, req);

        res.status(200).json({
            token,
            role: "commissioner",
            user: {
                id: commissioner._id,
                name: commissioner.name,
                email: commissioner.email
            }
        });
    } catch (error) {
        console.error("Commissioner Login Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

/**
 * =========================
 * UPLOAD VOTER EXCEL
 * =========================
 * Commissioner uploads Excel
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

        // Election must exist AND be owned by the authenticated commissioner.
        // A foreign election is reported exactly like a missing one (no existence oracle),
        // and nothing is parsed or written before this check passes.
        const election = await Election.findOne({ _id: electionId, createdBy: req.user.userId });
        if (!election) {
            return res.status(404).json({
                message: "Election not found",
                hint: "The selected election does not exist or you don't have permission to manage it. Please refresh and try again."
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

        // Parse Excel (malformed files are a client error, not a server error)
        let votersData;
        try {
            votersData = parseExcel(req.file.buffer);
        } catch (parseError) {
            return res.status(400).json({
                message: "Unable to read the Excel file",
                hint: "Please upload a valid Excel file (.xlsx or .xls format)"
            });
        }
        if (!Array.isArray(votersData)) {
            return res.status(400).json({ message: "Unable to read the Excel file" });
        }

        let savedCount = 0;
        let emailErrors = 0;
        let smsErrors = 0;
        let skippedCount = 0;
        const skippedDetails = [];

        let rowIndex = 1; // 1-indexed row number (excluding header assuming row 1 is header)
        for (const rawRow of votersData) {
            rowIndex++;

            // Trim keys of the raw row object to handle accidental leading/trailing spaces in column headers
            const row = {};
            for (const key in rawRow) {
                if (Object.prototype.hasOwnProperty.call(rawRow, key)) {
                    const trimmedKey = typeof key === 'string' ? key.trim() : key;
                    row[trimmedKey] = rawRow[key];
                }
            }

            // Handle case-insensitive column names and trim string values
            const rawName = row.Name || row.name || row.NAME;
            const rawEmail = row.Email || row.email || row.EMAIL;
            const rawRollNo = row.RollNo || row.rollNo || row.ROLLNO || row.RollNumber || row.rollNumber || row.ROLLNUMBER;
            const rawPhone = row.Phone || row.phone || row.PHONE;

            const Name = typeof rawName === 'string' ? rawName.trim() : (rawName ? String(rawName).trim() : '');
            const Email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : (rawEmail ? String(rawEmail).trim().toLowerCase() : '');
            const RollNo = typeof rawRollNo === 'string' ? rawRollNo.trim() : (rawRollNo ? String(rawRollNo).trim() : '');
            const Phone = typeof rawPhone === 'string' ? rawPhone.trim() : (rawPhone ? String(rawPhone).trim() : '');

            // Optional image column (no longer required)
            const rawImage = row.Image || row.image || row.IMAGE || row.Photo || row.photo;
            const Image = typeof rawImage === 'string' ? rawImage.trim() : (rawImage ? String(rawImage).trim() : null);

            // Validate ALL required fields are present (Name, Email, RollNo, Phone)
            if (!Name || !Email || !RollNo || !Phone) {
                skippedCount++;
                const missing = [];
                if (!Name) missing.push("Name");
                if (!Email) missing.push("Email");
                if (!RollNo) missing.push("RollNo");
                if (!Phone) missing.push("Phone");
                const reason = `Missing required field(s): ${missing.join(', ')}`;
                skippedDetails.push({ row: `Row ${rowIndex}`, reason });
                console.log(`[Excel Upload] Row ${rowIndex} skipped`);
                continue;
            }

            // Domain check
            const domainParts = Email.split("@");
            const domain = domainParts.length > 1 ? domainParts[1] : '';
            if (domain !== election.allowedDomain) {
                skippedCount++;
                const reason = `Email domain (@${domain}) does not match allowed domain (@${election.allowedDomain})`;
                skippedDetails.push({ row: `Row ${rowIndex}`, reason });
                console.log(`[Excel Upload] Row ${rowIndex} skipped`);
                continue;
            }

            // Prevent duplicate voter for same election
            const exists = await Voter.findOne({
                email: Email,
                electionId
            });
            if (exists) {
                skippedCount++;
                const reason = `Voter with email '${Email}' already exists for this election`;
                skippedDetails.push({ row: `Row ${rowIndex}`, reason });
                console.log(`[Excel Upload] Row ${rowIndex} skipped`);
                continue;
            }

            // Generate OTP for this election (will be used at login)
            const { otp, hashedOtp } = await generateOtp();

            // Create voter record with OTP expiry placeholder (will be updated at login)
            const voter = await Voter.create({
                name: Name,
                email: Email,
                rollNumber: RollNo,
                phone: Phone || null,
                photoUrl: Image || null,
                photoUploaded: !!Image,
                faceRegistered: false,
                faceVerified: false,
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
                    console.error(`Failed to send registration email for row ${rowIndex}:`, emailError.message);
                    emailErrors++;
                }
            }

            // Send SMS notifications with referral code
            if (method === 'sms' || method === 'both') {
                if (Phone) {
                    try {
                        await sendOTPSMS(Phone, election.referralCode, Name, electionDetails);
                    } catch (smsError) {
                        console.error(`Failed to send SMS for row ${rowIndex}:`, smsError.message);
                        smsErrors++;
                    }
                } else {
                    smsErrors++;
                }
            }

            savedCount++;
        }

        const response = {
            message: "Voters uploaded successfully",
            votersAdded: savedCount,
            totalRows: votersData.length,
            skippedRows: skippedCount,
            skippedDetails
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
            response.warning = `Successfully added ${savedCount} voters, but failed to send notifications to ${errorMessages.join(' and ')}. Please check configuration.`;
        }

        if (savedCount === 0 && votersData.length > 0) {
            response.warning = "No voters were added. Please check that your Excel file has ALL required columns: Name, Email, RollNo, Phone (case-insensitive), and that email domains match the election's allowed domain.";
        }

        // Log the Excel upload event for audit trail
        logAuditEvent(req.user.userId, "commissioner", "excel_upload", electionId, "Election", req);

        res.status(200).json(response);

    } catch (error) {
        console.error("Upload Excel Error:", error);
        res.status(500).json({ message: "Server error during Excel upload" });
    }
};

module.exports = {
    commissionerLogin,
    uploadExcel
};