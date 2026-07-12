const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const ElectionCommissionerSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true
    },
    phone: {
        type: String,
        trim: true,
        default: null
    },
    password: {
        type: String,
        select: false,   // 🔐 hide password by default
        default: null
    },
    role: {
        type: String,
        enum: ["commissioner"],
        default: "commissioner"
    },
    authMethod: {
        type: String,
        enum: ["local", "google"],
        default: "local"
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

// Hash password before saving
ElectionCommissionerSchema.pre("save", async function (next) {
    // Only hash the password if it's new or modified AND auth method is local
    if (!this.isModified("password") || !this.password || this.authMethod !== "local") {
        return next();
    }

    try {
        // Generate salt and hash the password
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
        next();
    } catch (error) {
        next(error);
    }
});

// Compare password method
ElectionCommissionerSchema.methods.comparePassword = async function (candidatePassword) {
    // Google OAuth users don't have passwords
    if (this.authMethod === "google" || !this.password) {
        return false;
    }
    return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("ElectionCommissioner", ElectionCommissionerSchema, "commissioners");
