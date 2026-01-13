const { generateToken } = require("../config/jwt");
const Student = require("../models/Student");
const Election = require("../models/Election");
const { sendOTPEmail } = require("../utils/emailService");
const generateOtp = require("../utils/otpGenerator");
const { encrypt, decrypt, encryptSensitiveFields } = require("../security/encryptionService");

const studentLogin = async (req, res) => {
    const { email, referralCode } = req.body;

    try {
        // 1️⃣ Validate referral code & find election FIRST
        const election = await Election.findOne({ referralCode });

        if (!election) {
            return res.status(400).json({
                message: "Invalid election code. Please check and try again."
            });
        }

        // 2️⃣ Find student for THIS election
        const student = await Student.findOne({ 
            email, 
            electionId: election._id 
        });

        if (!student) {
            return res.status(403).json({
                message: "You are not registered for this election. Please contact your administrator."
            });
        }

        // 3️⃣ Validate email domain
        const emailDomain = email.split("@")[1];
        if (emailDomain !== election.allowedDomain) {
            return res.status(403).json({
                message: "Invalid email domain for this election."
            });
        }

        // 4️⃣ Check if already voted in THIS election
        const hasVoted = student.votes?.get(election._id.toString()) === true;
        if (hasVoted) {
            // Allow already-voted students to log in but with view-only access
            const token = generateToken(student._id, "student");
            
            return res.status(200).json({
                token,
                role: "student",
                user: {
                    id: student._id,
                    name: student.name,
                    email: student.email,
                    electionId: election._id,
                    electionName: election.name,
                    message: "You have already voted in this election",
                    alreadyVoted: true,
                    allowViewOnly: true
                }
            });
        }

        // 5️⃣ Check if election is currently active (between startTime and endTime)
        const now = new Date();
        if (now < election.startTime || now > election.endTime) {
            // Election is not active, so student cannot vote, but they can still log in to view results
            const token = generateToken(student._id, "student");
            
            return res.status(200).json({
                token,
                role: "student",
                user: {
                    id: student._id,
                    name: student.name,
                    email: student.email,
                    electionId: election._id,
                    electionName: election.name,
                    message: "Election is not currently active, but you can view results when available",
                    alreadyVoted: false,
                    allowViewOnly: true
                }
            });
        }

        // 6️⃣ Generate NEW OTP at login time (only if student hasn't voted and election is active)
        const { otp, hashedOtp } = await generateOtp();
        
        // Update student with new OTP and 10-minute expiry
        student.otp = hashedOtp;
        student.plainOtp = otp;
        student.otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now
        await student.save();

        // 7️⃣ Send OTP via email
        try {
            await sendOTPEmail(email, otp, student.name, election.name);
        } catch (emailError) {
            console.error("Failed to send OTP email:", emailError);
            return res.status(500).json({
                message: "Failed to send OTP. Please try again or contact support."
            });
        }

        // 8️⃣ Generate JWT token
        const token = generateToken(student._id, "student");

        res.status(200).json({
            token,
            role: "student",
            user: {
                id: student._id,
                name: student.name,
                email: student.email,
                electionId: election._id,
                electionName: election.name,
                message: "OTP sent to your email. Please check your inbox."
            }
        });

    } catch (error) {
        console.error("Student Login Error:", error);
        res.status(500).json({ message: "Server error. Please try again later." });
    }
};

module.exports = { studentLogin };
