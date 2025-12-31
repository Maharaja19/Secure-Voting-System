const mongoose = require("mongoose");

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
        ref: "Faculty",
        required: true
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
    },
    status: {
        type: String,
        enum: ['UPCOMING', 'LIVE', 'COMPLETED', 'RESULT_PUBLISHED'],
        default: 'UPCOMING'
    }
}, { timestamps: true });

module.exports = mongoose.model("Election", ElectionSchema);
