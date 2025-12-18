const { generateToken } = require("../config/jwt");
const Student = require("../models/Student");
const Election = require("../models/Election");

const studentLogin = async (req, res) => {
    const { email, referralCode } = req.body;

    try {
        // 1️⃣ Check student exists (Excel uploaded data)
        const student = await Student.findOne({ email });

        if (!student) {
            return res.status(403).json({
                message: "You are not registered for this election"
            });
        }

        // 2️⃣ Validate referral code & election
        const election = await Election.findOne({ referralCode });

        if (!election) {
            return res.status(400).json({
                message: "Invalid referral code"
            });
        }

        // 3️⃣ Ensure student belongs to this election
        if (student.electionId.toString() !== election._id.toString()) {
            return res.status(403).json({
                message: "You are not registered for this election"
            });
        }

        // 4️⃣ Validate email domain
        const emailDomain = email.split("@")[1];
        if (emailDomain !== election.allowedDomain) {
            return res.status(403).json({
                message: "Invalid email domain"
            });
        }

        // 5️⃣ Prevent login after voting
        if (student.hasVoted) {
            return res.status(403).json({
                message: "You have already voted"
            });
        }

        // 6️⃣ Generate JWT and include OTP (if not used)
        const token = generateToken(student._id, "student");
        
        // Fetch student with plainOtp field (plainOtp has select: false, so we need +plainOtp)
        const studentWithOtp = await Student.findById(student._id).select('+plainOtp');
        
        console.log("Student login - OTP check:", {
            studentId: student._id,
            hasPlainOtp: !!studentWithOtp?.plainOtp,
            plainOtp: studentWithOtp?.plainOtp
        });

        res.status(200).json({
            token,
            role: "student",
            user: {
                id: student._id,
                name: student.name,
                email: student.email,
                electionId: election._id,
                electionName: election.name,
                otp: studentWithOtp?.plainOtp || null // Include OTP if available
            }
        });

    } catch (error) {
        console.error("Student Login Error:", error);
        res.status(500).json({ message: "Server error" });
    }
};

module.exports = { studentLogin };
