const mongoose = require("mongoose");
const logger = require("../utils/logger");

const ElectionSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    posts: [
        {
            postName: {
                type: String,
                required: true
            },
            candidates: [
                {
                    name: {
                        type: String,
                        required: true
                    },
                    votes: {
                        type: Number,
                        default: 0
                    }
                }
            ]
        }
    ],
    referralCode: {
        type: String,
        required: true,
        unique: true
    },
    allowedDomain: {
        type: String,
        required: true
    },
    startTime: {
        type: Date,
        required: true
    },
    endTime: {
        type: Date,
        required: true
    },
    resultTime: {
        type: Date,
        required: true
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ElectionCommissioner",
        required: true
    },
    organization: {
        name: {
            type: String,
            default: "Secure Voting Platform",
            trim: true
        },
        logo: {
            type: String,
            default: "",
            trim: true
        },
        website: {
            type: String,
            default: "",
            trim: true
        }
    },
    reportPath: {
        type: String,
        default: null
    },
    reportGenerated: {
        type: Boolean,
        default: false
    },
    resultsEmailSent: {
        type: Boolean,
        default: false
    }
}, { timestamps: true });

ElectionSchema.pre('save', function(next) {
    logger.debug(`\n[FORENSIC LOG - SAVE] ELECTION WRITE DETECTED`);
    logger.debug(`Timestamp: ${new Date().toISOString()}`);
    logger.debug(`Document ID: ${this._id}`);
    logger.debug(`Modified fields: ${this.modifiedPaths().join(', ')}`);
    logger.debug(`Caller Stack:`, new Error().stack);
    logger.debug(`===================================\n`);
    next();
});

ElectionSchema.pre('findOneAndUpdate', function(next) {
    logger.debug(`\n[FORENSIC LOG - findOneAndUpdate] ELECTION WRITE DETECTED`);
    logger.debug(`Timestamp: ${new Date().toISOString()}`);
    logger.debug(`Query target: ${this.getQuery() && this.getQuery()._id ? this.getQuery()._id : '(filter)'}`);
    logger.debug(`Update operators: ${Object.keys(this.getUpdate() || {}).join(',')}`);
    logger.debug(`Caller Stack:`, new Error().stack);
    logger.debug(`===================================\n`);
    next();
});

ElectionSchema.pre('updateOne', function(next) {
    logger.debug(`\n[FORENSIC LOG - updateOne] ELECTION WRITE DETECTED`);
    logger.debug(`Timestamp: ${new Date().toISOString()}`);
    logger.debug(`Query target: ${this.getQuery() && this.getQuery()._id ? this.getQuery()._id : '(filter)'}`);
    logger.debug(`Update operators: ${Object.keys(this.getUpdate() || {}).join(',')}`);
    logger.debug(`Caller Stack:`, new Error().stack);
    logger.debug(`===================================\n`);
    next();
});

ElectionSchema.pre('updateMany', function(next) {
    logger.debug(`\n[FORENSIC LOG - updateMany] ELECTION WRITE DETECTED`);
    logger.debug(`Timestamp: ${new Date().toISOString()}`);
    logger.debug(`Query target: ${this.getQuery() && this.getQuery()._id ? this.getQuery()._id : '(filter)'}`);
    logger.debug(`Update operators: ${Object.keys(this.getUpdate() || {}).join(',')}`);
    logger.debug(`Caller Stack:`, new Error().stack);
    logger.debug(`===================================\n`);
    next();
});

module.exports = mongoose.model("Election", ElectionSchema);
