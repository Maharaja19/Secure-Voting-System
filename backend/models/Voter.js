const mongoose = require("mongoose");
const { encryptFaceEncoding, decryptFaceEncoding, decryptFaceEncodingWithInfo } = require("../services/encryptionService");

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
    // Liveness challenge (Phase 1, H1): single-use, short-lived, stored hashed.
    livenessChallengeHash: {
        type: String,
        default: null,
        select: false
    },
    livenessChallengeSequence: {
        type: [String],
        default: undefined,
        select: false
    },
    livenessChallengeExpiresAt: {
        type: Date,
        default: null,
        select: false
    },
    // SHA-256 of recently submitted liveness frames (exact-replay detection).
    recentLivenessFrameHashes: {
        type: [String],
        default: undefined,
        select: false
    },
    // Voter photo for face recognition reference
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

/*
 * Biometric template protection (AES-256-GCM via services/encryptionService).
 *
 * Storage format (unchanged, compatible with existing ciphertext):
 *   faceEmbedding = base64( salt[64] | iv[16] | tag[16] | ciphertext )
 * Legacy records may still hold a plaintext number[128]; they are readable but
 * flagged via doc.$locals.faceEmbeddingLegacyPlaintext and should be migrated
 * with scripts/migrateEncryptFaceEmbeddings.js.
 *
 * Decryption is driven by the stored value's TYPE (string = ciphertext), not by
 * `faceEncodingEncrypted`, because that flag is `select: false` and is therefore
 * absent on normal queries (the root cause of the verification bug).
 */

// Encrypt face embedding before saving. Fails the save rather than ever
// persisting a plaintext biometric template.
VoterSchema.pre('save', function(next) {
    if (!this.isModified('faceEmbedding')) {
        return next();
    }
    const val = this.get('faceEmbedding');
    if (val === null || val === undefined) {
        this.faceEncodingEncrypted = false;
        return next();
    }
    try {
        if (Array.isArray(val)) {
            this.set('faceEmbedding', encryptFaceEncoding(val));
        } else if (typeof val === 'string') {
            // Only accept a string if it is valid ciphertext under the current key.
            decryptFaceEncoding(val);
        } else {
            throw new Error('Unsupported face embedding type');
        }
        this.faceEncodingEncrypted = true;
        return next();
    } catch (error) {
        return next(new Error('Face embedding could not be encrypted; biometric data was not stored'));
    }
});

// Decrypt exactly once per hydration. The decrypted value lives only in memory:
// the path is unmarked so unrelated saves never rewrite (or re-encrypt) it.
VoterSchema.post('init', function(doc) {
    const val = doc.get('faceEmbedding');
    if (typeof val === 'string') {
        try {
            const { encoding, usedLegacyKey } = decryptFaceEncodingWithInfo(val);
            doc.set('faceEmbedding', encoding);
            if (usedLegacyKey) {
                // Ciphertext from the pre-hex key derivation; re-encrypt on next enrollment/migration.
                doc.$locals.faceEmbeddingLegacyKey = true;
            }
        } catch (error) {
            // Missing/wrong key or tampered ciphertext: expose nothing, keep the
            // stored ciphertext untouched, and let callers fail safely.
            doc.set('faceEmbedding', null);
            doc.$locals.faceEmbeddingUnavailable = true;
            console.error(`Face embedding for voter ${doc._id} could not be decrypted`);
        }
        doc.unmarkModified('faceEmbedding');
    } else if (Array.isArray(val)) {
        doc.$locals.faceEmbeddingLegacyPlaintext = true;
    }
});

// Never serialize secrets or biometric data, even if a whole document is sent.
const SENSITIVE_PATHS = [
    'otp', 'otpExpiry', 'faceEmbedding', 'faceEncoding', 'faceEncodingEncrypted',
    'failedLoginAttempts', 'accountLocked', 'accountLockedUntil', 'lastFailedLogin',
    'livenessChallengeHash', 'livenessChallengeSequence', 'livenessChallengeExpiresAt',
    'recentLivenessFrameHashes'
];
const stripSensitive = (doc, ret) => {
    SENSITIVE_PATHS.forEach((path) => { delete ret[path]; });
    return ret;
};
VoterSchema.set('toJSON', { transform: stripSensitive });

// 🔐 prevent same voter voting twice in same election
VoterSchema.index({ email: 1, electionId: 1 }, { unique: true });

module.exports = mongoose.model("Voter", VoterSchema, "voters");
