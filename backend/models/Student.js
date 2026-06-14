const mongoose = require("mongoose");
const { processFaceEncoding, isEncrypted } = require("../services/encryptionService");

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
        type: mongoose.Schema.Types.Mixed,  // Can be array or encrypted string
        default: null
    },
    faceEncodingEncrypted: {
        type: Boolean,
        default: true,  // New encodings are encrypted by default
        select: false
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
    },
    // Account lockout fields for security
    failedLoginAttempts: {
        type: Number,
        default: 0,
        select: false
    },
    accountLocked: {
        type: Boolean,
        default: false,
        select: false
    },
    accountLockedUntil: {
        type: Date,
        default: null,
        select: false
    },
    lastFailedLogin: {
        type: Date,
        default: null,
        select: false
    }
}, { timestamps: true });

// Encrypt face encoding before saving
StudentSchema.pre('save', function(next) {
    try {
        // Only encrypt if faceEncoding is being set/modified and encryption is enabled
        if (this.faceEncoding && this.isModified('faceEncoding')) {
            // Check if already encrypted
            if (isEncrypted(this.faceEncoding)) {
                // Already encrypted, leave as is
                this.faceEncodingEncrypted = true;
            } else {
                // Encrypt the encoding
                this.faceEncoding = processFaceEncoding(this.faceEncoding, true);
                this.faceEncodingEncrypted = true;
            }
        }
        next();
    } catch (error) {
        console.error('Face encoding encryption error:', error);
        // Don't fail the save if encryption fails, but log it
        next();
    }
});

// Decrypt face encoding when retrieved
StudentSchema.post('init', function(doc) {
    try {
        if (doc.faceEncoding && doc.faceEncodingEncrypted) {
            doc.faceEncoding = processFaceEncoding(doc.faceEncoding, false);
        }
    } catch (error) {
        console.error('Face encoding decryption error:', error);
        // Leave encrypted if decryption fails
    }
});

// 🔐 prevent same student voting twice in same election
StudentSchema.index({ email: 1, electionId: 1 }, { unique: true });

module.exports = mongoose.model("Student", StudentSchema);
