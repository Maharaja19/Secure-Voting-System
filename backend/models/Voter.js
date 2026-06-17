const mongoose = require("mongoose");
const { processFaceEncoding, isEncrypted } = require("../services/encryptionService");

const VoterSchema = new mongoose.Schema({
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
    rollNo: {
        type: String,
        required: true,
        alias: 'rollNumber'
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
    faceEmbedding: {
        type: mongoose.Schema.Types.Mixed,  // Can be array or encrypted string
        default: null,
        alias: 'faceEncoding'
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
    faceRegistered: {
        type: Boolean,
        default: false
    },
    faceRegisteredAt: {
        type: Date,
        default: null
    },
    faceEmbeddingAlgorithm: {
        type: String,
        default: null
    },
    faceEmbeddingVersion: {
        type: String,
        default: null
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
VoterSchema.pre('save', function(next) {
    try {
        const val = this.faceEmbedding || this.faceEncoding;
        // Only encrypt if faceEmbedding is being set/modified and encryption is enabled
        if (val && (this.isModified('faceEmbedding') || this.isModified('faceEncoding'))) {
            // Check if already encrypted
            if (isEncrypted(val)) {
                // Already encrypted, leave as is
                this.faceEncodingEncrypted = true;
            } else {
                // Encrypt the encoding
                this.faceEmbedding = processFaceEncoding(val, true);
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
VoterSchema.post('init', function(doc) {
    try {
        const val = doc.faceEmbedding || doc.faceEncoding;
        if (val && doc.faceEncodingEncrypted) {
            const decrypted = processFaceEncoding(val, false);
            doc.faceEmbedding = decrypted;
        }
    } catch (error) {
        console.error('Face encoding decryption error:', error);
        // Leave encrypted if decryption fails
    }
});

// 🔐 prevent same voter voting twice in same election
VoterSchema.index({ email: 1, electionId: 1 }, { unique: true });

module.exports = mongoose.model("Voter", VoterSchema, "students");
