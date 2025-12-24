const { generateToken } = require("../config/jwt");
const Student = require("../models/Student");
const Election = require("../models/Election");
const { sendOTPEmail } = require("../utils/emailService");
const generateOtp = require("../utils/otpGenerator");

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
        if (student.votes?.get(election._id.toString()) === true) {
            return res.status(403).json({
                message: "You have already voted in this election."
            });
        }

        // 5️⃣ Generate NEW OTP at login time
        const { otp, hashedOtp } = await generateOtp();
        
        // Update student with new OTP and 10-minute expiry
        student.otp = hashedOtp;
        student.plainOtp = otp;
        student.otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now
        await student.save();

        // 6️⃣ Send OTP via email
        try {
            await sendOTPEmail(email, otp, student.name, election.name);
        } catch (emailError) {
            console.error("Failed to send OTP email:", emailError);
            return res.status(500).json({
                message: "Failed to send OTP. Please try again or contact support."
            });
        }

        // 7️⃣ Generate JWT token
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
