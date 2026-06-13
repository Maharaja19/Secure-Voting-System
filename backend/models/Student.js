const mongoose = require("mongoose");

const StudentSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        lowercase: true
    },
    rollNumber: {
        type: String,
        required: true
    },
    phone: {
        type: String,
        trim: true,
        default: null
    },
    otp: {
        type: String,      // 🔐 hashed OTP
        required: true,
        select: false
    },
    otpExpiry: {
        type: Date,        // OTP expiration timestamp (10 minutes from generation)
        select: false
    },
    otpUsed: {
        type: Boolean,
        default: false
    },
    // Track votes per post instead of a single hasVoted flag
    votes: {
        type: Map,
        of: Boolean,
        default: {}
    },
    electionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Election",
        required: true
    },
    // Face recognition fields for additional verification
    faceEncoding: {
        type: [Number],  // Array of 128 numbers (face embedding)
        default: null
    },
    faceVerified: {
        type: Boolean,
        default: false
    },
    faceVerificationExpiry: {
        type: Date,
        default: null,
        select: false
    },
    // Student photo for face recognition reference
    photoUrl: {
        type: String,
        default: null
    },
    photoUploaded: {
        type: Boolean,
        default: false
    }
}, { timestamps: true });

// 🔐 prevent same student voting twice in same election
StudentSchema.index({ email: 1, electionId: 1 }, { unique: true });

module.exports = mongoose.model("Student", StudentSchema);
